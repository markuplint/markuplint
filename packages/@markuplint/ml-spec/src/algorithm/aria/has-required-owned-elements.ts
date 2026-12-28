import type { ARIAVersion, ComputedRole, MLMLSpec } from '../../types/index.js';

import { answerForAnyName } from '../../utils/answer-memo.js';
import { getOwnedChildElements } from './aria-owns.js';
import { isTransparentForOwnership } from './is-presentational.js';

import { getComputedRole } from './get-computed-role.js';
import { getExplicitRole } from './get-explicit-role.js';
import { getImplicitRole } from './get-implicit-role.js';

/**
 * Checks whether an element satisfies the "Allowed Accessibility Child Roles"
 * constraint (called "Required Owned Elements" in ARIA 1.2)
 * defined by its computed ARIA role. An element satisfies this constraint if any
 * of its closest non-presentational descendants match the required owned element
 * roles. The descendants are those of the accessibility tree with `aria-owns`
 * resolved ({@link getOwnedChildElements}): the elements that its `aria-owns`
 * refers to are among them, and a child that another element owns through
 * `aria-owns` is not. An `aria-owns` whose value is not known until it is rendered
 * (`isDynamicValue` of the attribute that `@markuplint/ml-core` hands over) may own any
 * element, so the element is taken to satisfy the constraint.
 *
 * @param el - The DOM element to check
 * @param specs - The full markup language specification
 * @param version - The ARIA specification version to use
 * @returns `true` if the element has no required owned elements or the constraint is satisfied, `false` otherwise
 * @see https://w3c.github.io/aria/#aria-owns
 */
export function hasRequiredOwnedElement(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	specs: MLMLSpec,
	version: ARIAVersion,
): boolean {
	const ariaOwns = el.getAttributeNode('aria-owns') as (Attr & { isDynamicValue?: boolean; isAbsent?: true }) | null;
	if (ariaOwns && !ariaOwns.isAbsent && ariaOwns.isDynamicValue) {
		return true;
	}

	const computed = getComputedRole(specs, el, version);
	if (!computed.role || computed.role.allowedAccessibilityChildRoles.length === 0) {
		return true;
	}
	for (const expectRole of computed.role.allowedAccessibilityChildRoles) {
		for (const owned of getClosestNonPresentationalDescendants(el, specs, version)) {
			if (isRequiredOwnedElement(owned.el, owned.role, expectRole, specs, version)) {
				return true;
			}
		}
	}

	return false;
}

/**
 * Determines whether an element with a given role matches a required owned element query.
 * The query string may describe a single role or a parent-child relationship using `>` notation
 * (e.g., `"listitem"` or `"group > listitem"`).
 *
 * @param el - The DOM element to test
 * @param role - The computed role of the element
 * @param query - The required owned element query string, optionally containing `>` for nested requirements
 * @param specs - The full markup language specification
 * @param version - The ARIA specification version to use
 * @returns `true` if the element and its role match the required owned element query
 */
export function isRequiredOwnedElement(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	role: ComputedRole['role'],
	query: string,
	specs: MLMLSpec,
	version: ARIAVersion,
) {
	const [baseRole, owningRole] = parseRequiredOwnedElement(query);
	if (role?.name !== baseRole) {
		return false;
	}

	if (!owningRole) {
		return true;
	}

	return hasClosestDescendantOfRole(el, owningRole, specs, version);
}

/**
 * Whether one of the closest non-presentational descendants ({@link getClosestNonPresentationalDescendants}) has the role.
 *
 * The computation of a role asks it, and the role of each child may depend on a name. Each child is a question of its own
 * (`answerForAnyName`): the names of the children do not depend on each other, and one question about all of them would
 * have to be tried with every combination.
 */
function hasClosestDescendantOfRole(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	roleName: string,
	specs: MLMLSpec,
	version: ARIAVersion,
): boolean {
	return getOwnedChildElements(el, specs, version).some(child =>
		answerForAnyName(() => {
			const { role } = getRoleAsOwned(child, specs, version);
			return isTransparentForOwnership(role?.name, version)
				? hasClosestDescendantOfRole(child, roleName, specs, version)
				: role?.name === roleName;
		}),
	);
}

/**
 * Reads a required owned element query (see {@link isRequiredOwnedElement}).
 *
 * @param query - The query string
 * @returns The role of the element, and the role that it has to own if the query has one
 */
export function parseRequiredOwnedElement(query: string): readonly [role: string, owned?: string] {
	const [role = '', owned] = query.split(' > ');
	return [role, owned];
}

/**
 * Gets the list of closest non-presentational descendants.
 * This corresponds to the "Allowed Accessibility Child Roles" validation
 * (called "Required Owned Elements" in ARIA 1.2).
 *
 * In ARIA 1.1/1.2, the spec had not decided whether the owned element
 * is a child or a descendant. This implementation interprets that as
 * A CHILD, but `presentation`/`none` elements are treated as transparent.
 *
 * ARIA 1.3 formally resolves this with the definitions of
 * "accessibility child" and "accessibility parent", and additionally
 * makes `generic` elements transparent.
 *
 * @see https://w3c.github.io/aria/#mustContain
 * @see https://github.com/w3c/aria/issues/1033
 * @see https://github.com/w3c/aria/pull/1454
 */
function getClosestNonPresentationalDescendants(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	specs: MLMLSpec,
	version: ARIAVersion,
): ComputedRole[] {
	const owned: ComputedRole[] = [];
	for (const child of getOwnedChildElements(el, specs, version)) {
		const computed = getRoleAsOwned(child, specs, version);
		if (isTransparentForOwnership(computed.role?.name, version)) {
			owned.push(...getClosestNonPresentationalDescendants(child, specs, version));
			continue;
		}
		owned.push({ ...computed, el: child });
	}
	return owned;
}

function getRoleAsOwned(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	child: Element,
	specs: MLMLSpec,
	version: ARIAVersion,
): ComputedRole {
	const explicitRole = getExplicitRole(specs, child, version);
	return explicitRole.role ? explicitRole : getImplicitRole(specs, child, version);
}
