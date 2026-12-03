import type { MLMLSpec, Attribute } from '../types/index.js';
import type { NamespaceURI } from '@markuplint/ml-ast';

import { resolveNamespace } from './resolve-namespace.js';

const cacheBySchema = new WeakMap<MLMLSpec, Map<string, readonly Attribute[] | null>>();

/**
 * Retrieves the merged attribute specifications for an element identified by its local name
 * and namespace. Combines global attributes from the relevant categories with the element's
 * own attribute definitions. When `def['#globalAttrs']['#extends']` is present, it is
 * applied after those categories and before the element's own attributes, in every
 * namespace: SVG and MathML do not select `#HTMLGlobalAttrs`, so folding framework
 * attributes into that group alone would drop them there, and applying `#extends`
 * last among globals keeps a same-named HTML global overridden.
 *
 * Results are cached per schema object and namespace-qualified element name, so alternating
 * between two schemas for the same element name cannot return the other schema's result.
 *
 * @param localName - The local tag name of the element
 * @param namespace - The namespace URI of the element, or null for HTML namespace
 * @param schema - The full markup language specification containing attribute definitions
 * @returns A sorted array of attribute specifications for the element, or null if the element is not found in the schema
 */
export function getAttrSpecs(localName: string, namespace: NamespaceURI | null, schema: MLMLSpec) {
	const { localNameWithNS } = resolveNamespace(localName, namespace ?? undefined);

	let cacheMap = cacheBySchema.get(schema);
	if (!cacheMap) {
		cacheMap = new Map();
		cacheBySchema.set(schema, cacheMap);
	}

	const cache = cacheMap.get(localNameWithNS);

	if (cache !== undefined) {
		return cache;
	}

	const elSpec = schema.specs.find(spec => spec.name === localNameWithNS);
	if (!elSpec) {
		cacheMap.set(localNameWithNS, null);
		return null;
	}

	const globalAttrs = schema.def['#globalAttrs'];
	let attrs: Record<string, Partial<Attribute>> = {};

	for (const catName of Object.keys(elSpec.globalAttrs)) {
		// @ts-ignore
		const catAttrs: boolean | string[] = elSpec.globalAttrs[catName];
		if (catAttrs === false) {
			continue;
		}
		if (typeof catAttrs === 'boolean') {
			const global = globalAttrs[catName];
			attrs = {
				...attrs,
				...global,
			};
			continue;
		}
		if (Array.isArray(catAttrs)) {
			const global = globalAttrs[catName];
			if (!global) {
				continue;
			}
			for (const selectedName of catAttrs) {
				const selected = global[selectedName];
				attrs[selectedName] = {
					...attrs[selectedName],
					...selected,
				};
			}
			continue;
		}
	}

	const extended = globalAttrs['#extends'];
	if (extended) {
		attrs = {
			...attrs,
			...extended,
		};
	}

	for (const attrName of Object.keys(elSpec.attributes)) {
		const attr = elSpec.attributes[attrName];
		if (!attr) {
			continue;
		}

		const current = attrs[attrName];

		attrs[attrName] = {
			description: '',
			...current,
			...attr,
		};
	}

	const attrList = Object.keys(attrs)
		.map<Attribute>(name => {
			const attr = attrs[name];
			return { name, type: 'Any', ...attr };
		})
		.toSorted(nameCompare);

	cacheMap.set(localNameWithNS, attrList);
	return attrList;
}

type HasName = { readonly name: string };

/**
 * Compares two items by name in a case-insensitive manner, suitable for use as
 * a sort comparator. Accepts either objects with a `name` property or plain strings.
 *
 * @param a - The first item to compare (object with `name` property or a string)
 * @param b - The second item to compare (object with `name` property or a string)
 * @returns A negative number if `a` comes before `b`, positive if after, or 0 if equal
 */
export function nameCompare(a: HasName | string, b: HasName | string) {
	const nameA = typeof a === 'string' ? a : a.name.toUpperCase();
	const nameB = typeof b === 'string' ? b : b.name.toUpperCase();
	if (nameA < nameB) {
		return -1;
	}
	if (nameA > nameB) {
		return 1;
	}
	return 0;
}
