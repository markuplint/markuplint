import type { SpecElement } from '../../types/spec-element.js';
import type { ARIAVersion, MLMLSpec } from '../../types/index.js';

import { getMatchState } from '../../utils/match-state.js';

import { getUnknownARIAConditions } from './get-aria.js';
import { getPermittedRoles as _getPermittedRoles } from './get-permitted-roles-spec.js';

/**
 * Retrieves the list of permitted ARIA roles that may be explicitly assigned
 * to an element, based on its tag name, namespace, and current attribute state.
 *
 * @param el - The DOM element to determine permitted roles for
 * @param version - The ARIA specification version to use
 * @param specs - The full markup language specification
 * @returns The permitted roles specification, which may be a boolean, an array of role names, or an AAM reference
 */
export function getPermittedRoles(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SpecElement,
	version: ARIAVersion,
	specs: MLMLSpec,
) {
	return _getPermittedRoles(specs, el.localName, el.namespaceURI, version, el.matches.bind(el));
}

/**
 * The roles that an element may be permitted to have, for the conditions that the markup does not decide
 * ({@link getUnknownARIAConditions}): the roles that {@link getPermittedRoles} gives, and those that each such
 * condition gives when it is met. `<input type={t}>` may be a `checkbox`, a `button` or a `textbox`, so a role of any
 * of them is not one that the element is known to lack.
 *
 * Each undecided condition is applied on its own. {@link getARIA} lets a condition that is met replace the permitted
 * roles of the ones before it, so the roles of two conditions that are met together are those of the later one that
 * gives roles, which is a result of that condition on its own.
 *
 * @param el - The DOM element to determine permitted roles for
 * @param version - The ARIA specification version to use
 * @param specs - The full markup language specification
 * @returns The permitted roles under the conditions that the markup decides and each of the ones that it does not
 */
export function getPermittedRolesUnderAnyCondition(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SpecElement,
	version: ARIAVersion,
	specs: MLMLSpec,
) {
	const roles = new Map<string, { readonly name: string; readonly deprecated?: boolean }>();
	const add = (list: readonly { readonly name: string; readonly deprecated?: boolean }[]) => {
		for (const role of list) {
			roles.set(role.name, role);
		}
	};
	add(getPermittedRoles(el, version, specs));
	for (const alone of getUnknownARIAConditions(specs, el)) {
		add(
			_getPermittedRoles(specs, el.localName, el.namespaceURI, version, selector =>
				selector === alone ? true : getMatchState(el, selector) === 'matched',
			),
		);
	}
	return [...roles.values()];
}
