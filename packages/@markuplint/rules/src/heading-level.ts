/**
 * Shared readers of HTML computed heading level and accessibility heading level for the
 * heading rules (`require-h1`, `no-duplicate-h1`, `require-landmark-label`,
 * `heading-levels-match-aria`). One place so the “top heading” / “landmark heading” contracts
 * stay aligned.
 *
 * A pretender with `as="h1"`–`as="h6"` already exposes the target’s `localName` to
 * `getComputedHeadingLevel` and the implicit heading role; there is no separate pretender arm.
 *
 * @module
 */
import type { Element, RuleConfigValue } from '@markuplint/ml-core';
import type { ARIAVersion, MLMLSpec } from '@markuplint/ml-spec';
import type { PlainData } from '@markuplint/ml-config';

import { getComputedAriaProps, getComputedHeadingLevel, getComputedRole } from '@markuplint/ml-spec';

/**
 * The HTML computed heading level of an element, or `null` when it is not an HTML `h1`–`h6`
 * (including pretenders whose `as` maps to those tags via `localName`).
 *
 * @param el - A candidate element
 * @returns The level from 1 to 9, or `null`
 * @see https://html.spec.whatwg.org/multipage/sections.html#get-an-element%27s-computed-heading-level
 */
export function getHtmlHeadingLevel(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<any, any>,
): number | null {
	return getComputedHeadingLevel(el);
}

/**
 * The accessibility-exposed heading level when the computed role is `heading`, else `null`.
 * A native heading gets its tag rank under current HTML-AAM. A non-native `role="heading"`
 * without a usable `aria-level` has no implicit level in ARIA 1.2/1.3 (ARIA 1.1 used `'2'`).
 *
 * Known limitation: until HTML-AAM maps native headings to the HTML computed level, an
 * offset-only native heading still exposes its tag rank here while {@link getHtmlHeadingLevel}
 * returns the offset level.
 *
 * @param el - A candidate element
 * @param specs - The document specs
 * @param ariaVersion - The ARIA edition used to resolve the role and props
 * @returns A positive integer level, or `null`
 * @see https://w3c.github.io/html-aam/#el-h1-h6
 * @see https://w3c.github.io/aria/#heading
 */
export function getAccessibilityHeadingLevel(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<any, any>,
	specs: MLMLSpec,
	ariaVersion: ARIAVersion,
): number | null {
	const role = getComputedRole(specs, el, ariaVersion).role;
	if (role?.name !== 'heading') {
		return null;
	}
	const value = getComputedAriaProps(specs, el, ariaVersion)['aria-level']?.value;
	if (value == null) {
		return null;
	}
	const trimmed = value.trim();
	const level = Number(trimmed);
	if (!Number.isInteger(level) || level < 1) {
		return null;
	}
	return level;
}

/**
 * Whether the element counts as a level-1 heading for `require-h1` / `no-duplicate-h1`:
 * accessibility heading level 1, or HTML computed level 1 while the computed role is still
 * `heading` (so `role="presentation"` on an `h1` does not count).
 *
 * @template T - Rule value type
 * @template O - Rule options type
 * @param el - A candidate element
 * @param specs - The document specs
 * @param ariaVersion - The ARIA edition
 * @returns Whether the element is a top heading
 */
export function isTopHeading<T extends RuleConfigValue, O extends PlainData = undefined>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<T, O>,
	specs: MLMLSpec,
	ariaVersion: ARIAVersion,
): boolean {
	if (getAccessibilityHeadingLevel(el, specs, ariaVersion) === 1) {
		return true;
	}
	if (getHtmlHeadingLevel(el) !== 1) {
		return false;
	}
	return getComputedRole(specs, el, ariaVersion).role?.name === 'heading';
}

/**
 * Whether the element counts as a heading for landmark labeling: its computed role is `heading`
 * (native `h1`–`h6` and pretenders included; presentational overrides are not).
 *
 * @template T - Rule value type
 * @template O - Rule options type
 * @param el - A candidate element
 * @param specs - The document specs
 * @param ariaVersion - The ARIA edition
 * @returns Whether the element is a heading for labeling
 */
export function isHeadingForLandmarkLabel<T extends RuleConfigValue, O extends PlainData = undefined>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<T, O>,
	specs: MLMLSpec,
	ariaVersion: ARIAVersion,
): boolean {
	return getComputedRole(specs, el, ariaVersion).role?.name === 'heading';
}
