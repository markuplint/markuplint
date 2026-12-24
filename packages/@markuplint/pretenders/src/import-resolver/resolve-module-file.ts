/**
 * @module resolve-module-file
 *
 * Resolves an import specifier used inside a component file to an absolute
 * file path, using the TypeScript compiler's own module resolution so that
 * relative specifiers, extension inference, `baseUrl`/`paths` aliases, and
 * `node_modules` all behave exactly as they do for the TypeScript compiler
 * itself. Project config discovery and parsing is cached per config file
 * path, and module resolution results are cached per compiler options set.
 *
 * TypeScript has no knowledge of `.vue`/`.svelte`/`.astro` files, so when
 * `ts.resolveModuleName` fails, relative specifiers and `paths`/`baseUrl`
 * targets fall back to a plain filesystem-based extension search — otherwise
 * an aliased template import would never resolve even though the project's
 * `paths` name it. A solution-style config that only `references` other
 * projects is not the options that apply to the importer: the referenced
 * project whose file set contains the importer is used instead (most specific
 * wins; equal scores keep the first). `jsconfig.json` is considered in the
 * same directory walk as `tsconfig.json`, preferring `tsconfig.json` when
 * both sit in one directory.
 *
 * Known limitation: path mappings are trusted like `tsc` — a mapping that
 * resolves outside the project is followed. Bundler-only aliases (e.g. Vite
 * `resolve.alias` without `paths`) are not read.
 */

import path from 'node:path';

import ts from 'typescript';

import { TIME_STAMP_PRECISION, recordAbsence, recordLookups, recordRead } from '../disk-record.js';
import { statOf } from '../stat-of.js';

const TEMPLATE_EXTENSIONS = ['.vue', '.svelte', '.astro'];
const FALLBACK_EXTENSIONS = ['', '.tsx', '.ts', '.jsx', '.js', '.mjs', '.cjs', ...TEMPLATE_EXTENSIONS];
const FALLBACK_INDEX_NAMES = ['index.tsx', 'index.ts', 'index.jsx', 'index.js', 'index.mjs', 'index.cjs'];

/**
 * So `parseJsonConfigFileContent`'s `fileNames` lists `.vue`/`.svelte`/`.astro`
 * under `include` — without these, only TS/JS extensions are expanded and a
 * template importer can never be attributed to a referenced project.
 */
const TEMPLATE_EXTRA_FILE_EXTENSIONS: readonly ts.FileExtensionInfo[] = [
	{ extension: '.vue', isMixedContent: true, scriptKind: ts.ScriptKind.Deferred },
	{ extension: '.svelte', isMixedContent: true, scriptKind: ts.ScriptKind.Deferred },
	{ extension: '.astro', isMixedContent: true, scriptKind: ts.ScriptKind.Deferred },
];

const DEFAULT_COMPILER_OPTIONS: ts.CompilerOptions = {
	allowJs: true,
	jsx: ts.JsxEmit.ReactJSX,
	moduleResolution: ts.ModuleResolutionKind.Bundler,
	module: ts.ModuleKind.ESNext,
};

/** What the caches below are made from, which it records. */
const host: ts.ModuleResolutionHost & ts.ParseConfigHost = {
	...ts.sys,
	...recordLookups(ts.sys),
	readDirectory: (...args) => ts.sys.readDirectory(...args),
};

/**
 * What of a file system the parsing of a config needs when nobody asks for the files of the project: all but the walk
 * through the directories of `include`, which takes a second in a large project.
 */
const HOST_WITHOUT_LISTING: ts.ParseConfigHost = { ...host, readDirectory: () => [] };

type ParsedConfig = {
	/** Without the files of the project: see {@link listProjectFiles}. */
	readonly parsed: Pick<ts.ParsedCommandLine, 'options' | 'projectReferences'> | null;
	/**
	 * The config file and everything it `extends`, kept with the parsed result
	 * so a cache hit can still report them (see {@link resolveModuleFile}).
	 */
	readonly files: readonly string[];
};

type ProjectFiles = {
	/** When the files were listed. One that is made or moved there later is not among them */
	readonly listedAt: number;
	/** The {@link pathKey} of each file */
	readonly members: ReadonlySet<string>;
};

const parsedConfigCache = new Map<string, ParsedConfig>();
const projectFilesCache = new Map<string, ProjectFiles>();
const moduleResolutionCacheByConfig = new Map<string, ts.ModuleResolutionCache>();

/**
 * Clears the module-level tsconfig/module-resolution caches. None of them
 * expires on its own, so a long-running host (a watch-mode lint run, an
 * editor extension) that keeps calling `resolveModuleFile()` across file
 * edits must call this whenever it re-resolves without cache (e.g. after a
 * file change) — otherwise an edited `tsconfig.json` (a new `paths` alias)
 * or a newly created file that makes a previously-unresolvable specifier
 * resolvable keeps using the stale parsed config / resolution result for
 * the rest of the process's lifetime. An edit to a `tsconfig.json` is one a
 * host can learn of from the `dependencies` of `resolveModuleFile()`; the
 * creation of a file is not (it is not there to be reported yet), so a host
 * that watches only the reported files sees it with its next full
 * re-resolution.
 */
export function clearModuleResolutionCaches() {
	parsedConfigCache.clear();
	projectFilesCache.clear();
	moduleResolutionCacheByConfig.clear();
}

/**
 * Converts backslashes to `/`, regardless of the current OS.
 * TypeScript's own `sourceFile.fileName` is always slash-delimited, so all
 * paths compared against it (or emitted for cross-platform-stable output)
 * must go through this first. Using `path.sep` here would be a no-op on
 * POSIX systems even when the input path was produced on Windows.
 *
 * @param filePath - The path to normalize
 * @returns `filePath` with all backslashes replaced by forward slashes
 */
export function normalizePath(filePath: string): string {
	return filePath.split('\\').join('/');
}

/**
 * Path equality for config membership: case-folds when the host FS does.
 *
 * @param filePath - A filesystem path
 * @returns Normalized path suitable for equality checks
 */
function pathKey(filePath: string): string {
	const normalized = normalizePath(path.resolve(filePath));
	return ts.sys.useCaseSensitiveFileNames ? normalized : normalized.toLowerCase();
}

/**
 * Adds `filePath` to `dependencies` (see `PretenderScanOptions#dependencies`),
 * unless it is under `node_modules`. A no-op without a sink.
 *
 * @param dependencies - The sink, if the caller wants one
 * @param filePath - The path of a file the result depends on
 */
export function recordDependency(dependencies: Set<string> | undefined, filePath: string): void {
	if (!dependencies) {
		return;
	}
	const normalized = normalizePath(filePath);
	if (!normalized.includes('/node_modules/')) {
		dependencies.add(normalized);
	}
}

function getParsedConfig(configPath: string): ParsedConfig {
	const cached = parsedConfigCache.get(configPath);
	if (cached !== undefined) {
		return cached;
	}

	// `parseJsonConfigFileContent` is given no source file, so it does not
	// report `extendedSourceFiles`; the extended-config cache lists every file of
	// the `extends` chain, nested ones included. Its keys are lower-cased on a
	// case-insensitive file system, hence the files are read from the values.
	const extendedConfigCache = new Map<string, ts.ExtendedConfigCacheEntry>();
	const entry: ParsedConfig = {
		parsed: parseConfig(configPath, HOST_WITHOUT_LISTING, extendedConfigCache),
		files: [configPath, ...[...extendedConfigCache.values()].map(extended => extended.extendedResult.fileName)],
	};
	parsedConfigCache.set(configPath, entry);
	return entry;
}

/**
 * Lists the files that the `files`, `include` and `exclude` of a config stand for. Only a config that is referenced
 * needs them, to tell whether it governs an importer; the nearest config governs without a look at them.
 */
function listProjectFiles(configPath: string): ProjectFiles {
	const listedAt = Date.now();
	const members = new Set(parseConfig(configPath, host)?.fileNames.map(fileName => pathKey(fileName)));
	const files = { listedAt, members };
	projectFilesCache.set(configPath, files);
	return files;
}

/**
 * Whether a file is one of a project (template extensions included via {@link TEMPLATE_EXTRA_FILE_EXTENSIONS}). The
 * project is listed again for a file that may have come to its path after it was listed.
 */
function isInProject(configPath: string, filePath: string): boolean {
	const key = pathKey(filePath);
	const files = projectFilesCache.get(configPath) ?? listProjectFiles(configPath);
	return (
		files.members.has(key) ||
		(mayBePlacedSince(filePath, configPath, files.listedAt) && listProjectFiles(configPath).members.has(key))
	);
}

function parseConfig(
	configPath: string,
	parseHost: ts.ParseConfigHost,
	extendedConfigCache?: Map<string, ts.ExtendedConfigCacheEntry>,
): ts.ParsedCommandLine | null {
	const configFile = ts.readConfigFile(configPath, filePath => parseHost.readFile(filePath));
	if (configFile.error) {
		return null;
	}
	return ts.parseJsonConfigFileContent(
		configFile.config as unknown,
		parseHost,
		path.dirname(configPath),
		undefined,
		configPath,
		undefined,
		TEMPLATE_EXTRA_FILE_EXTENSIONS,
		extendedConfigCache,
	);
}

function getModuleResolutionCache(configPath: string, compilerOptions: ts.CompilerOptions): ts.ModuleResolutionCache {
	let cache = moduleResolutionCacheByConfig.get(configPath);
	if (!cache) {
		cache = ts.createModuleResolutionCache(process.cwd(), s => s, compilerOptions);
		moduleResolutionCacheByConfig.set(configPath, cache);
	}
	return cache;
}

/**
 * Walks from `importerDir` toward the root: in each directory prefers
 * `tsconfig.json`, else `jsconfig.json`, so a nearer jsconfig is not skipped
 * for a distant tsconfig.
 */
function findProjectConfigFile(importerDir: string): string | undefined {
	let dir = path.resolve(importerDir);
	for (;;) {
		const tsconfig = path.join(dir, 'tsconfig.json');
		if (host.fileExists(tsconfig)) {
			return tsconfig;
		}
		const jsconfig = path.join(dir, 'jsconfig.json');
		if (host.fileExists(jsconfig)) {
			return jsconfig;
		}
		const parent = path.dirname(dir);
		if (parent === dir) {
			return undefined;
		}
		dir = parent;
	}
}

type LoadedCompilerOptions = {
	readonly configPath: string | undefined;
	readonly compilerOptions: ts.CompilerOptions;
	/**
	 * True when the loaded options come from a solution-style parent because no
	 * referenced project included the importer — aliases on those references are
	 * then still unknown unless each reference is checked separately (see
	 * {@link isPackageSpecifier}).
	 */
	readonly unresolvedProjectReferences: boolean;
	readonly projectReferences: readonly ts.ProjectReference[] | undefined;
};

/**
 * Finds the config that governs `importerAbsPath` and reports it, with what it
 * `extends` and any referenced configs consulted, to `dependencies` (a cache
 * hit too).
 */
function loadCompilerOptions(importerAbsPath: string, dependencies: Set<string> | undefined): LoadedCompilerOptions {
	const importerDir = path.dirname(importerAbsPath);
	const configPath = findProjectConfigFile(importerDir);
	if (!configPath) {
		return {
			configPath: undefined,
			compilerOptions: DEFAULT_COMPILER_OPTIONS,
			unresolvedProjectReferences: false,
			projectReferences: undefined,
		};
	}

	const config = getParsedConfig(configPath);
	for (const file of config.files) {
		recordDependency(dependencies, file);
	}

	const references = config.parsed?.projectReferences;
	if (references && references.length > 0) {
		let best: { readonly configPath: string; readonly options: ts.CompilerOptions; readonly score: number } | null =
			null;
		for (const reference of references) {
			const absoluteRef = ts.resolveProjectReferencePath(reference);
			const refEntry = getParsedConfig(absoluteRef);
			for (const file of refEntry.files) {
				recordDependency(dependencies, file);
			}
			if (!refEntry.parsed || !isInProject(absoluteRef, importerAbsPath)) {
				continue;
			}
			const score = specificityScore(absoluteRef, importerAbsPath);
			if (!best || score > best.score) {
				best = { configPath: absoluteRef, options: refEntry.parsed.options, score };
			}
		}
		if (best) {
			return {
				configPath: best.configPath,
				compilerOptions: best.options,
				unresolvedProjectReferences: false,
				projectReferences: references,
			};
		}
		return {
			configPath,
			compilerOptions: config.parsed?.options ?? DEFAULT_COMPILER_OPTIONS,
			unresolvedProjectReferences: true,
			projectReferences: references,
		};
	}

	return {
		configPath,
		compilerOptions: config.parsed?.options ?? DEFAULT_COMPILER_OPTIONS,
		unresolvedProjectReferences: false,
		projectReferences: undefined,
	};
}

/**
 * Whether a file may have come to its path after a time. One that was changed after it is not told from one that was
 * made. When a directory is moved, what is in it keeps its time stamps, but the directory that it is moved to has a new
 * one, so the directories of the file are asked too, up to the one that has the config.
 */
function mayBePlacedSince(filePath: string, configPath: string, time: number): boolean {
	const config = pathKey(configPath);
	for (let target = filePath; ; target = path.dirname(target)) {
		const stats = statOf(target);
		if (stats && stats.ctimeMs >= time - TIME_STAMP_PRECISION) {
			return true;
		}
		const key = pathKey(target);
		if (config.startsWith(key.endsWith('/') ? key : `${key}/`)) {
			return false;
		}
	}
}

/**
 * Longer config-directory prefix shared with the importer wins among projects
 * that both include it; when scores tie, the first referenced project wins.
 */
function specificityScore(configPath: string, importerAbsPath: string): number {
	const configDir = pathKey(path.dirname(configPath));
	const importer = pathKey(importerAbsPath);
	if (importer === configDir || importer.startsWith(`${configDir}/`)) {
		return configDir.length;
	}
	return 0;
}

/**
 * Resolves a static import specifier found in `importerAbsPath` to an
 * absolute file path.
 *
 * @param importerAbsPath - Absolute path of the file containing the import
 * @param specifier - The module specifier text (e.g. `./Button`, `@/components/Button`)
 * @param dependencies - A sink for the governing project config (tsconfig or
 *                       jsconfig), what it `extends`, and referenced configs
 *                       consulted for solution-style projects — recorded on a
 *                       cache hit too (see `PretenderScanOptions#dependencies`)
 * @returns The normalized (`/`-delimited) absolute path of the resolved file,
 *          or `null` when resolution fails (e.g. a bare npm specifier with no
 *          matching package, or a relative specifier with no matching file).
 */
export function resolveModuleFile(
	importerAbsPath: string,
	specifier: string,
	dependencies?: Set<string>,
): string | null {
	const importerDir = path.dirname(importerAbsPath);
	const { configPath, compilerOptions } = loadCompilerOptions(importerAbsPath, dependencies);
	const cache = getModuleResolutionCache(configPath ?? '__default__', compilerOptions);

	const result = ts.resolveModuleName(specifier, importerAbsPath, compilerOptions, host, cache);
	if (result.resolvedModule) {
		return normalizePath(result.resolvedModule.resolvedFileName);
	}

	if (specifier.startsWith('.')) {
		return resolveFilesystemFallback(path.resolve(importerDir, specifier));
	}

	return resolveAliasFilesystemFallback(specifier, compilerOptions, configPath);
}

/**
 * When `ts.resolveModuleName` fails, map `paths` / `baseUrl` and run the
 * template-aware filesystem search. Matching patterns are ordered like `tsc`:
 * exact keys first, then longer prefix before `*`. Each matching pattern's
 * mappings are tried in order until a file exists — needed because TypeScript
 * stopped at an unknown template extension.
 *
 * @see https://www.typescriptlang.org/tsconfig/#paths
 */
function resolveAliasFilesystemFallback(
	specifier: string,
	compilerOptions: ts.CompilerOptions,
	configPath: string | undefined,
): string | null {
	const paths = compilerOptions.paths;
	const baseUrl = compilerOptions.baseUrl ?? (configPath === undefined ? undefined : path.dirname(configPath));

	if (paths && baseUrl !== undefined) {
		const matched = Object.keys(paths)
			.filter(pattern => matchesPathsPattern(pattern, specifier))
			.toSorted((a, b) => pathPatternRank(b) - pathPatternRank(a));
		for (const pattern of matched) {
			const mappings = paths[pattern];
			if (!mappings) {
				continue;
			}
			const star = pattern.indexOf('*');
			const captured =
				star === -1
					? ''
					: specifier.slice(pattern.slice(0, star).length, specifier.length - pattern.slice(star + 1).length);
			for (const mapping of mappings) {
				const substituted = star === -1 ? mapping : mapping.replaceAll('*', captured);
				const found = resolveFilesystemFallback(path.resolve(baseUrl, substituted));
				if (found) {
					return found;
				}
			}
		}
	}

	if (compilerOptions.baseUrl !== undefined) {
		return resolveFilesystemFallback(path.resolve(compilerOptions.baseUrl, specifier));
	}

	return null;
}

/** Exact patterns outrank wildcard ones; among wildcards, longer prefix before `*` wins. */
function pathPatternRank(pattern: string): number {
	const star = pattern.indexOf('*');
	if (star === -1) {
		return 1_000_000 + pattern.length;
	}
	return star;
}

const RE_PACKAGE_SPECIFIER = /^(?:@[a-z0-9][a-z0-9._~-]*\/)?[a-z0-9][a-z0-9._~-]*(?:\/.*)?$/;

/**
 * Whether `specifier`, which {@link resolveModuleFile} could not resolve, can only be a package
 * that is not installed. A specifier is taken for one when nothing could stand for it but a
 * package: it has the form of a package name (so not `@/x`, `~/x`, `#x` or `node:x`), no `paths`
 * pattern of the governing project matches it, and that project has no `baseUrl` (which makes
 * any bare specifier a path below it). When no referenced project included the importer, each
 * referenced project's `paths` / `baseUrl` is still checked — only then is a clear package name
 * taken for a package. The name must be lower case, as npm requires of a new package: a
 * capitalized bare specifier is more likely a bundler alias than a legacy package.
 *
 * A bare alias that only a bundler knows (Vite's `resolve.alias`) is not told from a package: it
 * is taken for one, as `tsc` reports such an import as unresolved too.
 *
 * @param importerAbsPath - Absolute path of the file containing the import
 * @param specifier - The module specifier text
 * @param dependencies - A sink for the config files the decision was made with (see {@link resolveModuleFile})
 * @returns `true` when the specifier can only be a package
 */
export function isPackageSpecifier(importerAbsPath: string, specifier: string, dependencies?: Set<string>): boolean {
	if (
		!RE_PACKAGE_SPECIFIER.test(specifier) ||
		specifier.split('/').some(segment => segment === '.' || segment === '..')
	) {
		return false;
	}
	const { compilerOptions, unresolvedProjectReferences, projectReferences } = loadCompilerOptions(
		importerAbsPath,
		dependencies,
	);
	if (compilerOptionsCouldAlias(compilerOptions, specifier)) {
		return false;
	}
	if (unresolvedProjectReferences && projectReferences) {
		for (const reference of projectReferences) {
			const refPath = ts.resolveProjectReferencePath(reference);
			const refEntry = getParsedConfig(refPath);
			for (const file of refEntry.files) {
				recordDependency(dependencies, file);
			}
			if (refEntry.parsed && compilerOptionsCouldAlias(refEntry.parsed.options, specifier)) {
				return false;
			}
		}
	}
	return true;
}

function compilerOptionsCouldAlias(compilerOptions: ts.CompilerOptions, specifier: string): boolean {
	if (compilerOptions.baseUrl !== undefined) {
		return true;
	}
	return Object.keys(compilerOptions.paths ?? {}).some(pattern => matchesPathsPattern(pattern, specifier));
}

/**
 * A `paths` key is an exact specifier, or has one `*` that stands for any text
 * (https://www.typescriptlang.org/tsconfig/#paths).
 */
function matchesPathsPattern(pattern: string, specifier: string): boolean {
	const star = pattern.indexOf('*');
	if (star === -1) {
		return pattern === specifier;
	}
	const prefix = pattern.slice(0, star);
	const suffix = pattern.slice(star + 1);
	return (
		specifier.length >= prefix.length + suffix.length && specifier.startsWith(prefix) && specifier.endsWith(suffix)
	);
}

/**
 * Extension and `index` search used when TypeScript resolution cannot see
 * template files. Leading `''` keeps an already-suffixed path intact.
 */
function resolveFilesystemFallback(absoluteBase: string): string | null {
	for (const ext of FALLBACK_EXTENSIONS) {
		const candidate = absoluteBase + ext;
		if (isFile(candidate)) {
			return normalizePath(candidate);
		}
	}

	for (const indexName of FALLBACK_INDEX_NAMES) {
		const candidate = path.join(absoluteBase, indexName);
		if (isFile(candidate)) {
			return normalizePath(candidate);
		}
	}

	for (const ext of TEMPLATE_EXTENSIONS) {
		const candidate = path.join(absoluteBase, `index${ext}`);
		if (isFile(candidate)) {
			return normalizePath(candidate);
		}
	}

	return null;
}

function isFile(candidate: string): boolean {
	const isThere = statOf(candidate)?.isFile() ?? false;
	if (isThere) {
		recordRead(candidate);
	} else {
		recordAbsence(candidate, 'file');
	}
	return isThere;
}
