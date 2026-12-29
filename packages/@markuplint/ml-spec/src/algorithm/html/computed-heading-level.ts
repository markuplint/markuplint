import { XHTML_NAMESPACE } from '../../const/dom.js';
import { getTreeParentElement, isShadowRoot } from '../dom/tree-boundary.js';

import { parseNonNegativeInteger } from './select-display-size.js';

/**
 * @module
 *
 * The HTML computed heading offset and level of an element, and what the markup tells of them.
 *
 * {@link getComputedHeadingLevel} reads the attributes as they are written. A rule or a selector reads
 * {@link getPossibleHeadingLevels} and {@link getPossibleHeadingLevelPairs} instead: markuplint does not decide what
 * the markup does not tell, so an offset that code may give (a value known only at run time, a spread attribute, a
 * component that no pretender resolved) and the offset of the usage site above a file that is a part of a page
 * (`MLDocument#isFragment`) or the content of a `template` element are any of 0 to 8 (8 makes every heading level
 * 9). The HTML Standard sums the `headingoffset` of every inclusive ancestor of the rendered page, of which a file
 * shows some, so that is a decision of markuplint and not text of the specification.
 *
 * Two headings of a tree that are below the same unknown ancestor have the same offset from it. Reading each of them
 * on its own would hide a skip of heading levels between them behind an offset they share, so the pairs are read
 * together: the shared offset is taken at 0, which keeps the skip (a shared offset of 7 or more, that the cap at 9
 * levels out, is the false positive that this accepts).
 *
 * @see https://html.spec.whatwg.org/multipage/sections.html#get-an-element%27s-computed-heading-offset
 */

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
	/**
	 * What the walk reads to tell an attribute that code may set or override: `MLElement#mayHaveUnknownAttribute` of
	 * `@markuplint/ml-core` (a spread attribute, a component that no pretender resolved). A DOM `Element` has no such
	 * method, so every attribute of a DOM is known.
	 */
	mayHaveUnknownAttribute?(qualifiedName: string): boolean;
	/**
	 * What the walk reads to tell that the elements above the top are not known: `MLNode#renderedElsewhereBy` of
	 * `@markuplint/ml-core` (`x-teleport` of Alpine.js, `createPortal()` of React). A DOM `Element` has no such property.
	 */
	readonly renderedElsewhereBy?: object | null;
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
 * decided at run time (`headingreset={cond}`) as present. What the markup tells of a heading under what it does not
 * tell (those, an attribute that code may set, the usage site of a fragment) is {@link getPossibleHeadingLevels}.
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
 * not decide what the markup does not tell reads {@link getPossibleHeadingLevels}.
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
 * What {@link getPossibleHeadingLevels} and {@link getPossibleHeadingLevelPairs} can be told to do.
 */
export type PossibleHeadingLevelsOptions = {
	/**
	 * Read a tree that is a part of a page (`MLDocument#isFragment`) or the content of a `template` element as a
	 * document of its own: the usage site above it adds no offset. For a rule that the user asked to judge a fragment
	 * on its own (`in-document-fragment` of `no-duplicate-h1`).
	 */
	readonly fragmentAsDocument?: boolean;
};

/**
 * The levels that an `h1`–`h6` element may have, as far as the markup tells: the HTML computed heading level of
 * {@link getComputedHeadingLevel}, for every value that a `headingoffset` or `headingreset` that the markup does
 * not tell may take. The markup does not tell:
 *
 * - a value known only at run time (`MLAttr#isDynamicValue` of `@markuplint/ml-core`: `headingoffset={n}`,
 *   `headingreset={cond}`);
 * - an attribute that code may set or override (`MLElement#mayHaveUnknownAttribute` of `@markuplint/ml-core`): a
 *   spread attribute (`<section {...props}>`) that is after the attribute or without it, and a component that no
 *   pretender resolved, which renders what the markup does not show;
 * - the ancestors of a tree that is a part of a page (`MLDocument#isFragment`: a component, a partial, a JSX
 *   file) and of the content of a `template` element (`MLDocumentFragment#isTemplateContent`), which are at the
 *   usage site and not in the file. Its top adds an offset the same way;
 * - the ancestors of what a framework renders in another place (`MLNode#renderedElsewhereBy`). In a page, they are among
 *   the elements of the page, so they add an offset only when one of those has a `headingoffset`, or may have one.
 *
 * An offset that is not known is any of 0 to 8 (8 or more makes every heading level 9), and an unknown
 * `headingreset` is read both as present and as absent. The bounds the markup does tell are kept, so that a rule
 * still reports what holds for every value: the offsets add, so the level is at least the rank plus the offsets
 * that are known (an `h3` under `headingoffset={n}` is 3 or more).
 *
 * That is a decision of markuplint, as it does not decide what it cannot know, and not text of the specification:
 * the HTML algorithm sums the `headingoffset` of every inclusive ancestor of the rendered page, of which the file
 * shows some.
 *
 * @param el - A candidate heading element
 * @param options - How to read a tree that is a part of a page
 * @returns The levels from 1 to 9 in ascending order (one level when every value is known), or `null` when the
 * element is not an HTML `h1`–`h6`
 * @see https://html.spec.whatwg.org/multipage/sections.html#get-an-element%27s-computed-heading-offset
 * @see https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#rules-for-parsing-non-negative-integers
 */
export function getPossibleHeadingLevels(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: HeadingOffsetElement,
	options?: PossibleHeadingLevelsOptions,
): readonly number[] | null {
	const rank = getHeadingRank(el);
	if (rank === null) {
		return null;
	}
	const levels = new Set<number>();
	for (const { offset } of foldSteps(collectSteps(el, options), false)) {
		levels.add(Math.min(rank + offset, 9));
	}
	return [...levels].toSorted((a, b) => a - b);
}

/**
 * The levels that two headings of a tree may have together: the heading lead (the one before) and the heading. An
 * offset that the markup does not tell is one value, and the two share it when it is that of an ancestor of both
 * (or the top of the same fragment): the levels of the two are not independent, so what depends on the difference
 * between them (a skipped level) is told apart from what depends on the value itself.
 *
 * A shared offset that is not known is taken at 0 for both, so a skip that holds without it is a skip whatever
 * the offset is, except when the cap at 9 makes the two the same (an outside offset of 7 or more makes an `h1` and
 * an `h3` level 8 and 9, which is not a skip). What is shared is an unknown `headingreset` as well: it stops the
 * walk for both or for neither. An offset that only one of them has, or that the other does not reach (a
 * `headingreset` between), is not shared and is any of 0 to 8.
 *
 * @param lead - The heading that comes first
 * @param heading - The heading that follows it, in the same tree
 * @param options - How to read a tree that is a part of a page
 * @returns The pairs of `[lead level, heading level]`, ascending, or `null` when one of the elements is not an
 * HTML `h1`–`h6`
 * @see https://html.spec.whatwg.org/multipage/sections.html#get-an-element%27s-computed-heading-offset
 */
export function getPossibleHeadingLevelPairs(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	lead: HeadingOffsetElement,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	heading: HeadingOffsetElement,
	options?: PossibleHeadingLevelsOptions,
): readonly (readonly [number, number])[] | null {
	const leadRank = getHeadingRank(lead);
	const headingRank = getHeadingRank(heading);
	if (leadRank === null || headingRank === null) {
		return null;
	}
	const leadSteps = collectSteps(lead, options);
	const headingSteps = collectSteps(heading, options);

	// The inclusive ancestors that both walks go through, from the top down: the same element, and the same top of a
	// fragment
	let sharedCount = 0;
	while (
		sharedCount < Math.min(leadSteps.length, headingSteps.length) &&
		leadSteps.at(-1 - sharedCount)?.source === headingSteps.at(-1 - sharedCount)?.source
	) {
		sharedCount++;
	}
	const shared = leadSteps.slice(leadSteps.length - sharedCount);
	const leadOwn = leadSteps.slice(0, leadSteps.length - sharedCount);
	const headingOwn = headingSteps.slice(0, headingSteps.length - sharedCount);

	const sharedTakenAtZero = uniqueOffsets(foldSteps(shared, true));
	const sharedAnyOffset = uniqueOffsets(foldSteps(shared, false));

	const pairs = new Map<number, readonly [number, number]>();
	const add = (leadOffset: number, headingOffset: number) => {
		const pair = [Math.min(leadRank + leadOffset, 9), Math.min(headingRank + headingOffset, 9)] as const;
		pairs.set(pair[0] * 10 + pair[1], pair);
	};
	for (const a of foldSteps(leadOwn, false)) {
		for (const b of foldSteps(headingOwn, false)) {
			if (a.reachesAbove && b.reachesAbove) {
				for (const s of sharedTakenAtZero) {
					add(a.offset + s, b.offset + s);
				}
			} else if (a.reachesAbove) {
				for (const s of sharedAnyOffset) {
					add(a.offset + s, b.offset);
				}
			} else if (b.reachesAbove) {
				for (const s of sharedAnyOffset) {
					add(a.offset, b.offset + s);
				}
			} else {
				add(a.offset, b.offset);
			}
		}
	}
	return [...pairs.entries()].toSorted(([a], [b]) => a - b).map(([, pair]) => pair);
}

/**
 * Any offset from this one on gives every heading the level 9 (the lowest rank is 1), so the offsets are counted up
 * to it: an offset that is not known then has nine values to try, not an unbounded number.
 */
const MAX_OFFSET = 8;

const ANY_OFFSET: readonly number[] = Array.from({ length: MAX_OFFSET + 1 }, (_, i) => i);

/**
 * One inclusive ancestor of the walk of {@link getComputedHeadingOffset}, or the top of a fragment.
 */
type WalkStep = {
	/**
	 * The element, the tree of a fragment, or what renders the content in another place: what two walks have in common when the value of this step is the
	 * same fact for both.
	 */
	readonly source: object;
	/** The `headingoffset` that is known (0 when there is none, or when it is not known). */
	readonly known: number;
	/** Whether the `headingoffset` is not known: any of 0 to 8. */
	readonly unknownOffset: boolean;
	/** Whether the `headingreset` is not known: the walk may stop here. */
	readonly unknownReset: boolean;
};

/**
 * The steps of the walk of {@link getComputedHeadingOffset}, from the element up to the one with a `headingreset`
 * that is known (inclusive), or to the top of the tree and then the top of a fragment.
 *
 * @param el - The element to start from
 * @param options - How to read a tree that is a part of a page
 * @returns The steps, from the element upward
 */
function collectSteps(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: HeadingOffsetElement,
	options: PossibleHeadingLevelsOptions | undefined,
): readonly WalkStep[] {
	const steps: WalkStep[] = [];
	let inclusiveAncestor: HeadingOffsetElement | null = el;
	let top = el;
	while (inclusiveAncestor) {
		top = inclusiveAncestor;
		let known = 0;
		let unknownOffset = false;
		let unknownReset = false;
		let reset = false;
		if (isHTMLElement(inclusiveAncestor)) {
			if (isUnknown(inclusiveAncestor, 'headingoffset')) {
				unknownOffset = true;
			} else if (inclusiveAncestor.hasAttribute('headingoffset')) {
				known = parseNonNegativeInteger(inclusiveAncestor.getAttribute('headingoffset')) ?? 0;
			}
			if (isUnknown(inclusiveAncestor, 'headingreset')) {
				unknownReset = true;
			} else if (inclusiveAncestor.hasAttribute('headingreset')) {
				reset = true;
			}
		}
		steps.push({ source: inclusiveAncestor, known, unknownOffset, unknownReset });
		if (reset) {
			return steps;
		}
		inclusiveAncestor = getHeadingOffsetParent(inclusiveAncestor);
	}
	const isFragmentRead = !options?.fragmentAsDocument;
	// The place that the content is rendered in is no more than one of the elements of a page, but any place for a part of one
	if (top.renderedElsewhereBy) {
		const page = top.getRootNode?.() as
			| { readonly isFragment?: boolean; querySelectorAll?(selectors: string): Iterable<HeadingOffsetElement> }
			| undefined;
		const mayHaveOffset =
			(isFragmentRead && page?.isFragment === true) ||
			[...(page?.querySelectorAll?.('*') ?? [])].some(
				above =>
					isHTMLElement(above) && (above.hasAttribute('headingoffset') || isUnknown(above, 'headingoffset')),
			);
		if (mayHaveOffset) {
			steps.push({ source: top.renderedElsewhereBy, known: 0, unknownOffset: true, unknownReset: false });
		}
		return steps;
	}
	// The walk reached the top of the tree: a file that is a part of a page has the ancestors of its usage site above
	// it, and so has the content of a `template` element, which is inserted where the markup does not tell
	const root = top.getRootNode?.() as
		| { readonly isFragment?: boolean; readonly isTemplateContent?: boolean }
		| undefined;
	if (isFragmentRead && root && (root.isFragment === true || root.isTemplateContent === true)) {
		steps.push({ source: root as object, known: 0, unknownOffset: true, unknownReset: false });
	}
	return steps;
}

/**
 * What the walk may add, from the top of the steps down.
 */
type Outcome = {
	/** The sum of the steps, capped at {@link MAX_OFFSET}. */
	readonly offset: number;
	/** Whether the walk goes on above the top of the steps (no `headingreset` stopped it). */
	readonly reachesAbove: boolean;
};

/**
 * The offsets that the steps may add, summed from the top down: a step with an unknown `headingreset` may stop
 * the walk, so what is above it may also add nothing.
 *
 * @param steps - The steps, from the element upward
 * @param unknownOffsetAsZero - Take an offset that is not known as 0, for what two walks share
 * @returns Each offset that is possible with whether the walk goes on above the steps
 */
function foldSteps(steps: readonly WalkStep[], unknownOffsetAsZero: boolean): readonly Outcome[] {
	let outcomes = new Map<string, Outcome>([['0:true', { offset: 0, reachesAbove: true }]]);
	for (const step of steps.toReversed()) {
		const values = step.unknownOffset ? (unknownOffsetAsZero ? [0] : ANY_OFFSET) : [step.known];
		const next = new Map<string, Outcome>();
		const add = (offset: number, reachesAbove: boolean) => {
			next.set(`${offset}:${reachesAbove}`, { offset, reachesAbove });
		};
		for (const value of values) {
			for (const outcome of outcomes.values()) {
				add(Math.min(outcome.offset + value, MAX_OFFSET), outcome.reachesAbove);
			}
			if (step.unknownReset) {
				add(Math.min(value, MAX_OFFSET), false);
			}
		}
		outcomes = next;
	}
	return [...outcomes.values()];
}

function uniqueOffsets(outcomes: readonly Outcome[]): readonly number[] {
	return [...new Set(outcomes.map(outcome => outcome.offset))];
}

/**
 * Whether the element may have the attribute with a value that the markup does not tell: it is known only at run
 * time (`MLAttr#isDynamicValue`), or code may set or override it (`MLElement#mayHaveUnknownAttribute`).
 *
 * @param el - The element
 * @param name - The name of the attribute
 * @returns `true` if the value is not known
 */
function isUnknown(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: HeadingOffsetElement,
	name: string,
): boolean {
	return (el.mayHaveUnknownAttribute?.(name) ?? false) || (el.hasAttribute(name) && isDynamic(el, name));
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
