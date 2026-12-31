/**
 * Shared readers of HTML computed heading level and accessibility heading level for the
 * heading rules (`require-h1`, `no-duplicate-h1`, `require-landmark-label`,
 * `heading-levels-match-aria`, `no-skipped-heading-level`). One place so the “top heading” / “landmark heading”
 * contracts and the reading of a level that the markup does not tell stay aligned. It also tells where the markup may hide
 * a heading ({@link mayRenderUnknownHeading}), for the rules that report a heading that is missing.
 *
 * A file that is a part of a page is read as it is: the usage site above it may give an offset. Except for
 * `no-duplicate-h1` when the user set `in-document-fragment`: asking a fragment to be judged as a document says that
 * its headings are read on their own (`fragmentAsDocument`), or no `h1` of it would be counted as a second one.
 * `require-h1` does not pass it, as a heading that may be of level 1 already satisfies it.
 *
 * A pretender with `as="h1"`–`as="h6"` already exposes the target’s `localName` to
 * `getPossibleHeadingLevels` and the implicit heading role; there is no separate pretender arm.
 *
 * @module
 */
import type { Document, Element, RuleConfigValue } from '@markuplint/ml-core';
import type { ARIAVersion, MLMLSpec, PossibleHeadingLevelsOptions } from '@markuplint/ml-spec';
import type { PlainData } from '@markuplint/ml-config';

import {
	getComputedAriaProps,
	getComputedRole,
	getPossibleHeadingLevelPairs,
	getPossibleHeadingLevels,
} from '@markuplint/ml-spec';

import { contentIsGivenByAttr, mayRenderUnknownElement } from './helpers.js';
import { tellsRenderedChildren } from './rendered-children.js';

/**
 * The HTML computed heading levels that an element may have, or `null` when it is not an HTML `h1`–`h6`
 * (including pretenders whose `as` maps to those tags via `localName`). There is more than one when a
 * `headingoffset` or `headingreset` of an ancestor is not told by the markup (known only at run time, set by a
 * spread attribute or a component, or above a file that is a part of a page: `getPossibleHeadingLevels` of
 * `@markuplint/ml-spec`): a rule reports what holds for every one of them, and nothing that depends on which one
 * it is.
 *
 * @param el - A candidate element
 * @param options - How to read a tree that is a part of a page
 * @returns The levels from 1 to 9 in ascending order, or `null`
 * @see https://html.spec.whatwg.org/multipage/sections.html#get-an-element%27s-computed-heading-level
 */
export function getHtmlHeadingLevels(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<any, any>,
	options?: PossibleHeadingLevelsOptions,
): readonly number[] | null {
	return getPossibleHeadingLevels(el, options);
}

/**
 * The HTML computed heading levels that a heading lead and the heading after it may have together
 * (`getPossibleHeadingLevelPairs` of `@markuplint/ml-spec`): an offset that the markup does not tell and that
 * both have above them is one value for both, which the levels of {@link getHtmlHeadingLevels} do not say.
 *
 * @param lead - The heading that comes first
 * @param heading - The heading that follows it, in the same tree
 * @param options - How to read a tree that is a part of a page
 * @returns The pairs of `[lead level, heading level]`, or `null` when one is not an HTML `h1`–`h6`
 */
export function getHtmlHeadingLevelPairs(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	lead: Element<any, any>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	heading: Element<any, any>,
	options?: PossibleHeadingLevelsOptions,
): readonly (readonly [number, number])[] | null {
	return getPossibleHeadingLevelPairs(lead, heading, options);
}

/**
 * The accessibility-exposed heading level when the computed role is `heading`, else `null`.
 * A native heading gets its tag rank under current HTML-AAM. A non-native `role="heading"`
 * without a usable `aria-level` has no implicit level in ARIA 1.2/1.3 (ARIA 1.1 used `'2'`).
 *
 * Until HTML-AAM maps native headings to the HTML computed level, an
 * offset-only native heading still exposes its tag rank here while {@link getHtmlHeadingLevels}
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
 * `null` when the HTML computed level may be 1 and may be another ({@link getHtmlHeadingLevels}), or when code gives or
 * may override the `aria-level`: a rule that reports the absence of a top heading takes it for one, and a rule that
 * reports a second one does not, so that neither reports what the markup does not tell.
 *
 * @template T - Rule value type
 * @template O - Rule options type
 * @param el - A candidate element
 * @param specs - The document specs
 * @param ariaVersion - The ARIA edition
 * @param options - How to read a tree that is a part of a page
 * @returns Whether the element is a top heading, or `null` when it may or may not be
 */
export function isTopHeading<T extends RuleConfigValue, O extends PlainData = undefined>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<T, O>,
	specs: MLMLSpec,
	ariaVersion: ARIAVersion,
	options?: PossibleHeadingLevelsOptions,
): boolean | null {
	if (getAccessibilityHeadingLevel(el, specs, ariaVersion) === 1) {
		return true;
	}
	const levels = getHtmlHeadingLevels(el, options);
	const mayBeOfHtmlLevel1 = levels?.includes(1) === true;
	if (getComputedRole(specs, el, ariaVersion).role?.name !== 'heading') {
		return false;
	}
	if (mayBeOfHtmlLevel1) {
		return levels.length === 1 ? true : null;
	}
	const ariaLevel = getComputedAriaProps(specs, el, ariaVersion)['aria-level'];
	return ariaLevel?.from === 'aria-attr' && ariaLevel.value === undefined ? null : false;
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

/**
 * Whether an element may be a heading whose name a template language gives (`<h<%= level %>>`, `<<%= tag %>>`).
 *
 * @param el - An element
 * @param level - A level that it may have; any one by default
 * @returns Whether the name that the source has of it is how the name of such a heading starts
 */
export function mayBeHeadingOfUnknownName(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<any, any>,
	level?: 1 | 2 | 3 | 4 | 5 | 6,
): boolean {
	const { partialName } = el;
	return (
		partialName !== undefined &&
		(level === undefined ? /^(?:h[1-6]?)?$/ : new RegExp(`^(?:h${level}?)?$`)).test(partialName)
	);
}

/**
 * The elements that have no heading at any depth: those whose content model is text or phrasing content, and those that
 * leave out heading content (`address`, `dt`, `th`). An element with a transparent content model is not one, as the element
 * around it decides. `heading-level.spec.ts` compares the list with the content models of `@markuplint/html-spec`.
 *
 * @see https://html.spec.whatwg.org/multipage/dom.html#phrasing-content
 * @see https://html.spec.whatwg.org/multipage/sections.html#the-address-element
 * @see https://html.spec.whatwg.org/multipage/grouping-content.html#the-dt-element
 * @see https://html.spec.whatwg.org/multipage/tables.html#the-th-element
 */
export const ELEMENTS_WITHOUT_HEADING: readonly string[] = [
	'head',
	'title',
	'script',
	'style',
	'textarea',
	'select',
	'datalist',
	'picture',
	'address',
	'dt',
	'th',
	'h1',
	'h2',
	'h3',
	'h4',
	'h5',
	'h6',
	'p',
	'pre',
	'abbr',
	'b',
	'bdi',
	'bdo',
	'cite',
	'code',
	'data',
	'dfn',
	'em',
	'i',
	'kbd',
	'mark',
	'q',
	'rp',
	'rt',
	'ruby',
	's',
	'samp',
	'small',
	'span',
	'strong',
	'sub',
	'sup',
	'time',
	'u',
	'var',
	'button',
	'label',
	'meter',
	'output',
	'progress',
	'install',
	'iframe',
	'option',
];

/**
 * Whether a node may render a heading that the markup does not tell: code whose output is not known, a `slot`, a
 * component that no pretender resolves or that its pretender does not tell all of, or an element whose content an
 * attribute gives (`v-html`). One in an element that has no heading ({@link ELEMENTS_WITHOUT_HEADING}) renders none:
 * `{title}` in `<h1>{title}</h1>`.
 *
 * @template T - Rule value type
 * @template O - Rule options type
 * @param node - A node; what is written in it is not looked at
 * @returns `true` if a heading may be there
 */
export function mayRenderUnknownHeading<T extends RuleConfigValue, O extends PlainData = undefined>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: Document<T, O>['nodeList'][number],
): boolean {
	const mayRender = node.is(node.ELEMENT_NODE)
		? // One whose name code gives is an element, which `mayBeHeadingOfUnknownName` tells of
			(node.partialName === undefined && mayRenderUnknownElement(node)) ||
			contentIsGivenByAttr(node, 'element') ||
			!tellsRenderedChildren(node)
		: node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK) && mayRenderUnknownElement(node);
	if (!mayRender || (node.is(node.ELEMENT_NODE) && isSlotOfPage(node))) {
		return false;
	}
	for (let el = node.is(node.ELEMENT_NODE) ? node : node.treeParentElement; el; el = el.treeParentElement) {
		if (ELEMENTS_WITHOUT_HEADING.includes(el.localName)) {
			return false;
		}
	}
	return true;
}

/**
 * Whether an element is a `slot` of HTML in a page, and not in a file that may be the content of a shadow root: the `html`
 * element is around it. It is in no shadow root, so no node is assigned to it, and it renders what is written in it.
 *
 * > If slot's root is not a shadow root, then return result.
 *
 * @see https://dom.spec.whatwg.org/#find-slotables
 */
function isSlotOfPage<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<T, O>,
): boolean {
	return el.ownerMLDocument.slotElement === 'html' && !el.isFragment && el.closest('html') !== null;
}
