import type { ARIAVersion, MLMLSpec } from '../../types/index.js';

import { matchesSpecSelector } from '../../utils/match-state.js';

import { getUnknownARIAConditions } from './get-aria.js';
import { getPermittedRoles as _getPermittedRoles } from './get-permitted-roles-spec.js';

/**
 * Retrieves the list of permitted ARIA roles that may be explicitly assigned
 * to an element, based on its tag name, namespace, and current attribute state.
 *
 * @param el - The DOM element to determine permitted roles for
 * @param version - The ARIA specification version to use
 * @param specs - The full markup language specification
 * @returns A list of permitted roles, each with a `name` and optional `deprecated` flag
 */
export function getPermittedRoles(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	version: ARIAVersion,
	specs: MLMLSpec,
) {
	return _getPermittedRoles(specs, el.localName, el.namespaceURI, version, selector =>
		matchesSpecSelector(el, selector),
	);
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
 * A condition that gives permitted roles alone is one of them only for an element that has a `role` attribute
 * ({@link getUnknownARIAConditions}).
 *
 * @param el - The DOM element to determine permitted roles for
 * @param version - The ARIA specification version to use
 * @param specs - The full markup language specification
 * @returns The permitted roles under the conditions that the markup decides and each of the ones that it does not
 */
export function getPermittedRolesUnderAnyCondition(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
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
				selector === alone ? true : matchesSpecSelector(el, selector),
			),
		);
	}
	return [...roles.values()];
}
