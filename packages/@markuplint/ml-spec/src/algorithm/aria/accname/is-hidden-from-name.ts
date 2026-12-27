import { isClosedByMarkup } from '../../dom/is-closed-by-markup.js';
import { isHiddenByMarkup } from '../../dom/is-hidden-by-markup.js';
import { isAriaTrue } from '../is-aria-true.js';

/**
 * Whether the markup says that the name of another element has nothing of an element: it is out of the accessibility tree
 * (`aria-hidden`), the page does not show it ({@link isHiddenByMarkup}), or it is closed ({@link isClosedByMarkup}).
 * What refers to such an element reads all of it all the same.
 *
 * Every reader of the text of a name asks this: the computation of a name in this package and in `@markuplint/ml-core`,
 * what is not known of a content there, and the rules that collect the sources of a name.
 *
 * @param el - An element
 * @param rendered - An element that is taken as rendered: the one that is named, or the one that refers to `el`
 * @returns `true` when the element is no part of a name
 * @see https://w3c.github.io/accname/#computation-steps — step 2A
 */
export function isHiddenFromName(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	rendered: Element | null,
): boolean {
	return isAriaTrue(el.getAttribute('aria-hidden')) || isHiddenByMarkup(el) || isClosedByMarkup(el, rendered);
}
