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
 * The keywords of `type` for an `input` that is neither a button nor a text field. An unknown keyword is not one: its
 * state is Text.
 *
 * @see https://html.spec.whatwg.org/multipage/input.html#attr-input-type
 */
export const NON_TEXT_INPUT_TYPES: ReadonlySet<string> = new Set([
	'date',
	'month',
	'week',
	'time',
	'datetime-local',
	'color',
	'range',
	'file',
	'checkbox',
	'radio',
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
