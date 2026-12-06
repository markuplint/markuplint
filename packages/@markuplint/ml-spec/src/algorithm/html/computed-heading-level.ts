import { XHTML_NAMESPACE } from '../../const/dom.js';
import { getTreeParentElement, isShadowRoot } from '../dom/tree-boundary.js';

import { parseNonNegativeInteger } from './select-display-size.js';

/**
 * What the heading-offset walk reads: a DOM `Element`, and `MLElement` of `@markuplint/ml-core`.
 * The walk follows the HTML tree (and a shadow root to its host), not the flat tree: `headingoffset`
 * on a slot that takes a light child is not an ancestor in the sense of the HTML algorithm.
 */
type HeadingOffsetElement = {
	readonly localName: string;
	readonly namespaceURI: string | null;
	readonly parentElement: HeadingOffsetElement | null;
	getAttribute(qualifiedName: string): string | null;
	hasAttribute(qualifiedName: string): boolean;
	getRootNode?(): unknown;
};

const HEADING_RANK: Readonly<Record<string, number>> = {
	h1: 1,
	h2: 2,
	h3: 3,
	h4: 4,
	h5: 5,
	h6: 6,
};

/**
 * Why this is not {@link getComposedParentElement}: the HTML heading-offset algorithm walks the
 * element tree and a shadow root to its host, not the flat tree. Following a slot that takes a
 * light child would treat `headingoffset` on that slot as an ancestor, which the HTML steps do not.
 *
 * @see https://html.spec.whatwg.org/multipage/sections.html#get-an-element%27s-computed-heading-offset
 */
function getHeadingOffsetParent(el: HeadingOffsetElement): HeadingOffsetElement | null {
	const parent = getTreeParentElement(el);
	if (parent) {
		return parent;
	}
	const root = el.getRootNode?.();
	if (isShadowRoot<HeadingOffsetElement>(root)) {
		return root.host;
	}
	return null;
}

function isHTMLElement(el: HeadingOffsetElement): boolean {
	return el.namespaceURI === XHTML_NAMESPACE;
}

/**
 * The sum of `headingoffset` values along the inclusive HTML ancestors of an element, stopping
 * after an ancestor that has `headingreset`. This is the HTML computed heading offset: it is an
 * input to the HTML outline's heading level, and is not the accessibility-exposed level. Explicit
 * `aria-level` is never read here; the implicit `aria-level` of a native heading remains its rank
 * under the current HTML-AAM / ARIA in HTML.
 *
 * A value that fails the rules for parsing non-negative integers contributes 0, as the algorithm
 * only adds a parsed result that is not an error — author-conformance range failures are not
 * forced to zero beyond that parse.
 *
 * @param el - The element to start from (any element; typically a heading)
 * @returns The non-negative offset
 * @see https://html.spec.whatwg.org/multipage/sections.html#get-an-element%27s-computed-heading-offset
 * @see https://w3c.github.io/html-aam/#el-h1-h6
 */
export function getComputedHeadingOffset(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: HeadingOffsetElement,
): number {
	let offset = 0;
	let inclusiveAncestor: HeadingOffsetElement | null = el;
	while (inclusiveAncestor) {
		let nextOffset = 0;
		if (isHTMLElement(inclusiveAncestor) && inclusiveAncestor.hasAttribute('headingoffset')) {
			const parsed = parseNonNegativeInteger(inclusiveAncestor.getAttribute('headingoffset'));
			if (parsed !== null) {
				nextOffset = parsed;
			}
		}
		offset += nextOffset;
		if (isHTMLElement(inclusiveAncestor) && inclusiveAncestor.hasAttribute('headingreset')) {
			return offset;
		}
		inclusiveAncestor = getHeadingOffsetParent(inclusiveAncestor);
	}
	return offset;
}

/**
 * The HTML computed heading level of an `h1`–`h6` element: its native rank plus
 * {@link getComputedHeadingOffset}, capped at 9. In the HTML Standard this is the level the
 * outline algorithm and the `:heading()` selector use. It is not the accessibility-exposed level:
 * an explicit `aria-level` may override that, and is not an input here; without it, HTML-AAM
 * still exposes the tag-name rank.
 *
 * @param el - A candidate heading element
 * @returns The level from 1 to 9, or `null` when the element is not an HTML `h1`–`h6`
 * @see https://html.spec.whatwg.org/multipage/sections.html#headings-and-outlines-2
 * @see https://html.spec.whatwg.org/multipage/sections.html#get-an-element%27s-computed-heading-level
 */
export function getComputedHeadingLevel(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: HeadingOffsetElement,
): number | null {
	if (!isHTMLElement(el)) {
		return null;
	}
	// The table is an object literal: a local name that is a key of its prototype (`constructor`) is not a rank.
	const rank = Object.hasOwn(HEADING_RANK, el.localName) ? HEADING_RANK[el.localName] : undefined;
	if (rank === undefined) {
		return null;
	}
	return Math.min(rank + getComputedHeadingOffset(el), 9);
}
