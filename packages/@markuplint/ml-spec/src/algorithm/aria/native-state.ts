import type { ARIAProperty } from '../../types/index.js';

import { matchesSpecSelector } from '../../utils/match-state.js';
import { mayAttrBeLeftOut } from '../dom/inline-style.js';

import { isUncheckedByMarkup } from './is-unchecked-by-markup.js';
import { isValidAriaValue } from './is-valid-aria-value.js';

/**
 * The value that a native state of the element gives a state or property in place of an attribute. Only `aria-checked`
 * of a checkbox or radio button `input` is given one:
 *
 * - `mixed` by `defaultindeterminate`, a proposal of the HTML Standard, which makes the indeterminateness of a
 *   checkbox initially true. HTML-AAM exposes it whether the element is checked or not, and over an `aria-checked`
 *   attribute. Indeterminateness has no effect on a switch, and a role that takes no `mixed` (`role="switch"`,
 *   `role="option"`) is not given it.
 * - `false` by the absence of `checked`, over an `aria-checked` attribute as well, where the markup tells that the
 *   element is unchecked ({@link isUncheckedByMarkup}). The value of a `checked` that is there is not read here.
 *
 * > checkbox role, with the aria-checked state set to "mixed" if the element's indeterminate IDL attribute is true, or
 * > "true" if the element's checkedness is true, or "false" otherwise
 *
 * > If the element has the indeterminate [IDL] set and the aria-checked attribute set, User Agents MUST expose only the
 * > indeterminate [IDL] state.
 *
 * > An input element in the checkbox or radio state without a checked attribute has an implicit "false" state. User
 * > Agents MUST ignore an aria-checked attribute which conflicts with the native element's implicit checked state.
 *
 * The condition of `mixed` is the one of the attribute in `@markuplint/html-spec` (`spec.input.jsonc`); change them
 * together. Internal to the package: `getComputedAriaProps` and `getARIARequiredStates` read it.
 *
 * @see https://w3c.github.io/html-aam/#el-input-checkbox
 * @see https://w3c.github.io/html-aam/#att-indeterminate
 * @see https://w3c.github.io/html-aam/#att-checked-absent
 * @see https://github.com/whatwg/html/pull/13224
 * @param el - The element
 * @param spec - The state or property
 * @param role - The name of the computed role of the element
 * @returns The value, or `null` if no native state gives it
 */
export function getNativeStateValue(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	spec: ARIAProperty,
	role: string | undefined,
): string | null {
	if (
		spec.name !== 'aria-checked' ||
		el.namespaceURI !== 'http://www.w3.org/1999/xhtml' ||
		el.localName !== 'input'
	) {
		return null;
	}
	if (matchesSpecSelector(el, "[type='checkbox' i][defaultindeterminate]")) {
		// Code that decides whether either attribute is there decides whether the element starts out indeterminate
		if (mayAttrBeLeftOut(el, 'defaultindeterminate') || mayAttrBeLeftOut(el, 'switch')) {
			return null;
		}
		if (matchesSpecSelector(el, ':not([switch])') && isValidAriaValue(spec, 'mixed', role)) {
			return 'mixed';
		}
	}
	if (isUncheckedByMarkup(el) && isValidAriaValue(spec, 'false', role)) {
		return 'false';
	}
	return null;
}
