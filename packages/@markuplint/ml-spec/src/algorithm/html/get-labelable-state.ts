import type { MatchState } from '../../utils/match-state.js';

import { LABELABLE_ELEMENTS } from '../../const/accname.js';
import { XHTML_NAMESPACE } from '../../const/dom.js';
import { getMatchState } from '../../utils/match-state.js';

const LABELABLE_SELECTOR = [...LABELABLE_ELEMENTS]
	.map(name => (name === 'input' ? 'input:not([type="hidden" i])' : name))
	.join(',');

/**
 * Whether an element is labelable, as far as the markup tells: `unknown` is an `input` that may be in the Hidden state.
 * An element of that name in another namespace is not (`<svg><button>`).
 *
 * A form-associated custom element is labelable as well, which the markup does not tell of a custom element: it is
 * `unmatched` here.
 *
 * @param el - The element
 * @returns The state
 * @see https://html.spec.whatwg.org/multipage/forms.html#category-label
 */
export function getLabelableState(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
): MatchState {
	return el.namespaceURI === XHTML_NAMESPACE ? getMatchState(el, LABELABLE_SELECTOR) : 'unmatched';
}
