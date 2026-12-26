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
 *   selector is about what the parent is (`dl > div`) or what it is not (`:not(ul) > li`), unless it is the component
 *   that is named (`Card > p`).
 * - An element at the top of a file that is a part of a page, or of the content of a `<template>`, has no parent: a
 *   selector that a user writes is about the markup that there is. A caller whose selector is about the page asks for
 *   what is above it to be not known ({@link withUnknownTop}).
 *
 * A selector may be about what is written instead, and says so by naming it. A compound selector that names an element
 * ({@link Step#names}) finds one that is rendered away, or a component, where it is written: `template > li`,
 * `Card > p`. One that names a directive ({@link Step#namesDirectiveOf}) finds a sibling of another branch as well:
 * `[v-if] + [v-else]`. One that names nothing, such as `*` or `:not(ul)`, does not: a `li` in a `<template v-if>` in a `ul`
 * is not matched by `:not(ul) > li`.
 *
 * @module
 */

import type { RegexSelectorCombinator, RenderedWith, SelectorElement, SelectorNode } from './types.js';

import { isElement } from './is.js';
import { getChildElements, getParentElement, getSiblingElements, getWrittenSiblingElements } from './tree.js';
import type { Side } from './tree.js';

/** What a match gives, as much as is read of it here (`SelectorResult`, `SelectorMatches`) */
type Outcome = { readonly matched: boolean; readonly unknown?: true };

/** The part of a selector that a combinator leads to: a compound selector, with all that is before it. */
export interface Step<R extends Outcome> {
	/**
	 * What the compound selector names: an element, by its type, an id, a class or an attribute, or only the scoping root
	 * (`:scope`, and what the argument of `:has()` is relative to). It is `null` if it tells only what an element is not or
	 * what is around it.
	 */
	readonly names: 'element' | 'scope' | null;
	/** Whether the compound selector takes every element there may be: `*` with no more */
	readonly takesAny: boolean;
	/** Whether the compound selector matches nothing but the scoping root: `:scope` with no more, implied or written */
	readonly isScope: boolean;
	/** Whether the compound selector, which matches the element, names a directive of it */
	namesDirectiveOf(el: SelectorElement): boolean;
	match(node: SelectorNode): R;
}

/** An element that a selector gets to, or the root of a tree */
export type Reached = {
	readonly node: SelectorNode;
	/** It is reached where it is written, and is not there in the output: it is found only by its name */
	readonly written: boolean;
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
 * @param namesDirective - Whether the compound selector after the combinator names a directive of `el`
 * @param step - What is before the combinator
 * @returns What is found
 */
export function findByCombinator<R extends Outcome>(
	combinator: RegexSelectorCombinator,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	scope: SelectorNode | null,
	namesDirective: boolean,
	step: Step<R>,
): Found<R> {
	switch (combinator) {
		case ' ': {
			return orUnknownTop(findFirst(reachAncestors(el, scope), step), el, true, step);
		}
		case '>': {
			return orUnknownTop(findFirst(reachParents(el, scope), step, isNotToldAsParent), el, false, step);
		}
		case '+':
		case ':has(+)': {
			const side = combinator === '+' ? 'before' : 'after';
			return orElse(findAdjacent(getAdjoining(el, side), scope, step), () => {
				const [nearest] = getWrittenSiblingElements(el, side);
				return findWritten(nearest ? [nearest] : [], el, namesDirective, step);
			});
		}
		case '~':
		case ':has(~)': {
			if (combinator === '~' && step.isScope && !namesDirective && currentAnchor?.el === scope) {
				const isFollowing = isFollowingAnchor(el);
				if (isFollowing !== null) {
					return isFollowing ? findSibling([currentAnchor.el], el, step) : { match: null, unknown: false };
				}
			}
			const side = combinator === '~' ? 'before' : 'after';
			return orElse(findSibling(getSiblingElements(el, side), el, step), () =>
				findWritten(getWrittenSiblingElements(el, side), el, namesDirective, step),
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

/** Whether the match that is made is one of {@link withUnknownTop}, whose results are not those of another match */
export function isMatchOfUnknownTop(): boolean {
	return isTopUnknown;
}

/**
 * @param found - What a combinator finds among the elements that the markup tells
 * @param el - The element that it goes from
 * @param isDeep - Whether it goes to every ancestor, or to the parent alone
 * @param step - What is before the combinator. The scoping root is an element of the markup, never one above it
 * @returns `found`, or that it is not known when the combinator finds none and goes above the top
 */
function orUnknownTop<R extends Outcome>(
	found: Found<R>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
	isDeep: boolean,
	step: Step<R>,
): Found<R> {
	if (!isTopUnknown || found.match || found.unknown || step.names === 'scope') {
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
	return root?.isFragment || root?.isTemplateContent ? { match: null, unknown: true } : found;
}

/**
 * The element that the innermost `:has()` which is being matched is about, with the siblings after it. Every one of them
 * is a candidate of `:has(~ …)`, and none has to look for the element among those before it. It is module-level as a match
 * is synchronous, and the selectors in the argument, which are made once for every element, have no other way to it.
 */
let currentAnchor: { readonly el: SelectorElement; following: ReadonlySet<SelectorElement> | null } | null = null;

/**
 * @template R - What `match` returns
 * @param el - The element that a `:has()` is about
 * @param match - Matches the selectors in its argument, which must not be asynchronous
 * @returns What `match` returns
 */
export function withAnchor<R>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
	match: () => R,
): R {
	const outer = currentAnchor;
	currentAnchor = { el, following: null };
	try {
		return match();
	} finally {
		currentAnchor = outer;
	}
}

/**
 * @returns Whether {@link currentAnchor} is before the element among its siblings, or `null` when one of the two is
 *   rendered away: it has no siblings but those that it is written with, which only a walk from the element tells
 */
function isFollowingAnchor(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
): boolean | null {
	if (!currentAnchor || currentAnchor.el.isRenderedAway || el.isRenderedAway) {
		return null;
	}
	currentAnchor.following ??= new Set(getSiblingElements(currentAnchor.el, 'after'));
	return currentAnchor.following.has(el);
}

/**
 * Matches an element that is reached: a component as the element that it stands for, and as it is written if the
 * selector names it.
 *
 * @template R - What a match gives
 * @param reached - The element
 * @param step - The compound selector
 * @returns What the match gives, or `null` for an element that the output does not have there and the selector does not name
 */
export function matchReached<R extends Outcome>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	{ node, written }: Reached,
	step: Step<R>,
): R | null {
	if (!isElement(node)) {
		return step.match(node);
	}
	const isThere = !written || (step.names && node.isRenderedAway);
	const ofRendered = isThere ? step.match(node) : null;
	if (ofRendered?.matched || step.names !== 'element' || !node.isPretending || !node.readAsWritten) {
		return ofRendered;
	}
	const ofWritten = node.readAsWritten(() => step.match(node));
	return ofWritten.matched || !ofRendered || (isUnknown(ofWritten) && !isUnknown(ofRendered))
		? ofWritten
		: ofRendered;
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
): readonly Reached[] {
	const fromLast: ReachedElement[] = [];
	const rest = reachChildren({ node: el, written: false });
	for (let reached = rest.pop(); reached; reached = rest.pop()) {
		fromLast.push(reached);
		for (const child of reachChildren(reached)) {
			rest.push(child);
		}
	}
	return fromLast.toReversed();
}

type ReachedElement = Reached & { readonly node: SelectorElement };

/**
 * @returns The child elements in the tree of an element, then those that are rendered away. What one of the latter holds
 *   is in the tree of the element that it is written in, so from there only those that are rendered away are reached.
 */
function reachChildren(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	{ node, written }: ReachedElement,
): ReachedElement[] {
	if (node.isHTMLTemplateElement) {
		return [];
	}
	const children = written ? [] : getChildElements(node);
	const renderedAway = node.treeChildren
		? [...(node.childElementsOfEveryBranch ?? node.children)].filter(child => child.isRenderedAway)
		: [];
	return [
		...children.map(child => ({ node: child, written: false })),
		...renderedAway.map(child => ({ node: child, written: true })),
	];
}

/**
 * The siblings after an element, for `:has(+ …)` and `:has(~ …)`.
 *
 * @param el - An element
 * @param deep - Whether the elements in the siblings are wanted too (`:has(+ li a)`)
 * @returns The elements
 */
export function reachFollowing(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
	deep: boolean,
): readonly Reached[] {
	const siblings = [...getSiblingElements(el, 'after')].map(node => ({ node, written: false }));
	const renderedAway = el.treeSiblings
		? [...getWrittenSiblingElements(el, 'after')]
				.filter(node => node.isRenderedAway)
				.map(node => ({ node, written: true }))
		: [];
	const following = [...siblings, ...renderedAway];
	return deep ? following.flatMap(reached => [reached, ...reachDescendants(reached.node)]) : following;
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
	for (const sibling of getSiblingElements(el, 'before')) {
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
		return el.getRootNode() === scope;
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

/**
 * @param isNotTold - Whether a candidate stands for an element that the markup does not tell, which is asked when it does
 *   not match by a name
 */
function findFirst<R extends Outcome>(
	candidates: Iterable<Reached>,
	step: Step<R>,
	isNotTold?: (reached: Reached, step: Step<R>) => boolean,
): Found<R> {
	let unknown = false;
	for (const reached of candidates) {
		const match = matchReached(reached, step);
		if (match?.matched && (step.names || step.takesAny || !isNotTold?.(reached, step))) {
			return { match, unknown: false };
		}
		unknown ||= (!!match && isUnknown(match)) || !!isNotTold?.(reached, step);
	}
	return { match: null, unknown };
}

/**
 * Whether the parent of an element is a component whose output the markup does not tell. It is never the scoping root that
 * a compound selector asks for: that is an element of the markup.
 */
function isNotToldAsParent<R extends Outcome>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	{ node }: Reached,
	step: Step<R>,
): boolean {
	return step.names !== 'scope' && isElement(node) && !!node.rendersUnknownElement;
}

/**
 * Any of the siblings. The two are asked whether they are rendered together only when the sibling matches: most do not.
 */
function findSibling<R extends Outcome>(
	siblings: Iterable<SelectorElement>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
	step: Step<R>,
): Found<R> {
	let unknown = false;
	for (const node of siblings) {
		const match = matchReached({ node, written: false }, step);
		if (!match || (!match.matched && !isUnknown(match))) {
			continue;
		}
		const together = areTogether(el, node);
		if (together === 'always' && match.matched) {
			return { match, unknown: false };
		}
		unknown ||= together !== 'never';
	}
	return { match: null, unknown };
}

/** The siblings on one side of an element that may be next to it, as conditions may leave out those between */
type Adjoining = {
	/** The nearest first */
	readonly siblings: readonly SelectorElement[];
	/** Whether the last of them is there whenever the element is: one of them is next to it then */
	readonly isAlwaysOne: boolean;
};

const adjoiningOf = {
	before: new WeakMap<SelectorElement, Adjoining>(),
	after: new WeakMap<SelectorElement, Adjoining>(),
};

/**
 * They are kept for a host that says so (`SelectorNode#isSettled`): in a long list whose items are all in conditions,
 * every item has all those before it here, and a selector asks for them from each item after them.
 */
function getAdjoining(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
	side: Side,
): Adjoining {
	const kept = el.isSettled ? adjoiningOf[side].get(el) : undefined;
	if (kept) {
		return kept;
	}
	const siblings: SelectorElement[] = [];
	let isAlwaysOne = false;
	for (const sibling of getSiblingElements(el, side)) {
		const together = areTogether(el, sibling);
		if (together === 'never') {
			continue;
		}
		siblings.push(sibling);
		if (together === 'always') {
			isAlwaysOne = true;
			break;
		}
	}
	const adjoining: Adjoining = { siblings, isAlwaysOne };
	if (el.isSettled) {
		adjoiningOf[side].set(el, adjoining);
	}
	return adjoining;
}

/**
 * The sibling next to the element. The nearest one that is there when the element is decides, but those between the two
 * that may be there as well would be in its place: all of them must match.
 */
function findAdjacent<R extends Outcome>(
	{ siblings, isAlwaysOne }: Adjoining,
	scope: SelectorNode | null,
	step: Step<R>,
): Found<R> {
	if (step.isScope && currentAnchor && currentAnchor.el === scope && (siblings.length > 1 || !isAlwaysOne)) {
		// Only one of them can match
		return { match: null, unknown: siblings.includes(currentAnchor.el) };
	}
	let some = false;
	let every = true;
	let last: R | null = null;
	for (const node of siblings) {
		last = matchReached({ node, written: false }, step);
		some ||= !!last && (last.matched || isUnknown(last));
		every &&= !!last?.matched;
		if (some && !every) {
			return { match: null, unknown: true };
		}
	}
	return isAlwaysOne && every ? { match: last, unknown: false } : { match: null, unknown: some };
}

/**
 * A sibling where it is written: one that is rendered away, if the selector names it, or any one if the selector names a
 * directive.
 */
function findWritten<R extends Outcome>(
	siblings: Iterable<SelectorElement>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
	namesDirective: boolean,
	step: Step<R>,
): Found<R> {
	let unknown = false;
	for (const node of siblings) {
		const isAboutDirective = namesDirective || step.namesDirectiveOf(node);
		if (!isAboutDirective && !node.isRenderedAway) {
			continue;
		}
		const match = matchReached({ node, written: !isAboutDirective }, step);
		if (!match || (!match.matched && !isUnknown(match))) {
			continue;
		}
		const together = isAboutDirective ? 'always' : areTogether(el, node);
		if (together === 'always' && match.matched) {
			return { match, unknown: false };
		}
		unknown ||= together !== 'never';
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
