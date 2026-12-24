import type { Element } from '@markuplint/ml-core';

import { createRule } from '@markuplint/ml-core';
import { getSpec } from '@markuplint/ml-spec';

import { getRepeatedElements, isAttrUnknown, isTurnedOff } from '../helpers.js';
import { getRenderedSiblings, getReportedNode, selectRenderedElements } from '../rendered-children.js';

import meta from './meta.js';

/**
 * Whether the element is known to have the attribute: one that the markup does not tell (`isAttrUnknown`) may not be
 * there, so it neither is reported nor makes another element a duplicate.
 *
 * @param el - The element
 * @param name - The name of the attribute
 * @returns `true` if the markup tells that the element has it
 */
function hasKnownAttribute(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<any, any>,
	name: string,
): boolean {
	const attr = el.getAttributeNode(name);
	return !!attr && el.hasAttribute(name) && !isAttrUnknown(attr);
}

/**
 * The siblings are those that are rendered next to the element: what a component renders by itself next to the children
 * given to it is one, and is reported on the component. Two of which a render may have only one (the branches of a
 * condition) are not compared, nor two that one component renders, which are judged in the file of the component.
 */
export default createRule({
	meta: meta,
	verify({ document, report, t }) {
		for (const el of selectRenderedElements(document, '*')) {
			const uniqueAttrs = getSpec(el, document.specs.specs)?.contentModel?.uniqueAttrs;
			if (!uniqueAttrs || uniqueAttrs.length === 0 || el.rule.disabled) {
				continue;
			}
			for (const attrName of uniqueAttrs) {
				if (!hasKnownAttribute(el, attrName)) {
					continue;
				}
				// Only report on the second (and subsequent) element that has the attribute
				const elements = getRenderedSiblings(el).filter(
					sibling =>
						sibling.is(sibling.ELEMENT_NODE) &&
						sibling.localName === el.localName &&
						hasKnownAttribute(sibling, attrName) &&
						!isTurnedOff(sibling),
				) as Element<any, any>[];
				if (getRepeatedElements(elements).includes(el)) {
					report({
						scope: getReportedNode(el),
						message: t(
							'The "{0*}" attribute must not appear on more than one "{1*}" element within the same parent',
							attrName,
							el.localName,
						),
					});
				}
			}
		}
	},
});
