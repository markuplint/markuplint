import { matchesSpecSelector } from '../../utils/match-state.js';

/**
 * Whether the markup tells that a checkbox or radio button `input` is not checked: it has no `checked`, and nothing may
 * check it that the markup does not show. It is not told of an element with the `defaultChecked` of a framework, of a
 * checkbox with an `indeterminate` of a framework, of one that a spread attribute may give `checked` (the selector is
 * then undecided, which is not a match), nor of one whose state code may set (`MLElement#mayHaveStateSetByCode` of
 * `@markuplint/ml-core`, which this package cannot import; a DOM `Element` has none).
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
	return (
		el.namespaceURI === 'http://www.w3.org/1999/xhtml' &&
		el.localName === 'input' &&
		matchesSpecSelector(
			el,
			":is([type='checkbox' i]:not([indeterminate]), [type='radio' i]):not([checked], [defaultChecked])",
		) &&
		!(el as Element & { mayHaveStateSetByCode?(): boolean }).mayHaveStateSetByCode?.()
	);
}
