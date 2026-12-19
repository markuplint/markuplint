/* eslint-disable @typescript-eslint/prefer-readonly-parameter-types -- AccnameElement wraps mutable DOM types */

import type { AccnameElement } from './types.js';

import { hasText } from '@markuplint/shared';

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
 * Known limitation: this reads `el.childElements`, not `AccnameResolver.getChildNodes`,
 * because `getComputedRole` has no resolver to pass. For a pretended component it
 * therefore answers from the children written at the usage site, while the name
 * computation reads the ones the component renders. A `<title>` that comes only
 * from the `contents` of a pretender names nothing in either: those entries are
 * childless, so it has no text.
 *
 * @param el - The SVG element to check for accessible name sources
 * @returns True if the element has aria-label, aria-labelledby, or a title/desc child
 * @see https://www.w3.org/TR/svg-aam/#include_elements — SVG-AAM §4.1.2
 */
export function hasSvgAccessibleNameSource(el: AccnameElement): boolean {
	if (hasText(el.getAttrValue('aria-label'))) {
		return true;
	}
	if (hasText(el.getAttrValue('aria-labelledby'))) {
		return true;
	}
	for (const child of el.childElements) {
		if ((child.localName === 'title' || child.localName === 'desc') && hasText(child.textContent)) {
			return true;
		}
	}
	return false;
}
