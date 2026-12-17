/**
 * @module resolve-module-file
 *
 * Resolves an import specifier used inside a component file to an absolute
 * file path, using the TypeScript compiler's module resolution so that
 * relative specifiers, extension inference, `paths` aliases, and
 * `node_modules` resolve as they do for the compiler. Project config discovery
 * and parsing is cached per config file path, and a module resolver of the
 * compiler (which holds its own resolution cache) is kept per config file path.
 *
 * What the compiler API does not give is read here instead, from the JSON of the
 * config files (`readConfigChain`): the files a config `extends`, to report them as
 * dependencies; the directory `compilerOptions.baseUrl` names and the one `paths` is
 * relative to; and the `files`, `include` and `exclude` that apply, to tell whether a
 * template file belongs to a referenced project (`./config-file-specs.js`). The compiler
 * no longer resolves through `baseUrl`, so {@link resolveModuleFile} does what the
 * compiler did with it: a bare specifier is looked for below that directory, ahead of
 * `node_modules` and after `paths`. It also turns off {@link isPackageSpecifier}. A package named in
 * `extends` is found by module resolution, else by the `tsconfig.json` of the package
 * in `node_modules`; the `tsconfig` field of its `package.json` is not read. These
 * go when the API reports the files and the options itself.
 *
 * TypeScript has no knowledge of `.vue`/`.svelte`/`.astro` files, so when
 * the compiler's resolution fails, relative specifiers and `paths`/`baseUrl`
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

import type { ConfigFileSpecs } from './config-file-specs.js';
import type { CompilerOptions, ProjectReference } from 'typescript/sync';

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { isFatalError } from '@markuplint/shared';
import { JsxEmit, ModuleKind, ModuleResolutionKind } from 'typescript/sync';

import { callTsApi, onTsApiClose, peekTsApi } from '../ts-api.js';

import { matchesConfigFileSpecs } from './config-file-specs.js';

const TEMPLATE_EXTENSIONS = ['.vue', '.svelte', '.astro'];
const FALLBACK_EXTENSIONS = ['', '.tsx', '.ts', '.jsx', '.js', '.mjs', '.cjs', ...TEMPLATE_EXTENSIONS];
const FALLBACK_INDEX_NAMES = ['index.tsx', 'index.ts', 'index.jsx', 'index.js', 'index.mjs', 'index.cjs'];

const DEFAULT_COMPILER_OPTIONS: CompilerOptions = {
	allowJs: true,
	jsx: JsxEmit.ReactJSX,
	moduleResolution: ModuleResolutionKind.Bundler,
	module: ModuleKind.ESNext,
};

type TsApi = NonNullable<ReturnType<typeof peekTsApi>>;
type ParsedConfigResult = ReturnType<TsApi['parseJsonConfigFileContent']>;
type ModuleResolver = ReturnType<TsApi['createModuleResolver']>;

type ParsedConfig = {
	readonly parsed: ParsedConfigResult | null;
	/**
	 * The config file and everything it `extends`, kept with the parsed result
	 * so a cache hit can still report them (see {@link resolveModuleFile}).
	 */
	readonly files: readonly string[];
	/** The directory `compilerOptions.baseUrl` names, for the config or what it `extends` (see `readConfigChain`). */
	readonly baseUrlDir: string | undefined;
	/** The directory `compilerOptions.paths` is relative to when there is no `baseUrl`: that of the config that sets it. */
	readonly pathsBaseDir: string | undefined;
	/** The `files`, `include` and `exclude` that apply, for a file the compiler does not list (see {@link projectContainsImporter}). */
	readonly specs: ConfigFileSpecs;
};

const parsedConfigCache = new Map<string, ParsedConfig>();
const moduleResolverByConfig = new Map<string, ModuleResolver>();

// The resolvers belong to the process that made them: when it is stopped they are gone with it.
onTsApiClose(() => {
	moduleResolverByConfig.clear();
});

/**
 * Clears the module-level tsconfig/module-resolution caches. Neither cache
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
	const resolvers = [...moduleResolverByConfig.values()];
	// Emptied before anything can fail: releasing a resolver asks the compiler process, which may have died.
	moduleResolverByConfig.clear();
	// ...and none is started for it.
	if (peekTsApi()) {
		for (const resolver of resolvers) {
			callTsApi(() => {
				resolver.dispose();
			});
		}
	}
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

let caseSensitiveFileNames: boolean | undefined;

/**
 * Whether the file system tells names apart by case, found as the compiler's `sys` did: the path
 * of this module with its case swapped is not there when it does.
 */
function useCaseSensitiveFileNames(): boolean {
	if (caseSensitiveFileNames === undefined) {
		const self = fileURLToPath(import.meta.url);
		const swapped = [...self]
			.map(char => (char === char.toUpperCase() ? char.toLowerCase() : char.toUpperCase()))
			.join('');
		caseSensitiveFileNames = swapped === self || !isFile(swapped);
	}
	return caseSensitiveFileNames;
}

/**
 * Path equality for config membership: case-folds when the host FS does.
 *
 * @param filePath - A filesystem path
 * @returns Normalized path suitable for equality checks
 */
function pathKey(filePath: string): string {
	const normalized = normalizePath(path.resolve(filePath));
	return useCaseSensitiveFileNames() ? normalized : normalized.toLowerCase();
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

/**
 * Walks from `importerDir` toward the root: in each directory prefers
 * `tsconfig.json`, else `jsconfig.json`, so a nearer jsconfig is not skipped
 * for a distant tsconfig.
 */
function findProjectConfigFile(importerDir: string): string | undefined {
	for (let dir = path.resolve(importerDir); ; dir = path.dirname(dir)) {
		const found = ['tsconfig.json', 'jsconfig.json']
			.map(name => path.join(dir, name))
			.find(candidate => isFile(candidate));
		if (found !== undefined) {
			return found;
		}
		if (path.dirname(dir) === dir) {
			return undefined;
		}
	}
}

/** A setting of the chain: the value of the config that wins, and the directory of that config. */
type Setting<T> = { readonly value: T; readonly dir: string };

type ConfigChain = {
	/** The config and everything it `extends`, nested ones included. */
	readonly files: readonly string[];
	/**
	 * The directory `compilerOptions.baseUrl` names, relative to the config that sets it: `undefined`
	 * when none of the configs says anything about it, and `null` when one unsets it with `null`, as it
	 * does for the compiler. A later `extends` overrides an earlier one, and the config overrides what
	 * it extends.
	 */
	readonly baseUrl: string | null | undefined;
	/** The directory of the config that sets `compilerOptions.paths`, with the same precedence. */
	readonly pathsBaseDir: string | undefined;
	/** `files`, `include` and `exclude`, each with the directory of the config that sets it, with the same precedence. */
	readonly fileSpecs: {
		readonly files?: Setting<unknown>;
		readonly include?: Setting<unknown>;
		readonly exclude?: Setting<unknown>;
	};
};

/**
 * Reads the config and what it `extends`, each file once. The compiler API reports none of
 * the files, `baseUrl` or the specs as they were written, so these come from the JSON of each file.
 * A relative or absolute `extends` is resolved as the compiler does (a missing `.json` is appended).
 * A package one is resolved by module resolution, with the resolver that `getResolver` makes once for
 * the whole chain, and otherwise by the `tsconfig.json` of the package in the `node_modules` of the
 * config's ancestors. A file that cannot be read or parsed is still listed, and contributes nothing else.
 */
function readConfigChain(
	api: TsApi,
	getResolver: () => ModuleResolver,
	configPath: string,
	seen = new Set<string>([configPath]),
	config: unknown = api.readConfigFile(configPath).config,
): ConfigChain {
	const raw = config as
		| ({ extends?: unknown; compilerOptions?: Record<string, unknown> } & Record<string, unknown>)
		| null;
	const dir = path.dirname(configPath);
	const files = [configPath];
	let baseUrl: string | null | undefined;
	let pathsBaseDir: string | undefined;
	let fileSpecs: ConfigChain['fileSpecs'] = {};
	const specifiers = (Array.isArray(raw?.extends) ? (raw.extends as unknown[]) : [raw?.extends]).filter(
		(specifier): specifier is string => typeof specifier === 'string',
	);
	for (const specifier of specifiers) {
		const resolved = resolveExtendedConfig(getResolver, dir, specifier);
		if (resolved !== undefined && !seen.has(resolved)) {
			seen.add(resolved);
			const chain = readConfigChain(api, getResolver, resolved, seen);
			files.push(...chain.files);
			baseUrl = chain.baseUrl === undefined ? baseUrl : chain.baseUrl;
			pathsBaseDir = chain.pathsBaseDir ?? pathsBaseDir;
			fileSpecs = { ...fileSpecs, ...chain.fileSpecs };
		}
	}
	if (raw?.compilerOptions && 'baseUrl' in raw.compilerOptions) {
		const value = raw.compilerOptions.baseUrl;
		baseUrl = typeof value === 'string' ? path.resolve(dir, value) : null;
	}
	if (raw?.compilerOptions && 'paths' in raw.compilerOptions) {
		pathsBaseDir = dir;
	}
	for (const key of ['files', 'include', 'exclude'] as const) {
		if (raw && key in raw) {
			fileSpecs = { ...fileSpecs, [key]: { value: raw[key], dir } };
		}
	}
	return { files, baseUrl, pathsBaseDir, fileSpecs };
}

function resolveExtendedConfig(getResolver: () => ModuleResolver, dir: string, specifier: string): string | undefined {
	if (specifier.startsWith('./') || specifier.startsWith('../') || path.isAbsolute(specifier)) {
		const base = path.resolve(dir, specifier);
		return [base, `${base}.json`].find(candidate => isFile(candidate) && candidate.endsWith('.json'));
	}
	const resolved = getResolver().resolveModuleName(specifier, dir).resolvedModule?.resolvedFileName;
	return resolved?.endsWith('.json') ? resolved : lookUpPackageConfig(dir, specifier);
}

function lookUpPackageConfig(dir: string, specifier: string): string | undefined {
	for (let current = path.resolve(dir); ; current = path.dirname(current)) {
		const base = path.join(current, 'node_modules', specifier);
		const found = [`${base}.json`, base, path.join(base, 'tsconfig.json')].find(
			candidate => isFile(candidate) && candidate.endsWith('.json'),
		);
		if (found !== undefined) {
			return found;
		}
		if (path.dirname(current) === current) {
			return undefined;
		}
	}
}

/**
 * The specs of the chain as absolute patterns. A spec is relative to the config that sets it, and
 * `${configDir}` stands for the directory of the config being parsed
 * (https://www.typescriptlang.org/tsconfig/#configDir). With neither `files` nor `include`, every
 * file below the config is included; without `exclude`, `outDir` and `declarationDir` are excluded.
 */
function toConfigFileSpecs(
	configPath: string,
	fileSpecs: ConfigChain['fileSpecs'],
	options: CompilerOptions | undefined,
): ConfigFileSpecs {
	const configDir = path.dirname(configPath);
	const absolute = (setting: Setting<unknown> | undefined): string[] | undefined => {
		if (!setting || !Array.isArray(setting.value)) {
			return undefined;
		}
		return (setting.value as unknown[])
			.filter((spec): spec is string => typeof spec === 'string')
			.map(spec =>
				normalizePath(
					spec.startsWith('${configDir}')
						? path.join(configDir, spec.slice('${configDir}'.length))
						: path.resolve(setting.dir, spec),
				),
			);
	};
	const files = absolute(fileSpecs.files);
	const include =
		absolute(fileSpecs.include) ?? (files === undefined ? [normalizePath(path.join(configDir, '**/*'))] : []);
	const exclude =
		absolute(fileSpecs.exclude) ??
		[options?.outDir, options?.declarationDir]
			.filter(dir => typeof dir === 'string')
			.map(dir => normalizePath(path.resolve(configDir, dir)));
	return { files, include, exclude };
}

function getParsedConfig(configPath: string): ParsedConfig {
	const cached = parsedConfigCache.get(configPath);
	if (cached !== undefined) {
		return cached;
	}

	const entry = callTsApi((api): ParsedConfig => {
		const configFile = api.readConfigFile(configPath);
		if (configFile.error) {
			return {
				parsed: null,
				files: [configPath],
				baseUrlDir: undefined,
				pathsBaseDir: undefined,
				specs: { files: [], include: [], exclude: [] },
			};
		}
		const parsed = api.parseJsonConfigFileContent(configFile.config as unknown, { configFileName: configPath });
		// One resolver for the packages the chain extends, made only when it has one.
		let resolver: ModuleResolver | undefined;
		const getResolver = () => {
			resolver ??= api.createModuleResolver({
				module: ModuleKind.ESNext,
				moduleResolution: ModuleResolutionKind.Bundler,
				resolveJsonModule: true,
			});
			return resolver;
		};
		try {
			const chain = readConfigChain(api, getResolver, configPath, undefined, configFile.config);
			return {
				parsed,
				files: chain.files,
				baseUrlDir: chain.baseUrl ?? undefined,
				pathsBaseDir: chain.pathsBaseDir,
				specs: toConfigFileSpecs(configPath, chain.fileSpecs, parsed.options),
			};
		} finally {
			resolver?.dispose();
		}
	});
	parsedConfigCache.set(configPath, entry);
	return entry;
}

function getModuleResolver(configPath: string, compilerOptions: CompilerOptions): ModuleResolver {
	const cached = moduleResolverByConfig.get(configPath);
	if (cached) {
		return cached;
	}
	const resolver = callTsApi(api => api.createModuleResolver(compilerOptions));
	moduleResolverByConfig.set(configPath, resolver);
	return resolver;
}

type LoadedCompilerOptions = {
	readonly configPath: string | undefined;
	readonly compilerOptions: CompilerOptions;
	readonly baseUrlDir: string | undefined;
	readonly pathsBaseDir: string | undefined;
	/**
	 * True when the loaded options come from a solution-style parent because no
	 * referenced project included the importer — aliases on those references are
	 * then still unknown unless each reference is checked separately (see
	 * {@link isPackageSpecifier}).
	 */
	readonly unresolvedProjectReferences: boolean;
	readonly projectReferences: readonly ProjectReference[] | undefined;
};

/**
 * The config a project reference names: the file itself when it is a `.json` one, else the
 * `tsconfig.json` of the directory, as the compiler's `resolveProjectReferencePath` does. The path
 * the compiler reports is absolute.
 */
function resolveProjectReferencePath(reference: ProjectReference): string {
	return reference.path.endsWith('.json') ? reference.path : path.join(reference.path, 'tsconfig.json');
}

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
			baseUrlDir: undefined,
			pathsBaseDir: undefined,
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
		let best: { readonly configPath: string; readonly config: ParsedConfig; readonly score: number } | null = null;
		for (const reference of references) {
			const absoluteRef = resolveProjectReferencePath(reference);
			const refEntry = getParsedConfig(absoluteRef);
			for (const file of refEntry.files) {
				recordDependency(dependencies, file);
			}
			if (!refEntry.parsed || !projectContainsImporter(refEntry, importerAbsPath)) {
				continue;
			}
			const score = specificityScore(absoluteRef, importerAbsPath);
			if (!best || score > best.score) {
				best = { configPath: absoluteRef, config: refEntry, score };
			}
		}
		if (best) {
			return {
				configPath: best.configPath,
				compilerOptions: best.config.parsed?.options ?? DEFAULT_COMPILER_OPTIONS,
				baseUrlDir: best.config.baseUrlDir,
				pathsBaseDir: best.config.pathsBaseDir,
				unresolvedProjectReferences: false,
				projectReferences: references,
			};
		}
		return {
			configPath,
			compilerOptions: config.parsed?.options ?? DEFAULT_COMPILER_OPTIONS,
			baseUrlDir: config.baseUrlDir,
			pathsBaseDir: config.pathsBaseDir,
			unresolvedProjectReferences: true,
			projectReferences: references,
		};
	}

	return {
		configPath,
		compilerOptions: config.parsed?.options ?? DEFAULT_COMPILER_OPTIONS,
		baseUrlDir: config.baseUrlDir,
		pathsBaseDir: config.pathsBaseDir,
		unresolvedProjectReferences: false,
		projectReferences: undefined,
	};
}

/**
 * Whether `importerAbsPath` belongs to the project: among its `fileNames` for a file the compiler
 * knows, else (a `.vue`, `.svelte` or `.astro` file, which the API cannot be told of) by the
 * project's `files`, `include` and `exclude`.
 */
function projectContainsImporter(config: ParsedConfig, importerAbsPath: string): boolean {
	const importer = pathKey(importerAbsPath);
	if (config.parsed?.fileNames.some(fileName => pathKey(fileName) === importer)) {
		return true;
	}
	return (
		TEMPLATE_EXTENSIONS.includes(path.extname(importerAbsPath)) &&
		matchesConfigFileSpecs(normalizePath(path.resolve(importerAbsPath)), config.specs, useCaseSensitiveFileNames())
	);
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
	const loaded = loadCompilerOptions(importerAbsPath, dependencies);
	const { configPath, compilerOptions, baseUrlDir } = loaded;
	const resolver = getModuleResolver(configPath ?? '__default__', compilerOptions);

	const { resolvedModule } = callTsApi(() => resolver.resolveModuleName(specifier, importerDir));
	// A file below `baseUrl` comes before a package, as it did for the compiler that applied the option;
	// what `paths` resolved to a file of the project stays.
	if (
		baseUrlDir !== undefined &&
		isBareSpecifier(specifier) &&
		(!resolvedModule || resolvedModule.isExternalLibraryImport)
	) {
		const below = callTsApi(() => resolver.resolveModuleName(`./${specifier}`, baseUrlDir)).resolvedModule;
		if (below) {
			return normalizePath(below.resolvedFileName);
		}
	}
	if (resolvedModule) {
		return normalizePath(resolvedModule.resolvedFileName);
	}

	if (specifier.startsWith('.')) {
		return resolveFilesystemFallback(path.resolve(importerDir, specifier));
	}

	return resolveAliasFilesystemFallback(specifier, loaded);
}

/**
 * When the compiler's resolution fails, map `paths` / `baseUrl` and run the
 * template-aware filesystem search. Matching patterns are ordered like `tsc`:
 * exact keys first, then longer prefix before `*`. Each matching pattern's
 * mappings are tried in order until a file exists — needed because TypeScript
 * stopped at an unknown template extension. A mapping is relative to `baseUrl`
 * when there is one, else to the config that sets `paths`.
 *
 * @see https://www.typescriptlang.org/tsconfig/#paths
 */
function resolveAliasFilesystemFallback(specifier: string, loaded: LoadedCompilerOptions): string | null {
	const paths = loaded.compilerOptions.paths;
	const pathsBase =
		loaded.baseUrlDir ??
		loaded.pathsBaseDir ??
		(loaded.configPath === undefined ? undefined : path.dirname(loaded.configPath));

	if (paths && pathsBase !== undefined) {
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
				const found = resolveFilesystemFallback(path.resolve(pathsBase, substituted));
				if (found) {
					return found;
				}
			}
		}
	}

	if (loaded.baseUrlDir !== undefined && isBareSpecifier(specifier)) {
		return resolveFilesystemFallback(path.resolve(loaded.baseUrlDir, specifier));
	}

	return null;
}

/** Whether the specifier is neither relative nor absolute, so a `baseUrl` is what it can be below. */
function isBareSpecifier(specifier: string): boolean {
	return !specifier.startsWith('.') && !path.isAbsolute(specifier);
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
	const { compilerOptions, baseUrlDir, unresolvedProjectReferences, projectReferences } = loadCompilerOptions(
		importerAbsPath,
		dependencies,
	);
	if (couldAlias(compilerOptions, baseUrlDir, specifier)) {
		return false;
	}
	if (unresolvedProjectReferences && projectReferences) {
		for (const reference of projectReferences) {
			const refEntry = getParsedConfig(resolveProjectReferencePath(reference));
			for (const file of refEntry.files) {
				recordDependency(dependencies, file);
			}
			if (refEntry.parsed && couldAlias(refEntry.parsed.options, refEntry.baseUrlDir, specifier)) {
				return false;
			}
		}
	}
	return true;
}

function couldAlias(compilerOptions: CompilerOptions, baseUrlDir: string | undefined, specifier: string): boolean {
	if (baseUrlDir !== undefined) {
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
	try {
		return fs.statSync(candidate).isFile();
	} catch (error) {
		if (isFatalError(error)) {
			throw error;
		}
		return false;
	}
}
