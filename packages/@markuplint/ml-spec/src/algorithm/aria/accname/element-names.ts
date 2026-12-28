/* eslint-disable @typescript-eslint/prefer-readonly-parameter-types -- AccnameElement wraps mutable DOM types */

import type { AccnameComputeFn, AccnameElement, AccnameResolver, AccnameResult, AccnameVisited } from './types.js';

import { hasText } from '@markuplint/shared';

import {
	DEFAULT_IMAGE_LABEL,
	DEFAULT_INSTALL_LABEL,
	DEFAULT_RESET_LABEL,
	DEFAULT_SUBMIT_LABEL,
} from '../../../const/index.js';
import { getAccessibilityParentElement } from '../../dom/tree-boundary.js';
import { findNamingFigcaption } from './figcaption.js';
import {
	findChildrenByLocalName,
	getChildElements,
	getInputType,
	getTextContent,
	isSvgElement,
	resolveNameFromContent,
	resolverOfReferenced,
	takesPlaceholder,
} from './helpers.js';
import { resolveLabelText } from './label-steps.js';
import { makeResult } from './result.js';

/**
 * Implements AccName 1.2 §4.3.2 Step 2E: for elements that have a native
 * host language text alternative, use that alternative. The specific rules
 * for each HTML element are defined in HTML-AAM §4.1, and, for an element that
 * HTML-AAM does not map, in the specification that defines it (`install`).
 *
 * Returns null if no element-specific rule applies, letting the caller
 * fall through to name-from-content (Step 2F) or title fallback (Step 2I).
 *
 * @see https://w3c.github.io/accname/#computation-steps — AccName 1.2 §4.3.2 Step 2E
 * @see https://www.w3.org/TR/html-aam/#accessible-name-and-description-computation — HTML-AAM §4
 */
export function getElementSpecificName(
	el: AccnameElement,
	resolver: AccnameResolver,
	visited: AccnameVisited,
	computeFn: AccnameComputeFn,
	inLabelledbyTraversal: boolean,
): AccnameResult | null {
	if (isSvgElement(el)) {
		return handleSvgElement(el, resolver);
	}

	return RULES.get(el.localName)?.(el, resolver, visited, computeFn, inLabelledbyTraversal) ?? null;
}

/**
 * Whether {@link getElementSpecificName} may give the element a name: it has a rule for the element, and the element has
 * something that the rule reads. It is told without the computation of any name or role.
 *
 * @param el - The element
 * @param resolver - The resolver of the computation
 * @returns `false` for an element that {@link getElementSpecificName} gives `null` for
 */
export function mayHaveElementSpecificName(el: AccnameElement, resolver: AccnameResolver): boolean {
	if (isSvgElement(el)) {
		return findChildrenByLocalName(el, 'title', resolver).length > 0;
	}
	if (!RULES.has(el.localName)) {
		return false;
	}
	const sources = SOURCES_OF_RULES.get(el.localName);
	return (
		!sources ||
		!!sources.attrs?.some(name => el.hasAttribute(name)) ||
		(!!sources.child && findChildrenByLocalName(el, sources.child, resolver).length > 0)
	);
}

/**
 * What the rules of {@link RULES} read that do not give a name to an element without it. A rule that is not here may give
 * one to any element: from its content, what labels it, or a default.
 */
const SOURCES_OF_RULES: ReadonlyMap<string, { readonly attrs?: readonly string[]; readonly child?: string }> = new Map([
	['a', { attrs: ['href'] }],
	['fieldset', { attrs: ['title'], child: 'legend' }],
	['figure', { attrs: ['title'] }],
	['iframe', { attrs: ['title'] }],
	['optgroup', { attrs: ['label'], child: 'legend' }],
	['option', { attrs: ['label'] }],
	['table', { attrs: ['title'], child: 'caption' }],
	['toolbar', { attrs: ['title'], child: 'legend' }],
]);

/**
 * The rules by the name of the element. An element without one (`tr`, `td`, `section`, `div`, `span`, `p`, `h1`) is left to
 * the caller, which goes on with its content (Step 2F) and its `title` (Step 2I).
 */
const RULES: ReadonlyMap<string, typeof getElementSpecificName> = new Map<string, typeof getElementSpecificName>([
	['input', handleInput],
	['textarea', handleTextField],
	['select', handleLabelable],
	['meter', handleLabelable],
	['progress', handleLabelable],
	['output', handleLabelable],
	['button', handleButton],
	['fieldset', handleFieldset],
	['toolbar', handleFieldset],
	['option', handleOption],
	['optgroup', handleOptgroup],
	['table', handleTable],
	['img', handleImg],
	['area', handleArea],
	['figure', handleFigure],
	['install', handleInstall],
	['summary', handleSummary],
	['a', handleAnchor],
	['iframe', handleTitleOnly],
]);

/**
 * The fallback content of `install` is not its name: the user agent names the control it draws. The steps before 2E
 * (`aria-labelledby`, `aria-label`) still come first, as the element sends implementers to HTML-AAM.
 *
 * @see https://wicg.github.io/install-element/#install-element
 *
 * > Accessibility considerations: For authors: none. For implementers: see [HTML-AAM] and Accessibility considerations.
 */
function handleInstall(): AccnameResult {
	return makeResult(DEFAULT_INSTALL_LABEL, 'default');
}

/**
 * HTML-AAM §3.5.76 (textarea, and the `input` that takes a `placeholder`, {@link takesPlaceholder}).
 * Name sources: label → title → placeholder → aria-placeholder.
 * @see https://www.w3.org/TR/html-aam/#el-input-text
 */
function handleTextField(
	el: AccnameElement,
	resolver: AccnameResolver,
	visited: AccnameVisited,
	computeFn: AccnameComputeFn,
	inLabelledbyTraversal: boolean,
): AccnameResult | null {
	const result = handleLabelable(el, resolver, visited, computeFn, inLabelledbyTraversal);
	if (result) {
		return result;
	}
	for (const source of ['placeholder', 'aria-placeholder'] as const) {
		const placeholder = el.getAttribute(source);
		if (placeholder != null && hasText(placeholder)) {
			return makeResult(placeholder, source);
		}
	}
	return null;
}

/**
 * HTML-AAM §4.1.7 (select, meter, progress, output, and the `input` that is neither a text field nor a button).
 * Name sources: label → title.
 * @see https://www.w3.org/TR/html-aam/#other-form-elements-accessible-name-computation
 */
function handleLabelable(
	el: AccnameElement,
	resolver: AccnameResolver,
	visited: AccnameVisited,
	computeFn: AccnameComputeFn,
	inLabelledbyTraversal: boolean,
): AccnameResult | null {
	const labelResult = resolveLabelText(el, resolver, visited, computeFn, inLabelledbyTraversal);
	if (labelResult) {
		return labelResult;
	}

	const title = el.getAttribute('title');
	if (title != null && hasText(title)) {
		return makeResult(title, 'title');
	}

	return null;
}

/**
 * HTML-AAM §3.5.76 (input — dispatches by type).
 * Text fields: label → title → placeholder → aria-placeholder.
 * Button/submit/reset: label → value → default label.
 * Image: label → alt → title → default label.
 * Hidden: always empty.
 * The others (checkbox, date, file …): label → title.
 * @see https://www.w3.org/TR/html-aam/#el-input-text
 */
function handleInput(
	el: AccnameElement,
	resolver: AccnameResolver,
	visited: AccnameVisited,
	computeFn: AccnameComputeFn,
	inLabelledbyTraversal: boolean,
): AccnameResult | null {
	const type = getInputType(el);

	if (type === 'button' || type === 'submit' || type === 'reset') {
		return handleInputButton(el, type, resolver, visited, computeFn, inLabelledbyTraversal);
	}

	if (type === 'image') {
		return handleInputImage(el, resolver, visited, computeFn, inLabelledbyTraversal);
	}

	if (type === 'hidden') {
		return makeResult('', null);
	}

	return takesPlaceholder(el)
		? handleTextField(el, resolver, visited, computeFn, inLabelledbyTraversal)
		: handleLabelable(el, resolver, visited, computeFn, inLabelledbyTraversal);
}

/**
 * HTML-AAM §3.5.58 (input[type=button/submit/reset]).
 * Name sources: label → value → title → default label (submit="Submit", reset="Reset").
 * @see https://www.w3.org/TR/html-aam/#el-input-button
 */
function handleInputButton(
	el: AccnameElement,
	type: string,
	resolver: AccnameResolver,
	visited: AccnameVisited,
	computeFn: AccnameComputeFn,
	inLabelledbyTraversal: boolean,
): AccnameResult | null {
	const labelResult = resolveLabelText(el, resolver, visited, computeFn, inLabelledbyTraversal);
	if (labelResult) {
		return labelResult;
	}

	const value = el.getAttribute('value');
	if (value != null && hasText(value)) {
		return makeResult(value, 'value');
	}

	const title = el.getAttribute('title');
	if (title != null && hasText(title)) {
		return makeResult(title, 'title');
	}

	// Default label for submit/reset buttons
	if (type === 'submit') {
		return makeResult(DEFAULT_SUBMIT_LABEL, 'default');
	}
	if (type === 'reset') {
		return makeResult(DEFAULT_RESET_LABEL, 'default');
	}

	return null;
}

/**
 * HTML-AAM §3.5.66 (input[type=image]).
 * Name sources: label → alt → title → default ("Submit Query").
 * @see https://www.w3.org/TR/html-aam/#el-input-image
 */
function handleInputImage(
	el: AccnameElement,
	resolver: AccnameResolver,
	visited: AccnameVisited,
	computeFn: AccnameComputeFn,
	inLabelledbyTraversal: boolean,
): AccnameResult | null {
	const labelResult = resolveLabelText(el, resolver, visited, computeFn, inLabelledbyTraversal);
	if (labelResult) {
		return labelResult;
	}

	const alt = el.getAttribute('alt');
	if (alt != null && hasText(alt)) {
		return makeResult(alt, 'alt');
	}

	const title = el.getAttribute('title');
	if (title != null && hasText(title)) {
		return makeResult(title, 'title');
	}

	return makeResult(DEFAULT_IMAGE_LABEL, 'default');
}

/**
 * HTML-AAM §3.5.20 (button).
 * Name sources: label → content → title.
 * @see https://www.w3.org/TR/html-aam/#el-button
 */
function handleButton(
	el: AccnameElement,
	resolver: AccnameResolver,
	visited: AccnameVisited,
	computeFn: AccnameComputeFn,
	inLabelledbyTraversal: boolean,
): AccnameResult | null {
	const labelResult = resolveLabelText(el, resolver, visited, computeFn, inLabelledbyTraversal);
	if (labelResult) {
		return labelResult;
	}

	const content = resolveNameFromContent(el, resolver, visited, computeFn, inLabelledbyTraversal);
	if (hasText(content)) {
		return makeResult(content, 'content');
	}

	const title = el.getAttribute('title');
	if (title != null && hasText(title)) {
		return makeResult(title, 'title');
	}

	return null;
}

/**
 * HTML-AAM §3.5.40 (fieldset), and the `toolbar` element of the proposal that whatwg/html#12255 tracks, which is named
 * as the `fieldset` is: the scan of the `legend` children is the one of `fieldset`, and a legend that is not the first
 * child is reported by `permitted-contents` already.
 * Name sources: legend (content) → title.
 * @see https://www.w3.org/TR/html-aam/#el-fieldset
 * @see https://open-ui.org/components/toolbar.explainer/#naming
 * > The first child legend, if present, will be used for calculating the accessible name of the toolbar.
 */
function handleFieldset(
	el: AccnameElement,
	resolver: AccnameResolver,
	visited: AccnameVisited,
	computeFn: AccnameComputeFn,
	inLabelledbyTraversal: boolean,
): AccnameResult | null {
	for (const legend of findChildrenByLocalName(el, 'legend', resolver)) {
		const content = resolveNameFromContent(
			legend,
			resolverOfReferenced(legend, resolver),
			visited,
			computeFn,
			inLabelledbyTraversal,
		);
		if (hasText(content)) {
			return makeResult(content, 'legend');
		}
	}

	const title = el.getAttribute('title');
	if (title != null && hasText(title)) {
		return makeResult(title, 'title');
	}

	return null;
}

/**
 * HTML names an option by its `label` attribute when that is not empty, and otherwise by its content, which the
 * caller reads (Step 2F). HTML-AAM does not map the attribute, so it is the host language label of Step 2E. One
 * that is white space alone is still what is shown, so the content does not name the option.
 *
 * @see https://html.spec.whatwg.org/multipage/form-elements.html#the-option-element
 * > If option has a label attribute whose value is not the empty string, then return that value.
 */
function handleOption(el: AccnameElement): AccnameResult | null {
	const label = el.getAttribute('label');
	if (label == null || label === '') {
		return null;
	}

	return hasText(label) ? makeResult(label, 'label-attribute') : makeResult(el.getAttribute('title') ?? '', 'title');
}

/**
 * HTML names a group of options by its first element child when that is a `legend`, and otherwise by its `label`
 * attribute. HTML-AAM maps neither, so they are the host language label of Step 2E.
 *
 * @see https://html.spec.whatwg.org/multipage/form-elements.html#the-optgroup-element
 */
function handleOptgroup(
	el: AccnameElement,
	resolver: AccnameResolver,
	visited: AccnameVisited,
	computeFn: AccnameComputeFn,
	inLabelledbyTraversal: boolean,
): AccnameResult | null {
	const [first] = getChildElements(el, resolver);
	if (first?.localName === 'legend') {
		const content = resolveNameFromContent(
			first,
			resolverOfReferenced(first, resolver),
			visited,
			computeFn,
			inLabelledbyTraversal,
		);
		return hasText(content) ? makeResult(content, 'legend') : null;
	}

	const label = el.getAttribute('label');
	return label != null && hasText(label) ? makeResult(label, 'label-attribute') : null;
}

/**
 * HTML-AAM §3.5.127 (table).
 * Name sources: caption (content) → title.
 * @see https://www.w3.org/TR/html-aam/#el-table
 */
function handleTable(
	el: AccnameElement,
	resolver: AccnameResolver,
	visited: AccnameVisited,
	computeFn: AccnameComputeFn,
	inLabelledbyTraversal: boolean,
): AccnameResult | null {
	for (const caption of findChildrenByLocalName(el, 'caption', resolver)) {
		const content = resolveNameFromContent(
			caption,
			resolverOfReferenced(caption, resolver),
			visited,
			computeFn,
			inLabelledbyTraversal,
		);
		if (hasText(content)) {
			return makeResult(content, 'caption');
		}
	}

	const title = el.getAttribute('title');
	if (title != null && hasText(title)) {
		return makeResult(title, 'title');
	}

	return null;
}

/**
 * HTML-AAM §3.5.56 (img).
 * Name sources: alt → title (only when alt is not specified) → `figcaption` (only when neither is specified,
 * {@link findNamingFigcaption}).
 * When alt="" (empty), returns empty name with null source (decorative image).
 * @see https://www.w3.org/TR/html-aam/#el-img
 */
function handleImg(
	el: AccnameElement,
	resolver: AccnameResolver,
	visited: AccnameVisited,
	computeFn: AccnameComputeFn,
	inLabelledbyTraversal: boolean,
): AccnameResult | null {
	if (el.hasAttribute('alt')) {
		const alt = el.getAttribute('alt') ?? '';
		return makeResult(alt, hasText(alt) ? 'alt' : null);
	}

	const title = el.getAttribute('title');
	if (title != null && hasText(title)) {
		return makeResult(title, 'title');
	}

	const figcaption = findNamingFigcaption(el, resolver);
	// A `figure` whose content is being read reads the `figcaption` by itself
	const figure = getAccessibilityParentElement(el);
	if (figcaption && figure && !visited.has(figure)) {
		const content = resolveNameFromContent(
			figcaption,
			resolverOfReferenced(figcaption, resolver),
			visited,
			computeFn,
			inLabelledbyTraversal,
		);
		if (hasText(content)) {
			return makeResult(content, 'figcaption');
		}
	}

	return null;
}

/**
 * HTML-AAM §3.5.6 (area).
 * Name sources: alt → title.
 * @see https://www.w3.org/TR/html-aam/#el-area
 */
function handleArea(el: AccnameElement): AccnameResult | null {
	const alt = el.getAttribute('alt');
	if (alt != null && hasText(alt)) {
		return makeResult(alt, 'alt');
	}

	const title = el.getAttribute('title');
	if (title != null && hasText(title)) {
		return makeResult(title, 'title');
	}

	return null;
}

/**
 * HTML-AAM §3.5.42 (figure).
 * Name sources: title only. Note: figcaption provides the accessible
 * *description*, not the name, per HTML-AAM.
 * @see https://www.w3.org/TR/html-aam/#el-figure
 */
function handleFigure(el: AccnameElement): AccnameResult | null {
	const title = el.getAttribute('title');
	if (title != null && hasText(title)) {
		return makeResult(title, 'title');
	}

	return null;
}

/**
 * HTML-AAM §3.5.124 (summary).
 * Name sources: content → title.
 * @see https://www.w3.org/TR/html-aam/#el-summary
 */
function handleSummary(
	el: AccnameElement,
	resolver: AccnameResolver,
	visited: AccnameVisited,
	computeFn: AccnameComputeFn,
	inLabelledbyTraversal: boolean,
): AccnameResult | null {
	const content = resolveNameFromContent(el, resolver, visited, computeFn, inLabelledbyTraversal);
	if (hasText(content)) {
		return makeResult(content, 'content');
	}

	const title = el.getAttribute('title');
	if (title != null && hasText(title)) {
		return makeResult(title, 'title');
	}

	return null;
}

/**
 * HTML-AAM §3.5.2 (a[href]).
 * Name sources: content → title.
 * @see https://www.w3.org/TR/html-aam/#el-a
 */
function handleAnchor(
	el: AccnameElement,
	resolver: AccnameResolver,
	visited: AccnameVisited,
	computeFn: AccnameComputeFn,
	inLabelledbyTraversal: boolean,
): AccnameResult | null {
	if (!el.hasAttribute('href')) {
		return null;
	}

	const content = resolveNameFromContent(el, resolver, visited, computeFn, inLabelledbyTraversal);
	if (hasText(content)) {
		return makeResult(content, 'content');
	}

	const title = el.getAttribute('title');
	if (title != null && hasText(title)) {
		return makeResult(title, 'title');
	}

	return null;
}

/**
 * HTML-AAM §3.5.55 (iframe) — name from title attribute only.
 * @see https://www.w3.org/TR/html-aam/#el-iframe
 */
function handleTitleOnly(el: AccnameElement): AccnameResult | null {
	const title = el.getAttribute('title');
	if (title != null && hasText(title)) {
		return makeResult(title, 'title');
	}

	return null;
}

/**
 * SVG-AAM: SVG elements get name from `<title>` child element.
 * @see https://www.w3.org/TR/svg-aam/#mapping_additional_nd — SVG-AAM §7.1
 */
function handleSvgElement(el: AccnameElement, resolver: AccnameResolver): AccnameResult | null {
	for (const titleEl of findChildrenByLocalName(el, 'title', resolver)) {
		const title = getTextContent(titleEl, resolver);
		if (title != null && hasText(title)) {
			return makeResult(title, 'svg-title');
		}
	}

	return null;
}
