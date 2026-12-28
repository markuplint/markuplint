/**
 * @module
 *
 * What the markup has closed until a script or the user opens it: a `dialog`, a `popover`, and what a `details` has
 * besides its `summary`. The name of another element has no text of it while it is closed. But it is meant to be opened,
 * and the elements in it are to have names then, so `isExposed` does not ask this.
 *
 * So the element whose name is asked for is taken as rendered, with every element that has to be open for that.
 *
 * Only what is known to be closed is: not when code gives the attribute or may set it, nor when a pretender
 * stands for the element, as it may not declare `open`. A style sheet of the author that shows
 * it is not seen.
 */

import { XHTML_NAMESPACE } from '../../const/index.js';

import { isAttrUnknown, setsNoDisplay } from './inline-style.js';
import { getComposedParentElement, isReplacedByChildren, rendersUnknownElement } from './tree-boundary.js';

/**
 * Whether an element is closed, or is in the part of a `details` that is.
 *
 * @param el - An element
 * @param rendered - An element that is taken as rendered: the one whose name is asked for, or the one that refers to
 *   `el`. What is open when it is rendered is not closed
 * @returns `true` when the element is known to be closed
 * @see https://html.spec.whatwg.org/multipage/rendering.html#flow-content-3
 * @see https://html.spec.whatwg.org/multipage/rendering.html#the-details-and-summary-elements
 */
export function isClosedByMarkup(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	rendered: Element | null,
): boolean {
	return (isClosedLayer(el) && !isInOrIs(rendered, el)) || isInClosedDetails(el, rendered);
}

/**
 * Whether the text that is right in an element is closed: that of a `details`, or of what is rendered away in one.
 *
 * @param el - The element that has the text
 * @param rendered - An element that is taken as rendered ({@link isClosedByMarkup})
 * @returns `true` when the text is known to be closed
 */
export function hasClosedText(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	rendered: Element | null,
): boolean {
	let current: Element | null = el;
	while (current && isReplacedByChildren(current)) {
		current = getComposedParentElement(current);
	}
	return !!current && isClosedDetails(current) && !isInSlotOfDetails(rendered, current);
}

/**
 * Whether an element is a `dialog` or a `popover` that is closed. Unlike what is in a closed `details`, it has a computed
 * `display` of `none`.
 *
 * @param el - An element
 * @returns `true` when it is known to be closed
 *
 * > dialog:not([open]) { display: none; }
 *
 * > [popover]:not(:popover-open):not(dialog[open]) { display:none; }
 *
 * @see https://html.spec.whatwg.org/multipage/rendering.html#flow-content-3
 */
export function isClosedLayer(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
): boolean {
	if (el.namespaceURI !== XHTML_NAMESPACE) {
		return false;
	}
	const isDialog = el.localName === 'dialog';
	if (!isDialog && !el.hasAttribute('popover')) {
		return false;
	}
	return (
		!isPretended(el) && (isDialog ? isKnownAbsent(el, 'open') : !isAttrUnknown(el, 'popover')) && setsNoDisplay(el)
	);
}

/**
 * A `display` in the `style` attribute of the element changes nothing: what is closed is the slot that it is in. Every
 * `summary` counts as the one that is shown: which of two in the branches of a condition is the first is not known.
 *
 * > This element is expected to have its style attribute set to "display: block; content-visibility: hidden;" when the details element does not have an open attribute.
 *
 * @see https://html.spec.whatwg.org/multipage/rendering.html#the-details-and-summary-elements
 */
function isInClosedDetails(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	rendered: Element | null,
): boolean {
	// What is rendered in the place of the element is asked itself, and a component may render the `summary`
	if (isReplacedByChildren(el) || rendersUnknownElement(el) || isSummary(el)) {
		return false;
	}
	const parent = getComposedParentElement(el);
	return !!parent && hasClosedText(parent, rendered);
}

function isClosedDetails(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
): boolean {
	return (
		el.localName === 'details' &&
		el.namespaceURI === XHTML_NAMESPACE &&
		!isPretended(el) &&
		isKnownAbsent(el, 'open')
	);
}

function isSummary(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
): boolean {
	return el.localName === 'summary' && el.namespaceURI === XHTML_NAMESPACE;
}

function isInOrIs(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element | null,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	ancestor: Element,
): boolean {
	for (let current = el; current; current = getComposedParentElement(current)) {
		if (current === ancestor) {
			return true;
		}
	}
	return false;
}

/** Whether an element is in what a `details` has besides its `summary` */
function isInSlotOfDetails(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element | null,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	details: Element,
): boolean {
	let child: Element | null = null;
	for (let current = el; current; current = getComposedParentElement(current)) {
		if (current === details) {
			return child !== null && !isSummary(child);
		}
		if (!isReplacedByChildren(current)) {
			child = current;
		}
	}
	return false;
}

function isKnownAbsent(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	name: string,
): boolean {
	return !el.hasAttribute(name) && !isAttrUnknown(el, name);
}

/**
 * Whether a pretender stands for the element (`MLElement#pretenderContext` of `@markuplint/ml-core`). A DOM has none.
 */
function isPretended(el: object): boolean {
	return (
		(el as { readonly pretenderContext?: { readonly type: string } | null }).pretenderContext?.type === 'pretender'
	);
}
