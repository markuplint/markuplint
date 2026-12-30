import type { MLFile } from './ml-file/index.js';
import type { ConfigSet } from './types.js';
import type { Config, OptimizedConfig, OptimizedOverrideConfig, Pretender } from '@markuplint/ml-config';
import type { Plugin } from '@markuplint/ml-core';
import type { Nullable } from '@markuplint/shared';

import path from 'node:path';

import { mergeConfig, omitInvalidSeverity, rebaseHandWrittenPretenderFilePath } from '@markuplint/ml-config';
import { ConfigParserError } from '@markuplint/parser-utils';
import { InvalidSelectorError, createSelector } from '@markuplint/selector';
import {
	nonNullableFilter,
	toNoEmptyStringArrayFromStringOrArray,
	ConfigLoadError,
	isFatalError,
} from '@markuplint/shared';
import { braceExpand } from 'minimatch';

import { clearAutoLoadRulesCache } from './auto-load-rules.js';
import { load as loadConfig, search, clearExplorerCache, configLoadErrorFiles } from './cosmiconfig.js';
import { log } from './debug.js';
import { generalImport } from './general-import.js';
import { getPreset } from './get-preset.js';
import { isPluginModuleName } from './is-plugin-module-name.js';
import { isPresetModuleName } from './is-preset-module-name.js';
import { moduleExists } from './module-exists.js';
import { relPathToNameOrAbsPath } from './path-to-abs-or-name.js';
import { isRelativePath, resolveConfigPattern, resolveGlob, toSlash } from './path-utils.js';
import { findModule, findPackageDirectory, locateModule } from './resolve-module.js';
import { resolveNameOrAbsPath } from './resolve-name-or-abs-path.js';
import { cacheClear, resolvePlugins } from './resolve-plugins.js';
import { fileExists, uuid } from './utils.js';

const cpLog = log.extend('config-provider');

const KEY_SEPARATOR = '__ML_CONFIG_MERGE__';

/**
 * What the key of a configuration has after its file, or after the name of a configuration of a plugin, when that alone does not
 * tell it. A configuration of a package is another one than the same file extended by its path, as the patterns of the former are about the
 * project that uses it: a file for each would depend on which is resolved first. No path has this character.
 */
const KEY_MARK = '\0';

/** What the name of a package has led to, which is loaded as a module is */
const MODULE = `${KEY_MARK}module`;

/** What a configuration of a package extends by its path */
const PACKAGED = `${KEY_MARK}packaged`;

/** The file of a key, or the name of a module or of a configuration of a plugin. */
function fileOf(key: string): string {
	return key.split(KEY_MARK, 1)[0]!;
}

/** A configuration that has no file. */
interface GivenConfig {
	readonly config: OptimizedConfig;
	/** The directory of the plugin that it comes from, or `null` for one given through the API */
	readonly dir: string | null;
}

/**
 * What a configuration, or the value of one of its `overrides`, holds that a selector matches. `Config`
 * and `OptimizedConfig` (the merged form, whose `pretenders` is always `{ data }`) hold these properties, so
 * a property that gets a selector later is added here once.
 */
type SelectorHolder = Pick<Config, 'nodeRules' | 'childNodeRules' | 'pretenders'>;

function isPretenderList(pretenders: SelectorHolder['pretenders']): pretenders is readonly Pretender[] {
	return Array.isArray(pretenders);
}

/**
 * Manages loading, caching, and resolving markuplint configuration files.
 *
 * Handles `extends` chains, plugins, presets, overrides, and circular reference detection.
 * Configuration files are searched via cosmiconfig and cached by file path.
 *
 * Designed to be shared across every target file in a run (see
 * `MLEngineOptions.configProvider` in `packages/markuplint/src/api/ml-engine.ts`):
 * {@link resolve}'s cache is keyed by the resolved config's `names`, not by
 * target file, so one instance reused across many files avoids redoing
 * merge/validate/plugin-resolution once per file that shares the same
 * config — see #3997.
 */
export class ConfigProvider {
	#cache = new Map<string, ConfigSet>();
	#store = new Map<string, Config | ConfigLoadError>();
	/**
	 * Stabilizes {@link set}'s auto-generated key for an inline config object
	 * across repeated calls with the *same* object reference (e.g. one caller
	 * sharing one `ConfigProvider` — and one `options.config`/`defaultConfig`
	 * object — across many target files). Without this, `set()` would mint a
	 * fresh UUID per call even for identical content, so `resolve()`'s cache
	 * (keyed on that UUID) would never hit for inline (non-file-path) config.
	 * Keyed on object identity, not content, so it costs nothing to check and
	 * needs no hashing of arbitrary config shapes.
	 */
	#autoKeys = new WeakMap<object, string>();
	/** What an error calls each configuration that has no file, by the key that {@link set} generated */
	#inlineNames = new Map<string, string>();
	/** The configurations without a file as they were given. `#store` has them with their paths resolved, once they are used */
	#given = new Map<string, GivenConfig>();
	/** What tells the configurations of two plugins of one name, as two workspaces can have two versions of it */
	#pluginIds = new WeakMap<Plugin, string>();

	/**
	 * Serializes {@link runExclusive} calls on this instance.
	 */
	#queue: Promise<void> = Promise.resolve();

	/**
	 * Clears every cached and stored config entry: the base-config cache
	 * (`#cache`), the loaded/registered configs (`#store`, `#given`), `set()`'s
	 * identity→key stabilization (`#autoKeys`), `resolve-plugins.ts`'s own
	 * module-level plugin-resolution cache, `auto-load-rules.ts`'s rule
	 * cache, and the shared `cosmiconfig` explorer's own search/load caches
	 * (so {@link search}, called right after this, re-reads the current file
	 * content instead of a stale cosmiconfig-level cache).
	 *
	 * The `cosmiconfig` explorer and the `resolve-plugins.ts` /
	 * `auto-load-rules.ts` caches are module-level singletons shared by every
	 * `ConfigProvider` instance in the process — clearing them here affects
	 * other instances too, not just this one. Correctness is unaffected (they
	 * just re-search/re-load), but the auto-load cache holds a miss for every
	 * built-in rule name, so the first lint after a clear repeats two failing
	 * imports per rule — worth knowing when reasoning about a cache-busting
	 * re-resolve's blast radius.
	 *
	 * Callers doing a cache-busting re-resolve (e.g. watch mode after a file
	 * change) must call this **before** registering any inline config via
	 * {@link set}, and before {@link search}, for that same resolve —
	 * `resolve()` itself no longer clears anything, so a `set()`/`search()`
	 * call made after `invalidate()` survives through to `resolve()`. Wrap
	 * the whole `invalidate()` → `set()`/`search()` → `resolve()` sequence in
	 * {@link runExclusive} so an overlapping call on the same instance can't
	 * interleave its own `invalidate()` in the middle of it. See #4015.
	 */
	invalidate() {
		this.#store.clear();
		this.#cache.clear();
		this.#autoKeys = new WeakMap();
		this.#inlineNames.clear();
		this.#given.clear();
		cacheClear();
		clearAutoLoadRulesCache();
		clearExplorerCache();
	}

	/**
	 * Runs `fn` exclusively with respect to every other `runExclusive` call on
	 * this instance: queued calls wait for earlier ones to settle before
	 * starting, so two overlapping cache-busting re-resolves (e.g. two
	 * watch-triggered `MLEngine#resolveConfig(false)` calls close together,
	 * whether from one engine's own provider or several engines sharing one)
	 * can't interleave — one call's {@link invalidate} can no longer wipe the
	 * `set()`/`search()` entries another call registered a moment earlier but
	 * hasn't yet consumed. See #4015.
	 */
	async runExclusive<T>(fn: () => Promise<T>): Promise<T> {
		const previous = this.#queue;
		let release: () => void;
		this.#queue = new Promise(resolve => {
			release = resolve;
		});
		await previous;
		try {
			return await fn();
		} finally {
			release!();
		}
	}

	/**
	 * Recursively loads a configuration and all its `extends` dependencies.
	 *
	 * A `CircularReferenceError` is reported only for a config that extends itself, directly or
	 * indirectly. A config reached through more than one `extends` path is loaded once and is not
	 * an error.
	 *
	 * @param key - The config file path or module name to load
	 * @param cache - Whether to use cached results
	 * @param referrer - The file path of the config that referenced this key
	 * @returns A set of loaded config keys and any errors encountered
	 */
	recursiveLoad(key: string, cache: boolean, referrer: string): Promise<{ stack: Set<string>; errs: Error[] }>;
	/**
	 * @deprecated Remove the `depth` argument: it is ignored, and the overload will be removed in v6.
	 * @param key - The config file path or module name to load
	 * @param cache - Whether to use cached results
	 * @param referrer - The file path of the config that referenced this key
	 * @param depth - Ignored
	 */
	recursiveLoad(
		key: string,
		cache: boolean,
		referrer: string,
		depth: number,
	): Promise<{ stack: Set<string>; errs: Error[] }>;
	async recursiveLoad(
		key: string,
		cache: boolean,
		referrer: string,
		depth?: number,
	): Promise<{ stack: Set<string>; errs: Error[] }> {
		const { stack, errs } = await this.#recursiveLoad(key, cache, referrer, new Set(), new Set(), new Map());
		return { stack: new Set([...stack].map(fileOf)), errs };
	}

	/**
	 * A config is circular only when it is its own ancestor on the current `extends` path
	 * (`ancestors`). Reaching the same config through two different paths (a diamond, e.g. two
	 * presets that extend the same sub-presets) is not a cycle, however deep each path is, so
	 * comparing depths cannot tell the two apart (#4552).
	 *
	 * `visited` holds every key already walked in this top-level call. A key met again is skipped:
	 * its keys are already in the result and its errors, circular ones included, were already
	 * reported once. Without it the walk repeats once per path, which grows exponentially with
	 * stacked diamonds, and reports the same error once per path. State lives in the arguments,
	 * not on the instance, so concurrent calls do not see each other.
	 *
	 * `held` has the configurations of plugins (`plugin:name/config`) that were met, each with its key once the plugins are loaded.
	 */
	async #recursiveLoad(
		key: string,
		cache: boolean,
		referrer: string,
		ancestors: Set<string>,
		visited: Set<string>,
		held: Map<string, string | null>,
	): Promise<{ stack: Set<string>; errs: Error[] }> {
		const stack = new Set<string>();
		const errs: Error[] = [];

		if (isPluginModuleName(key) && !this.#given.has(key)) {
			const heldKey = held.get(key);
			if (heldKey == null) {
				held.set(key, null);
				return { stack, errs };
			}
			key = heldKey;
		}

		if (ancestors.has(key)) {
			return {
				stack,
				errs: [new CircularReferenceError(`Circular reference detected: ${fileOf(key)}`)],
			};
		}

		if (visited.has(key)) {
			return { stack, errs };
		}
		visited.add(key);

		const config = await this.#load(key, cache, referrer);

		if (config instanceof ConfigLoadError) {
			// The files whose change can fix the error are recorded as well as `key`, as they can be
			// ones that `key` imports through `$import`, or a target of it that does not exist yet.
			// `key` is added last, so that it stays the file `#resolveBase` validates against, as when
			// the load succeeds.
			for (const filePath of configLoadErrorFiles(config)) {
				stack.add(filePath);
			}
			stack.add(key);
			return {
				stack,
				errs: [config],
			};
		}

		const depKeys = config.extends === null ? null : toNoEmptyStringArrayFromStringOrArray(config.extends);
		if (depKeys) {
			ancestors.add(key);
			try {
				for (const depKey of depKeys) {
					const keys = await this.#recursiveLoad(depKey, cache, key, ancestors, visited, held);
					for (const loadedKey of keys.stack) {
						stack.add(loadedKey);
					}
					errs.push(...keys.errs);
				}
			} finally {
				ancestors.delete(key);
			}
		}

		stack.add(key);
		return { stack, errs };
	}

	/**
	 * Resolves the full configuration for a target file by merging all named configs,
	 * resolving plugins, and applying file-specific overrides.
	 *
	 * Split into a cacheable "base" phase (`#resolveBase`: merge/validate/plugin
	 * resolution/plugin-provided `extends`) and a per-call `overrides` phase, because
	 * `overrides` matching depends on `targetFile` while everything else in `names`
	 * resolution does not. Only the base result is cached (keyed on `names`, not on
	 * `targetFile`) — callers sharing one `ConfigProvider` across many target files
	 * (see #3997) get that work done once, while `overrides` are always re-evaluated
	 * per call so a `.vue`-only override never leaks into a `.html` file's result (or
	 * vice versa) just because they resolve the same `names`.
	 *
	 * Does NOT clear the provider's store/cache itself — call {@link invalidate}
	 * first if a fresh re-read is needed (e.g. a watch-triggered re-resolve).
	 * `cache` only controls whether an already-loaded `names` entry (this call's
	 * base-config cache, and — deeper still — cosmiconfig's own per-file cache in
	 * `#load`) is reused; it used to also wipe the store/cache up front, which
	 * discarded any `set()` call the caller had just made for this same resolve
	 * (e.g. `MLEngine#resolveConfig()` registering inline `config`/`defaultConfig`
	 * right before calling this) — see #4015.
	 *
	 * @param targetFile - The file being linted
	 * @param names - Config file paths or module names to merge. A key of a configuration already
	 * stored (by {@link set} or {@link search}) is taken as it is; any other name is resolved as a
	 * value of `extends` is, from the working directory: as a module first, and then as a path
	 * @param cache - Whether to reuse already-loaded/cached entries
	 * @returns The fully resolved configuration set including plugins and errors
	 */
	async resolve(targetFile: Readonly<MLFile>, names: readonly Nullable<string>[], cache = true): Promise<ConfigSet> {
		const keys = await Promise.all(
			names.filter(nonNullableFilter).map(name => this.#resolveExtended(null, name, false)),
		);
		const key = keys.join(KEY_SEPARATOR);

		let baseConfigSet = this.#cache.get(key);
		if (!baseConfigSet) {
			baseConfigSet = await this.#resolveBase(keys, cache, targetFile.path);
			this.#cache.set(key, baseConfigSet);
		}

		return await this.#applyOverrides(baseConfigSet, targetFile);
	}

	/**
	 * The `names`-dependent, `targetFile`-independent part of {@link resolve}:
	 * merges all named configs, validates, resolves plugins, and expands
	 * plugin-provided `extends`. Safe to cache under a `names`-only key.
	 */
	async #resolveBase(keys: readonly string[], cache: boolean, referrer: string): Promise<ConfigSet> {
		const held = new Map<string, string | null>();
		let configSet = await this.#mergeConfigs(keys, cache, referrer, held);

		const filePath = [...configSet.files].toReversed()[0];
		if (!filePath) {
			throw new ConfigParserError('Config file not found', {
				filePath: referrer,
			});
		}
		let resolved = await resolvePlugins(configSet.config.plugins);
		// A configuration of a plugin can name another plugin, and extend another configuration of one
		while (this.#findHeld(held, resolved)) {
			configSet = await this.#mergeConfigs(keys, cache, referrer, held);
			resolved = await resolvePlugins(configSet.config.plugins);
		}

		// After the plugins' configurations are merged in: that merge makes a new `errs`, which would lose
		// these.
		configSet.errs.push(...resolved.errors);

		return {
			...configSet,
			plugins: resolved.plugins,
		};
	}

	/**
	 * Gives a key to each configuration of a plugin that has none yet and that one of the plugins has.
	 *
	 * @param held - As that of {@link #recursiveLoad}, which it changes
	 * @param resolved - The plugins that are loaded so far
	 * @returns Whether it has found one
	 */
	#findHeld(
		held: Map<string, string | null>,
		{ plugins, sources }: Awaited<ReturnType<typeof resolvePlugins>>,
	): boolean {
		let hasFound = false;
		for (const [name, heldKey] of held) {
			const [, namespace, configName] = /^plugin:([^/]+)(?:\/(.+))?$/.exec(name) ?? [];
			const plugin = plugins.find(plugin => plugin.name === namespace);
			const config = plugin?.configs?.[configName ?? ''];
			if (heldKey !== null || !plugin || !config) {
				continue;
			}
			const id = this.#pluginIds.get(plugin) ?? uuid();
			this.#pluginIds.set(plugin, id);
			const key = `${name}${KEY_MARK}${id}`;
			if (!this.#given.has(key)) {
				this.#given.set(key, { config: mergeConfig(config), dir: directoryOfModule(sources.get(plugin)!) });
			}
			held.set(name, key);
			hasFound = true;
		}
		return hasFound;
	}

	/**
	 * The `targetFile`-dependent part of {@link resolve}: matches `config.overrides`
	 * globs against `targetFile` and applies whichever match, per `overrideMode`.
	 * Never mutates `baseConfigSet` — returns it unchanged (same reference) when no
	 * override matches, or a shallow copy with a freshly computed `config` otherwise,
	 * so the cached base entry stays valid for the next target file.
	 *
	 * Matches are applied in `Object.keys(overrides)` order (config-key insertion
	 * order), each round re-assigning `config` rather than accumulating — so under
	 * the default `overrideMode: 'reset'`, the last-matching glob's config entirely
	 * replaces every earlier match, not just the base config. `appliedOverrides`
	 * records that match order for `--show-config=details` to surface, since this
	 * "last match wins outright" behavior is easy to mistake for a bug (see #4023).
	 *
	 * The plugins an override declares are loaded here, as `#resolveBase` cannot know which
	 * overrides apply. The result keeps every plugin of the base, replaced where the override
	 * declares the same one: a `reset` override that declares none still reaches the rules of
	 * the plugins the base loaded, as it did before the override's own were loaded at all.
	 */
	async #applyOverrides(baseConfigSet: ConfigSet, targetFile: Readonly<MLFile>): Promise<ConfigSet> {
		let config = baseConfigSet.config;
		const appliedOverrides: string[] = [];
		if (config.overrides) {
			const overrides = config.overrides;
			for (const glob of Object.keys(overrides)) {
				const overrideConfig = overrides[glob];
				if (targetFile.matches(glob) && overrideConfig) {
					config = config.overrideMode === 'merge' ? mergeConfig(config, overrideConfig) : overrideConfig;
					appliedOverrides.push(glob);
				}
			}
			if (config === baseConfigSet.config) {
				return baseConfigSet;
			}
			return {
				...(await this.#resolveOverridePlugins(baseConfigSet, config)),
				config,
				appliedOverrides,
			};
		}
		return baseConfigSet;
	}

	/**
	 * @param baseConfigSet - The base configuration set, which is never mutated
	 * @param config - The configuration after the overrides are applied
	 * @returns `baseConfigSet` with the plugins of `config` loaded in, or itself (same
	 * reference) when `config` declares none
	 */
	async #resolveOverridePlugins(baseConfigSet: ConfigSet, config: OptimizedConfig): Promise<ConfigSet> {
		if (!config.plugins || config.plugins === baseConfigSet.config.plugins) {
			return baseConfigSet;
		}

		const { plugins: declared, errors } = await resolvePlugins(config.plugins);

		const baseNames = new Set(baseConfigSet.plugins.map(plugin => plugin.name));
		const plugins = [
			...baseConfigSet.plugins.map(plugin => declared.find(d => d.name === plugin.name) ?? plugin),
			...declared.filter(plugin => !baseNames.has(plugin.name)),
		];

		// `merge` mode declares the base's plugins again, and a plugin that is not found is cached
		// as the error, so what the base already reported is not reported twice.
		const reported = new Set(baseConfigSet.errs.map(error => error.message));
		const errs = [...baseConfigSet.errs, ...errors.filter(error => !reported.has(error.message))];

		return { ...baseConfigSet, plugins, errs };
	}

	/**
	 * Searches for a markuplint configuration file starting from the target file's directory
	 * and going up through its ancestors; the nearest one wins. A `package.json` without a
	 * `markuplint` field is not a configuration file, so the search passes over it. A target
	 * directory that does not exist yet, such as that of an unsaved editor buffer in a new folder,
	 * does not end the search either: the search starts from that directory and goes on through
	 * its ancestors, the missing ones yielding nothing.
	 *
	 * @param targetFile - The file whose directory to search from
	 * @returns The file path of the found config, or `null` if none was found
	 */
	async search(targetFile: Readonly<MLFile>) {
		if (cpLog.enabled) {
			cpLog('search: %s', targetFile.path);
		}

		const res = await search<Config>(targetFile.path, false);

		cpLog('searched config: %O', res);

		if (!res) {
			return null;
		}
		const { filePath, config } = res;
		const pathResolvedConfig = await this.#pathResolve(config, filePath);
		this.#store.set(filePath, pathResolvedConfig);

		cpLog('Store key: %s', filePath);
		return filePath;
	}

	/**
	 * Stores a pre-built configuration in the provider's internal store. What {@link resolve} gives has its paths, and the values
	 * of its `extends` that are no key of another one, resolved from the working directory.
	 *
	 * @param config - The optimized configuration to store
	 * @param key - An optional key to store the config under; auto-generated if omitted
	 * @param identity - Object identity to auto-key on when `key` is omitted (e.g. the
	 * caller's original, pre-merge config object). Repeated calls with the same
	 * `identity` reuse the same generated key instead of minting a fresh UUID each
	 * time, so `resolve()`'s base cache can hit for inline (non-file-path) config
	 * shared across multiple target files — see #3997. Falls back to `config` itself
	 * (which is rebuilt fresh by every caller today, so this is a no-op unless a
	 * caller passes a stable `identity`).
	 *
	 * **Invariant**: an `identity` must correspond to `config` content that is
	 * effectively immutable for as long as that identity is reused — a second
	 * call with the same `identity` but *different* `config` content returns
	 * the *first* call's key/content, silently discarding the new content. Not
	 * reachable via `MLEngine`'s call sites today (they hold `options.config`/
	 * `defaultConfig` as one unchanged reference per run); a future caller
	 * passing a reused identity for genuinely different content would hit this.
	 * @param name - What an error calls the config when `key` is omitted: the user does not know the generated key
	 * @returns The key under which the config was stored
	 */
	set(config: OptimizedConfig, key?: string, identity?: object, name = 'a configuration without a file') {
		if (key != null) {
			this.#give(key, config);
			return key;
		}

		const identityKey = identity ?? config;
		const existingKey = this.#autoKeys.get(identityKey);
		if (existingKey != null) {
			return existingKey;
		}

		const newKey = uuid();
		this.#give(newKey, config);
		this.#autoKeys.set(identityKey, newKey);
		this.#inlineNames.set(newKey, name);
		return newKey;
	}

	#give(key: string, config: OptimizedConfig) {
		this.#given.set(key, { config, dir: null });
		this.#store.delete(key);
	}

	/**
	 * What an error calls a configuration: its file, or the module or the plugin that it comes from. The key of one
	 * without a file is a number that says nothing to the user.
	 */
	#nameOf(key: string) {
		return this.#inlineNames.get(key) ?? fileOf(key);
	}

	async #load(key: string, cache: boolean, referrer: string) {
		const stored = this.#store.get(key);
		if (stored) {
			return stored;
		}

		const given = this.#given.get(key);
		if (given) {
			const { config, dir } = given;
			const resolved = await this.#resolvePaths(config, dir, PATTERNS_OF_NO_FILE, dir !== null);
			// `set` may have replaced it during the `await`
			if (this.#given.get(key) === given) {
				this.#store.set(key, resolved);
			}
			return resolved;
		}

		const filePath = fileOf(key);

		if (isPresetModuleName(filePath)) {
			const [, name] = filePath.match(/^markuplint:(.+)$/i) ?? [];
			const config = await getPreset(name ?? filePath, this.#nameOf(referrer));
			const pathResolvedConfig = await this.#pathResolve(config, key);

			this.#store.set(key, pathResolvedConfig);
			return pathResolvedConfig;
		}

		if (!(await moduleExists(filePath)) && !path.isAbsolute(filePath)) {
			throw new TypeError(`${filePath} is not an absolute path`);
		}

		const config = await load(filePath, cache, this.#nameOf(referrer), key.endsWith(MODULE));

		if (config instanceof ConfigLoadError) {
			return config;
		}

		const pathResolvedConfig = await this.#pathResolve(config, key);

		this.#store.set(key, pathResolvedConfig);
		return pathResolvedConfig;
	}

	async #mergeConfigs(keys: readonly string[], cache: boolean, referrer: string, held: Map<string, string | null>) {
		const resolvedKeys = new Set<string>();
		const errs: Error[] = [];
		for (const key of keys) {
			const keySet = await this.#recursiveLoad(key, cache, referrer, new Set(), new Set(), held);
			for (const k of keySet.stack) {
				resolvedKeys.add(k);
			}
			errs.push(...keySet.errs);
		}
		let resultConfig: OptimizedConfig = {};
		for (const name of resolvedKeys) {
			// One that `set` has replaced since is not in the store yet
			const config = this.#given.has(name) ? await this.#load(name, cache, referrer) : this.#store.get(name);
			if (!config) {
				continue;
			}
			if (config instanceof ConfigLoadError) {
				errs.push(config);
				continue;
			}

			// Each configuration is validated as it is, before the merge loses which one holds a selector or
			// a severity, so that an error names the file (or the plugin configuration) that the user has to fix.
			const filePath = this.#nameOf(name);
			errs.push(...this.#validateConfig(config, filePath));
			const { config: valid, invalid } = omitInvalidSeverity(config, glob =>
				// `#resolvePaths` has made it absolute, unless it is about any directory
				path.isAbsolute(glob)
					? path
							.relative(resolveConfigPattern(this.#directoryOfPatterns(name), '.'), glob)
							.replaceAll(path.sep, '/')
					: glob,
			);
			errs.push(...invalid.map(({ message, raw }) => new ConfigParserError(message, { filePath, raw })));
			resultConfig = mergeConfig(resultConfig, valid);
		}
		return {
			config: resultConfig,
			files: new Set([...resolvedKeys].map(fileOf)),
			errs,
		};
	}

	/**
	 * Makes a key of a value of `extends`.
	 *
	 * @param dir - The directory of the configuration that has the value, or `null` for the working directory, where the value can be
	 *   the key of a configuration that {@link set} has stored
	 * @param value - The name of a module, or a path
	 * @param isPackaged - Whether that configuration is one of a package
	 */
	async #resolveExtended(dir: string | null, value: string, isPackaged: boolean): Promise<string> {
		if (dir === null && this.#given.has(value)) {
			return value;
		}
		const from = dir ?? process.cwd();
		const found = isPresetModuleName(value) || isPluginModuleName(value) ? null : findModule(value, from);
		if (found !== null) {
			return `${found}${MODULE}`;
		}
		const resolved = await resolveNameOrAbsPath(from, value);
		return isPackaged && path.isAbsolute(resolved) ? `${resolved}${PACKAGED}` : resolved;
	}

	/**
	 * The directory that the patterns of a configuration are about: that of its file, or the working directory for one of a
	 * package, as they are about the project that uses it (`./dist/**`), and for one without a file.
	 */
	#directoryOfPatterns(key: string): string {
		return path.isAbsolute(key) && fileOf(key) === key && !this.#given.has(key) ? path.dirname(key) : process.cwd();
	}

	async #pathResolve(config: Config, key: string): Promise<OptimizedConfig> {
		const filePath = fileOf(key);
		return await this.#resolvePaths(
			mergeConfig(config),
			directoryOfModule(filePath),
			patternsFrom(this.#directoryOfPatterns(key)),
			!path.isAbsolute(filePath) || filePath !== key,
		);
	}

	/**
	 * @param config - The configuration
	 * @param dir - As that of {@link resolveConfigPaths}
	 * @param patterns - What makes its patterns absolute
	 * @param isPackaged - Whether what it extends is a configuration of a package as well
	 */
	async #resolvePaths(
		config: OptimizedConfig,
		dir: string | null,
		patterns: PatternResolver,
		isPackaged: boolean,
	): Promise<OptimizedConfig> {
		return {
			...(await resolveConfigPaths(dir, patterns, config)),
			...(config.extends && {
				extends: await Promise.all(config.extends.map(value => this.#resolveExtended(dir, value, isPackaged))),
			}),
			// Each value is a configuration of its own, whose paths are relative to the same directory
			...(config.overrides && {
				overrides: Object.fromEntries(
					await Promise.all(
						Object.entries(config.overrides).map(
							async ([glob, value]) =>
								[patterns.override(glob), await resolveConfigPaths(dir, patterns, value)] as const,
						),
					),
				),
			}),
		};
	}

	/**
	 * Creates every selector that one configuration holds, so that an invalid one is in
	 * {@link ConfigSet.errs} wherever it is written: the top level, and the value of each `overrides` entry
	 * (whether or not its glob matches the target file, as the result is cached for every file of `names`).
	 * It runs on each configuration before they are merged, because the merge loses which one holds a selector.
	 * The selectors are those of `nodeRules`, `childNodeRules`, and the pretenders written in the
	 * configuration itself (`pretenders.data`; the merge has turned an array into it), including those
	 * that a plugin provides. Those that a pretender scan or a file produces are not known here;
	 * `MLDocument` reports them when it meets them. An error names the file of the pretender
	 * (`Pretender#filePath`) when it has one, and `filePath`, the name of the configuration (its file, or
	 * `plugin:<name>/<config>`), otherwise.
	 */
	#validateConfig(config: Config | OptimizedConfig, filePath: string) {
		const errors: ConfigParserError[] = [];
		const check = (selector: string | undefined, from = filePath) => {
			// An empty string is a selector that is not valid, not one that is left out
			if (selector == null) {
				return;
			}
			try {
				createSelector(selector);
			} catch (error: unknown) {
				// Anything but an `InvalidSelectorError` is not a fault of the selector string the user wrote
				// (a bug), so it must propagate instead of being reported as a configuration error.
				if (isFatalError(error) || !(error instanceof InvalidSelectorError)) {
					throw error;
				}
				errors.push(
					new ConfigParserError(error.message, {
						filePath: from,
						raw: selector,
					}),
				);
			}
		};
		const checkSelectors = (holder: SelectorHolder) => {
			for (const rule of holder.nodeRules ?? []) {
				check(rule.selector);
			}
			for (const rule of holder.childNodeRules ?? []) {
				check(rule.selector);
			}
			const pretenders = holder.pretenders;
			for (const pretender of isPretenderList(pretenders) ? pretenders : (pretenders?.data ?? [])) {
				// The file that declares the component is where the user fixes the entry
				check(pretender.selector, pretender.filePath ?? filePath);
			}
		};
		checkSelectors(config);
		for (const override of Object.values(config.overrides ?? {})) {
			checkSelectors(override);
		}
		return errors;
	}
}

/** What makes the patterns of a configuration absolute. */
interface PatternResolver {
	readonly dir: string;
	readonly exclusion: (pattern: string) => string;
	readonly override: (pattern: string) => string;
}

function patternsFrom(dir: string): PatternResolver {
	const resolve = (pattern: string) => resolvePattern(dir, pattern);
	return { dir, exclusion: resolve, override: resolve };
}

/**
 * The patterns of a configuration without a file, which are about the working directory. As in `.gitignore`, a pattern of
 * `excludeFiles` without a slash (`dist`) is about every directory, and so is one of either property that starts with `**`.
 */
const PATTERNS_OF_NO_FILE: PatternResolver = {
	get dir() {
		return process.cwd();
	},
	exclusion: pattern =>
		resolvePattern(process.cwd(), pattern, slashed => !/\/(?!$)/.test(slashed) || isAnywhere(slashed)),
	override: pattern => {
		const bang = pattern.startsWith('!') ? '!' : '';
		const alternatives = braceExpand(toSlash(pattern.slice(bang.length)));
		// `{**\/*.vue,**\/*.svelte}` is about every directory as well
		if (alternatives.length === 1 || !alternatives.some(isAnywhere)) {
			return resolvePattern(process.cwd(), pattern, isAnywhere);
		}
		return `${bang}{${alternatives.map(one => (isAnywhere(one) ? one : resolveAlternative(one))).join(',')}}`;
	},
};

function isAnywhere(pattern: string): boolean {
	return /^\*\*(?:\/|$)/.test(pattern);
}

/**
 * Resolves an alternative of a brace group from the working directory. No escape of a comma is left in a group on every platform, so a
 * character of the directory that is one of a pattern is any character.
 */
function resolveAlternative(pattern: string): string {
	const dir = toSlash(process.cwd()).replaceAll(/[()*,?[\\\]{}]/g, '?');
	return (path.isAbsolute(pattern) ? pattern : path.posix.join(dir, pattern)).replace(/^[a-z]:/i, '');
}

/** @param isKept - Whether a pattern, which has slashes and no `!` prefix, is not about `dir` alone */
function resolvePattern(dir: string, pattern: string, isKept?: (slashed: string) => boolean): string {
	const bang = pattern.startsWith('!') ? '!' : '';
	const rest = pattern.slice(bang.length);
	const slashed = toSlash(rest);
	return bang + (!isRelativePath(slashed) && isKept?.(slashed) ? slashed : resolveConfigPattern(dir, rest));
}

/**
 * Resolves the paths a configuration holds against the directory of the file that
 * declares it. Once configurations from different directories are merged (`extends`), the
 * directory a relative path belongs to is no longer known, so this runs for the top level and
 * for the value of every `overrides` entry while it still is.
 *
 * Every property of a configuration that holds a path has to be resolved here: one missed is
 * resolved at the top level but left relative inside `overrides` (or the reverse), and what is
 * left relative is read from the working directory later.
 *
 * The result has no `undefined` property for what the configuration does not hold. An
 * `overrides` value is the configuration itself under `reset` mode, so an `undefined` key
 * would show up in it as a property it never had; under `merge` mode it would overwrite the
 * value the base configuration holds. `mergeConfig` leaves none in an `overrides` value for
 * the same reason.
 *
 * @template T - The configuration type: the top level, or the value of an `overrides` entry
 * @param dir - The directory that the modules and the files that `config` names are looked for from. It is the working directory
 *   for `null`, where a `filePath` of a pretender stays as it is written: an error shows it, and what reads it resolves it
 * @param patterns - What makes the patterns of `config` absolute, which can be about another directory
 * @param config - The configuration whose paths are resolved
 * @returns The configuration with the paths resolved
 */
async function resolveConfigPaths<T extends OptimizedOverrideConfig>(
	dir: string | null,
	patterns: PatternResolver,
	config: T,
): Promise<T> {
	const from = dir ?? process.cwd();
	return {
		...config,
		...(config.plugins && { plugins: await relPathToNameOrAbsPath(from, config.plugins, ['name']) }),
		...(config.parser && { parser: await relPathToNameOrAbsPath(from, config.parser) }),
		...(config.specs && { specs: await relPathToNameOrAbsPath(from, config.specs) }),
		...(config.excludeFiles && { excludeFiles: config.excludeFiles.map(patterns.exclusion) }),
		...(config.pretenders && {
			pretenders: {
				...config.pretenders,
				...(config.pretenders.files && {
					files: await relPathToNameOrAbsPath(from, config.pretenders.files),
				}),
				...(config.pretenders.imports && {
					imports: config.pretenders.imports.map(name => findPackageDirectory(name, from) ?? name),
				}),
				...(config.pretenders.scan && {
					scan: config.pretenders.scan.map(entry => ({
						...entry,
						files:
							typeof entry.files === 'string'
								? resolveGlob(patterns.dir, entry.files)
								: entry.files.map(f => resolveGlob(patterns.dir, f)),
					})),
				}),
				...(config.pretenders.globalComponents && {
					globalComponents: [config.pretenders.globalComponents]
						.flat()
						.map(f => resolveGlob(patterns.dir, f)),
				}),
				...(dir !== null &&
					config.pretenders.data && {
						data: config.pretenders.data.map(pretender =>
							rebaseHandWrittenPretenderFilePath(pretender, relPath => path.resolve(dir, relPath)),
						),
					}),
			},
		}),
	};
}

/**
 * @param nameOrPath - The file of a module, or the name of one that is in reach from here
 * @returns The directory of the file, or the working directory for what has none, such as a preset
 */
function directoryOfModule(nameOrPath: string): string {
	const file = path.isAbsolute(nameOrPath) ? nameOrPath : locateModule(nameOrPath);
	return file === null ? process.cwd() : path.dirname(file);
}

async function load(
	filePath: string,
	cache: boolean,
	referrer: string,
	isModule: boolean,
): Promise<Config | ConfigLoadError> {
	if (isModule || (!fileExists(filePath) && (await moduleExists(filePath)))) {
		const config =
			(await generalImport<Config>(filePath)) ?? new ConfigLoadError('Module is not found', filePath, referrer);
		return config;
	}
	const res = await loadConfig<Config>(filePath, !cache, referrer).catch((error: unknown) => {
		if (error instanceof ConfigLoadError) {
			return error;
		}
		throw error;
	});

	if (res instanceof ConfigLoadError) {
		return res;
	}

	return res.config;
}

class CircularReferenceError extends ReferenceError {
	name = 'CircularReferenceError';
}
