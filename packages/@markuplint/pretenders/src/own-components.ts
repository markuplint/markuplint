import type { ImportBinding } from './import-resolver/types.js';
import type { SourceFile } from './source-file.js';

import path from 'node:path';

import { resolvesToVueComponent, vueTagNameMatches } from '@markuplint/shared';

import { extractVueScript } from './import-resolver/extract-script-source.js';
import { analyzeTemplateImports, isJsxLang, isVueFile, vueSetupNames } from './import-resolver/index.js';
import { readMdxEsm } from './import-resolver/mdx-esm.js';
import { recordDependency, resolveModuleFile } from './import-resolver/resolve-module-file.js';
import { isModuleFile } from './scannable.js';
import { getScanner } from './scanner-loader.js';
import { readSourceFile, sourceFileOf } from './source-file.js';
import { analyzeScript } from './template/analyze-script.js';
import { findDeclared } from './template/read-code.js';

/** A file with a template, and what is known of it. */
export interface TemplateFile {
	readonly filePath: string;
	/** Its text */
	readonly source: string;
	/** What it imports, as `analyzeImports` reports it */
	readonly bindings: readonly ImportBinding[];
	/** A sink for the files that the result depends on */
	readonly dependencies: Set<string> | undefined;
}

/** How a file has a name itself. */
export interface Ownership {
	/**
	 * - `declared`: it gives the name to something (a variable, a parameter, a component that it registers) of which it is
	 *   not known what it is, or which the file describes itself
	 * - `followed`: it gives the name to what an import gives, which is the binding of that name
	 * - `self`: it is the name that a component of Vue gives itself by its `name` option
	 * - `unread`: it can be that of a component which it registers in a way that is not read. The name alone then decides which
	 *   component of the project it is, and no component of the whole app is it
	 */
	readonly kind: 'declared' | 'followed' | 'self' | 'unread';
	/** Whether a tag with the name can be something else than the component that a scan of the file finds under the name */
	readonly isHidden?: boolean;
}

/** What a file has itself. */
export interface OwnedNames {
	/** Tells how the file has the name of a tag, as written; `undefined` when it does not have it, or imports it */
	readonly ofTag: (tag: string) => Ownership | undefined;
	/**
	 * Tells how the file has the tags that a selector for the name of a component matches.
	 *
	 * In Vue the selector `BaseItem` is for `<base-item>` too, and a file can have the one itself and not the other. No
	 * pretender is for one of them alone, so the selector is then for something of the file.
	 */
	readonly ofSelector: (name: string) => Ownership | undefined;
}

/**
 * What is no tag of the template of a Vue file: a comment, and a script or a style, which can have a `<` too. One that has no
 * end goes on to the end of the file, so that none is looked for again from each of them.
 */
const RE_NOT_TEMPLATE =
	/<!--[\s\S]*?(?:-->|$)|<(script|style)(?=[\s>/])(?:[^>"']|"[^"]*(?:"|$)|'[^']*(?:'|$))*(?:$|(?<=\/)>|>[\s\S]*?(?:<\/\1\s*>|$))/gi;

const RE_START_TAG = /<([a-z][^\s/>]*)/gi;

/**
 * Lists the tags of the template of a Vue file, each once, as they are written. A template of Pug has none.
 *
 * @param source - The text of the file
 * @returns The names
 */
export function vueTagsOf(source: string): readonly string[] {
	const template = source.replaceAll(RE_NOT_TEMPLATE, '');
	return [...new Set([...template.matchAll(RE_START_TAG)].map(([, tag]) => tag!))];
}

/**
 * Tells which tags of a file are something that the file has itself, whatever that is. No component of another file is it that
 * only has the same name.
 *
 * Not supported yet: a pretender is for all the tags of a file with a name. When a part of the file declares the name (the
 * parameter of a function, an `{#each}`), a tag elsewhere in the file is not told from those in that part, and counts as one.
 *
 * @param file - The file
 * @returns What the file has
 */
export async function ownershipIn(file: Omit<TemplateFile, 'bindings'>): Promise<OwnedNames> {
	if (!isVueFile(file.filePath)) {
		const ofTag = await ownershipInScope(file);
		return { ofTag, ofSelector: ofTag };
	}
	const ofTag = await ownershipInVue(file);
	let tags: Map<string, string[]> | undefined;
	return {
		ofTag,
		ofSelector(name) {
			tags ??= Map.groupBy(vueTagsOf(file.source), tag => spellingOf(tag));
			const matched = tags.get(spellingOf(name))?.filter(tag => vueTagNameMatches(name, tag)) ?? [];
			// None is found in a template of Pug
			const found = (matched.length > 0 ? matched : [name]).map(tag => ofTag(tag));
			return KINDS.map(kind => found.find(it => it?.kind === kind)).find(Boolean);
		},
	};
}

/** Those that say the least of what a tag is come first. */
const KINDS = ['declared', 'self', 'followed', 'unread'] as const;

/** What all the spellings of a name in Vue have in common, by which those are found that can match. */
const spellingOf = (name: string) => name.replaceAll('-', '').toLowerCase();

type ReadTag = OwnedNames['ofTag'];

/**
 * These are the variables and the props of `<script setup>`, the keys of the `components` option, and the names of the `name`
 * option.
 *
 * A component that a mixin registers is one when the mixin is written in the file, and not when it is
 * imported (see `options.rs` of the crate `markuplint-module-index`). One that the file of `<script src>` registers is not
 * followed to what it is.
 */
async function ownershipInVue({ filePath, source, dependencies }: Omit<TemplateFile, 'bindings'>): Promise<ReadTag> {
	const scanner = await getScanner('.vue');
	const setup = scanner?.extractScriptSource?.(source) ?? null;
	const script = extractVueScript(source);

	/** `undefined` for an import */
	const variables = new Map<string, Ownership | undefined>();
	const names: string[] = [];
	const components = new Map<string, Ownership>();
	let isUnread = false;
	for (const block of [script, setup]) {
		if (!block) {
			continue;
		}
		const hasJsx = isJsxLang(block.lang);
		const isOfFile = block === script && !!script.src;
		const file = isOfFile
			? readScriptOf(filePath, script.src!, dependencies)
			: sourceFileOf(hasJsx ? 'script.tsx' : 'script.ts', block.content);
		if (!file) {
			isUnread = true;
			continue;
		}
		const { options, registrations } = file.module;
		isUnread ||= options.hasMoreComponents;
		names.push(...options.names);
		const imported = new Set(file.module.bindings.map(it => it.localName));
		const ofImports = new Set(registrations.filter(it => imported.has(it.name)).map(it => it.key));
		for (const it of options.components) {
			const isFollowed = it.source !== undefined || ofImports.has(it.name);
			components.set(it.name, { kind: isOfFile ? 'unread' : isFollowed ? 'followed' : 'declared' });
		}
		// Without `<script setup>`, a template does not see the variables of the script
		if (setup) {
			for (const name of analyzeScript('vue', block.content, hasJsx).names.keys()) {
				variables.set(name, { kind: 'declared' });
			}
			for (const [name, ownership] of namesSeenByTemplate(file)) {
				variables.set(name, ownership);
			}
		}
	}
	return tag => {
		const variable = vueSetupNames(tag).find(name => variables.has(name));
		if (variable !== undefined) {
			return variables.get(variable);
		}
		if (names.some(name => resolvesToVueComponent(tag, name))) {
			return { kind: 'self' };
		}
		const registered = [...components].find(([name]) => resolvesToVueComponent(tag, name));
		return registered?.[1] ?? (isUnread ? { kind: 'unread' } : undefined);
	};
}

/** In any other language, a tag of a component is a name in the scope that it is in. */
async function ownershipInScope({ filePath, source }: Omit<TemplateFile, 'bindings'>): Promise<ReadTag> {
	const ext = path.extname(filePath).toLowerCase();
	if (isModuleFile(filePath)) {
		const names = new Map(
			sourceFileOf(filePath, source).names.map(it => [
				it.name,
				{ kind: it.source === undefined ? 'declared' : 'followed', isHidden: 'isHidden' in it } as const,
			]),
		);
		return tag => names.get(tag);
	}
	if (ext === '.mdx') {
		const esm = await readMdxEsm(source);
		const names = esm === null ? new Map() : namesSeenByTemplate(sourceFileOf('script.tsx', esm));
		return tag => names.get(tag);
	}
	// Any other file (HTML, a template language) has no names
	const scanner = await getScanner(ext);
	const script = scanner?.extractScriptSource?.(source);
	const names = new Map(
		// Those of the last one hide those of the others
		[script?.module, script?.content].flatMap(code =>
			code === undefined ? [] : [...namesSeenByTemplate(sourceFileOf('script.ts', code))],
		),
	);
	const scopes = scanner?.extractTemplateScopes?.(source) ?? [];
	const ofTemplate = Map.groupBy(
		scopes.flatMap(({ code }) => [...new Set(findDeclared(code))]),
		name => name,
	);
	const loaded = await analyzeTemplateImports(filePath, source);
	return tag => {
		const parts = ofTemplate.get(tag);
		if (!parts) {
			return names.get(tag);
		}
		// `{#await import('./Icon.svelte') then { default: Icon }}` gives the name to an import, which is what every tag with
		// the name is when nothing else has it
		const imports = loaded.filter(it => it.localName === tag);
		const origins = new Set(imports.map(it => JSON.stringify([it.source, it.importedName])));
		const isImport = origins.size === 1 && imports.length === parts.length && !names.has(tag);
		return isImport ? undefined : { kind: 'declared' };
	};
}

/** The names that a template has of its script, each `undefined` for an import. */
function namesSeenByTemplate({ module }: SourceFile): ReadonlyMap<string, Ownership | undefined> {
	return new Map([
		...module.bindings.map(it => [it.localName, undefined] as const),
		...module.declared.map(it => {
			const isFollowed = it.source !== undefined && !it.isWritable;
			return [it.name, { kind: isFollowed ? 'followed' : 'declared' } as const] as const;
		}),
	]);
}

/** Reads the file of `<script src>`, which is found as an import of it is. */
function readScriptOf(filePath: string, src: string, dependencies: Set<string> | undefined): SourceFile | null {
	const scriptFile = resolveModuleFile(filePath, src, dependencies);
	if (!scriptFile) {
		return null;
	}
	recordDependency(dependencies, scriptFile);
	return readSourceFile(scriptFile);
}
