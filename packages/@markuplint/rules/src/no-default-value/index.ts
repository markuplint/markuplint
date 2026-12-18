import type { Attribute } from '@markuplint/ml-spec';

import { createRule, getAttrSpecs } from '@markuplint/ml-core';

import { isPlainEnum } from '../attr-eligibility.js';
import { findAttrSpec, removeAttr, toNormalizedValue } from '../helpers.js';

import meta from './meta.js';

/**
 * `defaultValue` where the spec data writes one. Otherwise the keyword that an enumerated attribute's missing value
 * default names, with the keywords that are the same state (`autocorrect=""` is the On state, as `on` is): a state
 * with no keyword (`No CORS` of `crossorigin`, the Auto state of `button[type]`) is not one, and neither is the empty
 * string as the missing value default (an empty value default, not a keyword that an author leaves out).
 *
 * An experimental attribute's missing value default is not read: the values of a proposal are open, so a keyword
 * that it calls the default may stop being one.
 *
 * @see https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#enumerated-attribute
 * > These special states are the invalid value default, the missing value default, and the empty value default.
 * @param spec - The attribute's definition
 * @returns The values that leaving the attribute out is the same as, empty where there is none
 */
function getDefaultValues(spec: Attribute): readonly string[] {
	if (spec.defaultValue) {
		return [spec.defaultValue];
	}

	if (spec.experimental || !isPlainEnum(spec.type)) {
		return [];
	}

	const state = spec.type.missingValueDefault;
	if (!state || !spec.type.enum.includes(state)) {
		return [];
	}

	const sameStates: unknown = spec.type.sameStates?.[state];
	const aliases = Array.isArray(sameStates)
		? sameStates.filter((value): value is string => typeof value === 'string')
		: [];
	return [state, ...aliases];
}

export default createRule({
	meta: meta,
	defaultSeverity: 'warning',
	async verify({ document, report, t }) {
		await document.walkOn('Attr', attr => {
			// A prop that the component may take for itself is not an attribute that the markup tells (`MLAttr#mayBeConsumed`)
			if (attr.mayBeConsumed) {
				return;
			}
			// Of two attributes of one name, the element has the other one (`no-duplicate-attr` reports this one)
			if (attr.overridden) {
				return;
			}
			const attrSpec = getAttrSpecs(attr.ownerElement, document.specs);

			if (!attrSpec) {
				return;
			}

			// The value of an attribute that is not known, or that is not output, is not the default value
			if (attr.isDynamicValue) {
				return;
			}

			const spec = findAttrSpec(attrSpec, attr);

			if (!spec) {
				return;
			}

			// An element that leaves out an inherited property takes its parent's value, not the default value, so a
			// value equal to the default value is not redundant: `<g color="red"><path color="CanvasText" /></g>`
			if (spec.inherited) {
				return;
			}

			const specDefaults = getDefaultValues(spec);

			if (specDefaults.length === 0) {
				return;
			}

			const normalizedValue = toNormalizedValue(attr.value, spec);

			if (specDefaults.some(specDefault => toNormalizedValue(specDefault, spec) === normalizedValue)) {
				report({
					scope: attr,
					line: attr.valueNode?.startLine,
					col: attr.valueNode?.startCol,
					raw: attr.valueNode?.raw,
					message: t('It is {0}', t('the {0}', 'default value')),
					fix: fixer => removeAttr(fixer, attr),
				});
			}
		});
	},
});
