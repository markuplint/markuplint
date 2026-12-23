import type { Element } from '@markuplint/ml-core';

import { createRule } from '@markuplint/ml-core';
import { getSpec } from '@markuplint/ml-spec';

import {
	getChildElementsOfEveryBranch,
	getRenderedParentElement,
	getRepeatedElements,
	isAttrUnknown,
	isTurnedOff,
} from '../helpers.js';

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

export default createRule({
	meta: meta,
	async verify({ document, report, t }) {
		await document.walkOn('Element', el => {
			const uniqueAttrs = getSpec(el, document.specs.specs)?.contentModel?.uniqueAttrs;
			if (!uniqueAttrs || uniqueAttrs.length === 0) {
				return;
			}
			for (const attrName of uniqueAttrs) {
				if (!hasKnownAttribute(el, attrName)) {
					continue;
				}
				const parent = getRenderedParentElement(el);
				if (!parent) {
					continue;
				}
				// Only report on the second (and subsequent) element that has the attribute
				const elements = getChildElementsOfEveryBranch(parent).filter(
					child =>
						child.localName === el.localName &&
						hasKnownAttribute(child, attrName) &&
						!isTurnedOff(child) &&
						getRenderedParentElement(child) === parent,
				);
				if (getRepeatedElements(elements).includes(el)) {
					report({
						scope: el,
						message: t(
							'The "{0*}" attribute must not appear on more than one "{1*}" element within the same parent',
							attrName,
							el.localName,
						),
					});
				}
			}
		});
	},
});
