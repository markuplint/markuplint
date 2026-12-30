import type { OptimizedConfig, Pretender, PretenderAutoOptions, PretenderFileData } from '@markuplint/ml-config';
import type * as Pretenders from '@markuplint/pretenders';
import type { GlobalComponents } from '@markuplint/pretenders';
import type { GlobOptions } from 'glob';

import fs from 'node:fs';
import path from 'node:path';

import { rebaseHandWrittenPretenderFilePath, rebasePretenderFilePath } from '@markuplint/ml-config';
import { isFatalError, missingPackageOf } from '@markuplint/shared';
import { glob } from 'glob';

import { log } from './debug.js';
import { generalImport } from './general-import.js';
import { toGlob } from './path-utils.js';
import { locateModule } from './resolve-module.js';

type PretendersConfig = OptimizedConfig['pretenders'];

const PRETENDERS_PACKAGE = '@markuplint/pretenders';

const GLOBAL_COMPONENTS_OPTION = 'The "pretenders.globalComponents" option';

/**
 * `@markuplint/pretenders` is an optional peer of this package (`peerDependenciesMeta`): installing markuplint
 * does not install it, nor the parsers and the frameworks behind them, so it is loaded only for a
 * configuration that needs it, and one that does is told how to install it rather than given the bare
 * `ERR_MODULE_NOT_FOUND` of Node.
 *
 * Only the package itself missing gets that message. A module that an installed `@markuplint/pretenders`
 * needs being missing is a fault of the installation, and is thrown as it is (see `missingPackageOf` in
 * `@markuplint/shared`).
 *
 * The range of the peer dependency allows a version from before the export, which has a message of its own.
 *
 * @param name - The export to load
 * @param needs - What needs it, as the start of the sentence of the error: an option of the configuration
 * @returns The export
 * @throws An `Error` that says how to install the package, with the error of the import as its `cause`, or that says to
 *   update it
 */
async function importFromPretenders<K extends keyof typeof Pretenders>(
	name: K,
	needs: string,
): Promise<(typeof Pretenders)[K]> {
	let exported: (typeof Pretenders)[K] | undefined;
	try {
		const mod = await import('@markuplint/pretenders');
		exported = mod[name];
	} catch (error: unknown) {
		if (isFatalError(error) || missingPackageOf(error) !== PRETENDERS_PACKAGE) {
			throw error;
		}
		throw new Error(
			`${needs} needs ${PRETENDERS_PACKAGE}, which is not installed. Add it to your project as a development dependency (for example, npm install --save-dev ${PRETENDERS_PACKAGE}), together with the parser package of each language you scan: @markuplint/vue-parser for .vue, @markuplint/svelte-parser for .svelte, @markuplint/astro-parser for .astro (and @markuplint/jsx-parser, @markuplint/mdx-parser for JSX and MDX).`,
			{ cause: error },
		);
	}
	if (!exported) {
		throw new Error(
			`${needs} needs a newer version of ${PRETENDERS_PACKAGE} than the one that is installed. Update it to the version of markuplint (for example, npm install --save-dev ${PRETENDERS_PACKAGE}).`,
		);
	}
	return exported;
}

/**
 * `Pretender.filePath` is written by scanners (and by hand, in `data`) relative to
 * their own base directory, which is meaningless once entries from
 * files/scan results/configurations scattered across different directories are
 * merged into one flat list.
 * Rebasing to an absolute path immediately after each source is read is
 * what lets {@link disambiguatePretendersForFile} later compare a
 * pretender's origin file against the lint target's resolved imports.
 */
function rebasePretenderFilePaths(pretenders: readonly Pretender[], baseDir: string): Pretender[] {
	return pretenders.map(pretender => rebasePretenderFilePath(pretender, relPath => path.resolve(baseDir, relPath)));
}

/**
 * The lint target's own identity, needed only to resolve `config.auto`.
 * Omitting this (or omitting `config.auto`) skips auto-resolution entirely,
 * so every other resolution source works exactly as before without it.
 */
export type ResolvePretendersContext = {
	/** Absolute path of the file being linted */
	readonly filePath: string;
	/** Full source text of the file being linted (may be unsaved editor content) */
	readonly sourceCode: string;
};

/**
 * Where a resolution reports what it read.
 */
export type ResolvePretendersOptions = {
	/**
	 * A sink the resolution adds to: the normalized (`/`-delimited) absolute
	 * paths of the files whose content its result depends on, which a
	 * watch-mode host watches to learn when to resolve again (#4065). It covers
	 * what `config.scan`, `config.auto` and `config.globalComponents` read, and — for
	 * {@link disambiguatePretendersForFile} — the `tsconfig.json`
	 * and the Vite config the target's imports were resolved with. The lint
	 * target itself is not excluded; the caller already holds it.
	 *
	 * Not covered, because a change to them is not picked up even by resolving
	 * again: `config.files` and `config.imports` (`generalImport` keeps what it
	 * loaded for the life of the process). For what else is out of reach, see
	 * `PretenderScanOptions#dependencies` in `@markuplint/ml-config`.
	 */
	readonly dependencies?: Set<string>;
};

/**
 * Resolves pretenders for one lint target, across edits of that target.
 *
 * The sections of `config.pretenders` split by what their result depends on.
 * `files`, `imports`, `data`, and `scan` depend on the config and the
 * filesystem only, and so does which components `globalComponents` registers;
 * `auto` depends on the target's own source as well — the
 * import graph it walks starts from the target's import statements — and so
 * does which of the registered components the target has. (So does
 * the selector disambiguation the caller runs on the result.) A resolver
 * reads the first group once, on the first `resolve()`, and reads the target
 * on every `resolve()`, so a host that re-resolves after each edit of the
 * target (`MLEngine.setCode`) re-does exactly the part an edit can change.
 * The first group is read again only by a new resolver, which a host creates
 * on each config resolution — a change on disk to a scanned component is
 * therefore picked up with the next config resolution, not with the next
 * edit of the target. See #4064.
 *
 * A watch-mode host closes that gap by watching the files `resolve()` reports
 * in {@link ResolvePretendersOptions.dependencies}: a change to one of them
 * makes it resolve the config again, which creates the new resolver. See #4065.
 */
export type PretenderResolver = {
	/**
	 * @param context - The lint target's path/source, required only for
	 *   `config.auto` and `config.globalComponents`; without it both are skipped, as in {@link resolvePretenders}
	 * @param options - Where to report the files the result depends on. The
	 *   retained target-independent entries report theirs on every call, not
	 *   only on the call that read them.
	 * @returns All resolved pretender definitions — a new array on every call,
	 *   so the retained target-independent entries are never exposed to mutation
	 * @throws An `Error` that says how to install `@markuplint/pretenders` when `config.scan`,
	 *   `config.auto` or `config.globalComponents` needs it and it is not installed, with the error of the import as its
	 *   `cause`
	 */
	resolve(context?: ResolvePretendersContext, options?: ResolvePretendersOptions): Promise<Pretender[]>;
};

/**
 * What is used here of the `DiskRecord` of `@markuplint/pretenders`: what was read from the disk for the caches of that
 * package, and whether they still hold. It has a type of its own because a declaration file that names the one of an
 * optional peer does not type-check where the peer is not installed.
 */
export type PretenderDiskRecord = {
	/** @returns Whether the caches hold, as far as it is known */
	isCurrent(): boolean;
	/** Whether the caches have been cleared since */
	readonly isClosed?: boolean;
	/** How many files and directories {@link isCurrent} asks the disk for */
	readonly size?: number;
	/** @param filePath - The absolute path of a file or a directory that is about to be read */
	recordRead(filePath: string): void;
	/**
	 * @param filePath - The absolute path at which nothing was found
	 * @param kind - What was looked for
	 */
	recordAbsence(filePath: string, kind: 'directory' | 'file'): void;
};

/**
 * What the target-independent sections yield, with the files they were read from.
 */
type TargetIndependentResult = {
	readonly pretenders: readonly Pretender[];
	/** What `config.globalComponents` registers. Which of them the target has depends on the target. */
	readonly globalComponents: GlobalComponents | undefined;
	readonly dependencies: ReadonlySet<string>;
};

/**
 * Creates a {@link PretenderResolver} for `config`. One resolver stands for one
 * resolution of the config: its target-independent entries are read on the
 * first `resolve()` and kept for the resolver's lifetime (a failure there is
 * kept as well — the host's next config resolution creates a new resolver).
 *
 * @param config - The pretenders configuration section from the optimized config
 * @param record - The record of `@markuplint/pretenders` ({@link invalidatePretenderResolutionCaches}),
 *   when the host asks it whether what the resolver has read still holds. Where `config.scan` looks for
 *   files is added to it
 * @returns The resolver; its `resolve()` yields `[]` when `config` is absent, and rejects as
 *   {@link resolvePretenders} does when `@markuplint/pretenders` is needed and not installed
 */
export function createPretenderResolver(config: PretendersConfig, record?: PretenderDiskRecord): PretenderResolver {
	// The promise is retained, not its result, so that overlapping first calls
	// share one read, and the files it was read from ride along with the result.
	let targetIndependent: Promise<TargetIndependentResult> | null = null;

	return {
		async resolve(context, options) {
			if (!config) {
				return [];
			}

			targetIndependent ??= resolveTargetIndependentPretenders(config, record);
			const retained = await targetIndependent;
			const data = [...retained.pretenders];
			for (const dependency of retained.dependencies) {
				options?.dependencies?.add(dependency);
			}

			if (!context) {
				return data;
			}
			const { globalComponents } = retained;
			if (config.auto) {
				await appendAutoPretenders(data, context, config.auto, globalComponents, options?.dependencies);
			} else if (globalComponents) {
				const scanGlobalComponents = await importFromPretenders(
					'scanGlobalComponents',
					GLOBAL_COMPONENTS_OPTION,
				);
				const { filePath, sourceCode } = context;
				appendScanned(data, await scanGlobalComponents(filePath, sourceCode, globalComponents, options));
			}
			// Here, and not left to the caller: the registrations, which say what a tag without an import refers to, are
			// known here alone. For what is chosen, the caller's own `disambiguatePretendersForFile` changes nothing
			return globalComponents
				? [...(await disambiguate(context.filePath, context.sourceCode, data, options, globalComponents))]
				: data;
		},
	};
}

/**
 * Resolves pretender definitions from files, imported modules, inline data,
 * dynamic component scanning, and (when `context` is given) the lint
 * target's own import graph.
 *
 * Resolution order:
 * 1. `config.files` — direct import of pretender data files
 * 2. `config.imports` — for each module, tries `<module>/package.json`
 *    (reads the `pretenders` field) first, then falls back to
 *    `<module>/pretenders.json`
 * 3. `config.data` — inline pretender definitions
 * 4. `config.scan` — dynamic component scanning via glob patterns
 *    (`files` accepts `string | string[]`)
 * 5. `config.auto` — on-demand scan of `context`'s own import graph, up to
 *    `config.auto.depth` hops when the object form gives one (requires
 *    `context`; a no-op without it, e.g. when the caller has no lint target yet)
 * 6. `config.globalComponents` — the components registered for the whole app that
 *    `context`, a Vue file, has in its template (requires `context` too)
 *
 * Equivalent to one `resolve()` of a fresh {@link createPretenderResolver};
 * a host that resolves the same config repeatedly for one target keeps the
 * resolver instead.
 *
 * @param config - The pretenders configuration section from the optimized config
 * @param context - The lint target's path/source, required only for `config.auto` and `config.globalComponents`
 * @param options - Where to report the files the result depends on
 * @returns An array of all resolved pretender definitions
 * @throws An `Error` that says how to install `@markuplint/pretenders` when `config.scan`,
 *   `config.auto` or `config.globalComponents` needs it and it is not installed (an optional peer of this
 *   package), with the error of the import as its `cause`. A module that an installed
 *   `@markuplint/pretenders` needs being missing is thrown as it is.
 */
export function resolvePretenders(
	config: PretendersConfig,
	context?: ResolvePretendersContext,
	options?: ResolvePretendersOptions,
): Promise<Pretender[]> {
	return createPretenderResolver(config).resolve(context, options);
}

/**
 * Steps 1–4 of {@link resolvePretenders}, and the registrations for step 6: what does not
 * depend on the lint target.
 */
async function resolveTargetIndependentPretenders(
	config: NonNullable<PretendersConfig>,
	record: PretenderDiskRecord | undefined,
): Promise<TargetIndependentResult> {
	const data: Pretender[] = [];
	const dependencies = new Set<string>();

	if (config.files) {
		for (const file of config.files) {
			const pretenderFile = await generalImport<PretenderFileData>(file);
			if (!pretenderFile?.data) {
				continue;
			}
			// The directory of the file is the base of the entries it carries. The config provider
			// leaves the name of a package that Markuplint itself reaches.
			const filePath = path.isAbsolute(file) ? file : (locateModule(file) ?? file);
			data.push(...rebasePretenderFilePaths(pretenderFile.data, path.dirname(filePath)));
		}
	}

	if (config.imports) {
		for (const module of config.imports) {
			const pretenderFile =
				// eslint-disable-next-line unicorn/no-await-expression-member
				(await generalImport<{ pretenders?: PretenderFileData }>(`${module}/package.json`))?.pretenders ??
				(await generalImport<PretenderFileData>(`${module}/pretenders.json`));
			if (!pretenderFile?.data) {
				continue;
			}
			// The `filePath` of these entries is left as the package has it: it is about the sources
			// that the package was made from, which need not be in it, so no import leads there.
			data.push(...pretenderFile.data);
		}
	}

	if (config.data) {
		// A configuration file's `data` is already absolute (resolved by the config provider
		// from the file's own directory). What is relative here comes from a configuration with
		// no file behind it (`MLEngine`'s `config` / `defaultConfig` option), which has no
		// directory of its own, so it is read from `process.cwd()` — as its `scan` globs are.
		const cwd = process.cwd();
		data.push(
			...config.data.map(pretender => rebaseHandWrittenPretenderFilePath(pretender, p => path.resolve(cwd, p))),
		);
	}

	let globalComponents: GlobalComponents | undefined;
	if (config.globalComponents && config.globalComponents.length > 0) {
		const readGlobalComponents = await importFromPretenders('readGlobalComponents', GLOBAL_COMPONENTS_OPTION);
		const files = await searchFiles(config.globalComponents, record);
		// The same base as that of the scanned pretenders (see `rebasePretenderFilePaths`)
		globalComponents = readGlobalComponents(files, { cwd: process.cwd(), dependencies });
	}

	if (config.scan) {
		const scan = await importFromPretenders('scan', 'The "pretenders.scan" option');
		for (const entry of config.scan) {
			const resolved = await searchFiles(entry.files, record);
			if (resolved.length > 0) {
				const scanned = await scan(resolved, {
					ignoreComponentNames: entry.ignoreComponentNames ? [...entry.ignoreComponentNames] : undefined,
					dependencies,
					globalComponents,
				});
				// `scan()` (with no `cwd` option) reports filePath relative to `process.cwd()`.
				data.push(...rebasePretenderFilePaths(scanned, process.cwd()));
			}
		}
	}

	return { pretenders: data, globalComponents, dependencies };
}

/**
 * Gives the absolute paths of the files that a path or a glob pattern of the configuration stands for, in the order of the
 * patterns.
 */
async function searchFiles(
	files: string | readonly string[],
	record: PretenderDiskRecord | undefined,
): Promise<string[]> {
	const patterns = typeof files === 'string' ? [files] : files;
	const options = { fs: searchInOrder(record) };
	const results = await Promise.all(patterns.map(p => glob(toGlob(p), options)));
	return results.flat().map(f => path.resolve(f));
}

/**
 * The methods by which `glob` looks for files, all of them whichever it uses.
 *
 * It gives the files in the order in which it reads their names. Of two components with one name, a tag that no import tells
 * about is the first one, and that is not to differ between the runtimes and the systems: Node.js sorts the names on some of
 * them, and Bun on none.
 *
 * @param record - Where to record what is looked at. A file that is made later in a directory that has been read may match
 *   the pattern, as may one at a path that a pattern names in full
 */
function searchInOrder(record: PretenderDiskRecord | undefined): NonNullable<GlobOptions['fs']> {
	const recordMissing = (filePath: string) => (error: unknown) => {
		record?.recordAbsence(filePath, 'file');
		throw error;
	};
	return {
		readdir(directory, options, callback) {
			record?.recordRead(directory);
			fs.readdir(directory, options, (error, entries) => callback(error, entries && inOrder(entries)));
		},
		readdirSync(directory, options) {
			record?.recordRead(directory);
			return inOrder(fs.readdirSync(directory, options));
		},
		promises: {
			async readdir(directory, options) {
				record?.recordRead(directory);
				return inOrder(await fs.promises.readdir(directory, options));
			},
			lstat: filePath => fs.promises.lstat(filePath).catch(recordMissing(filePath)),
		},
	};
}

function inOrder(entries: readonly fs.Dirent[]): fs.Dirent[] {
	return entries.toSorted((a, b) => (a.name < b.name ? -1 : 1));
}

/**
 * Step 5 of {@link resolvePretenders}, with step 6 in the same scan: appends what
 * `config.auto` finds in `context`'s import graph to `data`, the target-independent entries.
 */
async function appendAutoPretenders(
	data: Pretender[],
	context: ResolvePretendersContext,
	auto: true | PretenderAutoOptions,
	globalComponents: GlobalComponents | undefined,
	dependencies: Set<string> | undefined,
): Promise<void> {
	const autoScan = await importFromPretenders('autoScan', 'The "pretenders.auto" option');
	const scanned = await autoScan(context.filePath, context.sourceCode, {
		depth: auto === true ? undefined : auto.depth,
		dependencies,
		globalComponents,
	});
	appendScanned(data, scanned);
}

/**
 * Appends to `data` what has been scanned for the lint target alone.
 */
function appendScanned(data: Pretender[], scanned: readonly Pretender[]): void {
	// `autoScan()` reports filePath relative to `process.cwd()`, same as `scan()`.
	const rebased = rebasePretenderFilePaths(scanned, process.cwd());
	// `scan` and `auto` can both walk into the same file (e.g. a component
	// `scan`'s glob already covers that `auto`'s import-graph walk also
	// reaches); de-duping on (selector, filePath) keeps that file's entry
	// from appearing twice while still letting a same-selector entry from a
	// genuinely different file through for `disambiguatePretendersForFile`
	// to resolve. `selector` is a markuplint CSS-like selector and can
	// legitimately contain spaces (a descendant combinator), so the pair is
	// joined via `JSON.stringify` rather than a plain-string delimiter —
	// otherwise two distinct (selector, filePath) pairs could concatenate to
	// the same string and be mistaken for a duplicate.
	const dedupeKey = (p: Pretender) => JSON.stringify([p.selector, p.filePath]);
	const seen = new Set(data.filter(p => p.filePath).map(p => dedupeKey(p)));
	for (const pretender of rebased) {
		if (pretender.filePath) {
			const key = dedupeKey(pretender);
			if (seen.has(key)) {
				continue;
			}
			seen.add(key);
		}
		data.push(pretender);
	}
}

/**
 * Resolves, for the specific file about to be linted, which of the
 * file-backed `pretenders` it actually refers to — a selector shared by
 * several of them, and a name it imports from a package (a lone entry
 * included, as it may be a package's component that shares the name) or
 * declares itself — by
 * deferring to `@markuplint/pretenders`' `disambiguatePretenders`. Without a
 * file-backed entry there is nothing to resolve, which keeps that common case
 * free of the dynamic import; `disambiguatePretenders` itself skips the
 * file/AST work for a source that names none of them.
 *
 * @param filePath - Absolute path of the file being linted
 * @param sourceCode - Full source text of the file being linted
 * @param pretenders - The flat pretender list {@link resolvePretenders} produced
 * @param options - Where to report the files the result depends on
 * @returns The disambiguated pretender list, or `pretenders` itself (same
 *   reference) when there was nothing to resolve
 * @throws An `Error` that says how to install `@markuplint/pretenders` when an entry has a
 *   `filePath` and it is not installed, with the error of the import as its `cause`
 */
export function disambiguatePretendersForFile(
	filePath: string,
	sourceCode: string,
	pretenders: readonly Pretender[],
	options?: ResolvePretendersOptions,
): Promise<readonly Pretender[]> {
	return disambiguate(filePath, sourceCode, pretenders, options);
}

async function disambiguate(
	filePath: string,
	sourceCode: string,
	pretenders: readonly Pretender[],
	options: ResolvePretendersOptions | undefined,
	globalComponents?: GlobalComponents,
): Promise<readonly Pretender[]> {
	if (!pretenders.some(pretender => pretender.filePath)) {
		return pretenders;
	}

	const disambiguatePretenders = await importFromPretenders(
		'disambiguatePretenders',
		'A pretender that has a `filePath`',
	);
	// The same base the scanned pretenders' paths were made absolute from (see `rebasePretenderFilePaths`).
	return disambiguatePretenders(pretenders, {
		filePath,
		sourceCode,
		dependencies: options?.dependencies,
		cwd: process.cwd(),
		globalComponents,
	});
}

/**
 * Whether two or more `filePath`-backed entries share a selector, whatever the
 * selector name shape.
 *
 * @deprecated Nothing in markuplint calls it any more, and it has no replacement:
 *   {@link disambiguatePretendersForFile} decides by itself whether there is anything
 *   to resolve. To be removed in the next major version.
 * @param pretenders - The flat pretender list to check
 * @returns `true` if some `selector` is shared by two or more `filePath`-backed entries
 */
export function hasResolvableCollision(pretenders: readonly Pretender[]): boolean {
	const seen = new Set<string>();
	for (const pretender of pretenders) {
		if (!pretender.filePath) {
			continue;
		}
		if (seen.has(pretender.selector)) {
			return true;
		}
		seen.add(pretender.selector);
	}
	return false;
}

/**
 * Clears `@markuplint/pretenders`' module-level import/export resolution
 * caches. Call this whenever a lint host re-resolves config without cache
 * (e.g. watch mode after a file change) — otherwise a renamed export or a
 * newly valid alias (tsconfig `paths`, Vite `resolve.alias`) keeps resolving
 * as it did before the change for the rest of the process's lifetime. A no-op (not an error) when
 * `@markuplint/pretenders` isn't installed, since nothing has populated its
 * caches in that case either, and when it is installed but fails to load, which
 * is logged under the `ml-fr` debug namespace: what needs it fails on its own, with the reason.
 *
 * @returns Once the caches have been cleared, the record that tells whether those made from here on
 *   hold. `undefined` when there is none: `@markuplint/pretenders` cannot be loaded, or is of a version
 *   before the record, which the range of the peer dependency allows
 */
export async function invalidatePretenderResolutionCaches(): Promise<PretenderDiskRecord | undefined> {
	const pretenders = await loadForCaches();
	return pretenders?.clearPretenderCaches();
}

/**
 * Gives the caches of `@markuplint/pretenders` to one more host: as they are when the disk is still as it was when they were
 * made, and cleared as {@link invalidatePretenderResolutionCaches} does when not.
 *
 * @returns The record of the caches. `undefined` for the same reasons as there
 */
export async function sharePretenderResolutionCaches(): Promise<PretenderDiskRecord | undefined> {
	const pretenders = await loadForCaches();
	const record = pretenders?.getPretenderDiskRecord?.();
	return record?.isCurrent() ? record : pretenders?.clearPretenderCaches();
}

/**
 * Takes in that a file has been written, for the caches of `@markuplint/pretenders`.
 *
 * @param filePath - The absolute path of the file
 * @returns Whether a pretender that has been resolved can be another one now
 */
export async function notePretenderFileWritten(filePath: string): Promise<boolean> {
	const pretenders = await loadForCaches();
	if (!pretenders?.notePretenderFileWritten) {
		pretenders?.clearPretenderCaches();
		return true;
	}
	return pretenders.notePretenderFileWritten(filePath);
}

/**
 * The functions for the caches. Those that came later are not in each version that the range of the peer dependency
 * allows.
 */
type CacheFunctions = Pick<typeof Pretenders, 'clearPretenderCaches'> &
	Partial<Pick<typeof Pretenders, 'getPretenderDiskRecord' | 'notePretenderFileWritten'>>;

async function loadForCaches(): Promise<CacheFunctions | undefined> {
	try {
		const { clearPretenderCaches, getPretenderDiskRecord, notePretenderFileWritten } =
			await import('@markuplint/pretenders');
		return { clearPretenderCaches, getPretenderDiskRecord, notePretenderFileWritten };
	} catch (error: unknown) {
		// Clearing is best-effort, and what needs the package fails on its own with the reason when it is
		// loaded, so a package that fails to load is logged and left to that. Tier-1-shaped errors are not
		// told apart here either: a module the package needs runs as it loads, as in `generalImport`.
		if (missingPackageOf(error) !== PRETENDERS_PACKAGE) {
			log('Failed to load %s to clear its caches: %O', PRETENDERS_PACKAGE, error);
		}
		return undefined;
	}
}
