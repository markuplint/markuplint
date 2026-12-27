import type { AccnameElement } from '../algorithm/aria/accname/types.js';

import { asciiLowerCase } from '@markuplint/shared';

/**
 * ARIA roles that are embedded controls per AccName Step 2C.
 * @see https://w3c.github.io/accname/#comp_embedded_control
 */
export const EMBEDDED_CONTROL_ROLES: ReadonlySet<string> = new Set([
	'textbox',
	'combobox',
	'listbox',
	'spinbutton',
	'slider',
	'searchbox',
]);

/**
 * The elements whose child nodes are not rendered where they are supported. `hasUnrenderedChildren` reads the list: an
 * `object` is one only when it names a resource. The fallback of `canvas` is not among them, as it stands for the element in
 * the accessibility tree, nor is that of an element that many browsers do not support yet (`model`, `usermedia`), as they
 * render it.
 *
 * @see https://html.spec.whatwg.org/multipage/canvas.html#the-canvas-element
 */
export const UNRENDERED_CHILDREN_ELEMENTS: ReadonlySet<string> = new Set([
	'audio',
	'iframe',
	'meter',
	'object',
	'progress',
	'video',
]);

/**
 * Input types that behave as text-like controls (value attr → textContent),
 * used for embedded control value extraction.
 */
export const TEXT_LIKE_INPUT_TYPES: ReadonlySet<string> = new Set([
	'text',
	'search',
	'tel',
	'url',
	'email',
	'password',
	'number',
]);

/**
 * The `type` keywords of the states of `input` that the `placeholder` attribute does not apply to.
 *
 * @see https://html.spec.whatwg.org/multipage/input.html#input-type-attr-summary
 */
export const INPUT_TYPES_WITHOUT_PLACEHOLDER: ReadonlySet<string> = new Set([
	'hidden',
	'date',
	'month',
	'week',
	'time',
	'datetime-local',
	'color',
	'range',
	'checkbox',
	'radio',
	'file',
	'submit',
	'image',
	'reset',
	'button',
]);

/**
 * The labelable elements but the form-associated custom elements, by name: an `input` is one unless it is in the Hidden
 * state (see `getLabelableState`).
 *
 * @see https://html.spec.whatwg.org/multipage/forms.html#category-label
 */
export const LABELABLE_ELEMENTS: ReadonlySet<string> = new Set([
	'button',
	'input',
	'meter',
	'output',
	'progress',
	'select',
	'textarea',
]);

/** Default accessible name for input[type=submit] per HTML-AAM §4.1 */
export const DEFAULT_SUBMIT_LABEL = 'Submit';

/** Default accessible name for input[type=reset] per HTML-AAM §4.1 */
export const DEFAULT_RESET_LABEL = 'Reset';

/** Default accessible name for input[type=image] per HTML-AAM §4.1 */
export const DEFAULT_IMAGE_LABEL = 'Submit Query';

/**
 * Accessible name of `install`, which the user agent gives in the language of the element: this string stands for
 * that localized label, whose text depends on the user agent.
 *
 * @see https://wicg.github.io/install-element/#accessibility
 * > Its accessible name comes from user-agent-controlled localized content, not from untrusted author fallback content.
 * @see https://wicg.github.io/install-element/#lifecycle-and-rendering
 * > The user agent controls the control's text and iconography
 * @see https://wicg.github.io/install-element/#internationalization
 * > The user agent uses the lang and dir attributes applicable to <install> to localize and order the native control's own label.
 */
export const DEFAULT_INSTALL_LABEL = 'Install';

/**
 * Checks if a native HTML element is an embedded control (without role resolution).
 * Centralizes the logic duplicated across accname-computation.ts, ml-core/accname.ts, test-helpers.ts.
 *
 * @param el - The element to check
 * @returns True if the element is a native embedded control (textarea, select, or input with a value-producing type)
 */
// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
export function isNativeEmbeddedControl(el: AccnameElement): boolean {
	const { localName } = el;
	if (localName === 'textarea' || localName === 'select') {
		return true;
	}
	if (localName === 'input') {
		const type = asciiLowerCase(el.getAttribute('type') ?? 'text');
		return (
			type !== 'hidden' &&
			type !== 'button' &&
			type !== 'submit' &&
			type !== 'reset' &&
			type !== 'image' &&
			type !== 'checkbox' &&
			type !== 'radio'
		);
	}
	return false;
}
