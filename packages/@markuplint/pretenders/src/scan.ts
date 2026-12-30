import type { GlobalComponents, PretenderScanEntry } from './types.js';
import type { Pretender } from '@markuplint/ml-config';

import path from 'node:path';

import { propSort } from './dependency-mapper.js';
import { filesOfGlobals } from './global-components.js';
import { isModuleFile, isTemplateFile } from './scannable.js';
import { jsxScanner } from './jsx/index.js';
import { loadComponentNameRule } from './scanner-loader.js';
import { templateScanner } from './template/index.js';

/**
 * Options for the unified {@link scan} function.
 */
export interface ScanOptions {
	/**
	 * Component names to exclude from scanning results. For a file of Vue, Svelte or Astro, which names a
	 * component after its file, a name is read as PascalCase (`base-button` is `BaseButton`).
	 */
	readonly ignoreComponentNames?: readonly string[];

	/**
	 * In-memory content overrides, keyed by normalized (`/`-delimited)
	 * absolute file path, consulted before falling back to a disk read.
	 */
	readonly sources?: ReadonlyMap<string, string>;

	/**
	 * Whether the JSX scanner also scans the files that the given JS/TS files
	 * import. Defaults to `true`; `autoScan` passes `false` because it has
	 * already collected the files itself, within its own depth limit. Template
	 * files never follow imports, so this does not affect them.
	 */
	readonly followImports?: boolean;

	/**
	 * A sink for the files the scan's result depends on
	 * (see `PretenderScanOptions#dependencies`).
	 */
	readonly dependencies?: Set<string>;

	/**
	 * The file being linted, whose names for the components it imports are added as
	 * pretenders (see {@link PretenderScanEntry}). `autoScan` passes it; a `scan` of a
	 * fixed set of files has no entry file, so it gives no such names.
	 */
	readonly entry?: PretenderScanEntry;

	/**
	 * The components that are registered for the whole app, by `readGlobalComponents`. A Vue file has them in its
	 * template without an import. The files that say what they render are read as well, but only a name that is registered
	 * is given for them, and only with an `entry`: which templates are linted is not known here.
	 */
	readonly globalComponents?: GlobalComponents;
}

/**
 * Dispatches files to the appropriate scanner based on file extension,
 * runs both scanners in parallel, and merges + sorts the results.
 *
 * - `.js`, `.jsx`, `.ts`, `.tsx`, `.mjs`, `.cjs`, `.mts`, `.cts` → {@link jsxScanner}
 * - `.vue`, `.svelte`, `.astro` → {@link templateScanner} (delegates to parser component-scanners)
 *
 * @param files - Absolute file paths to scan
 * @param options - Optional scan configuration
 * @returns All discovered pretender mappings, sorted by selector
 */
export async function scan(files: readonly string[], options?: ScanOptions): Promise<Pretender[]> {
	const jsxFiles = files.filter(filePath => isModuleFile(filePath));
	const templateFiles = files.filter(filePath => isTemplateFile(filePath));

	const ignoreComponentNames = options?.ignoreComponentNames ? [...options.ignoreComponentNames] : undefined;
	const sources = options?.sources;
	const followImports = options?.followImports;
	const dependencies = options?.dependencies;
	const entry = options?.entry;
	if (entry) {
		// The bindings of the entry are judged by the rule of the parser of its language, which is loaded
		// by `analyzeImports` for the bindings it reports; an entry that was made otherwise has it loaded here.
		await loadComponentNameRule(path.extname(entry.filePath).toLowerCase());
	}

	const globalComponents = options?.globalComponents;
	const filesForGlobals = globalComponents
		? await filesOfGlobals(files, globalComponents, {
				cwd: process.cwd(),
				entry,
				sources,
				dependencies,
			})
		: [];
	const jsxFilesForGlobals = filesForGlobals.filter(filePath => isModuleFile(filePath));
	const templateFilesForGlobals = filesForGlobals.filter(filePath => isTemplateFile(filePath));

	const [jsxPretenders, templatePretenders] = await Promise.all([
		jsxFiles.length + jsxFilesForGlobals.length > 0
			? jsxScanner(jsxFiles, {
					ignoreComponentNames,
					sources,
					followImports,
					dependencies,
					entry,
					filesForGlobals: jsxFilesForGlobals,
				})
			: Promise.resolve([]),
		templateFiles.length + templateFilesForGlobals.length > 0
			? templateScanner(templateFiles, {
					ignoreComponentNames,
					sources,
					dependencies,
					entry,
					globalComponents,
					filesForGlobals: templateFilesForGlobals,
				})
			: Promise.resolve([]),
	]);

	return [...jsxPretenders, ...templatePretenders].toSorted(propSort('selector'));
}
