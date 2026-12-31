import { isAriaAttr } from '../../helpers.js';
import type { Options } from '../types.js';
import type { AttrChecker } from '@markuplint/ml-core';
import type { ARIAProperty, ARIARole, ARIAVersion } from '@markuplint/ml-spec';

import { getARIA, getUnknownARIAConditions, isPresentational, matchesSpecSelector } from '@markuplint/ml-spec';
import { asciiLowerCase } from '@markuplint/shared';

/**
 * Checks whether an ARIA property or state is supported by the element's
 * computed role, per the role's WAI-ARIA definition (`ownedProperties`).
 *
 * When the element has no computed role, there is nothing to check here —
 * a role-less element with `aria-*` restrictions is `element-supports-aria-prop`'s
 * concern instead.
 *
 * A `none` or `presentation` that the author wrote is checked as written, by what it prohibits
 * (`prohibitedProperties`). The computed role does not tell it: a global attribute, or being focusable, makes the
 * browser ignore the role, and the attribute that WAI-ARIA 1.3 prohibits would be judged by the implicit role.
 *
 * > Authors MUST NOT specify a prohibited state or property.
 *
 * @see https://w3c.github.io/aria/#prohibitedattributes
 * @see https://w3c.github.io/aria/#none
 * @see https://w3c.github.io/aria/#conflict_resolution_presentation_none
 *
 * Where ARIA in HTML lists the attributes that the element takes (`properties.only`: an `img` with an empty `alt`,
 * `br`, `wbr`, `picture`), that list is the narrower statement on a presentational element: it takes
 * `aria-hidden`, which the role prohibits, and `element-supports-aria-prop` reports what is not in it.
 *
 * @see https://www.w3.org/TR/html-aria/#el-img-no-name
 *
 * Whether an element has such a list may depend on what the markup does not tell (`<img alt={x} role="none">`). An
 * attribute that the list would take is not reported then; one that it would not take is wrong either way.
 *
 * @param attr - The ARIA attribute node to inspect.
 * @param role - The computed ARIA role of the element.
 * @param writtenRole - The role that the `role` attribute gives (`getExplicitRole`), if any.
 * @param propSpecs - The list of ARIA property specifications for type lookup.
 * @param ariaVersion - The version of WAI-ARIA that the roles are of.
 * @returns A violation if the property is not supported by the given role.
 */
export const checkingRoleSupportsAriaProp: AttrChecker<
	boolean,
	Options,
	{
		role: ARIARole | null;
		writtenRole: ARIARole | null;
		propSpecs: readonly ARIAProperty[];
		ariaVersion: ARIAVersion;
	}
> =
	({ attr, role, writtenRole, propSpecs, ariaVersion }) =>
	t => {
		if (!isAriaAttr(attr)) {
			return;
		}

		const isProhibitedAsWritten =
			isPresentational(writtenRole?.name) && !!writtenRole?.prohibitedProperties.includes(attr.nameKey);
		const checkedRole = isProhibitedAsWritten ? writtenRole : role;

		if (!checkedRole) {
			return;
		}

		if (!isProhibitedAsWritten && checkedRole.ownedProperties.some(p => p.name === attr.nameKey)) {
			return;
		}

		if (isPresentational(checkedRole.name)) {
			const { specs } = attr.ownerMLDocument;
			const el = attr.ownerElement;
			const getAttrsThatElementTakes = (undecided?: string) => {
				const properties = getARIA(
					specs,
					el.localName,
					el.namespaceURI,
					ariaVersion,
					selector => selector === undecided || matchesSpecSelector(el, selector),
				)?.properties;
				return properties ? properties.only : undefined;
			};
			if (getAttrsThatElementTakes()) {
				return;
			}
			const mayBeTaken = getUnknownARIAConditions(specs, el).some(selector =>
				getAttrsThatElementTakes(selector)?.some(entry =>
					typeof entry === 'string'
						? entry === attr.nameKey
						: entry.name === attr.nameKey &&
							(entry.value === undefined ||
								attr.isDynamicValue ||
								entry.value === asciiLowerCase(attr.value)),
				),
			);
			if (mayBeTaken) {
				return;
			}
		}

		const propSpec = propSpecs.find(p => p.name === attr.nameKey);
		return {
			scope: attr,
			message: t(
				'{0:c} on {1}',
				t('{0} is {1:c}', t('the "{0*}" {1}', attr.name, `ARIA ${propSpec?.type ?? 'property'}`), 'disallowed'),
				t('the "{0*}" {1}', checkedRole.name, 'role'),
			),
		};
	};
