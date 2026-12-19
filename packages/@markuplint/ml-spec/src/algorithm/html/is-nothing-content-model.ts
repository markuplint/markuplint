import type { SpecElement } from '../../types/spec-element.js';
import { isVoidElement } from './is-void-element.js';

/**
 * Determines whether an element uses the "nothing" content model, meaning it
 * must not contain any content. This includes void elements as well as
 * `<iframe>`, `<template>` and `<fencedframe>` elements.
 *
 * @see https://html.spec.whatwg.org/multipage/dom.html#the-nothing-content-model
 * @see https://html.spec.whatwg.org/multipage/indices.html#elements-3
 * @see https://wicg.github.io/fenced-frame/#the-fencedframe-element
 * > Content model: Nothing.
 *
 * The list is written by hand: reading `contents: false` from the spec data would also take `selectedcontent`,
 * `mml:mprescripts` and `mml:mspace`, which are not this algorithm's concern, and drop `template`, whose data
 * describes its template contents.
 *
 * @param el - The DOM element to check
 * @returns `true` if the element has the "nothing" content model
 */
export function isNothingContentModel(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SpecElement,
) {
	return isVoidElement(el) || ['iframe', 'template', 'fencedframe'].includes(el.localName);
}
