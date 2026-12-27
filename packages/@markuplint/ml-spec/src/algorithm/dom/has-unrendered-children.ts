import type { AccnameElement } from '../aria/accname/types.js';

import { UNRENDERED_CHILDREN_ELEMENTS, XHTML_NAMESPACE } from '../../const/index.js';

import { isAttrUnknown } from './inline-style.js';

/**
 * Whether what is written in an element is not rendered where the element is supported, so that it is no text of a name.
 * It is for browsers that do not support the element. Every current browser supports these elements.
 *
 * > User agents should not show this content to the user; it is intended for older web browsers which do not support video, so that text can be shown to the users of these older browsers informing them of how to access the video contents.
 *
 * > User agents should not show this content to the user; it is intended for older web browsers which do not support audio, so that text can be shown to the users of these older browsers informing them of how to access the audio contents.
 *
 * > Descendants of iframe elements represent nothing.
 *
 * > Authors are encouraged to also include the current value and the maximum value inline as text inside the element, so that the progress is made available to users of legacy user agents.
 *
 * > Authors are encouraged to include a textual representation of the gauge's state in the element's contents, for users of user agents that do not support the meter element.
 *
 * An `object` renders its content in the place of a resource. The one that names a resource is taken to show it: whether it
 * can be loaded is not in the markup. When the markup does not tell whether it names one, the content is taken as rendered.
 *
 * > If the data attribute is present and its value is not the empty string:
 *
 * > Due to the algorithm above, the contents of object elements act as fallback content, used only when referenced resources can't be shown (e.g. because it returned a 404 error).
 *
 * @see https://html.spec.whatwg.org/multipage/media.html#the-video-element
 * @see https://html.spec.whatwg.org/multipage/media.html#the-audio-element
 * @see https://html.spec.whatwg.org/multipage/iframe-embed-object.html#the-iframe-element
 * @see https://html.spec.whatwg.org/multipage/iframe-embed-object.html#the-object-element
 * @see https://html.spec.whatwg.org/multipage/form-elements.html#the-progress-element
 * @see https://html.spec.whatwg.org/multipage/form-elements.html#the-meter-element
 *
 * @param el - An element
 * @returns `true` if none of its children is rendered
 */
export function hasUnrenderedChildren(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: AccnameElement,
): boolean {
	if (el.namespaceURI !== XHTML_NAMESPACE || !UNRENDERED_CHILDREN_ELEMENTS.has(el.localName)) {
		return false;
	}
	return el.localName !== 'object' || (!!el.getAttribute('data') && !isDataUnknown(el));
}

/** An element that has no more than the computation of a name requires has no code to ask for */
function isDataUnknown(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: AccnameElement,
): boolean {
	return 'getAttributeNode' in el && isAttrUnknown(el as Element, 'data');
}
