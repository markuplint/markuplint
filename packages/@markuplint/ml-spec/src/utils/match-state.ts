import type { SpecElement } from '../types/spec-element.js';

/**
 * Whether an element matches a selector, does not, or the markup does not decide it (`MLElement#matchState` of
 * `@markuplint/ml-core`): a condition on a value known only when it is rendered, or on an attribute that a spread
 * attribute may set.
 */
export type MatchState = 'matched' | 'unmatched' | 'unknown';

/**
 * Asks an element whether it matches a selector, with the answer that the markup does not decide
 * (`MLElement#matchState` of `@markuplint/ml-core`).
 *
 * @param el - The element
 * @param selector - The selector
 * @returns The state of the match
 */
export function getMatchState(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SpecElement,
	selector: string,
): MatchState {
	return el.matchState(selector);
}
