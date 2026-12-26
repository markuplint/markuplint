import type { ARIAVersion, MLMLSpec } from '../../types/index.js';

import { rendersUnknownElement } from '../dom/tree-boundary.js';
import { getOwningParentElement } from './aria-owns.js';
import { getRoleAsAncestor, getRoleAsWritten } from './get-non-presentational-ancestor.js';
import { isTransparentForOwnership } from './is-presentational.js';
import { isRoleUnknown } from './is-role-unknown.js';

/**
 * Implements the ARIA "Required Accessibility Parent Role" (called "Required
 * Context Role" in ARIA 1.2). Each condition string describes a chain of
 * ancestor roles separated by ` > ` (e.g., `"list > group"`).
 *
 * The chain is the one the accessibility tree is built from, which does not have a `slot`, with
 * `aria-owns` resolved ({@link getOwningParentElement}): an element that an `aria-owns` refers to is
 * an accessibility child of the element that refers to it.
 *
 * > If the list is not empty, authors MUST ensure that an element with the current role is an
 * > accessibility child of an element with a role from this list.
 *
 * An ancestor whose role is not known until it is rendered is taken for what `getComputedRole` gives:
 * {@link mayMatchContextRole} is the one that takes it for what it may be.
 *
 * @see https://w3c.github.io/aria/#scope
 */
export function matchesContextRole(
	conditions: readonly string[],
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	ownedEl: Element,
	specs: MLMLSpec,
	version: ARIAVersion,
) {
	return matchesSome(conditions, ownedEl, specs, version, false);
}

/**
 * Whether the ancestors of the element may satisfy a "Required Accessibility Parent Role" when the
 * role of an ancestor is not known (`isRoleUnknown`): that ancestor may be an element that
 * only passes the context through (`presentation`, `none`, and `generic` in ARIA 1.3), or the role
 * that the condition asks for next, and both are tried. A condition is a chain
 * (`"menu > group"`), so an unknown ancestor above a `group` may still be the `menu`. A component whose output is not
 * known (`rendersUnknownElement`) may have the whole rest of the chain in it.
 *
 * With no ancestor of an unknown role it returns what {@link matchesContextRole} returns.
 *
 * @param conditions - The required parent roles, each a chain separated by ` > ` (`requiredContextRole`)
 * @param el - The element that has a role that requires a parent
 * @param specs - The full markup language specification
 * @param version - The ARIA specification version
 * @returns `true` if the ancestors may satisfy any of the conditions
 */
export function mayMatchContextRole(
	conditions: readonly string[],
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	specs: MLMLSpec,
	version: ARIAVersion,
): boolean {
	return matchesSome(conditions, el, specs, version, true);
}

function matchesSome(
	conditions: readonly string[],
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	specs: MLMLSpec,
	version: ARIAVersion,
	triesUnknown: boolean,
): boolean {
	const parent = getOwningParentElement(el, specs, version);
	return conditions.some(condition =>
		matchesChain(condition.split(/\s+>\s+/).toReversed(), parent, specs, version, triesUnknown),
	);
}

/**
 * @param chain - The roles to find, from the one of the parent upwards
 * @param parent - The parent of the element that requires them
 * @param specs - The full markup language specification
 * @param version - The ARIA specification version
 * @param triesUnknown - Whether an ancestor whose role is not known is taken for all that it may be
 */
function matchesChain(
	chain: readonly string[],
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	parent: Element | null,
	specs: MLMLSpec,
	version: ARIAVersion,
	triesUnknown: boolean,
): boolean {
	// An unknown ancestor branches in two (it passes the context through, or it is the next role of the
	// chain), and branches that meet at the same element with the same entries left give the same answer:
	// each pair is answered once, so a run of unknown ancestors costs the length of the run times the chain.
	const branched = new Map<Element, Map<number, boolean>>();
	const walk = (next: number, from: Element | null): boolean => {
		let index = next;
		let current = from;
		while (index < chain.length) {
			if (!current) {
				return false;
			}
			if (triesUnknown && rendersUnknownElement(current)) {
				return true;
			}
			const above = getOwningParentElement(current, specs, version);
			if (triesUnknown && isRoleUnknown(specs, current)) {
				const answers = branched.get(current) ?? new Map<number, boolean>();
				branched.set(current, answers);
				const known = answers.get(index);
				if (known !== undefined) {
					return known;
				}
				const answer = walk(index, above) || walk(index + 1, above);
				answers.set(index, answer);
				return answer;
			}

			const own = getRoleAsWritten(current, specs, version);
			// An element that has lost its role with that of the element above passes the context through, as one with `none`
			const isLost = !getRoleAsAncestor(current, specs, version);
			const role = isLost ? null : own.role;

			/**
			 * ARIA 1.3 (Required Accessibility Parent Role): to determine whether an
			 * element has a parent with the required role, the user agent ignores the
			 * elements with the role `generic` or `none`.
			 *
			 * `presentation`/`none` are transparent in all ARIA versions to stay
			 * consistent with `getNonPresentationalAncestor` (which already skips
			 * them unconditionally). `generic` is additionally transparent in 1.3+
			 * per the spec.
			 *
			 * While the ARIA 1.1/1.2 specification text does not explicitly define
			 * this transparency for the context role check, applying it is a
			 * pragmatic choice: `getNonPresentationalAncestor` and `classifyChildren`
			 * (for owned elements) already skip `presentation`/`none` in all versions.
			 * Treating the context role check differently would create inconsistent
			 * behavior where a structure is valid from the parent's perspective
			 * (owned elements) but invalid from the child's perspective (context role).
			 *
			 * @see https://w3c.github.io/aria/#scope
			 */
			if (!isLost && !isTransparentForOwnership(role?.name, version)) {
				if (chain[index] !== role?.name) {
					return false;
				}
				index++;
			}
			current = above;
		}
		return true;
	};
	return walk(0, parent);
}
