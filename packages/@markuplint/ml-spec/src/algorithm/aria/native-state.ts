import type { ARIAProperty } from '../../types/index.js';

import { matchesSpecSelector } from '../../utils/match-state.js';

import { isValidAriaValue } from './is-valid-aria-value.js';

/**
 * The value that a native state of the element gives a state or property in place of an attribute: the
 * `defaultindeterminate` attribute of a checkbox, a proposal of the HTML Standard (#5008), makes its indeterminateness
 * initially true, which HTML-AAM exposes as `aria-checked="mixed"` whether the element is checked or not, and over an
 * `aria-checked` attribute. Indeterminateness has no effect on a switch, and a role that takes no `mixed`
 * (`role="switch"`, `role="option"`) is given nothing.
 *
 * > checkbox role, with the aria-checked state set to "mixed" if the element's indeterminate IDL attribute is true, or
 * > "true" if the element's checkedness is true, or "false" otherwise
 *
 * > If the element has the indeterminate [IDL] set and the aria-checked attribute set, User Agents MUST expose only the
 * > indeterminate [IDL] state.
 *
 * The condition is the one of the attribute in `@markuplint/html-spec` (`spec.input.jsonc`); change them together.
 * Internal to the package: `getComputedAriaProps` and `getARIARequiredStates` read it.
 *
 * @see https://w3c.github.io/html-aam/#el-input-checkbox
 * @see https://w3c.github.io/html-aam/#att-indeterminate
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
		spec.name === 'aria-checked' &&
		el.namespaceURI === 'http://www.w3.org/1999/xhtml' &&
		el.localName === 'input' &&
		matchesSpecSelector(el, "[type='checkbox' i][defaultindeterminate]:not([switch])") &&
		isValidAriaValue(spec, 'mixed', role)
	) {
		return 'mixed';
	}
	return null;
}
