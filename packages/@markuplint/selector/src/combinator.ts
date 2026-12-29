/**
 * What a combinator finds from an element. Both kinds of selector, CSS and regular expression, go by this, so that a
 * combinator means the same in either.
 *
 * A combinator asks for the elements of the output, of which the markup of a framework is a template:
 *
 * - An element that is rendered away (a fragment, a `<template v-if>`) is no parent and no sibling, but passed through.
 * - A component is the element that it stands for.
 * - Of two elements in different branches of one condition (`if` and `else`) a render never has both, so they are no
 *   siblings. When the markup does not tell whether a render has both, neither is the result known
 *   (`SelectorUnmatchedResult#unknown`). Apart from this, what is in a condition is taken as rendered: a selector
 *   that matches when the condition holds matches.
 * - What an expression renders that the markup does not tell is not looked for. But a child of a component that nothing
 *   resolves has a parent, and which one it is the markup does not tell: neither is the result of `>` known, whether the
 *   selector is about what the parent is (`dl > div`) or what it is not (`:not(ul) > li`). It is known when the selector
 *   names the component (`Card > p`), and when it is the same whichever element the parent is: `* > p` matches, and so does
 *   `main * > p` for a component in a `div` in a `main`. The component may render no element of its own, and what it is in
 *   is the parent then: `div:has(> p)` is not known for a `div` that has the component with the `p`.
 * - An element at the top of a file that is a part of a page, or of the content of a `<template>`, has no parent: a
 *   selector that a user writes is about the markup that there is. A caller whose selector is about the page asks for
 *   what is above it to be not known ({@link withUnknownTop}).
 *
 * A selector may be about what is written instead, and says so by naming it ({@link NAMING}). A compound selector that names
 * an element finds one that is rendered away, or a component, where it is written: `template > li`, `Card > p`. One that
 * names nothing, such as `*` or `:not(ul)`, does not: a `li` in a `<template v-if>` in a `ul` is not matched by
 * `:not(ul) > li`. When one of the two that a sibling combinator joins names a directive, the other may be in another
 * branch if the two are written side by side: `[v-if] + li`, `li + [v-else]`, `[v-if]:has(+ li)`.
 *
 * Such a compound selector is about the component as it is written as a whole, with the argument of its `:has()`
 * (`Card:has(> p)`). Those that a combinator joins to it are not: `main:has(> section) > Card` matches a `Card` that stands
 * for a `section`.
 *
 * In a list, this is so for each selector: `:is(Card, :not(ul)) > p` matches what `Card > p` and `:not(ul) > p` do. Each is
 * one compound selector with what the list is written in: `li:is([v-else]):is(ol + li)` matches what `ol + li[v-else]` does.
 *
 * @module
 */

import type { RegexSelectorCombinator, RenderedWith, SelectorElement, SelectorNode } from './types.js';

import { isElement } from './is.js';
import {
	getChildElements,
	getElementsBeside,
	getHeldElements,
	getParentElement,
	getWrittenHolder,
	getWrittenSiblingElements,
	isAway,
} from './tree.js';
import type { Side } from './tree.js';

/** What a match gives, as much as is read of it here (`SelectorResult`, `SelectorMatches`) */
type Outcome = { readonly matched: boolean; readonly unknown?: true };

/** What a compound selector names, from the least to the most */
export const NAMING = {
	/** Nothing: `*`, or pseudo-classes alone, such as `:not(ul)`, `:has(b)` and `:role(button)` */
	nothing: 0,
	/** Only the scoping root: `:scope`, and what the argument of `:has()` is relative to */
	scope: 1,
	/** An element, by an id, a class or an attribute */
	element: 2,
	/** An element, by its type. It is what {@link withOutputOnly} asks for */
	type: 3,
	/** An element, by a directive of it */
	directive: 4,
} as const;

/** One of {@link NAMING} */
export type Naming = (typeof NAMING)[keyof typeof NAMING];

/**
 * @param a - One of the two
 * @param b - The other
 * @returns The one that names more
 */
export function higher(a: Naming, b: Naming): Naming {
	return a > b ? a : b;
}

/**
 * What a compound selector names, as the lowest and the highest {@link NAMING}. The two differ for a list, as
 * `:is(Card, :not(ul))` is `Card` and `:not(ul)` in one, and for an attribute selector: which attribute is a directive
 * depends on the element.
 */
export type Names = { readonly least: Naming; readonly most: Naming };

/** Whether something is so of an element that the markup does not tell: whichever it is, for some that it may be, or not */
export type Likelihood = 'always' | 'maybe' | 'never';

/** How the elements are read while a compound selector is matched against one of them */
export type Reading = {
	/** Whether the element is read as it is written, for this compound selector alone */
	readonly isAsWritten: boolean;
	/** Whether the others are read as they are rendered, and each is from now on what it is now (`SelectorNode#isSettled`) */
	readonly isSettled: boolean;
};

/** The part of a selector that a combinator leads to: a compound selector, with all that is before it. */
export interface Step<R extends Outcome> {
	/** What the compound selector names */
	readonly names: Names;
	/** Whether the compound selector matches nothing but the scoping root: `:scope` with no more, implied or written */
	readonly isScope: boolean;
	/** Whether it is the implied one: the element that the argument of `:has()` is relative to */
	readonly isAnchor: boolean;
	/**
	 * Whether it matches an element that the markup does not tell. The scoping root is one of the markup.
	 *
	 * @param component - The component that renders the element around what it is given, or `null` for an element of the page
	 *   that a file is a part of
	 */
	matchNotTold(component: SelectorElement | null): Likelihood;
	/**
	 * @param node - The node
	 * @param least - What has to be named at least: `:is(Card, :not(ul))` is matched as `Card` for `NAMING.element`. It is
	 *   not more than the most that is named ({@link Step#names})
	 * @param reading - How the elements are read
	 */
	match(node: SelectorNode, least: Naming, reading: Reading): R;
}

/** An element that a selector is asked about or gets to, or the root of a tree */
export type Reached = {
	readonly node: SelectorNode;
	/** It is reached where it is written, and is not there in the output: it is found only by its name */
	readonly written: boolean;
	/** The selector is asked about it, and no combinator leads to it */
	readonly isSubject?: true;
};

/**
 * What a combinator finds.
 *
 * @template R - What a match gives
 */
export type Found<R extends Outcome> = {
	/** The match of the element that the combinator finds, or `null` when it finds none */
	readonly match: R | null;
	/** It finds none, but the markup does not decide it */
	readonly unknown: boolean;
};

/**
 * @param res - What a match gives
 * @returns Whether it is of a selector that the markup does not decide (`SelectorUnmatchedResult#unknown`)
 */
export function isUnknown(res: Outcome): boolean {
	return !res.matched && res.unknown === true;
}

/**
 * Finds the element that a combinator leads to.
 *
 * @template R - What a match gives
 * @param combinator - The combinator. `:has(+)` and `:has(~)` look at the siblings after the element
 * @param el - The element that the compound selector after the combinator matches
 * @param scope - The scoping root, which may be the parent of an element without being one (a document)
 * @param isByDirective - Whether the compound selector after the combinator names a directive of `el`
 * @param step - What is before the combinator
 * @returns What is found
 */
export function findByCombinator<R extends Outcome>(
	combinator: RegexSelectorCombinator,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	scope: SelectorNode | null,
	isByDirective: boolean,
	step: Step<R>,
): Found<R> {
	const anchor = step.isScope ? currentAnchor : null;
	switch (combinator) {
		case ' ': {
			return orUnknownTop(findFirst(reachAncestors(el, scope), step), el, true, step);
		}
		case '>': {
			return orUnknownTop(findParent(el, scope, step), el, false, step);
		}
		case '+':
		case ':has(+)': {
			const side = combinator === '+' ? 'before' : 'after';
			return orElse(anchor ? findAdjacentAnchor(anchor, el, step) : findAdjacent(el, side, step), () => {
				const [nearest] = getWrittenSiblingElements(el, side);
				return findInSource(nearest ? [nearest] : [], el, isByDirective, step);
			});
		}
		case '~':
		case ':has(~)': {
			if (anchor) {
				return findAnchor(anchor, el, isByDirective, step);
			}
			const side = combinator === '~' ? 'before' : 'after';
			const unmatched = new Set<SelectorElement>();
			return orElse(findSibling(getElementsBeside(el, side), el, step, unmatched), () =>
				findInSource(getWrittenSiblingElements(el, side), el, isByDirective, step, unmatched),
			);
		}
	}
}

/**
 * Whether what is above the top of a piece of a page is not known in the match that is made ({@link withUnknownTop}). It
 * is module-level for the reason of {@link currentAnchor}.
 */
let isTopUnknown = false;

/**
 * Matches a selector that is about the page an element gets into, such as a condition of a specification
 * (`picture > source`), and not about the markup: what a file that is a part of a page, or the content of a `<template>`,
 * is put in is not told, so neither is the result of a combinator that goes above its top
 * ({@link SelectorUnmatchedResult#unknown}).
 *
 * @template R - What `match` returns
 * @param match - Matches the selector, which must not be asynchronous
 * @returns What `match` returns
 */
export function withUnknownTop<R>(match: () => R): R {
	const outer = isTopUnknown;
	isTopUnknown = true;
	try {
		return match();
	} finally {
		isTopUnknown = outer;
	}
}

/** Whether a match is about the output alone ({@link withOutputOnly}). It is module-level as {@link isTopUnknown} is */
let isOutputOnly = false;

/**
 * Matches a selector that is about the output, such as one of a content model (`:not(:has([tabindex]))`), and not about the
 * markup: an attribute alone finds neither an element that the output does not have, nor a component that does not pass the
 * attribute on. Either is still found by its type, as a user may write a content model with it (`li:has(Icon)`), and the
 * element that the selector is asked about is matched as ever.
 *
 * @template R - What `match` returns
 * @param match - Matches the selector, which must not be asynchronous
 * @returns What `match` returns
 */
export function withOutputOnly<R>(match: () => R): R {
	const outer = isOutputOnly;
	isOutputOnly = true;
	try {
		return match();
	} finally {
		isOutputOnly = outer;
	}
}

/**
 * @param found - What a combinator finds among the elements that the markup tells
 * @param el - The element that it goes from
 * @param isDeep - Whether it goes to every ancestor, or to the parent alone
 * @param step - What is before the combinator
 * @returns `found`, or that it is not known when the combinator finds none and goes above the top
 */
function orUnknownTop<R extends Outcome>(
	found: Found<R>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
	isDeep: boolean,
	step: Step<R>,
): Found<R> {
	if (!isTopUnknown || found.match || found.unknown || step.matchNotTold(null) === 'never') {
		return found;
	}
	let top = el;
	for (let parent = getParentElement(top); parent; parent = getParentElement(top)) {
		if (!isDeep) {
			return found;
		}
		top = parent;
	}
	const root = top.getRootNode?.();
	return root?.isFragment || root?.isTemplateContent || top.isRenderedElsewhere
		? { match: null, unknown: true }
		: found;
}

/** The element that a `:has()` is about, with the siblings after it */
type Anchor = {
	readonly el: SelectorElement;
	/** Whether it is read as it is written for the compound selector that has the `:has()`, and so for the argument */
	readonly isAsWritten: boolean;
	/** Whether that compound selector names a directive of it */
	readonly isByDirective: boolean;
	readonly siblings: readonly ReachedSibling[];
	/** Those of the siblings that are in its place, made when it is asked for */
	following: ReadonlySet<SelectorNode> | null;
	/** What it is written in, and the place of each element there, made when it is asked for */
	written: { readonly holder: SelectorNode | null; readonly places: ReadonlyMap<SelectorElement, number> } | null;
	/** Whether a candidate matches, or may match. After that, the `:has()` depends only on those that match for certain */
	hasCandidate: boolean;
};

/**
 * The anchor of the `:has()` that is being matched, the scoping root of the selectors in its argument. None of them has
 * another `:has()`, which Selectors does not allow. Every one of the siblings is a candidate of `:has(~ …)`, and none has to
 * look for the anchor among those before it. It is module-level as a match is synchronous, and the selectors in the
 * argument, which are created once and used for every element, have no other way to it. A selector that is matched on its
 * own has none ({@link withoutAnchor}).
 */
let currentAnchor: Anchor | null = null;

/**
 * What a compound selector has given for elements, together with what is before it: a map for each way of matching it.
 *
 * @template R - What a match gives
 */
export type Results<R extends Outcome> = WeakMap<SelectorElement, R>[];

/**
 * The results of each compound selector in the match that is made: that of a selector on its own, or of the argument of a
 * `:has()`. Nothing that they depend on changes before it ends: the anchor, the scoping root, and what is being computed
 * (`:aria(has name)`). It is module-level for the reason of {@link currentAnchor}.
 */
let currentResults: Map<object, Results<Outcome>> | null = null;

/**
 * @template R - What a match gives
 * @param selector - A compound selector
 * @returns Its results in the match that is made, to be kept with {@link matchOnce}
 */
export function getCurrentResults<R extends Outcome>(selector: object): Results<R> {
	currentResults ??= new Map();
	const results = currentResults.get(selector) ?? [];
	currentResults.set(selector, results);
	return results as Results<R>;
}

/**
 * Matches a compound selector once against each element: every element of a long list may lead to all those before it, and
 * each of these would do so again for the next combinator (`li ~ li ~ li ~ li`).
 *
 * @template R - What a match gives
 * @param results - The results of the compound selector, where this one is kept
 * @param el - The element
 * @param least - See {@link Step#match}
 * @param isAsWritten - See {@link Reading}
 * @param match - Matches it
 * @returns What `match` returns, or has returned before
 */
export function matchOnce<R extends Outcome>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	results: Results<R>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
	least: Naming,
	isAsWritten: boolean,
	match: () => R,
): R {
	const way = (isAsWritten ? 1 : 0) + (isTopUnknown ? 2 : 0) + (isOutputOnly ? 4 : 0);
	const kept = (results[least * 8 + way] ??= new WeakMap());
	const result = kept.get(el) ?? match();
	kept.set(el, result);
	return result;
}

/**
 * Makes a match, for which nothing is kept yet.
 *
 * @template R - What `match` returns
 * @param anchor - The scoping root of the selectors, if they are in the argument of a `:has()`
 * @param match - Matches them, which must not be asynchronous
 * @returns What `match` returns
 */
function startMatch<R>(anchor: Anchor | null, match: () => R): R {
	const outer = { anchor: currentAnchor, results: currentResults };
	currentAnchor = anchor;
	currentResults = null;
	try {
		return match();
	} finally {
		currentAnchor = outer.anchor;
		currentResults = outer.results;
	}
}

/**
 * Matches the candidates of a `:has()`.
 *
 * @template C - A candidate: an element, and the selector of the argument that may match it
 * @template R - What a match gives
 * @param el - The element that the `:has()` is about
 * @param isByDirective - Whether the compound selector that has the `:has()` names a directive of it
 * @param siblings - What {@link reachFollowing} gives for it, if a selector in the argument is about siblings
 * @param candidates - The candidates
 * @param match - Matches one of them, which must not be asynchronous
 * @returns What each of them gives. Once one matches or may match, those after it that do not match may be given as if
 *   they might ({@link Anchor.hasCandidate}), which changes nothing for the `:has()`
 */
export function matchCandidates<C, R extends Outcome>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
	isByDirective: boolean,
	siblings: readonly ReachedSibling[],
	candidates: readonly C[],
	match: (candidate: C) => R,
): readonly R[] {
	// A component does not say that it stands for another element while it is read as it is written
	const isAsWritten = !el.isPretending && !!el.readAsRendered?.(() => el.isPretending);
	const anchor: Anchor = {
		el,
		isAsWritten,
		isByDirective,
		siblings,
		following: null,
		written: null,
		hasCandidate: false,
	};
	return startMatch(anchor, () =>
		candidates.map(candidate => {
			const result = match(candidate);
			anchor.hasCandidate ||= mayMatch(result);
			return result;
		}),
	);
}

/**
 * @returns Whether the element that the `:has()` is about is named by a directive, for the selectors in the argument: the
 *   compound selector that has the `:has()` names one in `[v-if]:has(+ li)`
 */
export function isAnchorByDirective(): boolean {
	return currentAnchor?.isByDirective ?? false;
}

/**
 * Matches a selector that is asked for on its own. It is in no argument of a `:has()`, though one may be being matched: a
 * pseudo-class in the argument matches selectors itself, as `:role()` does.
 *
 * @template R - What `match` returns
 * @param match - Matches the selector, which must not be asynchronous
 * @returns What `match` returns
 */
export function withoutAnchor<R>(match: () => R): R {
	return startMatch(null, match);
}

/**
 * Reads the elements as the selector that is being matched reads them, whichever of them one of its compound selectors reads
 * as it is written for itself: as they are rendered, and in the argument of a `:has()` with the anchor as it is read there.
 *
 * @param el - Any element
 * @param read - Reads the elements
 */
function readForSelector<R>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
	read: () => R,
): R {
	const anchor = currentAnchor;
	const readWithAnchor = anchor?.isAsWritten ? () => anchor.el.readAsWritten!(read) : read;
	return el.readAsRendered ? el.readAsRendered(readWithAnchor) : readWithAnchor();
}

/**
 * What `~` finds when the compound selector before it is the scoping root alone, which no other sibling matches.
 *
 * @param anchor - The scoping root
 */
function findAnchor<R extends Outcome>(
	anchor: Anchor,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
	isByDirective: boolean,
	step: Step<R>,
): Found<R> {
	const none: Found<R> = { match: null, unknown: false };
	return orElse(isBeside(anchor, el) ? findSibling([anchor.el], el, step) : none, () => {
		const found = findInSource([anchor.el], el, isByDirective, step);
		return (found.match || found.unknown) && isWrittenBefore(anchor, el) ? found : none;
	});
}

/**
 * What `+` finds when the compound selector before it is the scoping root alone.
 *
 * @param anchor - The scoping root
 */
function findAdjacentAnchor<R extends Outcome>(
	anchor: Anchor,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
	step: Step<R>,
): Found<R> {
	if (!isBeside(anchor, el)) {
		return { match: null, unknown: false };
	}
	let isNearest = true;
	for (const node of getAdjoining(el, 'before')) {
		if (node === anchor.el) {
			return isNearest && areTogether(el, node) === 'always'
				? { match: matchReached({ node, written: isAway(node) }, step), unknown: false }
				: { match: null, unknown: true };
		}
		// What is in the anchor is not between the two
		if (isAway(node) || isWrittenIn(node, anchor.el)) {
			continue;
		}
		// It is not next to the element for certain. In a long list whose items are all in conditions it may be next to each of
		// them, so it is not looked for again and again when that does not matter
		if (step.isAnchor && anchor.hasCandidate) {
			return { match: null, unknown: true };
		}
		isNearest = false;
	}
	return { match: null, unknown: false };
}

/** @returns Whether the anchor is before the element in its place ({@link getElementsBeside}) */
function isBeside(
	anchor: Anchor,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
): boolean {
	anchor.following ??= new Set(anchor.siblings.filter(({ isApart }) => !isApart).map(({ node }) => node));
	return anchor.following.has(el);
}

/** @returns Whether an element is written in another one, at any depth */
function isWrittenIn(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	other: SelectorElement,
): boolean {
	for (let parent = el.parentElement; parent; parent = parent.parentElement) {
		if (parent === other) {
			return true;
		}
	}
	return false;
}

/** @returns Whether the anchor is before the element among those that it is written with ({@link getWrittenSiblingElements}) */
function isWrittenBefore(
	anchor: Anchor,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
): boolean {
	if (!anchor.written) {
		const holder = getWrittenHolder(anchor.el);
		anchor.written = { holder, places: new Map(getHeldElements(holder).map((node, place) => [node, place])) };
	}
	const { holder, places } = anchor.written;
	const placeOfAnchor = places.get(anchor.el);
	const place = places.get(el);
	// The parent of a `<template v-for>` holds the elements in it as well, so an element that is written in the `<template>`
	// may have a place here
	return placeOfAnchor === undefined || place === undefined || getWrittenHolder(el) !== holder
		? [...getWrittenSiblingElements(el, 'before')].includes(anchor.el)
		: placeOfAnchor < place;
}

/**
 * Matches an element that is reached, or that a selector is asked about: a component as the element that it stands for,
 * and as it is written if the selector names an element. Each time, the whole compound selector is about the one or the
 * other: `section[kind]` does not match a `<Card kind>` that stands for a `section` without the attribute.
 *
 * A component that a selector is asked about is matched as it is written whatever the selector names, if it renders no
 * element of its own: the output has nothing else that the selector could be about.
 *
 * The element that a combinator goes from may be read as it is written, but for its own compound selector alone.
 *
 * @template R - What a match gives
 * @param reached - The element
 * @param step - The compound selector
 * @param least - What it has to name at least to match the element as it is rendered. Apart from the subject above, a
 *   component is matched as it is written only by one that names an element, whatever this is
 * @returns What the match gives: a match in either way, or else a result that the markup does not decide in either way. It
 *   is `null` for an element that the output does not have there and the selector does not name
 */
export function matchReached<R extends Outcome>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	reached: Reached,
	step: Step<R>,
	least: Naming = reached.written ? NAMING.scope : NAMING.nothing,
): R | null {
	const { node, isSubject } = reached;
	return !isElement(node) || isSubject || node.isSettled
		? matchInBothWays(reached, step, least)
		: readForSelector(node, () => matchInBothWays(reached, step, least));
}

function matchInBothWays<R extends Outcome>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	{ node, written, isSubject }: Reached,
	step: Step<R>,
	least: Naming,
): R | null {
	const isSettled = !!node.isSettled;
	if (!isElement(node)) {
		return step.match(node, NAMING.nothing, { isAsWritten: false, isSettled });
	}
	const { most } = step.names;
	const isAboutOutput = isOutputOnly && !isSubject && !step.isScope;
	const naming = isAboutOutput ? NAMING.type : NAMING.element;
	const isThere = !written || isAway(node);
	const leastThere = written && isAboutOutput ? higher(least, naming) : least;
	const ofRendered =
		isThere && most >= leastThere ? step.match(node, leastThere, { isAsWritten: false, isSettled }) : null;
	if (ofRendered?.matched || !node.isPretending || !node.readAsWritten) {
		return ofRendered;
	}
	const leastAsWritten = isSubject && node.isRenderedAway ? least : higher(least, naming);
	if (most < leastAsWritten) {
		return ofRendered;
	}
	const ofWritten = node.readAsWritten(() => step.match(node, leastAsWritten, { isAsWritten: true, isSettled }));
	return ofWritten.matched || !ofRendered || isUnknown(ofWritten) ? ofWritten : ofRendered;
}

/** Matches an element only by a selector that names a directive of it */
function matchByDirective<R extends Outcome>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: SelectorElement,
	step: Step<R>,
): R | null {
	return matchReached({ node, written: false }, step, NAMING.directive);
}

function mayMatch(res: Outcome | null): boolean {
	return !!res && (res.matched || isUnknown(res));
}

/**
 * The elements in an element, for `:has()`: those of its tree, and those that are written in it and are rendered away.
 *
 * It is a loop, as a call for each level would run out of the stack in a document that is nested deeply.
 *
 * @param el - An element
 * @returns The elements, each after what it holds
 */
export function reachDescendants(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
): readonly ReachedElement[] {
	const fromLast: ReachedElement[] = [];
	const rest = reachChildren({ node: el, written: false });
	for (let reached = rest.pop(); reached; reached = rest.pop()) {
		fromLast.push(reached);
		if (!reached.written) {
			for (const child of reachChildren(reached)) {
				rest.push(child);
			}
		}
	}
	return fromLast.toReversed();
}

type ReachedElement = Reached & {
	readonly node: SelectorElement;
	/**
	 * It is in the content of a component that stands for a `template`, so that it is found only by a selector that names
	 * the component (`Tmpl b`)
	 */
	readonly isInOwnTree?: boolean;
};

type ReachedSibling = ReachedElement & {
	/** It is written beside the element, but is not in its place, so that it is found only by {@link findInSource} */
	readonly isApart?: boolean;
};

/**
 * @returns The child elements in the tree of an element, then those that are rendered away. What one of the latter holds
 *   is among them as well, before it
 */
function reachChildren(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	{ node, isInOwnTree }: ReachedElement,
): ReachedElement[] {
	// The content of a component that stands for a `template` is in the component as it is written
	const holdsOwnTree = node.isHTMLTemplateElement;
	const children = holdsOwnTree
		? node.isPretending && node.readAsWritten
			? node.readAsWritten(() => getChildElements(node))
			: []
		: getChildElements(node);
	const reached = children.map(child => ({
		node: child,
		written: isAway(child),
		isInOwnTree: isInOwnTree || holdsOwnTree,
	}));
	return [
		...reached.filter(({ written }) => !written),
		...toAfterWhatTheyHold(reached.filter(({ written }) => written)),
	];
}

/** @param reached - Elements, each before those that are written in it */
function toAfterWhatTheyHold(reached: readonly ReachedElement[]): ReachedElement[] {
	const sorted: ReachedElement[] = [];
	const open: ReachedElement[] = [];
	for (const next of reached) {
		while (open.length > 0 && !isWrittenIn(next.node, open.at(-1)!.node)) {
			sorted.push(open.pop()!);
		}
		open.push(next);
	}
	return [...sorted, ...open.toReversed()];
}

/**
 * The elements after an element, for `:has(+ …)` and `:has(~ …)`.
 *
 * @param el - An element
 * @returns Those in its place, the nearest first, then those that are written beside it and are in other places: a component
 *   may render the children that it is given in different slots
 */
export function reachFollowing(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
): readonly ReachedSibling[] {
	const siblings = [...getElementsBeside(el, 'after')].map(node => ({ node, written: isAway(node) }));
	const holder = el.parentElement;
	if (!holder?.isPretending && !holder?.rendersUnknownElement) {
		return siblings;
	}
	const inPlace = new Set(siblings.map(({ node }) => node));
	const apart = [...getWrittenSiblingElements(el, 'after')].filter(node => !inPlace.has(node));
	return [...siblings, ...apart.map(node => ({ node, written: isAway(node), isApart: true }))];
}

/**
 * The siblings after an element that may be next to it, for `:has(+ …)`. The first one that is there whenever their
 * parent is comes between the element and all those after that one. Without this, `li:has(+ li)` would match every two
 * elements of a long list.
 *
 * @param el - An element
 * @param siblings - What {@link reachFollowing} gives for it
 * @returns Those up to that one, and those that are in other places
 */
export function pickNext(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
	siblings: readonly ReachedSibling[],
): readonly ReachedSibling[] {
	// At the top of a file, an element that is rendered away has those of every piece of markup, and that all of these are
	// there in the file does not tell which are rendered together
	const parent = getParentElement(el) ?? (isAway(el) ? null : el.getRootNode?.());
	const last = siblings.findIndex(
		({ node, written, isApart }) =>
			!written && !isApart && (!node.isRenderedWith || (!!parent && node.isRenderedWith(parent) === 'always')),
	);
	return last === -1 ? siblings : siblings.filter(({ isApart }, i) => i <= last || isApart);
}

/**
 * Whether an element is the first of its siblings that a render has.
 *
 * @param el - An element
 * @returns `'unknown'` when the markup does not decide it
 */
export function isFirstChild(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
): boolean | 'unknown' {
	let first: true | 'unknown' = true;
	for (const sibling of getElementsBeside(el, 'before')) {
		if (isAway(sibling)) {
			continue;
		}
		const together = areTogether(el, sibling);
		if (together === 'always') {
			return false;
		}
		if (together === 'maybe') {
			first = 'unknown';
		}
	}
	return first;
}

/**
 * Whether two nodes are rendered together, where what is in a condition is taken as rendered: always, if a render that
 * has one of the two has the other.
 *
 * @param one - A node
 * @param other - Another one
 * @returns `'never'` for two in different branches of a condition
 */
export function areTogether(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	one: SelectorNode,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	other: SelectorNode,
): RenderedWith {
	const rendered = one.isRenderedWith?.(other) ?? 'always';
	return rendered === 'maybe' ? (other.isRenderedWith?.(one) ?? 'always') : rendered;
}

/**
 * The parent of an element for the child combinator: the one of its tree, or the scoping root when it is at the top of
 * a scope that is no element (a document, or a document fragment).
 */
function getParent(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	scope: SelectorNode | null,
): SelectorNode | null {
	const parent = getParentElement(el);
	if (parent || !scope || el === scope) {
		return parent;
	}
	return el.parentNode === scope || isTopLevelIn(el, scope) ? scope : null;
}

function isTopLevelIn(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	scope: SelectorNode,
): boolean {
	if (el.getRootNode) {
		return !el.isRenderedElsewhere && el.getRootNode() === scope;
	}
	const children = 'children' in scope ? [...(scope.children as Iterable<SelectorNode>)] : [];
	const childNodes = 'childNodes' in scope ? [...(scope.childNodes as Iterable<SelectorNode>)] : [];
	return children.includes(el) || childNodes.includes(el);
}

/**
 * @yields The parent in the tree, then those that the element is written in as far as they may be named: what is rendered
 * away, and the component that renders its children in an element of its own
 */
function* reachParents(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	scope: SelectorNode | null,
): Generator<Reached> {
	const parent = getParent(el, scope);
	if (parent) {
		yield { node: parent, written: false };
	}
	for (let written = el.parentElement; written && written !== parent; written = written.parentElement) {
		if (written.isRenderedAway || written.isPretending) {
			yield { node: written, written: true };
		}
		if (!written.isRenderedAway) {
			return;
		}
	}
}

/**
 * The ancestors of an element: those of its tree, and those that are written around it and are rendered away.
 *
 * @param el - An element
 * @param scope - The scoping root, which is one as well when the element is at the top of it (a document)
 * @yields The ancestors, the nearest first
 */
export function* reachAncestors(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	scope: SelectorNode | null,
): Generator<Reached> {
	for (let node: SelectorNode | null = el; node && isElement(node); node = getParent(node, scope)) {
		yield* reachParents(node, scope);
	}
}

function findFirst<R extends Outcome>(candidates: Iterable<Reached>, step: Step<R>): Found<R> {
	let unknown = false;
	for (const reached of candidates) {
		const match = matchReached(reached, step);
		if (match?.matched) {
			return { match, unknown: false };
		}
		unknown ||= !!match && isUnknown(match);
	}
	return { match: null, unknown };
}

/** What `>` finds: the parent, or one that is found by its name ({@link reachParents}) */
function findParent<R extends Outcome>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	scope: SelectorNode | null,
	step: Step<R>,
): Found<R> {
	let unknown = false;
	for (const reached of reachParents(el, scope)) {
		const { node, written } = reached;
		const found =
			!written && isElement(node) && node.rendersUnknownElement
				? findParentNotTold(node, scope, step)
				: findFirst([reached], step);
		if (found.match) {
			return found;
		}
		unknown ||= found.unknown;
	}
	return { match: null, unknown };
}

/**
 * What `>` finds for an element that is given to a component whose output is not known. The parent is one that the component
 * renders, or what the component is in, if it renders none.
 *
 * @param component - The component, which is found by its own name as well
 */
function findParentNotTold<R extends Outcome>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	component: SelectorElement,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	scope: SelectorNode | null,
	step: Step<R>,
): Found<R> {
	const named = matchReached({ node: component, written: false }, step, NAMING.scope);
	if (named?.matched) {
		return { match: named, unknown: false };
	}
	const rendered = step.matchNotTold(component);
	if (rendered === 'maybe') {
		return { match: null, unknown: true };
	}
	const around = findByCombinator('>', component, scope, false, step);
	// A component that nothing is around is taken as an element
	if (rendered === 'always' && (around.match || !getParentElement(component))) {
		return { match: matchReached({ node: component, written: false }, step), unknown: false };
	}
	return { match: null, unknown: rendered === 'always' || !!around.match || around.unknown };
}

/**
 * Whether a compound selector matches an element that the markup does not tell, together with what is before it
 * ({@link Step#matchNotTold}).
 *
 * @template R - What a match gives
 * @param compound - Whether the compound selector alone does
 * @param before - What is before it, or `null`
 * @param component - The component that renders the element, or `null` for an element of the page
 * @param scope - The scoping root
 * @returns `'always'` if the two match whichever element it is, `'never'` if they match none, and `'maybe'` otherwise
 */
export function joinNotTold<R extends Outcome>(
	compound: Likelihood,
	before: { readonly combinator: RegexSelectorCombinator; readonly step: Step<R> } | null,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	component: SelectorElement | null,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	scope: SelectorNode | null,
): Likelihood {
	if (compound === 'never' || !before) {
		return compound;
	}
	const { combinator, step } = before;
	// The combinator may lead to another element that the markup does not tell
	const another = step.matchNotTold(component);
	if (another !== 'never' && (!component || compound === 'maybe')) {
		return 'maybe';
	}
	if (!component) {
		return 'never';
	}
	const { match, unknown } = findByCombinator(combinator, component, scope, false, step);
	if (another === 'never' && !match && !unknown) {
		return 'never';
	}
	// Every ancestor of the component is one of what it renders. The parent is the one of the component, or another element
	// that it renders
	const isBefore = !!match && (combinator === ' ' || (combinator === '>' && another === 'always'));
	return compound === 'always' && isBefore ? 'always' : 'maybe';
}

/**
 * Any of the siblings, one that the output does not have only by its name. The two are asked whether they are rendered
 * together only when the sibling matches: most do not.
 *
 * @param unmatched - Gets the siblings that do not match
 */
function findSibling<R extends Outcome>(
	siblings: Iterable<SelectorElement>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
	step: Step<R>,
	unmatched?: Set<SelectorElement>,
): Found<R> {
	let unknown = false;
	for (const node of siblings) {
		const written = isAway(node);
		const match = matchReached({ node, written }, step);
		if (!mayMatch(match)) {
			if (!written) {
				unmatched?.add(node);
			}
			continue;
		}
		const together = areTogether(el, node);
		if (together === 'always' && match?.matched) {
			return { match, unknown: false };
		}
		unknown ||= together !== 'never';
	}
	return { match: null, unknown };
}

/**
 * @yields The elements on one side of an element that may be next to it, as conditions may leave out those between: the
 * nearest first, up to one that is there whenever the element is, with those around that one that are rendered away
 */
function* reachAdjoining(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
	side: Side,
): Generator<SelectorElement, undefined> {
	for (const sibling of getElementsBeside(el, side)) {
		const together = areTogether(el, sibling);
		if (together !== 'never') {
			yield sibling;
		}
		if (together === 'always' && !isAway(sibling)) {
			if (side === 'before') {
				yield* reachAwayAround(sibling, el);
			}
			return;
		}
	}
}

/** @yields The elements around a sibling of an element that are rendered away and do not hold the element as well */
function* reachAwayAround(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	sibling: SelectorElement,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
): Generator<SelectorElement, undefined> {
	for (
		let holder = sibling.parentElement;
		holder && isAway(holder) && !isWrittenIn(el, holder);
		holder = holder.parentElement
	) {
		yield holder;
	}
}

const adjoiningOf = {
	before: new WeakMap<SelectorElement, readonly SelectorElement[]>(),
	after: new WeakMap<SelectorElement, readonly SelectorElement[]>(),
};

/**
 * What {@link reachAdjoining} gives. It is kept for a host that says so (`SelectorNode#isSettled`): in a long list whose
 * items are all in conditions, every item has all those before it here, and a selector asks for them from each item after
 * them.
 */
function getAdjoining(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
	side: Side,
): Iterable<SelectorElement> {
	if (!el.isSettled) {
		return reachAdjoining(el, side);
	}
	const kept = adjoiningOf[side].get(el) ?? [...reachAdjoining(el, side)];
	adjoiningOf[side].set(el, kept);
	return kept;
}

/**
 * The sibling next to the element. The nearest one that is there when the element is decides, but those between the two
 * that may be there as well would be in its place: all of them must match.
 *
 * One that the output does not have is found by its name, if nothing is between the two but what is written in it.
 */
function findAdjacent<R extends Outcome>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
	side: Side,
	step: Step<R>,
): Found<R> {
	/** Those between that do not match for certain */
	const others: SelectorElement[] = [];
	let some = false;
	for (const node of getAdjoining(el, side)) {
		const written = isAway(node);
		const match = matchReached({ node, written }, step);
		some ||= mayMatch(match);
		if (match?.matched) {
			const isNext = others.every(other => written && isWrittenIn(other, node));
			if (isNext && areTogether(el, node) === 'always') {
				return { match, unknown: false };
			}
		} else if (!written) {
			others.push(node);
		}
		const [nearest] = others;
		// Only one that is around the others may still match for certain
		if (some && nearest && (side === 'after' || reachAwayAround(nearest, el).next().done)) {
			break;
		}
	}
	return { match: null, unknown: some };
}

/**
 * A sibling that is found where it is written, in whatever branch or slot it is: any one, if the selector names a directive
 * of it or of the element, and any one if either only tells the slot that its contents are passed to
 * (`SelectorElement#tellsSlot`).
 *
 * @param unmatched - Siblings that do not match when nothing has to be named, so neither do they when something has
 */
function findInSource<R extends Outcome>(
	siblings: Iterable<SelectorElement>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
	isByDirective: boolean,
	step: Step<R>,
	unmatched?: ReadonlySet<SelectorElement>,
): Found<R> {
	let unknown = false;
	for (const node of siblings) {
		if (unmatched?.has(node)) {
			continue;
		}
		const match = isByDirective ? matchReached({ node, written: false }, step) : matchByDirective(node, step);
		if (match?.matched) {
			return { match, unknown: false };
		}
		unknown ||= mayMatch(match);
		if (!isByDirective && (el.tellsSlot || node.tellsSlot)) {
			const found = findSibling([node], el, step);
			if (found.match) {
				return found;
			}
			unknown ||= found.unknown;
		}
	}
	return { match: null, unknown };
}

function orElse<R extends Outcome>(found: Found<R>, findNext: () => Found<R>): Found<R> {
	if (found.match) {
		return found;
	}
	const next = findNext();
	return next.match ? next : { match: null, unknown: found.unknown || next.unknown };
}
