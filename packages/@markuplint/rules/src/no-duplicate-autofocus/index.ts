import type { Element } from '@markuplint/ml-core';

import { createRule, getMarkupPiece } from '@markuplint/ml-core';

import { getRepeatedElements, isAttrUnknown, isTurnedOff } from '../helpers.js';
import { getReportedNode, selectRenderedElements } from '../rendered-children.js';

import meta from './meta.js';

/**
 * The HTML Living Standard scopes autofocus uniqueness to the nearest ancestor
 * autofocus scoping root element — the element itself if it is a `dialog` or
 * has a `popover` attribute, otherwise the nearest such ancestor, otherwise the
 * document as a whole. Two `autofocus` elements only conflict when they share
 * the same scoping root; two `dialog`/`popover` elements can each carry their
 * own `autofocus` target without conflict.
 *
 * The content of a `template` element and a shadow root are not in the document, and each component of a file that has
 * two is taken as a document of its own (`getMarkupPiece` of `@markuplint/ml-core`): the tree of the element stands for
 * the document.
 *
 * A `popover` attribute that the markup does not tell (a spread may set it, a component whose `as` attribute names
 * the element may set it or take it for itself) leaves the scoping root not known: `null`. So does a place that the markup
 * does not tell (the content of a `<template x-teleport>` of Alpine.js), which may be in a `dialog`.
 *
 * @see https://html.spec.whatwg.org/multipage/interaction.html#the-autofocus-attribute
 */
function getAutofocusScopingRoot(el: Element<boolean, null>): object | null {
	// The walk of `closest`: the element itself, then its ancestors in its tree
	let current: Element<boolean, null> | null = el;
	while (current?.is(current.ELEMENT_NODE)) {
		const state = current.matchState('dialog, [popover]');
		if (state === 'unknown') {
			return null;
		}
		if (state === 'matched') {
			const popover = current.getAttributeNode('popover');
			// A popover that the markup does not tell (`isAttrUnknown`: a value known only when it is rendered, a prop
			// that the component may take for itself, one that a spread may override) may make it a popover
			if (current.localName !== 'dialog' && popover && isAttrUnknown(popover)) {
				return null;
			}
			return current;
		}
		current = current.treeParentElement;
	}
	return el.isRenderedElsewhere ? null : getMarkupPiece(el);
}

/**
 * An element that a component renders by itself is one of the document, and is reported on the component; two that one
 * component renders are judged in the file of the component. Two of which a render may have only one (the branches of a
 * condition) do not conflict.
 */
export default createRule<boolean, null>({
	meta: meta,
	defaultValue: true,
	defaultOptions: null,
	verify({ document, report, t }) {
		const elementsOfScopingRoot = new Map<object, Element<boolean, null>[]>();

		for (const el of selectRenderedElements(document, '*')) {
			const autofocus = el.getAttributeNode('autofocus');
			// An autofocus that the markup does not tell is not known to be there
			if (!autofocus || !el.hasAttribute('autofocus') || isAttrUnknown(autofocus) || isTurnedOff(el)) {
				continue;
			}
			const scopingRoot = getAutofocusScopingRoot(el);
			// Which autofocus it conflicts with is not known
			if (!scopingRoot) {
				continue;
			}

			elementsOfScopingRoot.set(scopingRoot, [...(elementsOfScopingRoot.get(scopingRoot) ?? []), el]);
		}

		for (const el of [...elementsOfScopingRoot.values()].flatMap(elements => getRepeatedElements(elements))) {
			if (el.rule.disabled) {
				continue;
			}
			report({
				scope: getReportedNode(el),
				message: t('The "{0*}" attribute must be unique in the document', 'autofocus'),
			});
		}
	},
});
