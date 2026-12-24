import type { ElementSpec } from '../types/index.js';

import { getSpecName } from './get-spec-name.js';

/**
 * The results, for each list of specs it was searched in. A list is not told what another has:
 * `permitted-contents` searches the specs of the document plus the `tag` rules of its option, which
 * a lookup made in the specs of the document alone must not hide (nor the other way round). A list
 * that nothing refers to any more takes its results with it.
 */
const caches = new WeakMap<readonly unknown[], Map<string, any>>();

/**
 * Looks up an element specification by its local tag name and namespace. The namespace is
 * taken from `namespace` alone: a name with a prefix (`svg:circle`) is looked up as a whole
 * ({@link getSpecName}). Results are cached for subsequent lookups in the same list of specs.
 *
 * @template K - The keys of `ElementSpec` to include in the returned spec object (defaults to all keys)
 * @param specs - The array of element specifications to search
 * @param localName - The local tag name of the element
 * @param namespace - The namespace URI string, or null for HTML namespace
 * @returns The matching element specification, or null if not found
 */
export function getSpecByTagName<K extends keyof ElementSpec = keyof ElementSpec>(
	specs: readonly Pick<ElementSpec, 'name' | K>[],
	localName: string,
	namespace: string | null,
) {
	const specName = getSpecName(localName, namespace);
	if (specName === null) {
		return null;
	}
	let cache = caches.get(specs);
	if (!cache) {
		cache = new Map<string, any>();
		caches.set(specs, cache);
	}
	let spec: Pick<ElementSpec, 'name' | K> | null | undefined = cache.get(specName);
	if (spec !== undefined) {
		return spec;
	}
	spec = specs.find(spec => spec.name === specName) ?? null;
	cache.set(specName, spec);
	return spec;
}
