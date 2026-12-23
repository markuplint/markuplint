import type { SelectorElement, SelectorResult } from '../types.js';

/**
 * Makes the handler of a pseudo-class that asks about the element that is rendered (its role, its name), so that the
 * answer is the same whether a component is matched as what it is rendered as or as it is written
 * ({@link SelectorElement.readAsRendered}).
 *
 * @param match - Matches the rendered element
 * @returns The handler
 */
export function ofRenderedElement(match: (el: SelectorElement) => SelectorResult) {
	return (
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		el: SelectorElement,
	): SelectorResult => (el.readAsRendered ? el.readAsRendered(() => match(el)) : match(el));
}
