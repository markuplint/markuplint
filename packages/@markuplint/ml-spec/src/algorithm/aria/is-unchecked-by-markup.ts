import { matchesSpecSelector } from '../../utils/match-state.js';
import { mayAttrBeLeftOut } from '../dom/inline-style.js';

/**
 * Whether the markup tells that a checkbox or radio button `input` is not checked: it has no `checked`, and no code may
 * check it ({@link isCheckednessToldByMarkup}).
 *
 * > An input element in the checkbox or radio state without a checked attribute has an implicit "false" state.
 *
 * @see https://w3c.github.io/html-aam/#att-checked-absent
 * @param el - The element
 * @returns `true` if it is a checkbox or radio button that is not checked
 */
export function isUncheckedByMarkup(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
): boolean {
	return isCheckednessToldByMarkup(el) && !el.hasAttribute('checked');
}

/**
 * Whether the markup tells that a checkbox or radio button `input` is not indeterminate: no code may make it so, and it
 * has no `defaultindeterminate`, which a switch takes no effect from.
 *
 * @param el - The element
 * @returns `true` if it is a checkbox or radio button that is not indeterminate
 */
export function isDeterminateByMarkup(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
): boolean {
	if (!isCheckednessToldByMarkup(el)) {
		return false;
	}
	return (
		!matchesSpecSelector(el, "[type='checkbox' i][defaultindeterminate]") ||
		(el.hasAttribute('switch') && !mayAttrBeLeftOut(el, 'switch'))
	);
}

/**
 * A spread attribute, a binding, a reference to the element and a component that a pretender maps to it leave the
 * checkedness to code (`MLElement#mayHaveCheckednessSetByCode` of `@markuplint/ml-core`, which this package cannot
 * import and calls by name; a DOM `Element` has none). A `type` that is not known is not a match.
 */
function isCheckednessToldByMarkup(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
): boolean {
	return (
		el.namespaceURI === 'http://www.w3.org/1999/xhtml' &&
		el.localName === 'input' &&
		matchesSpecSelector(el, ":is([type='checkbox' i], [type='radio' i])") &&
		!(el as Element & { mayHaveCheckednessSetByCode?(): boolean }).mayHaveCheckednessSetByCode?.()
	);
}
