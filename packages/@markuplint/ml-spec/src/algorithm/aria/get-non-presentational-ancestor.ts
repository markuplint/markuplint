import type { ARIAVersion, ComputedRole, MLMLSpec } from '../../types/index.js';

import { getOwningParentElement } from './aria-owns.js';
import { isPresentational, isTransparentForOwnership } from './is-presentational.js';

import { getComputedRole } from './get-computed-role.js';

/**
 * In ARIA 1.3, `generic` role elements are additionally transparent for
 * ownership traversal.
 *
 * The ancestors are those of the accessibility tree with `aria-owns` resolved: see {@link getOwningParentElement}. The role
 * of each is the one of {@link getRoleAsAncestor}.
 *
 * @param el - The element
 * @param specs - The full markup language specification
 * @param version - The ARIA specification version
 * @returns The computed role of the closest ancestor that is not transparent, or no role when there is none
 */
export function getNonPresentationalAncestor(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	specs: MLMLSpec,
	version: ARIAVersion,
) {
	let ancestor: Element | null = getOwningParentElement(el, specs, version);

	while (ancestor) {
		const ancestorRole = getRoleAsAncestor(ancestor, specs, version);
		if (ancestorRole && !isTransparentForOwnership(ancestorRole.role?.name, version)) {
			return ancestorRole;
		}
		ancestor = getOwningParentElement(ancestor, specs, version);
	}
	return {
		el: ancestor,
		role: null,
	};
}

/**
 * The role that an ancestor has for what is in it.
 *
 * In ARIA 1.3 the role that the author gives an ancestor is taken as it is written, whether or not the ancestor is where
 * that role has to be: a `rowgroup` in no `table` is still the parent of its `row`. The role that an element has by its
 * name is not: it is lost with that of the element above, so the `tbody` of a `<table role="none">` is no `rowgroup`. Such
 * an element inherits the role `none`, so what is above it is the ancestor.
 *
 * > Also, when an explicit or inherited role of none/presentation is applied to a host language element which has
 * > specifically allowed children as defined by the host language specification, in addition to the element with the
 * > explicit role of none/presentation, the user agent MUST apply an inherited role of none to any specifically allowed
 * > children that do not have an explicit role defined.
 *
 * @see https://w3c.github.io/aria/#none
 * @param ancestor - The ancestor
 * @param specs - The full markup language specification
 * @param version - The ARIA specification version
 * @returns The computed role, or `null` when the role is lost
 */
export function getRoleAsAncestor(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	ancestor: Element,
	specs: MLMLSpec,
	version: ARIAVersion,
): ComputedRole | null {
	const computed = getComputedRole(specs, ancestor, version);
	if (version === '1.1' || version === '1.2') {
		return computed;
	}
	const own = getRoleAsWritten(ancestor, specs, version);
	return own.role?.isImplicit && !computed.role ? null : own;
}

/**
 * The role that an element has whether or not it is where that role has to be. A role `none` that the user agent ignores,
 * as the element is focusable or has a global property (`<ul role="none" tabindex="0">`), is the one that it has instead.
 *
 * @see https://w3c.github.io/aria/#conflict_resolution_presentation_none
 * @param el - The element
 * @param specs - The full markup language specification
 * @param version - The ARIA specification version
 * @returns The computed role
 */
export function getRoleAsWritten(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	specs: MLMLSpec,
	version: ARIAVersion,
): ComputedRole {
	const own = getComputedRole(specs, el, version, true);
	return isPresentational(own.role?.name) ? getComputedRole(specs, el, version) : own;
}
