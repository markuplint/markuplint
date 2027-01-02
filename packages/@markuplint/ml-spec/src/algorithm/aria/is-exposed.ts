import type { ARIAVersion, ComputedRole, MLMLSpec } from '../../types/index.js';

import { asciiLowerCase, splitOnAsciiWhitespace } from '@markuplint/shared';

import { ariaSpecs } from './aria-specs.js';
import { isInvisibleByStyle } from '../dom/inline-style.js';
import { hidesSubtreeByMarkup } from '../dom/is-hidden-by-markup.js';
import { getComposedParentElement, isNotRendered } from '../dom/tree-boundary.js';
import { getSpecByTagName } from '../../utils/get-spec-by-tag-name.js';
import { getMatchState, matchesSpecSelector } from '../../utils/match-state.js';
import { isPresentational } from './is-presentational.js';

import { getComputedRole } from './get-computed-role.js';
import { isAriaTrue } from './is-aria-true.js';

/**
 * The attribute of the element that `@markuplint/ml-core` hands over (`MLAttr`): the DOM `Attr` does not
 * have `isAbsent`, which is `true` for an attribute that the host does not output.
 */
type AttrOfMLDOM = Attr & { readonly isAbsent?: true };

/** What `getComputedRole` tells of an element whose `none` or `presentation` role it has set aside */
const IGNORED_PRESENTATIONAL_ROLE: ReadonlySet<ComputedRole['errorType']> = new Set([
	'INTERACTIVE_ELEMENT_MUST_NOT_BE_PRESENTATIONAL',
	'GLOBAL_PROP_MUST_NOT_BE_PRESENTATIONAL',
	'REQUIRED_OWNED_ELEMENT_MUST_NOT_BE_PRESENTATIONAL',
]);

/**
 * Detects whether an element is included in (exposed to) the Accessibility Tree.
 * Applies WAI-ARIA exclusion/inclusion rules, SVG rendering rules, and
 * HTML metadata element filtering.
 *
 * The ancestors it reads are those of the accessibility tree ({@link getComposedParentElement}).
 *
 * @see https://w3c.github.io/aria/#accessibility_tree
 *
 * @param el - The DOM element to check for accessibility tree exposure
 * @param specs - The full markup language specification
 * @param version - The ARIA specification version to use
 * @returns `true` if the element should be exposed in the accessibility tree
 */
export function isExposed(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	specs: MLMLSpec,
	version: ARIAVersion,
): boolean {
	// According to WAI-ARIA
	if (isExcluding(el, specs, version)) {
		return false;
	}

	// Return true if the element is unknown, deprecated, or obsolete.
	const spec = getSpecByTagName(specs.specs, el.localName, el.namespaceURI);
	if (!spec || spec.deprecated || spec.obsolete != null) {
		return true;
	}

	// According to HTML and SVG Specs with **the author's interpretation**
	{
		if (!isExposedElement(el, specs)) {
			return false;
		}
	}

	// According to WAI-ARIA
	{
		const exposable = isIncluding(el, specs, version);
		if (exposable) {
			return true;
		}
	}

	// Default
	return true;
}

/**
 * Excluding Elements from the Accessibility Tree
 *
 * @see https://w3c.github.io/aria/#tree_exclusion
 *
 * @param specs
 * @param el
 * @param version
 */
function isExcluding(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	specs: MLMLSpec,
	version: ARIAVersion,
): boolean {
	/**
	 * The following elements are not exposed via the accessibility API and
	 * user agents MUST NOT include them in the accessibility tree:
	 * - Elements, including their descendent elements,
	 *   that have host language semantics specifying
	 *   that the element is not displayed, such as CSS display:none,
	 *   visibility:hidden, or the HTML hidden attribute.
	 *
	 * An element that is not in the flat tree is not displayed either: a light child of a shadow host
	 * that no slot takes. Nor is a `datalist`, or what is in it.
	 */
	// `visibility` is inherited and can be set back, so it is asked of the element, not of every ancestor
	if (isInvisibleByStyle(el)) {
		return true;
	}
	{
		let currentEl: Element | null = el;
		while (currentEl) {
			if (isNotRendered(currentEl) || hidesSubtreeByMarkup(currentEl)) {
				return true;
			}
			currentEl = getComposedParentElement(currentEl);
		}
	}

	/**
	 * - Elements with none or presentation as the first role in the role attribute.
	 *   However, their exclusion is conditional. In addition,
	 *   the element's descendants and text content are generally included.
	 *   These exceptions and conditions are documented in the presentation (role)
	 *   section.
	 *
	 * The condition is the Presentational Roles Conflict Resolution: the role is ignored where the element is focusable,
	 * has a global property or is a required owned element.
	 *
	 * > If an element is focusable,
	 * > user agents MUST ignore the none/presentation role
	 *
	 * @see https://w3c.github.io/aria/#conflict_resolution_presentation_none
	 */
	if (
		isPresentational(splitOnAsciiWhitespace(asciiLowerCase(el.getAttribute('role') ?? ''))[0]) &&
		!IGNORED_PRESENTATIONAL_ROLE.has(getComputedRole(specs, el, version).errorType)
	) {
		return true;
	}

	/**
	 * If not already excluded from the accessibility tree per the above rules,
	 * user agents SHOULD NOT include the following elements
	 * in the accessibility tree:
	 * - Elements, including their descendants, that have aria-hidden set to true.
	 *   In other words, aria-hidden="true" on a parent overrides aria-hidden="false"
	 *   on descendants.
	 */
	{
		let currentEl: Element | null = el;
		while (currentEl) {
			if (isAriaTrue(currentEl.getAttribute('aria-hidden'))) {
				return true;
			}
			currentEl = getComposedParentElement(currentEl);
		}
	}

	/**
	 * - Any descendants of elements that have the characteristic
	 *   "Children Presentational: True" unless the descendant
	 *   is not allowed to be presentational because it meets one of
	 *   the conditions for exception described in
	 *   Presentational Roles Conflict Resolution.
	 *   However, the text content of any excluded descendants is included.
	 */
	{
		let currentEl = getComposedParentElement(el);
		while (currentEl) {
			const { role } = getComputedRole(specs, currentEl, version);
			if (role?.childrenPresentational) {
				return true;
			}
			currentEl = getComposedParentElement(currentEl);
		}
	}

	return false;
}

/**
 * Including Elements in the Accessibility Tree
 *
 * If not excluded from or marked as hidden in the accessibility tree
 * per the rules above in Excluding Elements in the Accessibility Tree,
 * user agents MUST provide an accessible object in the accessibility tree
 * for DOM elements that meet any of the following criteria:
 *
 * @see https://w3c.github.io/aria/#tree_inclusion
 *
 * @param specs
 * @param el
 * @param version
 */
function isIncluding(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	specs: MLMLSpec,
	version: ARIAVersion,
): boolean {
	/**
	 * > **meet any** of the following criteria:
	 */
	const results: boolean[] = [];

	/**
	 * Elements that are not hidden and may fire an accessibility API event,
	 * including:
	 * - Elements that are currently focused, even if the element or one of
	 *   its ancestor elements has its aria-hidden attribute set to true.
	 */
	// 🚫 Can't detect the element is focused.
	// results.push(true);

	/**
	 * - Elements that are a valid target of an aria-activedescendant attribute.
	 *
	 * Not computed, as the criterion of the referenced ID below is not: it would change no result.
	 */

	/**
	 * Elements that have an explicit role or a global WAI-ARIA attribute and
	 * do not have aria-hidden set to true.
	 * (See Excluding Elements in the Accessibility Tree for
	 * additional guidance on aria-hidden.)
	 */
	if (!isAriaTrue(el.getAttribute('aria-hidden'))) {
		const globalAria = ariaSpecs(specs, version).props.filter(prop => prop.isGlobal);
		const { role } = getComputedRole(specs, el, version);
		// Has an explicit role
		if (role && !role.isImplicit) {
			results.push(true);
		}
		// Has a global WAI-ARIA attribute
		for (const attr of el.attributes) {
			// An attribute that the host does not output (`MLAttr#isAbsent`, e.g. `aria-label={null}`)
			// is not an attribute of the DOM
			if ((attr as AttrOfMLDOM).isAbsent) {
				continue;
			}
			if (globalAria.some(aria => aria.name === attr.localName)) {
				results.push(true);
				break;
			}
		}
	}

	/**
	 * > Elements that are not hidden and have an ID that is referenced by another element via a
	 * > WAI-ARIA property.
	 *
	 * Not computed: `isExposed` returns `true` for an element that no criterion here includes, so an
	 * element that only this criterion would include is exposed either way, and finding the references
	 * would change no result.
	 *
	 * @see https://w3c.github.io/aria/#tree_inclusion
	 */

	return results.includes(true);
}

function isExposedElement(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	specs: MLMLSpec,
) {
	const svgRenderedConditions = specs.def['#contentModels']['#SVGRenderable']?.join(',');

	if (svgRenderedConditions && matchesSpecSelector(el, svgRenderedConditions)) {
		return true;
	}

	return isNotMetaOrHiddenHTMLElement(el, specs);
}

function isNotMetaOrHiddenHTMLElement(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	specs: MLMLSpec,
) {
	const metadataConditions = specs.def['#contentModels']['#metadata']?.join(',');

	// What the markup does not decide (`type={t}`) is not taken as exposed: the rules that read it report an element
	// that is exposed
	if (metadataConditions && getMatchState(el, metadataConditions) !== 'unmatched') {
		return false;
	}

	return getMatchState(el, 'input[type=hidden i]') === 'unmatched';
}
