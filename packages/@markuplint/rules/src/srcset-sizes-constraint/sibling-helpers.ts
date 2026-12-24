import type { Element } from '@markuplint/ml-core';

import { mayBeRenderedTogether } from '@markuplint/ml-core';

import { hasSizesAuto } from './parse-srcset.js';
import { isAttrUnknown } from '../helpers.js';

/**
 * Iterate the element's following element siblings in document order, without those that no render has with the
 * element (`<% if (a) { %><source …><% } else { %><source …><% } %>`).
 *
 * Shared by `no-unpaired-srcset-sizes`, `sizes-auto-requires-lazy-loading`, and
 * `no-always-matching-source` — the three rules split out of the former
 * `srcset-sizes-constraint` rule that need to look at a `<source>`'s following
 * siblings.
 *
 * @param el - The element whose following siblings to iterate
 * @yields Each following element sibling, nearest first
 */
export function* followingElementSiblings(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<boolean>,
): Generator<Element<boolean>> {
	let sibling = el.nextElementSibling;
	while (sibling != null) {
		if (mayBeRenderedTogether(el, sibling)) {
			yield sibling;
		}
		sibling = sibling.nextElementSibling;
	}
}

/**
 * Find the first following sibling `<img>` element: the one of each branch when it is written in the branches of a
 * conditional. Per the spec, the img does not have to be the immediately next sibling.
 *
 * @param el - The starting element to search from
 * @returns The `<img>` elements, no two of which are rendered together; empty if there is none
 */
export function findFollowingImgs(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<boolean>,
): Element<boolean>[] {
	const imgs: Element<boolean>[] = [];
	for (const sibling of followingElementSiblings(el)) {
		if (sibling.localName === 'img' && !imgs.some(img => mayBeRenderedTogether(img, sibling))) {
			imgs.push(sibling);
		}
	}
	return imgs;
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
