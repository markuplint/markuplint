import type { Element } from '@markuplint/ml-core';

import { createRule } from '@markuplint/ml-core';

import { getRepeatedElements, isAttrUnknown, isTurnedOff } from '../helpers.js';

import meta from './meta.js';

/**
 * A `<main>` element with the `hidden` attribute is not considered visible. One whose `hidden` attribute the markup
 * does not tell (a spread or a component whose `as` attribute names the element may set it, or a written one that the
 * markup does not tell, `isAttrUnknown`) may or may not be visible, so it is neither reported nor counted.
 *
 * @see https://html.spec.whatwg.org/multipage/grouping-content.html#the-main-element
 */
export default createRule<boolean, null>({
	meta: meta,
	defaultValue: true,
	defaultOptions: null,
	async verify({ document, report, t }) {
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		const visibleMains: Element<boolean, null>[] = [];

		await document.walkOn(
			'Element',
			el => {
				if (el.localName !== 'main' || isTurnedOff(el)) {
					return;
				}
				const hidden = el.getAttributeNode('hidden');
				if (
					hidden && el.hasAttribute('hidden') ? isAttrUnknown(hidden) : el.attributeMayBeSetByCode('hidden')
				) {
					return;
				}
				if (!el.hasAttribute('hidden')) {
					visibleMains.push(el);
				}
			},
			false,
		);

		for (const el of getRepeatedElements(visibleMains)) {
			if (el.rule.disabled) {
				continue;
			}
			report({
				scope: el,
				message: t('There must not be more than one visible "{0*}" element in a document', 'main'),
			});
		}
	},
});
