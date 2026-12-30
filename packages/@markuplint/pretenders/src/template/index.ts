import type { PretenderScanTemplateOptions } from './types.js';
import type { TemplateFile } from '../own-components.js';

import path from 'node:path';

import { rootTagOf } from '../compose-identity.js';
import { createScanner } from '../create-scanner.js';
import { globalComponentOf } from '../global-components.js';
import { isVueFile, resolveComponentImport, vueSetupNames } from '../import-resolver/index.js';
import { normalizePath, recordDependency } from '../import-resolver/resolve-module-file.js';
import { ownershipIn } from '../own-components.js';
import { PretenderDirector } from '../pretender-director.js';
import { getScanner, loadComponentNameRule } from '../scanner-loader.js';
import { readSourceFile, sourceFileOf } from '../source-file.js';

import { componentNameOfFile, toPascalCase } from './derive-name.js';
import { templateComponentOf } from './template-component.js';

/**
 * Template scanner for Vue, Svelte, and Astro component files.
 *
 * Delegates to each parser package's component-scanner subpath export
 * via dynamic import, keeping framework-specific scanning logic co-located
 * with the parser that understands the framework best.
 *
 * An attribute whose value is just a prop of the component (`:aria-label="label"` with
 * `defineProps(['label'])`) is `{ fromAttr: 'label', omitIfMissing: true }` (see
 * `analyzeScript` for what is read, and what is not). The scanners never write `aria`:
 * `aria-label` and the like are attributes, so that the accessible name algorithm computes
 * the name from them.
 *
 * @param files - Absolute file paths to scan (relative paths cause a `ReferenceError`)
 * @param options - Template scanner configuration (cwd, component names to ignore)
 * @returns Discovered pretender mappings for all components found in the given files
 */
export const templateScanner = createScanner<PretenderScanTemplateOptions>(async (files, options) => {
	const cwd = options?.cwd ?? process.cwd();
	// A component is named after its file (`base-button.vue` is `BaseButton`), so a name to ignore is
	// read the same way: `base-button`, `baseButton` and `BaseButton` are one.
	const ignoreComponentNames = new Set((options?.ignoreComponentNames ?? []).map(name => toPascalCase(name)));
	const director = new PretenderDirector();

	// How a tag of a Vue template is resolved to a component depends on the Vue parser (`isNativeTag`), which
	// has to be loaded before the dependency mapper runs, whichever file it reads first.
	const filesForGlobals = new Set(options?.filesForGlobals);
	const allFiles = [...files, ...filesForGlobals];
	if (allFiles.some(filePath => path.extname(filePath).toLowerCase() === '.vue')) {
		await loadComponentNameRule('.vue');
	}

	for (const filePath of allFiles) {
		const isForGlobals = filesForGlobals.has(filePath);
		// Without a name (`Item.client.vue`), it is still what another file imports or registers under one
		const componentName = componentNameOfFile(filePath);

		if (!isForGlobals && componentName != null && ignoreComponentNames.has(componentName)) {
			continue;
		}

		if (!(await getScanner(path.extname(filePath).toLowerCase()))) {
			continue;
		}

		// Recorded even when the read below fails: the file coming back is a change too.
		recordDependency(options?.dependencies, filePath);

		const text = options?.sources?.get(normalizePath(filePath));
		const file =
			text === undefined
				? readSourceFile(filePath, error => {
						// eslint-disable-next-line no-console
						console.warn(
							`Failed to read component file: ${filePath}`,
							error instanceof Error ? error.message : error,
						);
					})
				: sourceFileOf(filePath, text);
		const component = file && (await templateComponentOf(file));
		if (!component) {
			continue;
		}

		const { identity, line, col, bindings } = component;
		const relFilePath = normalizePath(path.relative(cwd, filePath));
		const tag = rootTagOf(identity);
		const source = { filePath, source: file.text, bindings, dependencies: options?.dependencies };
		const isOwn = await isOwnRoot(tag, source);
		director.add(
			componentName,
			isOwn ? { ...identity, declaredAt: null } : identity,
			relFilePath,
			line,
			col,
			relFilePath,
		);
		director.addImports(relFilePath, isOwn ? bindings.filter(it => it.localName !== tag) : bindings);
		const global = await globalComponentOf(tag, source, options?.globalComponents);
		if (global) {
			director.addGlobal(relFilePath, global);
		}
		if (isForGlobals) {
			director.addFileForGlobals(relFilePath);
		}
	}

	return director.getPretenders(cwd, options?.sources, options?.dependencies, options?.entry);
});

/**
 * Whether the root of a template is a component that the file has itself and that leads to no import, so that no component of
 * another file is it which only has the same name.
 *
 * In the languages but Vue, `describeTemplate` tells what the file declares. It is asked for here only when a variable of the
 * script leads to an import, which a name that the template declares hides.
 */
async function isOwnRoot(tag: string, file: TemplateFile): Promise<boolean> {
	const binding = resolveComponentImport(tag, file.bindings, file.filePath);
	if (isVueFile(file.filePath) ? binding || vueSetupNames(tag).length === 0 : binding?.type !== 'dynamic') {
		return false;
	}
	const owned = await ownershipIn(file);
	const kind = owned.ofTag(tag)?.kind;
	return kind === 'declared' || kind === 'self';
}
