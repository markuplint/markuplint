import type { ImportBinding } from './import-resolver/types.js';
import type { SourceFile } from './source-file.js';

import { resolvesToVueComponent } from '@markuplint/shared';

import { extractVueScript } from './import-resolver/extract-script-source.js';
import { isJsxLang, vueSetupNames } from './import-resolver/index.js';
import { recordDependency, resolveModuleFile } from './import-resolver/resolve-module-file.js';
import { getScanner } from './scanner-loader.js';
import { readSourceFile, sourceFileOf } from './source-file.js';
import { analyzeScript } from './template/analyze-script.js';

/** A file with a template, and what is known of it. */
export interface VueFile {
	readonly filePath: string;
	/** Its text */
	readonly source: string;
	/** What it imports, as `analyzeImports` reports it */
	readonly bindings: readonly ImportBinding[];
	/** A sink for the files that the result depends on */
	readonly dependencies: Set<string> | undefined;
}

/**
 * Tells which tags of a Vue file are a component that the file has itself, whatever that is: a component written in the script
 * (`const Item = { template: '…' }`, `components: { Item: () => import('./Item.vue') }`) has no import that names it, and still
 * comes before one of the app.
 *
 * These are the variables and the props of `<script setup>`, the keys of the `components` option, and the names of the `name`
 * option. A name that is imported is not here but for one that is registered: the bindings of the imports tell it.
 *
 * Known limitation: a component that a mixin registers is one when the mixin is written in the file, and not when it is
 * imported (see `options.rs` of the crate `markuplint-module-index`).
 *
 * @param file - The file
 * @returns Whether a tag, as written, is one. Any is when the file registers some whose names cannot be read
 */
export async function ownComponentsOf({
	filePath,
	source,
	dependencies,
}: Omit<VueFile, 'bindings'>): Promise<(tag: string) => boolean> {
	const scanner = await getScanner('.vue');
	const setup = scanner?.extractScriptSource?.(source) ?? null;
	const script = extractVueScript(source);

	const variables = new Set<string>();
	const registered: string[] = [];
	for (const block of [script, setup]) {
		if (!block) {
			continue;
		}
		const hasJsx = isJsxLang(block.lang);
		const file =
			block === script && script.src
				? readScriptOf(filePath, script.src, dependencies)
				: sourceFileOf(hasJsx ? 'script.tsx' : 'script.ts', block.content);
		if (!file || file.module.options.hasMoreComponents) {
			return () => true;
		}
		const { names, components } = file.module.options;
		registered.push(...names, ...components);
		// Without `<script setup>`, a template does not see the variables of the script
		if (setup) {
			const { others, imported, names: props } = analyzeScript('vue', block.content, hasJsx);
			for (const name of [...others, ...props.keys()]) {
				if (!imported.has(name)) {
					variables.add(name);
				}
			}
		}
	}
	return tag =>
		registered.some(name => resolvesToVueComponent(tag, name)) ||
		vueSetupNames(tag).some(name => variables.has(name));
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
