import type { Element } from '@markuplint/ml-core';

import { mayRenderUnknownElement } from '../helpers.js';
import { getRenderedChildrenOfEveryBranch, tellsRenderedChildren } from '../rendered-children.js';

/**
 * Cache for `findChildren` results, by element and then by selector.
 *
 * Keyed by the element itself, weakly: the result holds elements, and an element holds the document that it is in,
 * so a cache that outlives the document keeps every document that it has been asked about (a language server lints
 * one after another in one process).
 */
const findCache = new WeakMap<Element<boolean>, Map<string, Element<boolean>[]>>();

/**
 * Finds the children that an element is rendered with, those in every branch of a condition included
 * ({@link getRenderedChildrenOfEveryBranch}), and that match the given CSS selector, with caching.
 *
 * Results are cached by element and selector to avoid redundant DOM traversals
 * when the same element/selector combination is queried multiple times.
 *
 * @param el - The parent element to search within.
 * @param selector - The CSS selector to match children against.
 * @returns An array of matching child elements.
 */
export function findChildren(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<boolean>,
	selector: string,
) {
	let bySelector = findCache.get(el);
	if (!bySelector) {
		bySelector = new Map();
		findCache.set(el, bySelector);
	}
	const cached = bySelector.get(selector);
	if (cached) {
		return cached;
	}

	const children = getRenderedChildrenOfEveryBranch(el).filter(
		(child): child is Element<boolean> => child.is(child.ELEMENT_NODE) && child.matches(selector),
	);

	bySelector.set(selector, children);
	return children;
}

/**
 * Whether an element may have a child that the markup does not tell: what a component or an expression renders
 * (`{cells}`).
 *
 * @param el - The parent element.
 * @returns `true` if {@link findChildren} may not find every child.
 */
export function mayHaveUnknownChildren(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<boolean>,
): boolean {
	return (
		!tellsRenderedChildren(el) || getRenderedChildrenOfEveryBranch(el).some(child => mayRenderUnknownElement(child))
	);
}

/**
 * Whether the markup tells which children of an element match a selector, and how many: none may be left out or
 * repeated by a condition or a loop.
 *
 * @param el - The parent element.
 * @param selector - The CSS selector to match children against.
 * @returns `true` if the children are those that {@link findChildren} finds.
 */
export function hasKnownChildren(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<boolean>,
	selector: string,
): boolean {
	return (
		!mayHaveUnknownChildren(el) && findChildren(el, selector).every(child => child.isRenderedWith(el) === 'always')
	);
}
