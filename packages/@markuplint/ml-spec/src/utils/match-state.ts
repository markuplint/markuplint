/**
 * Whether an element matches a selector, does not, or the markup does not decide it (`MLElement#matchState` of
 * `@markuplint/ml-core`): a condition on a value known only when it is rendered, or on an attribute that a spread
 * attribute may set.
 */
export type MatchState = 'matched' | 'unmatched' | 'unknown';

/**
 * Asks an element whether it matches a selector, with the answer that the markup does not decide where the element
 * can tell it. A DOM `Element` has no such answer: the markup is what it has, so it matches or it does not.
 *
 * This package takes the elements of a DOM and those of `@markuplint/ml-core`, which it cannot import: the answer is
 * read from `matchState` when the element has it.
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
	const withState = el as Element & { readonly matchState?: (selector: string) => MatchState };
	if (typeof withState.matchState === 'function') {
		return withState.matchState(selector);
	}
	return el.matches(selector) ? 'matched' : 'unmatched';
}
