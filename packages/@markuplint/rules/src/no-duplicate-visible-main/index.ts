import type { Element } from '@markuplint/ml-core';

import { createRule, getMarkupPiece } from '@markuplint/ml-core';

import { getRepeatedElements, isAttrUnknown, isTurnedOff } from '../helpers.js';
import { getReportedNode, selectRenderedElements } from '../rendered-children.js';

import meta from './meta.js';

/**
 * A `<main>` element with the `hidden` attribute is not considered visible. One whose `hidden` attribute the markup
 * does not tell (a spread or a component whose `as` attribute names the element may set it, or a written one that the
 * markup does not tell, `isAttrUnknown`) may or may not be visible, so it is neither reported nor counted.
 *
 * One that a component renders by itself is an element of the document, and is reported on the component; two that one
 * component renders are judged in the file of the component. Two of which a render may have only one (the branches of a
 * condition) are not counted together, nor two of different trees: the content of a `template` element and a shadow
 * root are not in the document, and two components of one file are not known to be in one.
 *
 * @see https://html.spec.whatwg.org/multipage/grouping-content.html#the-main-element
 */
export default createRule<boolean, null>({
	meta: meta,
	defaultValue: true,
	defaultOptions: null,
	verify({ document, report, t }) {
		const visibleMainsOfTree = new Map<object, Element<boolean, null>[]>();

		for (const el of selectRenderedElements(document, '*')) {
			if (el.localName !== 'main' || isTurnedOff(el)) {
				continue;
			}
			const hidden = el.getAttributeNode('hidden');
			if (hidden && el.hasAttribute('hidden') ? isAttrUnknown(hidden) : el.attributeMayBeSetByCode('hidden')) {
				continue;
			}
			if (el.hasAttribute('hidden')) {
				continue;
			}
			const tree = getMarkupPiece(el);
			visibleMainsOfTree.set(tree, [...(visibleMainsOfTree.get(tree) ?? []), el]);
		}

		for (const el of [...visibleMainsOfTree.values()].flatMap(mains => getRepeatedElements(mains))) {
			if (el.rule.disabled) {
				continue;
			}
			report({
				scope: getReportedNode(el),
				message: t('There must not be more than one visible "{0*}" element in a document', 'main'),
			});
		}
	},
});
