import type { Element } from '@markuplint/ml-core';

import { createRule } from '@markuplint/ml-core';

import { getRepeatedElements, isAttrUnknown, isTurnedOff } from '../helpers.js';

import meta from './meta.js';

/**
 * The HTML Living Standard scopes autofocus uniqueness to the nearest ancestor
 * autofocus scoping root element — the element itself if it is a `dialog` or
 * has a `popover` attribute, otherwise the nearest such ancestor, otherwise the
 * document as a whole. Two `autofocus` elements only conflict when they share
 * the same scoping root; two `dialog`/`popover` elements can each carry their
 * own `autofocus` target without conflict.
 *
 * A `popover` attribute that the markup does not tell (a spread may set it, a component whose `as` attribute names
 * the element may set it or take it for itself) leaves the scoping root not known: `'unknown'`.
 *
 * @see https://html.spec.whatwg.org/multipage/interaction.html#the-autofocus-attribute
 */
function getAutofocusScopingRoot(el: Element<boolean, null>): Element<boolean, null> | null | 'unknown' {
	// The walk of `closest`: the element itself, then its ancestors in its tree
	let current: Element<boolean, null> | null = el;
	while (current?.is(current.ELEMENT_NODE)) {
		const state = current.matchState('dialog, [popover]');
		if (state === 'unknown') {
			return 'unknown';
		}
		if (state === 'matched') {
			const popover = current.getAttributeNode('popover');
			// A popover that the markup does not tell (`isAttrUnknown`: a value known only when it is rendered, a prop
			// that the component may take for itself, one that a spread may override) may make it a popover
			if (current.localName !== 'dialog' && popover && isAttrUnknown(popover)) {
				return 'unknown';
			}
			return current;
		}
		current = current.treeParentElement;
	}
	return null;
}

export default createRule<boolean, null>({
	meta: meta,
	defaultValue: true,
	defaultOptions: null,
	async verify({ document, report, t }) {
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		const autofocusElements: Element<boolean, null>[] = [];

		await document.walkOn(
			'Element',
			el => {
				const autofocus = el.getAttributeNode('autofocus');
				// An autofocus that the markup does not tell is not known to be there
				if (autofocus && el.hasAttribute('autofocus') && !isAttrUnknown(autofocus) && !isTurnedOff(el)) {
					autofocusElements.push(el);
				}
			},
			false,
		);

		const elementsOfScopingRoot = new Map<Element<boolean, null> | null, Element<boolean, null>[]>();

		for (const el of autofocusElements) {
			const scopingRoot = getAutofocusScopingRoot(el);
			// Which autofocus it conflicts with is not known
			if (scopingRoot === 'unknown') {
				continue;
			}

			elementsOfScopingRoot.set(scopingRoot, [...(elementsOfScopingRoot.get(scopingRoot) ?? []), el]);
		}

		for (const el of [...elementsOfScopingRoot.values()].flatMap(elements => getRepeatedElements(elements))) {
			if (el.rule.disabled) {
				continue;
			}
			report({
				scope: el,
				message: t('The "{0*}" attribute must be unique in the document', 'autofocus'),
			});
		}
	},
});
