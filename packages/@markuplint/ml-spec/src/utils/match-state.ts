/**
 * Whether an element matches a selector, does not, or the markup does not decide it (`MLElement#matchState` of
 * `@markuplint/ml-core`): a condition on a value known only when it is rendered, or on an attribute that a spread
 * attribute may set.
 */
export type MatchState = 'matched' | 'unmatched' | 'unknown';

/**
 * Asks an element whether it matches a selector of a specification (a condition of the spec data, such as `[href]` for
 * the role of an `a`), with the answer that the markup does not decide where the element can tell it. A DOM `Element`
 * has no such answer: the markup is what it has, so it matches or it does not.
 *
 * The specification is about the element that is rendered. A component that a pretender stands for is asked as what it
 * is rendered as alone (`MLElement#renderedMatchState`), where `matches()` and `matchState()` of
 * `@markuplint/ml-core` also try the component as it is written, which is for a selector that a user writes
 * (`Button[variant="primary"]`): a `tabindex` that the component does not pass on makes nothing focusable.
 *
 * This package takes the elements of a DOM and those of `@markuplint/ml-core`, which it cannot import: the answer is
 * read from `renderedMatchState`, or else from `matchState`, when the element has it.
 *
 * @param el - The element
 * @param selector - The selector
 * @returns The state of the match
 */
export function getMatchState(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	selector: string,
): MatchState {
	const withState = el as Element & {
		renderedMatchState?(selector: string): MatchState;
		matchState?(selector: string): MatchState;
	};
	return (
		withState.renderedMatchState?.(selector) ??
		withState.matchState?.(selector) ??
		(el.matches(selector) ? 'matched' : 'unmatched')
	);
}

/**
 * Whether an element is known to match a selector of a specification ({@link getMatchState}): what the markup does not
 * decide is not a match.
 *
 * @param el - The element
 * @param selector - The selector
 * @returns `true` if it matches
 */
export function matchesSpecSelector(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	selector: string,
): boolean {
	return getMatchState(el, selector) === 'matched';
}
