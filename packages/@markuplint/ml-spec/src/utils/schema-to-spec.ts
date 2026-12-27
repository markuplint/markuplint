import type { ElementSpec, ExtendedSpec, MLMLSpec, Attribute } from '../types/index.js';
import type { LiteralValueDeclaration, LiteralValues, LiteralValueTable } from '@markuplint/ml-ast';

import { mergeArray } from './merge-array.js';

/**
 * Merges an HTML-spec schema with zero or more extended spec schemas into a single
 * unified specification. Extended specs can add or override global attributes,
 * ARIA definitions, content models, and element specifications.
 *
 * Ex: `@markuplint/html-spec` + `{ specs: { "\\.vue$": "@markuplint/vue-spec" } }` in configure files.
 *
 * The merge is an additive overlay with silent, unconditional override: later
 * specs win, and there is deliberately no conflict detection and no provenance
 * tracking in the merged result. Framework specs exist precisely to relax or
 * extend base HTML constraints (e.g. React's `dangerouslySetInnerHTML`, Vue's
 * `v-if`), so every key collision with the base spec is treated as a
 * deliberate decision by the `ExtendedSpec` author — an extension that
 * unintentionally weakens a base constraint is not flagged anywhere.
 *
 * `def['#globalAttrs']['#extends']` stays its own category (it is not folded into
 * `#HTMLGlobalAttrs`). `getAttrSpecs` always merges that category after the
 * element's selected global groups, so framework attributes apply in every
 * namespace — including SVG and MathML, which do not select `#HTMLGlobalAttrs` —
 * and a same-named HTML global (e.g. React's `contenteditable` with `inherit`)
 * is still overridden. Stamping `#extends` onto every element's `globalAttrs`
 * would allocate a new `specs` array for an `#extends`-only extension and cool
 * those caches; keeping it only under `def` does not.
 *
 * The merged spec shares the base spec's own `specs` array, `def['#contentModels']` object and the definitions of
 * `def['#aria']` for as long as no extension changes them (it is a shallow copy; an extension that adds element specs,
 * content models or ARIA definitions gets a new one). `getARIA`, `contentModelCategoryToTagNames` and
 * `getPermittedRoles` cache by the identity of these three, so that the caches stay warm across documents when there is
 * no extension, and a copy of any of them would cool them for every file.
 * `schema-to-spec.spec.ts` pins which extensions keep them.
 *
 * @see https://github.com/markuplint/markuplint/issues/3893
 *
 * @param schemas - A tuple where the first element is the base `MLMLSpec` and subsequent elements are extended specs to merge
 * @returns The merged specification combining the base spec with all extensions
 */
export function schemaToSpec(schemas: readonly [MLMLSpec, ...ExtendedSpec[]]) {
	const [main, ...extendedSpecs] = schemas;
	const result = { ...main };
	for (const extendedSpec of extendedSpecs) {
		if (extendedSpec.cites) {
			result.cites = [...(result.cites ?? []), ...extendedSpec.cites];
		}
		if (extendedSpec.def) {
			const def = { ...result.def };
			if (extendedSpec.def['#globalAttrs']?.['#extends']) {
				const gAttrs = {
					...def['#globalAttrs'],
					'#extends': {
						...def['#globalAttrs']?.['#extends'],
						...extendedSpec.def['#globalAttrs']?.['#extends'],
					},
				};
				def['#globalAttrs'] = gAttrs;
			}
			if (extendedSpec.def['#aria']) {
				def['#aria'] = {
					'1.1': {
						roles: mergeArray(def['#aria']['1.1'].roles, extendedSpec.def['#aria']['1.1'].roles),
						props: mergeArray(def['#aria']['1.1'].props, extendedSpec.def['#aria']['1.1'].props),
						graphicsRoles: mergeArray(
							def['#aria']['1.1'].graphicsRoles,
							extendedSpec.def['#aria']['1.1'].graphicsRoles,
						),
						dpubRoles: mergeArray(
							def['#aria']['1.1'].dpubRoles,
							extendedSpec.def['#aria']['1.1'].dpubRoles,
						),
					},
					'1.2': {
						roles: mergeArray(def['#aria']['1.2'].roles, extendedSpec.def['#aria']['1.2'].roles),
						props: mergeArray(def['#aria']['1.2'].props, extendedSpec.def['#aria']['1.2'].props),
						graphicsRoles: mergeArray(
							def['#aria']['1.2'].graphicsRoles,
							extendedSpec.def['#aria']['1.2'].graphicsRoles,
						),
						dpubRoles: mergeArray(
							def['#aria']['1.2'].dpubRoles,
							extendedSpec.def['#aria']['1.2'].dpubRoles,
						),
					},
					'1.3': {
						roles: mergeArray(def['#aria']['1.3'].roles, extendedSpec.def['#aria']['1.3'].roles),
						props: mergeArray(def['#aria']['1.3'].props, extendedSpec.def['#aria']['1.3'].props),
						graphicsRoles: mergeArray(
							def['#aria']['1.3'].graphicsRoles,
							extendedSpec.def['#aria']['1.3'].graphicsRoles,
						),
						dpubRoles: mergeArray(
							def['#aria']['1.3'].dpubRoles,
							extendedSpec.def['#aria']['1.3'].dpubRoles,
						),
					},
				};
			}
			if (extendedSpec.def['#contentModels']) {
				const models = { ...def['#contentModels'] };
				const keys = new Set([
					...Object.keys(def['#contentModels']),
					...Object.keys(extendedSpec.def['#contentModels']),
				]) as Set<keyof (typeof def)['#contentModels']>;
				for (const modelName of keys) {
					const mainModel = def['#contentModels'][modelName];
					const exModel = extendedSpec.def['#contentModels'][modelName];
					models[modelName] = [...(mainModel ?? []), ...(exModel ?? [])];
				}
				def['#contentModels'] = models;
			}
			result.def = def;
		}
		if (extendedSpec.directivePatterns) {
			result.directivePatterns = [...(result.directivePatterns ?? []), ...extendedSpec.directivePatterns];
		}
		if (extendedSpec.movedToHead) {
			result.movedToHead = [...(result.movedToHead ?? []), ...extendedSpec.movedToHead];
		}
		if (extendedSpec.acceptedAttrNames != null) {
			result.acceptedAttrNames = extendedSpec.acceptedAttrNames;
		}
		if (extendedSpec.templateContent != null) {
			result.templateContent = extendedSpec.templateContent;
		}
		if (extendedSpec.literalValues) {
			result.literalValues = mergeLiteralValues(result.literalValues, extendedSpec.literalValues);
		}
		if (extendedSpec.specs) {
			const exSpecs = [...extendedSpec.specs];
			const specs: ElementSpec[] = [];
			for (const elSpec of result.specs) {
				const tagName = elSpec.name.toLowerCase();
				const index = exSpecs.findIndex(spec => spec.name.toLowerCase() === tagName);
				if (index === -1) {
					specs.push(elSpec);
					continue;
				}
				const exSpec = exSpecs.splice(index, 1)[0];
				// A base spec that has no categories (`@markuplint/html-spec` writes none) keeps the
				// key off the element unless an extension sets it
				const categories =
					elSpec.categories || exSpec?.categories
						? mergeArray(elSpec.categories ?? [], exSpec?.categories)
						: undefined;
				specs.push({
					...elSpec,
					...exSpec,
					globalAttrs: {
						...elSpec.globalAttrs,
						...exSpec?.globalAttrs,
					},
					attributes: mergeAttrSpec(elSpec.attributes, exSpec?.attributes),
					...(categories && { categories }),
				});
			}

			result.specs = specs;
		}
	}

	return result;
}

function mergeAttrSpec(
	std: Readonly<Record<string, Attribute>>,
	ex: Readonly<Record<string, Partial<Attribute>>> = {},
): Record<string, Readonly<Attribute>> {
	const result: Record<string, Attribute> = {};
	const keys = [...new Set([...Object.keys(std), ...Object.keys(ex)])];
	for (const key of keys) {
		const _std = std[key]!;
		const _ex = ex[key];
		result[key] = {
			..._std,
			..._ex,
		};
	}
	return result;
}

/**
 * Merges the `literalValues` of two specs by kind of attribute, by attribute name and by key; the
 * later spec wins on a key that both have. `customElements` is merged the same way.
 */
function mergeLiteralValues(
	base: LiteralValueDeclaration | undefined,
	ex: LiteralValueDeclaration,
): LiteralValueDeclaration {
	const { customElements: baseCustomElements, ...baseTable } = base ?? {};
	const { customElements: exCustomElements, ...exTable } = ex;
	return {
		...mergeLiteralValueTable(baseTable, exTable),
		...(baseCustomElements || exCustomElements
			? { customElements: mergeLiteralValueTable(baseCustomElements, exCustomElements) }
			: {}),
	};
}

function mergeLiteralValueTable(base: LiteralValueTable = {}, ex: LiteralValueTable = {}): LiteralValueTable {
	const { attrs: baseAttrs, ...baseKinds } = base;
	const { attrs: exAttrs, ...exKinds } = ex;
	const attrs: Record<string, LiteralValues> = { ...baseAttrs };
	for (const [name, values] of Object.entries(exAttrs ?? {})) {
		attrs[name] = { ...baseAttrs?.[name], ...values };
	}
	return {
		...mergeLiteralValueKinds(baseKinds, exKinds),
		...(baseAttrs || exAttrs ? { attrs } : {}),
	};
}

type LiteralValueKinds = Omit<LiteralValueTable, 'attrs'>;

function mergeLiteralValueKinds(base: LiteralValueKinds, ex: LiteralValueKinds): LiteralValueKinds {
	const result: Record<string, LiteralValues> = { ...base };
	for (const [kind, values] of Object.entries(ex)) {
		result[kind] = { ...result[kind], ...values };
	}
	return result;
}
