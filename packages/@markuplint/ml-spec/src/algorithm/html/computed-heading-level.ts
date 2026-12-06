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
	/**
	 * What {@link getPossibleHeadingLevels} reads to tell a value known only at run time: `MLAttr#isDynamicValue` of
	 * `@markuplint/ml-core` (`headingoffset={n}`). A DOM `Attr` has no such property, so every value of a DOM is known.
	 */
	getAttributeNode?(qualifiedName: string): object | null;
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
 * The attributes are read as they are written: the text of code that a framework evaluates at run time
 * (`headingoffset={n}`) is read as a value (it fails to parse, so it adds 0), and an attribute whose presence is
 * decided at run time (`headingreset={cond}`) as present. What the markup tells of such a heading is
 * {@link getPossibleHeadingLevels}.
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
 * The attributes are read as they are written, as {@link getComputedHeadingOffset} reads them; a rule that must
 * not decide what is known only at run time reads {@link getPossibleHeadingLevels}.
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
	const rank = getHeadingRank(el);
	if (rank === null) {
		return null;
	}
	return Math.min(rank + getComputedHeadingOffset(el), 9);
}

/**
 * The levels that an `h1`–`h6` element may have, as far as the markup tells: the HTML computed heading level of
 * {@link getComputedHeadingLevel}, for every value that a `headingoffset` or `headingreset` known only at run time
 * (`MLAttr#isDynamicValue` of `@markuplint/ml-core`: `headingoffset={n}`, `headingreset={cond}`) may take.
 *
 * The bounds the markup does tell are kept, so that a rule still reports what holds for every value: a dynamic
 * `headingoffset` is read with the rules for parsing non-negative integers, so it adds 0 or more, and the level is
 * at least the rank plus the offsets that are known (an `h3` under `headingoffset={n}` is 3 or more). A dynamic
 * `headingreset` is read both as present and as absent.
 *
 * Only an attribute that is written is read. A spread attribute (`{...props}`) or a component that renders an
 * ancestor may give one as well; they are not read as an unknown offset: an offset that may be 8 or more makes every
 * heading below it 9, so no skip of heading levels below such an ancestor could be told, while they rarely set one.
 *
 * @param el - A candidate heading element
 * @returns The levels from 1 to 9 in ascending order (one level when every value is known), or `null` when the
 * element is not an HTML `h1`–`h6`
 * @see https://html.spec.whatwg.org/multipage/sections.html#get-an-element%27s-computed-heading-offset
 * @see https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#rules-for-parsing-non-negative-integers
 */
export function getPossibleHeadingLevels(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: HeadingOffsetElement,
): readonly number[] | null {
	const rank = getHeadingRank(el);
	if (rank === null) {
		return null;
	}
	const levels = new Set<number>();
	for (const offset of getPossibleHeadingOffsets(el)) {
		levels.add(Math.min(rank + offset, 9));
	}
	return [...levels].toSorted((a, b) => a - b);
}

/**
 * Any offset from this one on gives every heading the level 9 (the lowest rank is 1), so the offsets are counted up
 * to it: a dynamic `headingoffset` then has nine values to try, not an unbounded number.
 */
const MAX_OFFSET = 8;

/**
 * The computed heading offsets that the element may have, each capped at {@link MAX_OFFSET}: the walk of
 * {@link getComputedHeadingOffset}, where a dynamic `headingoffset` adds any of 0 to 8 and a dynamic `headingreset`
 * both stops the walk and does not.
 *
 * The inclusive ancestors are collected up to the one with a `headingreset` that is known (or the top of the tree),
 * and the offsets are then summed from that one down, as a loop like the walk of {@link getComputedHeadingOffset}.
 *
 * @param el - The element to start from
 * @returns The possible offsets
 */
function getPossibleHeadingOffsets(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: HeadingOffsetElement,
): ReadonlySet<number> {
	const steps: { readonly contribution: readonly number[]; readonly unknownReset: boolean }[] = [];
	let inclusiveAncestor: HeadingOffsetElement | null = el;
	while (inclusiveAncestor) {
		let contribution: readonly number[] = [0];
		let reset: boolean | 'unknown' = false;
		if (isHTMLElement(inclusiveAncestor)) {
			if (inclusiveAncestor.hasAttribute('headingoffset')) {
				contribution = isDynamic(inclusiveAncestor, 'headingoffset')
					? Array.from({ length: MAX_OFFSET + 1 }, (_, i) => i)
					: [parseNonNegativeInteger(inclusiveAncestor.getAttribute('headingoffset')) ?? 0];
			}
			if (inclusiveAncestor.hasAttribute('headingreset')) {
				reset = isDynamic(inclusiveAncestor, 'headingreset') ? 'unknown' : true;
			}
		}
		steps.push({ contribution, unknownReset: reset === 'unknown' });
		if (reset === true) {
			break;
		}
		inclusiveAncestor = getHeadingOffsetParent(inclusiveAncestor);
	}
	// From the top of the walk down to the element: what is above the top one adds nothing
	let offsets: ReadonlySet<number> = new Set([0]);
	for (const { contribution, unknownReset } of steps.toReversed()) {
		// A dynamic `headingreset` may stop the walk here, so what is above may also add nothing
		const above = unknownReset ? new Set([...offsets, 0]) : offsets;
		const next = new Set<number>();
		for (const a of above) {
			for (const c of contribution) {
				next.add(Math.min(a + c, MAX_OFFSET));
			}
		}
		offsets = next;
	}
	return offsets;
}

/**
 * Whether the value of an attribute of the element is known only at run time (`MLAttr#isDynamicValue`).
 *
 * @param el - The element
 * @param name - The name of the attribute
 * @returns `true` if the element has the attribute and its value is not known
 */
function isDynamic(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: HeadingOffsetElement,
	name: string,
): boolean {
	const attr = el.getAttributeNode?.(name) as { readonly isDynamicValue?: boolean } | null | undefined;
	return !!attr?.isDynamicValue;
}

/**
 * The rank of an HTML `h1`–`h6` element (1–6), or `null` for any other element.
 *
 * @param el - A candidate heading element
 * @returns The rank, or `null`
 */
function getHeadingRank(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: HeadingOffsetElement,
): number | null {
	if (!isHTMLElement(el)) {
		return null;
	}
	// The table is an object literal: a local name that is a key of its prototype (`constructor`) is not a rank.
	return Object.hasOwn(HEADING_RANK, el.localName) ? (HEADING_RANK[el.localName] ?? null) : null;
}
