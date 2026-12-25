import { hasSubtreeHidingStyle, hasVisibleDescendantByStyle, isInvisibleByStyle } from './inline-style.js';
import { isDatalistElement } from './tree-boundary.js';

const XHTML_NAMESPACE = 'http://www.w3.org/1999/xhtml';

/**
 * Whether the markup of an element says that the page does not show it: the `hidden` attribute, a `style` that hides
 * it, a `datalist`, or a `noscript`, which is taken as a page with scripting has it, as the accessibility tree is
 * (`isExposed`). It is asked of the element alone, so what is in it is not walked, and the name of another element
 * reads nothing of it (AccName step 2A). `aria-hidden` is not asked: the page shows such an element.
 *
 * @param el - An element
 * @returns `true` when the element is not shown
 * @see https://w3c.github.io/accname/#computation-steps
 * @see https://html.spec.whatwg.org/multipage/scripting.html#the-noscript-element
 */
export function isHiddenByMarkup(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
): boolean {
	return (
		el.hasAttribute('hidden') ||
		hasSubtreeHidingStyle(el) ||
		isDatalistElement(el) ||
		(el.localName === 'noscript' && el.namespaceURI === XHTML_NAMESPACE) ||
		// Not when an element in it is visible again: then the elements are asked one by one
		(isInvisibleByStyle(el) && !hasVisibleDescendantByStyle(el))
	);
}
