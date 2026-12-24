import type { ChildNode, Element } from '@markuplint/ml-core';

import { mayBeRenderedTogether } from '@markuplint/ml-core';

import { hasSizesAuto } from './parse-srcset.js';
import { isAttrUnknown, mayRenderUnknownElement } from '../helpers.js';
import { getRenderedSiblings, tellsRenderedChildren } from '../rendered-children.js';

/**
 * The siblings that follow the element where it is rendered, nearest first: what a component renders after the
 * children given to it, and the branches of a conditional block, but not those that are never rendered with it.
 */
function getFollowingSiblings(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<boolean>,
): readonly ChildNode<boolean>[] {
	const siblings = getRenderedSiblings(el);
	return siblings
		.slice(siblings.indexOf(el) + 1)
		.filter(sibling => !sibling.is(sibling.ELEMENT_NODE) || sibling.isRenderedWith(el) !== 'never');
}

/**
 * The element's following element siblings in document order.
 *
 * Shared by `no-unpaired-srcset-sizes`, `sizes-auto-requires-lazy-loading`, and
 * `no-always-matching-source` — the three rules split out of the former
 * `srcset-sizes-constraint` rule that need to look at a `<source>`'s following
 * siblings.
 *
 * @param el - The element whose following siblings to return
 * @returns The following element siblings, nearest first
 */
export function followingElementSiblings(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<boolean>,
): readonly Element<boolean>[] {
	return getFollowingSiblings(el).filter(sibling => sibling.is(sibling.ELEMENT_NODE));
}

/**
 * Find the first following sibling `<img>` element: the one of each branch when it is written in the branches of a
 * conditional. Per the spec, the img does not have to be the immediately next sibling.
 *
 * @param el - The starting element to search from
 * @returns The `<img>` elements, no two of which are rendered together; empty if there is none, or `undefined` if
 *   something that the markup does not tell may be it
 */
export function findFollowingImgs(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<boolean>,
): readonly Element<boolean>[] | undefined {
	const siblings = getFollowingSiblings(el);
	const imgs: Element<boolean>[] = [];
	for (const sibling of siblings) {
		if (
			sibling.is(sibling.ELEMENT_NODE) &&
			sibling.localName === 'img' &&
			!imgs.some(img => mayBeRenderedTogether(img, sibling))
		) {
			imgs.push(sibling);
		}
	}
	if (imgs.length > 0) {
		return imgs;
	}
	const parent = el.treeParentElement;
	const isKnown = (!parent || tellsRenderedChildren(parent)) && !mayBeFollowedByUnknownElement(el, siblings);
	return isKnown ? [] : undefined;
}

/** The expression that holds the element may render something after it as well (`{[<source />, img]}` of JSX). */
function mayBeFollowedByUnknownElement(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<boolean>,
	followingSiblings: readonly ChildNode<boolean>[],
): boolean {
	const holders = getRenderedSiblings(el).filter(sibling => sibling.contains(el));
	return [...holders, ...followingSiblings].some(sibling => mayRenderUnknownElement(sibling));
}

/**
 * Whether an `<img>`'s `loading` attribute is in the Lazy state.
 *
 * @param img - The `<img>` element
 * @returns `true` / `false`, or `null` when it cannot be known statically (a written
 *   `loading` that is not known, `isAttrUnknown`, or one that is not written and that code may set)
 */
export function isLazyLoading(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	img: Element<boolean>,
): boolean | null {
	const loading = img.getAttributeNode('loading');
	if (loading ? isAttrUnknown(loading) : img.attributeMayBeSetByCode('loading')) {
		return null;
	}
	// The keyword is matched ASCII case-insensitively (HTML LS § lazy-loading attributes).
	return loading?.value.toLowerCase() === 'lazy';
}

/**
 * Whether an `<img>` "allows auto-sizes".
 *
 * HTML LS § allows-auto-sizes: its `loading` attribute is in the Lazy state,
 * and its `sizes` attribute's value is `auto` (ASCII case-insensitive) or
 * starts with `auto,`. `loading="lazy"` alone is not enough: that is what
 * the `<source>` direction of `no-unpaired-srcset-sizes` and
 * `sizes-auto-requires-lazy-loading` both depend on.
 *
 * @see https://html.spec.whatwg.org/multipage/embedded-content.html#allows-auto-sizes
 * @param img - The `<img>` element
 * @returns `true` / `false`, or `null` when it cannot be known statically
 */
export function allowsAutoSizes(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	img: Element<boolean>,
): boolean | null {
	const lazy = isLazyLoading(img);
	const auto = isAutoSizes(img);
	if (lazy === false || auto === false) {
		return false;
	}
	return lazy === null || auto === null ? null : true;
}

/**
 * Whether an `<img>`'s `sizes` attribute is `auto` or starts with `auto,`
 * (the `sizes` half of "allows auto-sizes"; see `hasSizesAuto`).
 *
 * @param img - The `<img>` element
 * @returns `true` / `false`, or `null` when it cannot be known statically (a written
 *   `sizes` that is not known, `isAttrUnknown`, or one that is not written and that code may set)
 */
export function isAutoSizes(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	img: Element<boolean>,
): boolean | null {
	const sizes = img.getAttributeNode('sizes');
	if (sizes ? isAttrUnknown(sizes) : img.attributeMayBeSetByCode('sizes')) {
		return null;
	}
	return sizes != null && hasSizesAuto(sizes.value);
}
