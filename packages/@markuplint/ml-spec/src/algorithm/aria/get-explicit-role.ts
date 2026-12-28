import type { ARIAVersion, ComputedRole, MLMLSpec, RoleComputationError } from '../../types/index.js';
import type { NamespaceURI } from '@markuplint/ml-ast';
import type { ReadonlyDeep } from 'type-fest';

import { asciiLowerCase, splitOnAsciiWhitespace } from '@markuplint/shared';

import { XHTML_NAMESPACE } from '../../const/index.js';
import { answerForAnyName } from '../../utils/answer-memo.js';
import { labelledbyMayReferToUnknownId, labelledbyRefersToElement } from '../dom/has-unknown-id.js';
import { getRoleSpec } from './get-role-spec.js';

import { getPermittedRoles } from './get-permitted-roles.js';

/**
 * Implements the WAI-ARIA "Handling Author Errors" algorithm.
 *
 * The roles that ARIA in HTML does not permit on the element are authoring
 * errors that the user agent does not correct: such a role is returned with
 * `errorType: 'NO_PERMITTED'` (Core-AAM, the conflicts between the mappings), except on an element that is
 * never rendered.
 *
 * @see https://w3c.github.io/aria/#document-handling_author-errors
 * @see https://w3c.github.io/core-aam/#mapping_conflicts — Core-AAM §3.2
 * @param specs - The full markup language specification
 * @param el - The element
 * @param version - The ARIA specification version to use
 * @returns The role that the `role` attribute gives, or `null`, with the error or the lack of a role in `errorType`
 */
export function getExplicitRole(
	specs: MLMLSpec,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	version: ARIAVersion,
): ComputedRole {
	const roleValue = el.getAttribute('role');
	const roleNames = splitOnAsciiWhitespace(asciiLowerCase(roleValue ?? ''));
	const namespaceURI = (el.namespaceURI ?? XHTML_NAMESPACE) as NamespaceURI;

	// A `role` attribute with no token (`role=""`) is still a `role` that names no role that exists
	let error: RoleComputationError = roleValue != null && roleNames.length === 0 ? 'ROLE_NO_EXISTS' : 'NO_EXPLICIT';

	let permittedTokens: readonly string[] | undefined;

	/**
	 * Resolve from values and **Handling Author Errors**
	 *
	 * @see https://w3c.github.io/aria/#document-handling_author-errors
	 */
	for (const roleName of roleNames) {
		const spec = getRoleSpec(specs, roleName, namespaceURI, version);

		/**
		 * If `spec` is null, the role DOES NOT EXIST.
		 *
		 * > If the role attribute contains no tokens matching the name
		 * > of a non-abstract WAI-ARIA role,
		 * > the user agent MUST treat the element as
		 * > if no role had been provided. For example,
		 * > <table role="foo"> should be exposed
		 * > in the same way as <table> and <input type="text" role="structure">
		 * > in the same way as <input type="text">.
		 */
		if (!spec) {
			error = 'ROLE_NO_EXISTS';
			continue;
		}

		/**
		 * > As stated in the Definition of Roles section,
		 * > it is considered an authoring error to use abstract roles in content.
		 * > User agents MUST NOT map abstract roles
		 * > via the standard role mechanism of the accessibility API.
		 */
		if (spec.isAbstract) {
			error = 'ABSTRACT';
			continue;
		}

		/**
		 * > Certain landmark roles require names from authors.
		 * > In situations where an author has not specified names for these landmarks,
		 * > it is considered an authoring error.
		 * > The user agent MUST treat such elements as if no role had been provided.
		 * > If a valid fallback role had been specified,
		 * > or if the element had an implicit ARIA role,
		 * > then user agents would continue to expose that role, instead.
		 */
		if (isLandmarkRole(spec) && !isValidLandmarkRole(el, spec)) {
			error = 'INVALID_LANDMARK';
			continue;
		}

		// Not computed before the loop: most elements have no `role`, and each cell of a table asks this function for the
		// row, the row group and the table that it is in
		permittedTokens ??= getPermittedTokens(el, roleNames, version, specs);

		/**
		 * A role that ARIA in HTML does not permit on the element is an
		 * authoring error, but user agents still expose it, so the role is
		 * kept and the error is reported alongside. An element that is never
		 * rendered is not in the accessibility tree at all (WAI-ARIA §7.1),
		 * so the role is dropped there.
		 *
		 * @see https://w3c.github.io/aria/#tree_exclusion
		 *
		 * > Elements, including their descendent elements, that have host language semantics specifying that the element is not displayed, such as CSS display:none, visibility:hidden, or the HTML hidden attribute.
		 *
		 * @see https://w3c.github.io/core-aam/#mapping_conflicts
		 *
		 * > While conformance checkers might signal an error or warning when a WAI-ARIA role is used on elements with strong native semantics, user agents MUST still use the value of the semantic of the WAI-ARIA role when exposing the element to accessibility APIs.
		 */
		if (!permittedTokens.includes(roleName)) {
			if (isNeverRendered(el, namespaceURI)) {
				error = 'NO_PERMITTED';
				continue;
			}
			return {
				el,
				role: {
					...spec,
					isImplicit: false,
				},
				errorType: 'NO_PERMITTED',
			};
		}

		/**
		 * Otherwise
		 */
		return {
			el,
			role: {
				...spec,
				isImplicit: false,
			},
		};
	}

	return {
		el,
		role: null,
		errorType: error,
	};
}

/**
 * The tokens of a `role` that are permitted on the element. The permitted roles may depend on whether the element has a
 * name. The name is not read when the same tokens are permitted either way (`answerForAnyName`).
 */
function getPermittedTokens(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	roleNames: readonly string[],
	version: ARIAVersion,
	specs: MLMLSpec,
): readonly string[] {
	return answerForAnyName(() => {
		const permitted = new Set(getPermittedRoles(el, version, specs).map(({ name }) => name));
		return roleNames.filter(name => permitted.has(name)).join(' ');
	}).split(' ');
}

/**
 * HTML elements that the user agent style sheet never renders (`display: none`),
 * together with `input[type=hidden]` from the same rules (`isNeverRendered`).
 * `area` is left out: it is rendered through its image map. The rules that
 * depend on state (`[hidden]`, `noscript` with scripting) are left out too: the
 * role stays on such an element, as its `hidden` attribute is a matter of the
 * accessible name computation (Step 2A), not of the role.
 *
 * @see https://html.spec.whatwg.org/multipage/rendering.html#hidden-elements
 */
const NEVER_RENDERED_HTML_ELEMENTS: ReadonlySet<string> = new Set([
	'base',
	'basefont',
	'datalist',
	'head',
	'link',
	'meta',
	'noembed',
	'noframes',
	'param',
	'rp',
	'script',
	'style',
	'template',
	'title',
]);

function isNeverRendered(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	namespaceURI: string,
): boolean {
	if (namespaceURI !== XHTML_NAMESPACE) {
		return false;
	}
	if (NEVER_RENDERED_HTML_ELEMENTS.has(el.localName)) {
		return true;
	}
	// An enumerated attribute: the keyword ASCII case-insensitively, with no white space trimmed
	return el.localName === 'input' && asciiLowerCase(el.getAttribute('type') ?? '') === 'hidden';
}

function isLandmarkRole(role: ReadonlyDeep<NonNullable<ReturnType<typeof getRoleSpec>>>) {
	return role?.superClassRoles.some(su => su.name === 'landmark');
}

/**
 * Whether a landmark role that requires a name has one from the author: `aria-label`, or an
 * `aria-labelledby` that refers to an element.
 *
 * The specification takes a landmark that the author has not named to be an authoring error. What
 * is not known until it is rendered is not known to be missing: markuplint does not decide what
 * it cannot know, and that premise is its own decision, not text of the specification. So the
 * landmark has a name when
 *
 * - the value of `aria-labelledby` is not known (`aria-labelledby={id}`): the ids it refers to
 *   are not either, or
 * - a token refers to no element but the tree may have an element whose `id` the markup does not tell
 *   (`<h2 id={x}>`, `<h2 {...props}>`, a component that no pretender resolved, content that is not
 *   known: {@link labelledbyMayReferToUnknownId} asks it): it may be the one. An id of such an element
 *   is not in the map that `getElementById` looks up.
 *   `no-refer-to-non-existent-id` reports no reference in such a tree either.
 *
 * An attribute that the framework does not output (`aria-labelledby={undefined}`) is not returned by
 * `getAttributeNode` of `@markuplint/ml-core`, so it gives no name: nothing is there to refer.
 *
 * @see https://w3c.github.io/aria/#document-handling_author-errors
 */
function isValidLandmarkRole(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	role: ReadonlyDeep<NonNullable<ReturnType<typeof getRoleSpec>>>,
) {
	if (!role.accessibleNameRequired) {
		return true;
	}
	if (role.accessibleNameFromAuthor) {
		if (el.getAttribute('aria-label')) {
			return true;
		}
		if (labelledbyRefersToElement(el) || labelledbyMayReferToUnknownId(el)) {
			return true;
		}
	}
	// The landmark role does not require names from the content
	// if (role.accessibleNameFromContent) {}
	return false;
}
