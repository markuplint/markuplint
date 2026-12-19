import type { SelectorElement, SelectorResult } from '../types.js';
import type { ARIAVersion, MLMLSpec, SpecElement } from '@markuplint/ml-spec';

import {
	validateAriaVersion,
	ARIA_RECOMMENDED_VERSION,
	ariaSpecs,
	getComputedRole,
	hasUnknownARIACondition,
} from '@markuplint/ml-spec';

import { foldAttrName } from '../fold-attr-name.js';
import { InvalidSelectorError } from '../invalid-selector-error.js';

/**
 * `:role(<role>)` and `:role(<role>|<ARIA version>)`: the elements whose computed role is the role.
 *
 * The role is looked up when the selector is created, in the roles that the ARIA version defines (with the roles
 * of the Graphics and Digital Publishing modules, which an element may have as well). A role that the version does
 * not define, or an abstract role, which no element has (authors MUST NOT use one), makes a selector that matches
 * nothing; it is rejected as the fault of the selector, so that a misspelt role in a configuration is reported
 * instead of applying its rules to no element.
 *
 * An element whose role the markup does not decide (`role={r}`, a spread attribute that may set `role`, an
 * `input` whose `type` is known only when it is rendered) is not decided to have, or not to have, the role: the
 * result is unknown (`SelectorUnmatchedResult#unknown`).
 *
 * @param specs - The specs that list the roles of each ARIA version
 * @returns The handler of the pseudo-class
 * @see https://w3c.github.io/aria/#abstract_roles
 */
export function ariaRolePseudoClass(specs: MLMLSpec) {
	return (content: string) => {
		const aria = ariaRolePseudoClassParser(content);
		assertRoleIsDefined(specs, aria.role, aria.version ?? ARIA_RECOMMENDED_VERSION, content);
		return (
			// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
			el: SelectorElement,
		): SelectorResult => {
			// The role that is computed is the one of the markup as written. The markup does not decide it when the `role`
			// attribute is known only when it is rendered or may be set by code, or, when no `role` is written, when an
			// attribute that decides the implicit role is (`input[type={t}]`): the role that is computed is then one of
			// the roles that the element may have, and neither a match nor a mismatch is known
			const roleAttrs = [...el.attributes].filter(
				attr =>
					!attr.absent &&
					!attr.overridden &&
					foldAttrName(attr, el, attr.domName ?? attr.localName) === 'role',
			);
			if (
				roleAttrs.some(attr => attr.dynamicValue) ||
				el.attributeMayBeSetByCode?.('role') ||
				(roleAttrs.length === 0 && hasUnknownARIACondition(specs, el as unknown as SpecElement))
			) {
				return {
					specificity: [0, 1, 0],
					matched: false,
					unknown: true,
				};
			}

			const computed = getComputedRole(
				specs,
				el as unknown as SpecElement,
				aria.version ?? ARIA_RECOMMENDED_VERSION,
			);

			if (computed.role?.name === aria.role) {
				return {
					specificity: [0, 1, 0],
					matched: true,
					nodes: [el],
					has: [],
				};
			}

			return {
				specificity: [0, 1, 0],
				matched: false,
			};
		};
	};
}

/**
 * @param specs - The specs that list the roles
 * @param role - The role name, folded to lower case
 * @param version - The ARIA version
 * @param content - What is written in the parentheses
 * @throws {InvalidSelectorError} When the version does not define the role, or the role is abstract
 */
function assertRoleIsDefined(specs: MLMLSpec, role: string, version: ARIAVersion, content: string) {
	const { roles, graphicsRoles, dpubRoles } = ariaSpecs(specs, version);
	const defined = [...roles, ...graphicsRoles, ...dpubRoles].find(r => r.name === role);
	if (!defined) {
		throw new InvalidSelectorError(`:role(${content})`, `Unknown role in WAI-ARIA ${version}: ${role}`);
	}
	if (defined.isAbstract) {
		throw new InvalidSelectorError(
			`:role(${content})`,
			`The ${role} role is abstract: no element has it (WAI-ARIA ${version})`,
		);
	}
}

/**
 * Reads the argument of `:role()`. The registry calls it when the selector is created, so a
 * wrong ARIA version is the fault of the selector, not of an element it meets.
 *
 * @param syntax - What is written in the parentheses
 * @returns The role name and the ARIA version
 * @throws {InvalidSelectorError} When the ARIA version is not supported
 */
export function ariaRolePseudoClassParser(syntax: string): {
	role: string;
	version?: ARIAVersion;
} {
	const [roleName, _version] = syntax.split('|');
	const version = _version ?? ARIA_RECOMMENDED_VERSION;

	if (!validateAriaVersion(version)) {
		throw new InvalidSelectorError(`:role(${syntax})`, `Unsupported ARIA version: ${version}`);
	}

	return {
		role: roleName?.trim().toLowerCase() ?? syntax.trim().toLowerCase(),
		version,
	};
}
