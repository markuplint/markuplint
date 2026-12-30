/**
 * @module auto-scan
 *
 * On-demand pretender resolution: given a single lint target's absolute path
 * and current source text, walks its import graph (breadth-first) to collect
 * the transitively-referenced component files, then scans all of them in one
 * batch. This lets `pretenders: { auto: true }` work without any
 * pre-configured `files`/`scan` glob, at the cost of running a scan per lint
 * target instead of once per project (see `source-file.ts` for what is kept of the
 * files that were read, which offsets this).
 *
 * Traversal is extension-agnostic — a `.tsx` entry can import a `.vue` file
 * and vice versa (see `resolveModuleFile`). Per-extension scanner dispatch only happens at the
 * final `scan()` call.
 *
 * In a JS/TS file, and in the top-level ESM of an MDX entry file (an imported
 * `.mdx` is not scannable, so the walk never reads one), a re-export
 * (`export ... from`) is an edge of the walk just like an import, whichever
 * names it re-exports: otherwise a component imported through a barrel file
 * would never be reached. A re-export in a Vue / Svelte / Astro script block
 * is not followed.
 *
 * A component is referenced by the name the importing file gives it, which the file that declares
 * it does not know (`import { Named as A }`). So the entry's import bindings go to the scan as
 * `PretenderScanEntry`, and each scanner adds the pretenders under those names. A `scan()` of a
 * fixed set of files has no entry, and gives only the declared names.
 */

import type { GlobalComponents } from './types.js';
import type { Pretender } from '@markuplint/ml-config';

import { analyzeImports, collectReferencedModules, isVueFile } from './import-resolver/index.js';
import { normalizePath, recordDependency, resolveModuleFile } from './import-resolver/resolve-module-file.js';
import { globalsNamedIn } from './global-components.js';
import { DEFAULT_DEPTH, isPackagePath, isScannable } from './scannable.js';
import { scan } from './scan.js';
import { readSourceFile } from './source-file.js';

/**
 * Options of {@link autoScan}.
 */
export interface AutoScanOptions {
	/**
	 * How many import hops from the entry file are followed. `0` scans only
	 * the entry file. Defaults to `8`. Passing through a barrel file takes a
	 * hop too, since a re-export is followed like an import.
	 *
	 * Not validated here (the config schema validates `pretenders.auto.depth`):
	 * a negative number or `NaN` behaves like `0`, and a fraction is rounded up.
	 */
	readonly depth?: number;

	/**
	 * The components that are registered for the whole app, by `readGlobalComponents`. A Vue file has those that it
	 * names, whatever `depth` is: none of them is behind an import of the entry.
	 */
	readonly globalComponents?: GlobalComponents;

	/**
	 * A sink for the files the result depends on (see
	 * `PretenderScanOptions#dependencies`), the entry file included — the
	 * caller already holds it and skips it. A cached result reports the files
	 * it was computed from, the same as a fresh one.
	 */
	readonly dependencies?: Set<string>;
}

type Result = {
	readonly cwd: string;
	readonly entryKey: string;
	readonly sourceCode: string;
	readonly depth: number;
	readonly globalComponents: GlobalComponents | undefined;
	readonly pretenders: Pretender[];
	readonly dependencies: ReadonlySet<string>;
};

/** Of the last entry only: a run lints one file after another, and would keep something of each. */
let latest: Result | undefined;

/**
 * Clears the module-level auto-scan result cache. This cache is keyed on the
 * ENTRY file's path and content only, so an edit to any other file in the
 * entry's import graph does not invalidate it — a long-running host must call
 * `clearPretenderCaches()` (which includes this one) after an edit to any file
 * `autoScan` may have walked, not just after an edit to the entry itself. Those
 * files are what {@link AutoScanOptions.dependencies} reports.
 */
export function clearAutoScanCache() {
	latest = undefined;
}

/**
 * Resolves pretenders on demand by scanning `entryAbsPath`'s own import graph:
 * the entry file plus every file it transitively imports (up to
 * `options.depth` hops), scanned together in one `scan()` call.
 *
 * @param entryAbsPath - Absolute path of the file currently being linted
 * @param sourceCode - The entry file's current text (may be unsaved editor content)
 * @param options - Traversal options, and where to report the files the result depends on
 * @returns Discovered pretender mappings for the entry file and its import graph
 */
export async function autoScan(
	entryAbsPath: string,
	sourceCode: string,
	options?: AutoScanOptions,
): Promise<Pretender[]> {
	const entryKey = normalizePath(entryAbsPath);
	const maxDepth = options?.depth ?? DEFAULT_DEPTH;
	const globalComponents = options?.globalComponents;

	// The paths in the result are of it
	const cwd = process.cwd();

	if (
		latest?.cwd === cwd &&
		latest.entryKey === entryKey &&
		latest.sourceCode === sourceCode &&
		latest.depth === maxDepth &&
		latest.globalComponents === globalComponents
	) {
		for (const dependency of latest.dependencies) {
			options?.dependencies?.add(dependency);
		}
		return latest.pretenders;
	}

	// Collected here, not into the caller's sink: the cache keeps this set, and a
	// caller's own contents must not be replayed to the next caller.
	const dependencies = new Set<string>();
	const sources = new Map([[entryKey, sourceCode]]);
	const visited = new Set([entryKey]);
	const collected: string[] = [];

	if (isScannable(entryAbsPath)) {
		collected.push(entryAbsPath);
	}

	let frontier: readonly { readonly absPath: string; readonly source: string }[] = [
		{ absPath: entryAbsPath, source: sourceCode },
	];

	for (let depth = 0; depth < maxDepth && frontier.length > 0; depth++) {
		const nextFrontier: { absPath: string; source: string }[] = [];

		for (const { absPath, source } of frontier) {
			const specifiers = await collectReferencedModules(absPath, source);
			if (!specifiers) {
				continue;
			}

			for (const specifier of specifiers) {
				const resolved = resolveModuleFile(absPath, specifier, dependencies);
				if (!resolved) {
					continue;
				}

				const key = normalizePath(resolved);
				if (visited.has(key) || isPackagePath(key)) {
					continue;
				}
				visited.add(key);

				if (!isScannable(resolved)) {
					continue;
				}

				collected.push(resolved);
				// Before the read: a file that cannot be read now, but comes back, is a change.
				recordDependency(dependencies, resolved);

				const childSource = readSourceFile(resolved)?.text;
				if (childSource === undefined) {
					continue;
				}
				// Feed this read into `sources` so the `scan()` call below reuses it
				// instead of hitting disk again — both the scanners' own file reads
				// and the export-table construction behind same-selector
				// disambiguation consult `sources` first.
				sources.set(key, childSource);

				nextFrontier.push({ absPath: resolved, source: childSource });
			}
		}

		frontier = nextFrontier;
	}

	// The names the entry gives its imports: a scan of the collected files cannot know them,
	// and a component is looked up by them at lint time (see `PretenderScanEntry`).
	const analysis = await analyzeImports(entryAbsPath, sourceCode);
	const entry = analysis && {
		filePath: entryAbsPath,
		bindings: analysis.bindings,
		globals: await globalsNamedIn(
			{ filePath: entryAbsPath, source: sourceCode, bindings: analysis.bindings, dependencies },
			globalComponents,
		),
	};

	// `followImports: false`: this walk already decided which files belong, so
	// the scanner must not add more of them (see `DEFAULT_DEPTH`).
	const pretenders = await scan(collected, {
		sources,
		followImports: false,
		dependencies,
		entry: entry ?? undefined,
		globalComponents,
	});
	latest = { cwd, entryKey, sourceCode, depth: maxDepth, globalComponents, pretenders, dependencies };
	for (const dependency of dependencies) {
		options?.dependencies?.add(dependency);
	}
	return pretenders;
}

/**
 * Gives the pretenders of the components of an app that a Vue file has in its template, by the names they are registered
 * under. It is {@link autoScan} without the components that the file imports, for a configuration that does not ask for those.
 *
 * @param entryAbsPath - Absolute path of the file currently being linted
 * @param sourceCode - The entry file's current text (may be unsaved editor content)
 * @param globalComponents - The components, by `readGlobalComponents`
 * @param options - Where to report the files the result depends on
 * @returns The pretenders; none for a file that is not of Vue
 */
export async function scanGlobalComponents(
	entryAbsPath: string,
	sourceCode: string,
	globalComponents: GlobalComponents,
	options?: Pick<AutoScanOptions, 'dependencies'>,
): Promise<Pretender[]> {
	if (!isVueFile(entryAbsPath)) {
		return [];
	}
	const analysis = await analyzeImports(entryAbsPath, sourceCode);
	const bindings = analysis?.bindings ?? [];
	const globals = await globalsNamedIn(
		{ filePath: entryAbsPath, source: sourceCode, bindings, dependencies: options?.dependencies },
		globalComponents,
	);
	return scan([], {
		sources: new Map([[normalizePath(entryAbsPath), sourceCode]]),
		dependencies: options?.dependencies,
		entry: { filePath: entryAbsPath, bindings, globals },
		globalComponents,
	});
}
