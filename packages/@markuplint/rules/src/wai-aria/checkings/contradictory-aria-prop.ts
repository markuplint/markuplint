import type { Options } from '../types.js';
import type { AttrChecker, Element } from '@markuplint/ml-core';
import type { ARIAProperty, Attribute, EquivalentHtmlAttr } from '@markuplint/ml-spec';

import { isAriaTrue, isDeterminateByMarkup, isUncheckedByMarkup, isValidAriaValue } from '@markuplint/ml-spec';
import { asciiLowerCase } from '@markuplint/shared';

import { resolveAttrEligibility } from '../../attr-eligibility.js';
import { isAttrUnknown } from '../../helpers.js';

import { isSameAsNative } from './equivalent-value.js';

/**
 * Without the native attribute, only `checked` has an implicit value that
 * `aria-*="true"` (or `"mixed"`, where the element is not indeterminate) contradicts: the checkedness of the element can be in
 * opposition to `aria-checked`, where the markup tells that the element is
 * unchecked (`isUncheckedByMarkup` of `@markuplint/ml-spec`). ARIA in HTML §4.2 lets authors use
 * `aria-required`, `aria-disabled` and `aria-readonly` in place of their native
 * attributes, and forbids only the value `"false"` beside the native attribute.
 *
 * > Authors MUST NOT use the aria-checked attribute on any element where the checkedness, or the indeterminate checked value of the element can be in opposition to the current value of the aria-checked attribute.
 *
 * @see https://www.w3.org/TR/html-aria/#docconformance-attr
 */
const IMPLICIT_STATE_ATTRS: ReadonlySet<string> = new Set(['checked']);

/**
 * Beside these native attributes the ARIA attribute is forbidden whatever its value, the same one included; the
 * other rows forbid a value that differs (`aria-colspan`, `aria-rowspan`) or `"false"` (the Boolean ones).
 *
 * > Authors MUST NOT use the aria-placeholder attribute on any element which also has a placeholder attribute.
 *
 * > Authors MUST NOT use aria-valuemax on any element which also has a max attribute.
 *
 * > Authors MUST NOT use aria-valuemin on any element which also has a min attribute.
 *
 * @see https://www.w3.org/TR/html-aria/#docconformance-attr
 */
const FORBIDDEN_BESIDE_NATIVE_ATTRS: ReadonlySet<string> = new Set(['placeholder', 'max', 'min']);

/**
 * Whether the markup does not tell the value that the native attribute gives, so that no `aria-*` value is known to
 * contradict it. A keyword is given by the presence of the attribute, which a template language keeps whatever its code
 * gives (`disabled="{{ a }}"`), and not a framework (`disabled={a}`). An attribute of which any value is forbidden
 * beside (`FORBIDDEN_BESIDE_NATIVE_ATTRS`) is not asked.
 */
function isNativeValueUnknown(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<any, any>,
	equivalent: EquivalentHtmlAttr,
): boolean {
	const name = equivalent.htmlAttrName;
	const native = el.getAttributeNode(name);
	if (!native || FORBIDDEN_BESIDE_NATIVE_ATTRS.has(name)) {
		return false;
	}
	if (equivalent.value == null) {
		return isAttrUnknown(native);
	}
	return (native.isDynamicValue === true && !native.isAlwaysOutput) || el.attributeMayBeSetByCode(name);
}

/**
 * Checks whether an ARIA property's value contradicts an equivalent native
 * HTML attribute's current or implicit value.
 *
 * Many ARIA properties have equivalent HTML attributes (e.g., `aria-required`
 * and `required`). ARIA in HTML §4.2 has user agents ignore the `aria-*`
 * attribute beside its native equivalent, and forbids (MUST NOT) a value that
 * contradicts the native one, such as `aria-required="false"` beside `required`,
 * so that is a conformance violation, not merely a style preference (contrast
 * `checkingRedundantAriaProp`, which is should-level). Beside the attributes of
 * `FORBIDDEN_BESIDE_NATIVE_ATTRS` any value is forbidden. Without the native
 * attribute, only `checked` has an implicit value that `aria-*="true"`
 * contradicts (see `IMPLICIT_STATE_ATTRS`).
 *
 * @param attr - The ARIA attribute node to inspect.
 * @param propSpecs - The list of ARIA property specifications for equivalence lookup.
 * @param attrSpecs - The HTML attribute specifications for the element.
 * @returns A violation if the ARIA property contradicts an equivalent HTML attribute.
 */
export const checkingContradictoryAriaProp: AttrChecker<
	boolean,
	Options,
	{ propSpecs: readonly ARIAProperty[]; attrSpecs: readonly Attribute[] | null }
> =
	({ attr, propSpecs, attrSpecs }) =>
	t => {
		if (attr.isDynamicValue) {
			return;
		}
		const propSpec = propSpecs.find(p => p.name === attr.nameKey);
		// An editable element is not read-only, whatever element it is:
		//
		// > Authors MUST NOT set aria-readonly="true" on an element that has isContentEditable="true".
		//
		// @see https://www.w3.org/TR/html-aria/#docconformance-attr
		if (propSpec?.name === 'aria-readonly' && isAriaTrue(attr.value) && attr.ownerElement.isContentEditable) {
			// The element's own `contenteditable`, or that of the editing host it is in
			const own = attr.ownerElement.hasAttribute('contenteditable');
			return {
				scope: attr,
				message: t(
					'{0} contradicts {1}',
					t('the "{0*}" {1}', attr.name, `ARIA ${propSpec.type}`),
					own
						? t('the current "{0*}" {1}', 'contenteditable', 'attribute')
						: t('the "{0*}" {1}', 'contenteditable', 'attribute'),
				),
			};
		}
		if (!attrSpecs || !propSpec?.equivalentHtmlAttrs) {
			return;
		}
		// The zero-length string is the absent attribute, and a value that is not valid is the default
		// (`no-invalid-aria-prop-value` reports it): neither opposes a native attribute
		// The role is not asked: a value that any role takes (`mixed` of `aria-checked`) opposes a native attribute
		if (attr.value === '' || !isValidAriaValue(propSpec, attr.value, null, true)) {
			return;
		}
		for (const equivalentHtmlAttr of propSpec.equivalentHtmlAttrs) {
			// The `contenteditable` row stands for the editable state, not for the attribute: it is the branch above
			// that compares it, with `isContentEditable`.
			if (equivalentHtmlAttr.condition) {
				continue;
			}
			const htmlAttrSpec = attrSpecs.find(a => a.name === equivalentHtmlAttr.htmlAttrName);
			const eligibility = resolveAttrEligibility(equivalentHtmlAttr.htmlAttrName, attr.ownerElement, attrSpecs);
			// Skip only when the native attribute doesn't apply to this element at all
			// (unknown name or an unmet condition) — mirrors the old
			// `invalidType === 'non-existent'` check. `noUse` still proceeds: an
			// explicitly-forbidden native attribute can still be "implicit" for
			// equivalence purposes.
			if (
				eligibility.status === 'unknown' ||
				eligibility.status === 'condition-not-met' ||
				eligibility.status === 'condition-unknown'
			) {
				continue;
			}

			if (attr.ownerElement.hasAttribute(equivalentHtmlAttr.htmlAttrName)) {
				const nativeType = eligibility.status === 'ok' ? eligibility.spec.type : htmlAttrSpec?.type;
				if (
					!FORBIDDEN_BESIDE_NATIVE_ATTRS.has(equivalentHtmlAttr.htmlAttrName) &&
					isSameAsNative(
						attr.value,
						attr.ownerElement.getAttribute(equivalentHtmlAttr.htmlAttrName),
						nativeType,
						equivalentHtmlAttr.htmlAttrName,
						equivalentHtmlAttr.value,
					)
				) {
					// Redundant, not contradictory — `checkingRedundantAriaProp`'s concern.
					continue;
				}
				// An element that is not indeterminate is checked or not, so `"mixed"` contradicts `checked` whatever it says
				const isImpossibleMixed =
					equivalentHtmlAttr.htmlAttrName === 'checked' &&
					asciiLowerCase(attr.value) === 'mixed' &&
					isDeterminateByMarkup(attr.ownerElement);
				if (!isImpossibleMixed) {
					// Beside a native attribute whose presence stands for a keyword, only `"false"` contradicts it (a keyword as
					// browsers read it)
					if (equivalentHtmlAttr.value != null && asciiLowerCase(attr.value) !== 'false') {
						continue;
					}
					if (isNativeValueUnknown(attr.ownerElement, equivalentHtmlAttr)) {
						continue;
					}
				}
				return {
					scope: attr,
					message: t(
						'{0} contradicts {1}',
						t('the "{0*}" {1}', attr.name, `ARIA ${propSpec.type}`),
						t('the current "{0*}" {1}', equivalentHtmlAttr.htmlAttrName, 'attribute'),
					),
				};
			} else if (
				IMPLICIT_STATE_ATTRS.has(equivalentHtmlAttr.htmlAttrName) &&
				!equivalentHtmlAttr.isNotStrictEquivalent &&
				htmlAttrSpec?.type === 'Boolean' &&
				(isAriaTrue(attr.value) ||
					(asciiLowerCase(attr.value) === 'mixed' && isDeterminateByMarkup(attr.ownerElement))) &&
				isUncheckedByMarkup(attr.ownerElement)
			) {
				return {
					scope: attr,
					message: t(
						'{0} contradicts {1}',
						t('the "{0*}" {1}', attr.name, `ARIA ${propSpec.type}`),
						t('the implicit "{0*}" {1}', equivalentHtmlAttr.htmlAttrName, 'attribute'),
					),
				};
			}
		}
	};
