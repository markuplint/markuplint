/* eslint-disable @typescript-eslint/prefer-readonly-parameter-types -- AccnameElement wraps mutable DOM types */

import type { AccnameElement } from './types.js';

import { hasText } from '@markuplint/shared';

import { getTreeChildElements } from '../../dom/tree-boundary.js';

/**
 * Checks whether an SVG element has any accessible name source, without performing
 * the full name computation.
 *
 * Used by `get-computed-role.ts` for SVG accessibility tree inclusion decisions
 * per SVG-AAM §4.1.2. This is a lightweight check that avoids the full AccName
 * algorithm, breaking the circular dependency between role computation and
 * name computation.
 *
 * Checks (in order): `aria-label`, `aria-labelledby`, `<title>` child, `<desc>` child.
 *
 * The children are the ones that the element has as it is rendered ({@link getTreeChildElements}),
 * as in the name computation, whose `AccnameResolver.getChildNodes` is not there to
 * be asked: `getComputedRole` has no resolver to pass.
 *
 * @param el - The SVG element to check for accessible name sources
 * @returns True if the element has aria-label, aria-labelledby, or a title/desc child
 * @see https://www.w3.org/TR/svg-aam/#include_elements — SVG-AAM §4.1.2
 */
export function hasSvgAccessibleNameSource(el: AccnameElement): boolean {
	if (hasText(el.getAttribute('aria-label'))) {
		return true;
	}
	if (hasText(el.getAttribute('aria-labelledby'))) {
		return true;
	}
	for (const child of getTreeChildElements(el)) {
		if ((child.localName === 'title' || child.localName === 'desc') && hasText(child.textContent)) {
			return true;
		}
	}
	return false;
}
