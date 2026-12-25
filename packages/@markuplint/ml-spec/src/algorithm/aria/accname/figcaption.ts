/* eslint-disable @typescript-eslint/prefer-readonly-parameter-types -- AccnameElement wraps mutable DOM types */

import type { AccnameElement, AccnameNode, AccnameResolver } from './types.js';

import { hasText } from '@markuplint/shared';

import { ELEMENT_NODE, TEXT_NODE, XHTML_NAMESPACE } from '../../../const/index.js';
import { getAccessibilityParentElement, isRenderedAway, rendersUnknownElement } from '../../dom/tree-boundary.js';
import { getChildNodes } from './helpers.js';

/**
 * The `figcaption` that names an `img` which has neither an `alt` nor a `title` attribute (an empty one is
 * specified too).
 *
 * > If the accessible name is still empty and there are no alt or title attributes, and the img is a descendant of a figure element with a child figcaption but no other non-whitespace flow content descendants, then use the text equivalent computation of the figcaption element's subtree.
 *
 * A wrapper of the `img` (`picture`, `a`) is a flow content descendant as well, so only an `img` that is a child
 * of the `figure` is named, which is also what the HTML Standard requires of an `img` that has no `alt`. What the
 * markup does not tell (a component whose output is not known, code) is not counted: the image is not taken as
 * unnamed because of what may render nothing.
 *
 * @see https://w3c.github.io/html-aam/#img-element-accessible-name-computation
 * @see https://html.spec.whatwg.org/multipage/images.html#unknown-images
 * @param el - An element
 * @param resolver - The resolver of the environment
 * @returns The `figcaption`, or `null` if the element is not named by one
 */
export function findNamingFigcaption(el: AccnameElement, resolver: AccnameResolver): AccnameElement | null {
	if (
		el.localName !== 'img' ||
		el.namespaceURI !== XHTML_NAMESPACE ||
		el.hasAttribute('alt') ||
		el.hasAttribute('title')
	) {
		return null;
	}
	const figure = getAccessibilityParentElement(el);
	if (figure?.localName !== 'figure' || figure.namespaceURI !== XHTML_NAMESPACE) {
		return null;
	}
	let figcaption: AccnameElement | null = null;
	for (const node of getRenderedNodes(figure, resolver)) {
		if (node.nodeType === TEXT_NODE) {
			if (hasText(node.textContent)) {
				return null;
			}
		} else if (node.nodeType === ELEMENT_NODE) {
			const child = node as AccnameElement;
			if (child === el || rendersUnknownElement(child)) {
				continue;
			}
			if (child.localName !== 'figcaption' || child.namespaceURI !== XHTML_NAMESPACE) {
				return null;
			}
			figcaption ??= child;
		}
	}
	return figcaption;
}

/**
 * The child nodes that `el` renders, what is rendered away ({@link isRenderedAway}) replaced by what it holds.
 */
function getRenderedNodes(el: AccnameElement, resolver: AccnameResolver): AccnameNode[] {
	return [...getChildNodes(el, resolver)].flatMap(node =>
		node.nodeType === ELEMENT_NODE && isRenderedAway(node)
			? getRenderedNodes(node as AccnameElement, resolver)
			: [node],
	);
}
