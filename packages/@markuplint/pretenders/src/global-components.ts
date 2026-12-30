/**
 * @module global-components
 *
 * The components of Vue that a template has without an import, as they are registered for the whole app
 * (`app.component('Item', Item)`), or as a tool imports them by itself and declares them to the type checker
 * (`interface GlobalComponents`). Which files say so is told by `pretenders.globalComponents` of the configuration, as nothing
 * in the file with the template leads to them. They are read by `readGlobalComponents`; here is what a template makes of them.
 *
 * Only a Vue file has them: no other language looks a tag up in an app.
 *
 * What a tag names is decided as Vue does (`resolveComponentType` of `@vue/compiler-core`, `resolveAsset` of
 * `@vue/runtime-core`): the file itself by its `name` option, a component that the file imports or registers, one of the app,
 * and the file itself by its file name.
 */

import type { ImportBinding } from './import-resolver/types.js';
import type { SourceFile } from './source-file.js';
import type { VueFile } from './own-components.js';
import type { GlobalComponentBinding, GlobalComponents, PretenderScanEntry } from './types.js';

import path from 'node:path';

import { pascalize, resolvesToVueComponent, vueTagNameMatches } from '@markuplint/shared';

import { rootTagOf } from './compose-identity.js';
import { resolveDeclaration, resolveModule } from './dependency-mapper.js';
import { isComponentBinding, isVueFile, resolveComponentImport } from './import-resolver/index.js';
import { normalizePath, recordDependency } from './import-resolver/resolve-module-file.js';
import { loadComponentNameRule } from './scanner-loader.js';
import { ownComponentsOf } from './own-components.js';
import { DEFAULT_DEPTH, isPackagePath, isScannable, isTemplateFile } from './scannable.js';
import { readSourceFile, sourceFileOf } from './source-file.js';
import { templateComponentOf } from './template/template-component.js';

/**
 * What is no tag of the template of a Vue file: a comment, and a script or a style, which can have a `<` too. One that has no
 * end goes on to the end of the file, so that none is looked for again from each of them.
 */
const RE_NOT_TEMPLATE =
	/<!--[\s\S]*?(?:-->|$)|<(script|style)(?=[\s>/])(?:[^>"']|"[^"]*(?:"|$)|'[^']*(?:'|$))*(?:$|(?<=\/)>|>[\s\S]*?(?:<\/\1\s*>|$))/gi;

const RE_START_TAG = /<([a-z][^\s/>]*)/gi;

/**
 * Gives the components of the app that a file has a tag of.
 *
 * A pretender is for a selector, which matches all the ways to write a name, while a file can have one of them for itself:
 * `<base-item>` is its own when it registers `base-item`, and `<BaseItem>` is of the app. When it has both, neither is said to
 * be of the app.
 *
 * @param file - The file
 * @param globals - The components of the app
 * @returns The components; none for a file that is not of Vue
 */
export async function globalsNamedIn(
	file: VueFile,
	globals: GlobalComponents | undefined,
): Promise<readonly GlobalComponentBinding[]> {
	if (!globals || globals.byName.size === 0 || !isVueFile(file.filePath)) {
		return [];
	}
	const template = file.source.replaceAll(RE_NOT_TEMPLATE, '');
	const found = new Set<GlobalComponentBinding>();
	const own: string[] = [];
	let isOwn: ((tag: string) => boolean) | undefined;
	for (const tag of new Set([...template.matchAll(RE_START_TAG)].map(([, tag]) => tag!))) {
		const global = globals.byName.get(pascalize(tag));
		if (!global) {
			continue;
		}
		isOwn ??= await ownComponentsOf(file);
		if (resolveComponentImport(tag, file.bindings, file.filePath) || isOwn(tag)) {
			own.push(tag);
		} else if (resolvesToVueComponent(tag, global.localName)) {
			found.add(global);
		}
	}
	return [...found].filter(({ localName }) => !own.some(tag => vueTagNameMatches(localName, tag)));
}

/**
 * Gives the component of the app that a tag of a file is.
 *
 * @param tag - The name of the tag, as written
 * @param file - The file
 * @param globals - The components of the app
 * @returns The component; `undefined` when the tag is none of the app
 */
export async function globalComponentOf(
	tag: string,
	file: VueFile,
	globals: GlobalComponents | undefined,
): Promise<GlobalComponentBinding | undefined> {
	const global = globals?.byName.get(pascalize(tag));
	const isGlobal =
		global &&
		isVueFile(file.filePath) &&
		resolvesToVueComponent(tag, global.localName) &&
		!resolveComponentImport(tag, file.bindings, file.filePath) &&
		!(await ownComponentsOf(file))(tag);
	return isGlobal ? global : undefined;
}

/** How the files are read. */
interface FilesOfGlobalsOptions {
	/** The project root, as `ScanOptions` has it */
	readonly cwd: string;
	/** The file being linted. Without it, the components of the app are those that any file can have */
	readonly entry: PretenderScanEntry | undefined;
	/** The texts to take in place of those on the disk, by the normalized path */
	readonly sources: ReadonlyMap<string, string> | undefined;
	/** A sink for the files that the result depends on */
	readonly dependencies: Set<string> | undefined;
}

/**
 * Finds the files that say what the components of the app render which other files have in their templates.
 *
 * What a component renders is told by the root of its template, which can be a component again: of the app, or one that it
 * imports. So only the root is followed, and not each tag. In a large app, where the components of the app have each other,
 * the latter would be all of them for each file that is linted. In a module of JavaScript, where a component is not told
 * without a scan of it, each component that it imports is followed, up to {@link DEFAULT_DEPTH} imports.
 *
 * What a component of the app renders is so the same whatever else is scanned: one that is in a file of the scan is followed
 * too, while the other files of the scan are only looked at for components of the app.
 *
 * @param files - The files that are scanned, which are not given again
 * @param globals - The components of the app
 * @param options - How the files are read
 * @returns The absolute paths
 */
export async function filesOfGlobals(
	files: readonly string[],
	globals: GlobalComponents,
	options: FilesOfGlobalsOptions,
): Promise<string[]> {
	const { cwd, entry, sources, dependencies } = options;
	if (globals.byName.size === 0) {
		return [];
	}
	const given = new Set(files.map(filePath => normalizePath(filePath)));
	const found = new Map<string, { readonly filePath: string; readonly left: number }>();
	const opened: { readonly filePath: string; readonly left: number }[] = [];

	const add = (filePath: string | null | undefined, left: number) => {
		if (!filePath || left < 0 || !isScannable(filePath) || isPackagePath(filePath)) {
			return;
		}
		const key = normalizePath(filePath);
		// The same file with more imports to go from it is followed again
		if ((found.get(key)?.left ?? -1) >= left) {
			return;
		}
		found.set(key, { filePath, left });
		opened.push({ filePath, left });
	};
	const addImported = ({ source, importedName }: ImportBinding, importer: string, left: number) => {
		const env = { sources, dependencies, cwd };
		const moduleFile = resolveModule(importer, source, env);
		add(moduleFile && importedName && resolveDeclaration(moduleFile, importedName, env)?.fileAbs, left);
	};
	const read = (filePath: string): SourceFile | null => {
		// Before the read: a file that cannot be read now, but comes back, is a change
		recordDependency(dependencies, filePath);
		const text = sources?.get(normalizePath(filePath));
		return text === undefined ? readSourceFile(filePath) : sourceFileOf(filePath, text);
	};
	const followRoot = async (file: SourceFile, left: number | null) => {
		const component = await templateComponentOf(file);
		if (!component) {
			return;
		}
		const { filePath, text: source } = file;
		const { bindings } = component;
		const tag = rootTagOf(component.identity);
		const own = resolveComponentImport(tag, bindings, filePath);
		if (!own) {
			const global = await globalComponentOf(tag, { filePath, source, bindings, dependencies }, globals);
			add(global?.componentFile, DEFAULT_DEPTH);
		} else if (left !== null) {
			addImported(own, filePath, left - 1);
		}
	};

	if (entry) {
		for (const { componentFile } of entry.globals ?? []) {
			add(componentFile, DEFAULT_DEPTH);
		}
	} else {
		for (const { componentFile } of globals.byName.values()) {
			if (componentFile !== null && given.has(normalizePath(componentFile))) {
				add(componentFile, DEFAULT_DEPTH);
			}
		}
	}
	for (const filePath of files) {
		const file = isVueFile(filePath) ? read(filePath) : null;
		if (file) {
			await followRoot(file, null);
		}
	}
	for (let next = opened.pop(); next; next = opened.pop()) {
		const file = read(next.filePath);
		if (!file) {
			continue;
		}
		if (isTemplateFile(next.filePath)) {
			await followRoot(file, next.left);
			continue;
		}
		// Which binding is a component is told by the parser of the language
		await loadComponentNameRule(path.extname(next.filePath).toLowerCase());
		for (const binding of file.module.bindings) {
			if (isComponentBinding(binding, next.filePath)) {
				addImported(binding, next.filePath, next.left - 1);
			}
		}
	}
	return [...found].flatMap(([key, { filePath }]) => (given.has(key) ? [] : [filePath]));
}
