/* eslint-disable @typescript-eslint/prefer-readonly-parameter-types -- AccnameElement wraps mutable DOM types */

import type {
	AccnameComputeFn,
	AccnameElement,
	AccnameNode,
	AccnameResolver,
	AccnameResult,
	AccnameVisited,
} from './types.js';

import { asciiLowerCase, hasText, splitOnAsciiWhitespace, trimAsciiWhitespace } from '@markuplint/shared';

import {
	ELEMENT_NODE,
	INPUT_TYPES_WITHOUT_PLACEHOLDER,
	LABELABLE_ELEMENTS,
	SVG_NAMESPACE,
	TEXT_LIKE_INPUT_TYPES,
	TEXT_NODE,
	XHTML_NAMESPACE,
} from '../../../const/index.js';
import { hasUnrenderedChildren } from '../../dom/has-unrendered-children.js';
import { getTreeParentElement, isRenderedAway } from '../../dom/tree-boundary.js';
import { resolveAriaLabelledby } from './aria-steps.js';

export { EMBEDDED_CONTROL_ROLES } from '../../../const/index.js';

type ContentText = {
	readonly resolver: AccnameResolver;
	readonly inLabelledbyTraversal: boolean;
	readonly text: string;
};

/**
 * The text of what the computation has read, by what it was read with. A computation starts with a set of its own, so
 * nothing outlives it.
 *
 * What an element holds is asked for more than once: for its name, then, when that is empty or its `title`, for the text
 * that it adds to the name of what holds it, and a `legend` or a `caption` with no text again as a part of the content.
 * Read again each time, every level of nested elements would double the time.
 */
const contentTexts = new WeakMap<AccnameVisited, Map<AccnameElement, ContentText>>();

/**
 * Implements AccName 1.2 §4.3.2 Steps 2F and 2C:
 *
 * **Step 2F**, the name from content:
 *
 * > Otherwise, if the current node's role allows name from content, or if the current node is referenced by
 * > aria-labelledby, aria-describedby, or is a native host language text alternative element (e.g. label in HTML),
 * > or is a descendant of a native host language text alternative element:
 *
 * **Step 2C**, the embedded controls:
 *
 * > Otherwise, if the current node is a control embedded within the label (e.g. any element directly referenced by
 * > aria-labelledby) for another widget, where the user can adjust the embedded control's value, then return the
 * > embedded control as part of the text alternative in the following manner:
 *
 * `aria-label` is ignored for an embedded control during this traversal:
 *
 * > If traversal of the current node is due to Name From Content descendant node recursion and the current node is an
 * > embedded control, ignore aria-label and skip to rule Embedded Control.
 *
 * Can't be detected: CSS-generated content (`::before`/`::after` with the `content`
 * property) is not included. AccName 1.2 §4.3.2 Step 2G specifies that CSS
 * generated textual content should be part of the accumulated text, but markuplint
 * performs static HTML analysis without CSS processing, so this content is
 * unavailable at lint time.
 *
 * @see https://w3c.github.io/accname/#computation-steps — AccName 1.2 §4.3.2 Step 2F
 * @see https://w3c.github.io/accname/#comp_embedded_control — AccName 1.2 §4.3.2 Step 2C
 */
export function resolveNameFromContent(
	el: AccnameElement,
	resolver: AccnameResolver,
	visited: AccnameVisited,
	computeFn: AccnameComputeFn,
	inLabelledbyTraversal: boolean,
): string {
	const read = contentTexts.get(visited)?.get(el);
	if (read && read.resolver === resolver && read.inLabelledbyTraversal === inLabelledbyTraversal) {
		return read.text;
	}

	const inside = visitedInside(el, visited);
	const readsText = !hidesOwnText(el, resolver);
	const parts: string[] = [];
	for (const child of getChildNodes(el, resolver)) {
		if (child.nodeType === TEXT_NODE) {
			parts.push(readsText ? (child.textContent ?? '') : '');
		} else if (child.nodeType === ELEMENT_NODE) {
			const childEl = child as AccnameElement;
			if (isSvgDescriptiveElement(childEl)) {
				continue;
			}
			if (resolver.isEmbeddedControl(childEl)) {
				// Step 2C: Embedded controls — use value directly, aria-label is ignored
				parts.push(embeddedControlText(childEl, resolver, inside, computeFn, inLabelledbyTraversal));
			} else {
				const result = computeFn(childEl, resolver, inLabelledbyTraversal, inside);
				parts.push(
					descendantText(result, () =>
						collectTextContent(childEl, resolver, inside, computeFn, inLabelledbyTraversal),
					),
				);
			}
		}
	}

	const text = parts.join(' ');
	const texts = contentTexts.get(visited) ?? new Map<AccnameElement, ContentText>();
	texts.set(el, { resolver, inLabelledbyTraversal, text });
	contentTexts.set(visited, texts);
	return text;
}

/**
 * The text that a descendant adds to a name from content. Its content comes before its tooltip attribute: the
 * recursion into what it holds (Step 2H) is before Tooltip (Step 2I), so a name that is the `title` of the
 * descendant gives way to the text of its content when there is some.
 *
 * > Otherwise, if the current node is a descendant of an element whose Accessible Name or Accessible Description is being computed, and contains descendants, proceed to Name From Content Reset.
 *
 * > Otherwise, if the current node has a Tooltip attribute, return its value.
 *
 * @see https://w3c.github.io/accname/#computation-steps — AccName 1.2 §4.3.2
 * @param result - The text alternative that the computation gave it
 * @param readContent - Collects the text of what it holds, for an element whose name is not that text
 * @returns The text to accumulate
 */
export function descendantText(result: AccnameResult, readContent: () => string): string {
	if (result.name && result.source !== 'title') {
		return result.name;
	}
	const content = readContent();
	return result.name && !hasText(content) ? result.name : content;
}

/**
 * The set that what `el` holds is read with. A `figure` whose content is read reads its `figcaption` there, so an
 * image in it is not named by that `figcaption` as well: each node is consulted only once.
 *
 * > Each node in the subtree is consulted only once.
 *
 * @see https://w3c.github.io/accname/#comp_name_from_content
 */
export function visitedInside(el: AccnameElement, visited: AccnameVisited): AccnameVisited {
	return el.localName === 'figure' && el.namespaceURI === XHTML_NAMESPACE ? new Set([...visited, el]) : visited;
}

/**
 * [Implementation-specific extension] Recursively collects text content
 * from an element and its descendants during name-from-content traversal.
 *
 * The AccName spec (§4.3.2 Step 2F) only formally defines name-from-content
 * for elements whose role's `nameFrom` includes `"content"`. However,
 * intermediate wrapper elements (e.g., `<span>` inside `<button>`) may
 * have roles that do NOT include `nameFrom: ["content"]`, yet their text
 * must still be collected for the parent's name computation to work.
 *
 * This function provides that "transparent traversal": when `computeFn`
 * returns no name for a child element, this function recursively collects
 * the child's text content regardless of its role settings.
 *
 * Hidden elements (per `resolver.isHidden`) are excluded.
 */
function collectTextContent(
	el: AccnameElement,
	resolver: AccnameResolver,
	visited: AccnameVisited,
	computeFn: AccnameComputeFn,
	inLabelledbyTraversal: boolean,
): string {
	return resolver.isHidden(el) ? '' : resolveNameFromContent(el, resolver, visited, computeFn, inLabelledbyTraversal);
}

/**
 * The text an embedded control reached by name-from-content recursion
 * contributes, in the order of AccName §4.3.2: nothing when it is hidden
 * (Step 2A), the text of its `aria-labelledby` outside an ongoing
 * `aria-labelledby` traversal (Step 2B), otherwise its value (Step 2C), as its
 * `aria-label` is ignored (Step 2D).
 *
 * @see https://w3c.github.io/accname/#comp_label
 *
 * > If traversal of the current node is due to Name From Content descendant node recursion and the current node is an embedded control, ignore aria-label and skip to rule Embedded Control.
 */
export function embeddedControlText(
	el: AccnameElement,
	resolver: AccnameResolver,
	visited: AccnameVisited,
	computeFn: AccnameComputeFn,
	inLabelledbyTraversal: boolean,
): string {
	const hidden = resolver.isHidden(el);
	resolver.onVisit?.(el, { hidden, embeddedControl: true, inLabelledbyTraversal });
	if (hidden) {
		return '';
	}
	if (!inLabelledbyTraversal) {
		const labelledby = resolveAriaLabelledby(el, resolver, visited, computeFn);
		if (labelledby) {
			return labelledby.name;
		}
	}
	return getEmbeddedControlValue(el, resolver);
}

/**
 * Implements AccName 1.2 §4.3.2 Step 2C embedded control value resolution:
 * - **Range controls** (slider/spinbutton/input[range]):
 *   aria-valuetext → aria-valuenow → value attr → textContent
 * - **Textbox/combobox/searchbox** (input[text-like]/textarea):
 *   value attr → textContent
 * - **Listbox** (select): selected option text (static analysis approximation)
 *
 * @see https://w3c.github.io/accname/#comp_embedded_control — AccName 1.2 §4.3.2 Step 2C
 */
function getEmbeddedControlValue(el: AccnameElement, resolver: AccnameResolver): string {
	const role = splitOnAsciiWhitespace(asciiLowerCase(el.getAttribute('role') ?? ''))[0];

	// Range controls: slider, spinbutton, input[type=range]
	if (role === 'slider' || role === 'spinbutton' || (el.localName === 'input' && getInputType(el) === 'range')) {
		const valuetext = el.getAttribute('aria-valuetext');
		if (valuetext != null && hasText(valuetext)) {
			return valuetext;
		}
		const valuenow = el.getAttribute('aria-valuenow');
		if (valuenow != null && hasText(valuenow)) {
			return valuenow;
		}
		const value = el.getAttribute('value');
		if (value != null && hasText(value)) {
			return value;
		}
		return getTextContent(el, resolver);
	}

	// Textbox/combobox: value attr -> textContent
	if (
		role === 'textbox' ||
		role === 'combobox' ||
		role === 'searchbox' ||
		el.localName === 'textarea' ||
		(el.localName === 'input' && isTextLikeInput(el))
	) {
		const value = el.getAttribute('value');
		if (value != null) {
			return value;
		}
		return getTextContent(el, resolver);
	}

	// Listbox/select: selected option text
	if (el.localName === 'select') {
		return getSelectedOptionText(el, resolver);
	}
	return getTextContent(el, resolver);
}

/**
 * Gets the text content of the selected `<option>` elements within a `<select>`.
 *
 * AccName 1.2 §4.3.2 Step 2C specifies that a listbox should return the
 * text of the **selected** option(s). Since this is static analysis, we
 * approximate by checking the `selected` attribute on `<option>` elements.
 * If no option has `selected`, the first non-disabled option is used
 * (matching the HTML spec's default selection behavior for non-`multiple` selects).
 *
 * For `<select multiple>` with multiple `selected` options, texts are
 * joined with a space separator.
 *
 * **Future work (#2069 — customizable `<select>` / `<selectedcontent>`):**
 *
 * When customizable `<select>` is supported:
 * 1. `collectOptions` must skip non-`<option>` children that the new content
 *    model allows (e.g., `<button>`, `<datalist>`, `<selectedcontent>`, `<div>`).
 * 2. Consider whether `<selectedcontent>` (which clones the selected option's
 *    content into the button area) affects name computation, or whether we
 *    should continue to resolve from `<option>` elements directly.
 * 3. Parse5 must support the new `<select>` content model first.
 *
 * @see https://github.com/markuplint/markuplint/issues/2069 — `<select>` and `<selectedcontent>` support
 */
function getSelectedOptionText(el: AccnameElement, resolver: AccnameResolver): string {
	const options = collectOptions(el, resolver);
	const selected = options.filter(opt => opt.hasAttribute('selected'));

	if (selected.length > 0) {
		return selected.map(opt => getOptionText(opt, resolver)).join(' ');
	}

	// No explicit selected attr: HTML spec says first non-disabled option is selected
	// (only for non-multiple selects, but we approximate for all)
	const first = options.find(opt => !opt.hasAttribute('disabled'));
	return first ? getOptionText(first, resolver) : '';
}

/**
 * The text alternative of a chosen option: `aria-label` (Step 2D), then what HTML shows for it, which is its
 * `label` attribute when that is not empty and its text otherwise.
 *
 * @see https://html.spec.whatwg.org/multipage/form-elements.html#the-option-element
 */
function getOptionText(option: AccnameElement, resolver: AccnameResolver): string {
	const ariaLabel = option.getAttribute('aria-label');
	const label = option.getAttribute('label');
	const text = hasText(ariaLabel) ? ariaLabel! : label || getTextContent(option, resolver);
	return trimAsciiWhitespace(text);
}

/**
 * **Note (#2069):** Customizable `<select>` allows non-option children
 * (e.g., `<button>`, `<datalist>`, `<div>`). This function currently only
 * recognizes `<option>` and `<optgroup>` — it will need updating when the
 * new content model is supported.
 *
 * @see https://github.com/markuplint/markuplint/issues/2069
 */
function collectOptions(el: AccnameElement, resolver: AccnameResolver): AccnameElement[] {
	const result: AccnameElement[] = [];
	for (const child of getChildElements(el, resolver)) {
		if (child.localName === 'option') {
			result.push(child);
		} else if (child.localName === 'optgroup') {
			for (const grandchild of getChildElements(child, resolver)) {
				if (grandchild.localName === 'option') {
					result.push(grandchild);
				}
			}
		}
	}
	return result;
}

function isTextLikeInput(el: AccnameElement): boolean {
	return TEXT_LIKE_INPUT_TYPES.has(getInputType(el));
}

/**
 * The resolver that reads a node that a relation refers to (`aria-labelledby`, `aria-describedby`, and the host
 * language's `label`, `legend`, `caption` and `figcaption`): when the node is hidden, all of it is read.
 *
 * > If the current node is hidden and is: Not part of an aria-labelledby or aria-describedby traversal, where the node directly referenced by that relation was hidden. Nor part of a native host language text alternative element (e.g. label in HTML) or attribute traversal, where the root of that traversal was hidden. Return the empty string.
 *
 * Known bug: whether the node is hidden is asked of the node itself, so one that is only in a hidden or closed
 * element is read as one that is shown, without what is hidden in it.
 *
 * @see https://w3c.github.io/accname/#computation-steps — AccName 1.2 §4.3.2 Step 2A
 * @param referenced - The node that is referred to
 * @param resolver - The resolver of the computation
 */
export function resolverOfReferenced(referenced: AccnameElement, resolver: AccnameResolver): AccnameResolver {
	return resolver.isHidden(referenced) || resolver.hidesText?.(referenced)
		? { ...resolver, isHidden: () => false, hidesText: () => false, hasClosedText: () => false }
		: resolver;
}

/**
 * Whether the text that is a child of the element is no part of a name.
 *
 * @param el - The element
 * @param resolver - The resolver of the computation
 * @returns `true` when it is invisible or closed
 */
export function hidesOwnText(el: AccnameElement, resolver: AccnameResolver): boolean {
	return !!resolver.hidesText?.(el) || !!resolver.hasClosedText?.(el);
}

/**
 * The child nodes to traverse for `el`: what the resolver says it renders,
 * or `el.childNodes` when it says nothing. An element that renders none of them ({@link hasUnrenderedChildren}) has none.
 */
export function getChildNodes(el: AccnameElement, resolver: AccnameResolver): Iterable<AccnameNode> {
	return hasUnrenderedChildren(el) ? [] : (resolver.getChildNodes?.(el) ?? el.childNodes);
}

/**
 * `el.textContent` as the resolver sees the element: the text of the nodes it
 * says the element renders, at any depth ({@link getChildNodes}). Text written inside a pretended
 * component that never renders its children is not among them.
 */
export function getTextContent(el: AccnameElement, resolver: AccnameResolver): string {
	let text = '';
	for (const child of getChildNodes(el, resolver)) {
		if (child.nodeType === TEXT_NODE) {
			text += child.textContent ?? '';
		} else if (child.nodeType === ELEMENT_NODE) {
			text += getTextContent(child as AccnameElement, resolver);
		}
	}
	return text;
}

/**
 * The child elements that `el` renders. What is rendered away ({@link isRenderedAway}: a component that stands for a
 * fragment, `<template v-slot>` of Vue) is none of them, but what it holds is.
 */
export function getChildElements(el: AccnameElement, resolver: AccnameResolver): AccnameElement[] {
	return [...getChildNodes(el, resolver)]
		.filter((child): child is AccnameElement => child.nodeType === ELEMENT_NODE)
		.flatMap(child => (isRenderedAway(child) ? getChildElements(child, resolver) : [child]));
}

/**
 * The children that a lookup of a name (`legend`, `caption`, the SVG `title`) reads: the first child
 * with the name, and, when the resolver says which may be absent ({@link AccnameResolver.mayBeAbsentWith}),
 * each later one that every earlier one may be absent with, as that one may be the first that is rendered.
 *
 * @param el - The element whose children are looked in
 * @param localName - The local name of the child
 * @param resolver - The resolver whose `getChildNodes` says the children the element renders
 * @returns The candidates in the order they are written, empty when the element has none
 */
export function findChildrenByLocalName(
	el: AccnameElement,
	localName: string,
	resolver?: AccnameResolver,
): AccnameElement[] {
	const found: AccnameElement[] = [];
	const matched: AccnameElement[] = [];
	const children = resolver ? getChildElements(el, resolver) : el.children;
	const mayBeAbsentWith = resolver?.mayBeAbsentWith?.bind(resolver);
	for (const candidate of children) {
		if (candidate.localName !== localName) {
			continue;
		}
		// Invariant: `matched` holds the children with the name before `candidate`. `every` of an empty
		// list is true, so the first one always is a candidate; with no `mayBeAbsentWith` the loop ends after it.
		if (matched.every(earlier => mayBeAbsentWith?.(earlier, candidate))) {
			found.push(candidate);
		}
		matched.push(candidate);
		if (!mayBeAbsentWith) {
			break;
		}
	}
	return found;
}

/**
 * The `label` elements whose labeled control is the element: in tree order when the resolver tells them
 * (`AccnameResolver#getLabels`), or else those that refer to its ID (`AccnameResolver#getLabelsForId`), then its
 * ancestors ({@link findAncestorLabels}).
 *
 * @see https://html.spec.whatwg.org/multipage/forms.html#dom-lfe-labels
 *
 * > Labelable elements and all input elements have a live NodeList object associated with them that represents the list of label elements, in tree order, whose labeled control is the element in question.
 *
 * @param el - The element
 * @param resolver - The resolver of the environment
 * @returns The labels, empty for an element that has none
 */
export function resolveLabel(el: AccnameElement, resolver: AccnameResolver): readonly AccnameElement[] {
	if (resolver.getLabels) {
		return resolver.getLabels(el);
	}
	const explicitLabels = el.id ? resolver.getLabelsForId(el.id) : [];
	return [...explicitLabels, ...findAncestorLabels(el)];
}

/**
 * The ancestor `label` elements whose labeled control is the element, from the outermost one, which is their tree
 * order. The ancestors are those of its own tree, so a `label` that wraps a `template` element does not label a control
 * in its content.
 *
 * @see https://html.spec.whatwg.org/multipage/forms.html#labeled-control
 *
 * > If the for attribute is not specified, but the label element has a labelable element descendant, then the first such descendant in tree order is the label element's labeled control.
 *
 * @param el - The element to start from
 * @returns The labels, empty when the element is the labeled control of no ancestor
 */
export function findAncestorLabels(el: AccnameElement): AccnameElement[] {
	const labels: AccnameElement[] = [];
	let current = getTreeParentElement(el);
	while (current) {
		if (
			current.localName === 'label' &&
			!current.hasAttribute('for') &&
			findFirstLabelableDescendant(current) === el
		) {
			labels.unshift(current);
		}
		current = getTreeParentElement(current);
	}
	return labels;
}

function findFirstLabelableDescendant(el: AccnameElement): AccnameElement | null {
	for (const child of el.children) {
		if (isLabelableElement(child)) {
			return child;
		}
		const found = findFirstLabelableDescendant(child);
		if (found) {
			return found;
		}
	}
	return null;
}

/**
 * Whether the element is a labelable element. A form-associated custom element is one as well, which the markup does
 * not tell of a custom element, so it is not taken as one.
 *
 * @see https://html.spec.whatwg.org/multipage/forms.html#category-label
 */
function isLabelableElement(el: AccnameElement): boolean {
	return (
		el.namespaceURI === XHTML_NAMESPACE &&
		LABELABLE_ELEMENTS.has(el.localName) &&
		!(el.localName === 'input' && getInputType(el) === 'hidden')
	);
}

export function getInputType(el: Pick<AccnameElement, 'localName' | 'getAttribute'>): string {
	if (el.localName !== 'input') {
		return '';
	}
	return asciiLowerCase(el.getAttribute('type') ?? 'text');
}

/**
 * Whether the `placeholder` attribute applies to the element: a `textarea`, and an `input` in a state that takes text.
 * A `type` that is not a keyword, or is not known until it is rendered, is in the Text state as far as the markup
 * tells.
 *
 * @see https://html.spec.whatwg.org/multipage/input.html#attr-input-placeholder
 * @see https://w3c.github.io/html-aam/#accessible-name-and-description-computation
 *
 * > If the accessible name is still empty: use the value of the control's placeholder attribute.
 */
export function takesPlaceholder(el: Pick<AccnameElement, 'localName' | 'getAttribute'>): boolean {
	return (
		el.localName === 'textarea' ||
		(el.localName === 'input' && !INPUT_TYPES_WITHOUT_PLACEHOLDER.has(getInputType(el)))
	);
}

export function isSvgElement(el: AccnameElement): boolean {
	return el.namespaceURI === SVG_NAMESPACE;
}

/**
 * Whether the element is an SVG `title` or `desc`. They are never rendered,
 * so their text is not content of the parent: a `title` gives the name only
 * through Step 2E of its parent (`handleSvgElement`), which an element exposed
 * as presentational skips.
 *
 * @see https://w3c.github.io/svgwg/svg2-draft/render.html#TermNeverRenderedElement
 */
export function isSvgDescriptiveElement(el: AccnameElement): boolean {
	return isSvgElement(el) && (el.localName === 'title' || el.localName === 'desc');
}

/**
 * Escapes a string for safe use inside a CSS selector.
 *
 * @param value - The raw string value (typically an element ID)
 * @returns The escaped string with CSS special characters backslash-escaped
 */
export function escapeCSS(value: string): string {
	return value.replaceAll(/([!"#$%&'()*+,./:;<=>?@[\\\]^`{|}~])/g, '\\$1');
}
