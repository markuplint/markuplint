import type { Element } from '@markuplint/ml-core';

import { createRule } from '@markuplint/ml-core';

import { isAttrUnknown } from '../helpers.js';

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
			const elSpec = document.specs.specs.find(s => s.name === el.localName);
			const uniqueAttrs = elSpec?.contentModel?.uniqueAttrs;
			if (!uniqueAttrs || uniqueAttrs.length === 0) {
				return;
			}
			for (const attrName of uniqueAttrs) {
				if (!hasKnownAttribute(el, attrName)) {
					continue;
				}
				const parent = el.parentElement;
				if (!parent) {
					continue;
				}
				// Only report on the second (and subsequent) element that has the attribute
				const precedingSiblings = [...parent.children];
				const elIndex = precedingSiblings.indexOf(el);
				const hasPrecedingDuplicate = precedingSiblings
					.slice(0, elIndex)
					.some(child => child.localName === el.localName && hasKnownAttribute(child, attrName));
				if (hasPrecedingDuplicate) {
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
