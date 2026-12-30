import type { PluginConfig } from '@markuplint/ml-config';
import type { Plugin, PluginCreator } from '@markuplint/ml-core';

import { isDeepStrictEqual } from 'node:util';

import { log } from './debug.js';
import { generalImport } from './general-import.js';
import { nameOfModule } from './resolve-module.js';

const pLog = log.extend('resolve-plugins');

/** By the name or the path of the module: each `settings` make another plugin of it */
const cache = new Map<string, { readonly settings: unknown; readonly plugin: Plugin | ReferenceError }[]>();

/**
 * Loads the plugins that a configuration names.
 *
 * @param pluginPaths - The names, or the absolute paths, in the order of the configurations that were merged. Two configurations
 *   of a monorepo can reach two copies of the package that both name. Only the copy of the later one is loaded, as a rule would run
 *   twice otherwise, and with the `settings` of the earlier one unless it has its own, as `mergeConfig` merges those of one copy
 * @returns The plugins, with the name or the path of the module of each, and the errors
 */
export async function resolvePlugins(pluginPaths?: readonly (string | PluginConfig)[]): Promise<{
	plugins: Plugin[];
	sources: ReadonlyMap<Plugin, string>;
	errors: ReferenceError[];
}> {
	const sources = new Map<Plugin, string>();
	if (!pluginPaths) {
		return {
			plugins: [],
			sources,
			errors: [],
		};
	}

	const configs = new Map<string, PluginConfig>();
	for (const given of pluginPaths) {
		const config = typeof given === 'string' ? { name: given } : given;
		const written = nameOfModule(config.name);
		// A `#name` is another module in each `package.json`
		const name = written && !written.startsWith('#') ? written : config.name;
		configs.set(name, { ...(typeof given === 'string' && { settings: {} }), ...configs.get(name), ...config });
	}
	const imported = await Promise.all(
		[...configs.values()].map(async config => [config.name, await importPlugin(config)] as const),
	);

	const plugins: Plugin[] = [];
	const errors: ReferenceError[] = [];

	for (const [source, item] of imported) {
		if (item instanceof ReferenceError) {
			errors.push(item);
		} else {
			plugins.push(item);
			sources.set(item, source);
		}
	}

	return {
		plugins,
		sources,
		errors,
	};
}

export function cacheClear() {
	cache.clear();
}

async function importPlugin(config: PluginConfig): Promise<Plugin | ReferenceError> {
	const find = () =>
		cache.get(config.name)?.find(({ settings }) => isDeepStrictEqual(settings, config.settings))?.plugin;
	const cached = find();
	if (cached) {
		pLog('Return from cache: %s', config.name);
		return cached;
	}
	const store = <T extends Plugin | ReferenceError>(plugin: T) => {
		cache.set(config.name, [...(cache.get(config.name) ?? []), { settings: config.settings, plugin }]);
		return plugin;
	};

	const pluginCreator = await generalImport<PluginCreator<any>>(config.name);

	if (!pluginCreator) {
		const error = new ReferenceError(`Plugin not found: ${nameOfModule(config.name) ?? config.name}`);
		pLog('Error: %s', error.message);
		return store(error);
	}

	let name = nameOfModule(config.name) ?? config.name;
	let plugin: Plugin | null = null;

	if (typeof pluginCreator.create === 'function' || pluginCreator?.name) {
		plugin = {
			name: pluginCreator.name,
			...pluginCreator.create(config.settings),
		};
		name = plugin.name ?? name;
	} else {
		pLog('Invalid plugin: %s', config.name);
	}

	name = name
		.toLowerCase()
		.replace(/^(?:markuplint-rule-|@markuplint\/rule-)/i, '')
		.replaceAll(/\s+|[./\\]/g, '-');

	return find() ?? store({ ...plugin, name });
}
