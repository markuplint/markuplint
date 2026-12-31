import type { ARIAProperty, ARIAVersion, EquivalentHtmlAttr, MLMLSpec } from '../../types/index.js';
import type { NamespaceURI } from '@markuplint/ml-ast';

import { getAttrSpecs } from '../../utils/get-attr-specs-spec.js';
import { matchesSpecSelector } from '../../utils/match-state.js';
import { mayAttrBeSetByCode } from '../dom/has-unknown-id.js';
import { isAttrUnknown, mayAttrBeLeftOut } from '../dom/inline-style.js';

import { ariaSpecs as _ariaSpecs } from './aria-specs.js';

import { getComputedRole } from './get-computed-role.js';
import { isValidAriaValue } from './is-valid-aria-value.js';
import { getImplicitValueOfRole } from './implicit-value.js';
import { getNativeStateValue } from './native-state.js';
import { getARIARequiredStates } from './required-state.js';

/**
 * A record mapping ARIA property names to their computed property details.
 */
type ARIAProps = Record<string, ARIAProp>;

/**
 * Represents a single computed ARIA property with its resolved value and metadata.
 */
type ARIAProp = {
	name: string;
	/** `undefined` when there is none: the property has no default, or the value is known only at run time */
	value: string | undefined;
	/** `ARIARequiredState.required`: the role's requirement, with its `requiredCondition` resolved against the element */
	required: boolean;
	/**
	 * Present, only together with `required: true`, when `ARIARequiredState.satisfiedByElement` is: the element itself
	 * satisfies the requirement
	 */
	satisfiedByElement?: true;
	deprecated: boolean;
	from: ARIAPropReferenceType;
};

/**
 * Indicates the source from which an ARIA property value was derived:
 * - `'default'`: The property's default value from the ARIA spec
 * - `'html-attr'`: A value mapped from an equivalent HTML attribute, or given by a native state of the element
 *   (`defaultindeterminate`, the absence of `checked`)
 * - `'aria-attr'`: A value explicitly set via an `aria-*` attribute
 */
type ARIAPropReferenceType = 'default' | 'html-attr' | 'aria-attr';

/**
 * Computes the resolved ARIA properties for an element based on its computed role.
 * Resolves property values by checking the native state that HTML-AAM exposes over an attribute first
 * (`getNativeStateValue`), then the equivalent HTML attributes that HTML-AAM exposes over the `aria-*` attribute
 * (`HTML_OVER_ARIA`), then explicit `aria-*` attributes, then the other equivalent HTML attributes,
 * and finally falling back to spec-defined defaults.
 * `required` and `satisfiedByElement` come from `getARIARequiredStates`, the resolution
 * that the rules share.
 *
 * @param specs - The full markup language specification
 * @param el - The DOM element to compute ARIA properties for
 * @param version - The ARIA specification version to use
 * @returns A record of ARIA property names to their computed property details, or an empty record if the element has no computed role
 */
export function getComputedAriaProps(
	specs: MLMLSpec,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	version: ARIAVersion,
): ARIAProps {
	const ariaSpecs = _ariaSpecs(specs, version);

	const { role } = getComputedRole(specs, el, version);

	if (!role) {
		return {};
	}

	const props: ARIAProps = {};
	const requiredStates = getARIARequiredStates(specs, el, role, version);

	for (const ownedProp of role.ownedProperties) {
		const spec = ariaSpecs.props.find(propSpec => propSpec.name === ownedProp.name);
		if (!spec) {
			continue;
		}

		const required = requiredStates.get(ownedProp.name)?.required ?? false;
		const requiredState = requiredStates.get(ownedProp.name)?.satisfiedByElement
			? { required, satisfiedByElement: true as const }
			: { required };

		const nativeValue = getNativeStateValue(el, spec, role.name);
		if (nativeValue != null) {
			props[ownedProp.name] = {
				name: ownedProp.name,
				value: nativeValue,
				deprecated: !!spec.deprecated,
				...requiredState,
				from: 'html-attr',
			};
			continue;
		}

		const overAria = HTML_OVER_ARIA.has(spec.name) ? equivalentOverAria(specs, el, spec) : null;
		if (overAria) {
			props[ownedProp.name] = {
				name: ownedProp.name,
				value: overAria.value,
				deprecated: !!spec.deprecated,
				...requiredState,
				from: 'html-attr',
			};
			continue;
		}

		if (el.hasAttribute(spec.name)) {
			if (isAttrUnknown(el, spec.name)) {
				props[ownedProp.name] = {
					name: ownedProp.name,
					value: undefined,
					deprecated: !!spec.deprecated,
					...requiredState,
					from: 'aria-attr',
				};
				continue;
			}
			const attrValue = el.getAttribute(spec.name);
			// An empty value is the absent attribute (see `isValidAriaValue`)
			if (attrValue != null && attrValue !== '' && isValidAriaValue(spec, attrValue, role.name)) {
				props[ownedProp.name] = {
					name: ownedProp.name,
					value: attrValue,
					deprecated: !!spec.deprecated,
					...requiredState,
					from: 'aria-attr',
				};
				continue;
			}
		}

		// An entry with a `condition` (the editable state of `contenteditable`) is not read from the attribute, and the
		// editable state needs the ancestors of the element, which a DOM `Element` here does not give. The value that
		// it would give, `aria-readonly="false"`, is the default of the property.
		const equivalentHtmlAttr = spec.equivalentHtmlAttrs?.find(attr => !attr.condition);
		if (equivalentHtmlAttr && el.hasAttribute(equivalentHtmlAttr.htmlAttrName)) {
			const given = valueOfAttr(el, equivalentHtmlAttr);
			if (given) {
				props[ownedProp.name] = {
					name: ownedProp.name,
					value: given.value,
					deprecated: !!spec.deprecated,
					...requiredState,
					from: 'html-attr',
				};
				continue;
			}
		}

		// The implicit value of the role takes the place of the default of the property (the rank of a heading element
		// for its role `heading`)
		const defaultValue = getImplicitValueOfRole(el, role.name, spec.name, version) ?? spec.defaultValue;

		props[ownedProp.name] = {
			name: ownedProp.name,
			value: defaultValue,
			deprecated: !!spec.deprecated,
			...requiredState,
			from: 'default',
		};
	}

	return props;
}

/**
 * The states whose HTML attribute HTML-AAM exposes over the `aria-*` attribute when the element has both:
 *
 * > If an input element in the checkbox or radio state includes both the checked attribute and the aria-checked
 * > attribute with a valid value, User Agents MUST expose only the checked attribute value.
 *
 * > If the element has both the disabled attribute and the aria-disabled attribute with a valid value, User Agents MUST
 * > expose only the disabled attribute value.
 *
 * > If the element includes both the readonly attribute and the aria-readonly attribute with a valid value, User Agents
 * > MUST expose only the readonly attribute value.
 *
 * > If the element includes both the required attribute and the aria-required attribute with a valid value, User
 * > Agents MUST expose only the required attribute value.
 *
 * > When the placeholder and aria-placeholder attributes are both present, and the placeholder attribute's value is
 * > non-empty, user agents MUST expose the value of the placeholder attribute, and ignore aria-placeholder.
 *
 * The passages qualify the `aria-*` attribute "with a valid value" (`aria-checked`, `aria-disabled`, `aria-readonly`,
 * `aria-required`); an invalid value is not exposed either, so the HTML attribute is the state whether the `aria-*`
 * value is valid or not.
 *
 * The other equivalents (`colspan`, `hidden`, `max`, `min`, `rowspan`) have no such passage, and the `aria-*`
 * attribute is read first for them.
 *
 * @see https://w3c.github.io/html-aam/#att-checked
 * @see https://w3c.github.io/html-aam/#att-disabled
 * @see https://w3c.github.io/html-aam/#att-readonly
 * @see https://w3c.github.io/html-aam/#att-required
 * @see https://w3c.github.io/html-aam/#att-placeholder
 */
const HTML_OVER_ARIA: ReadonlySet<string> = new Set([
	'aria-checked',
	'aria-disabled',
	'aria-readonly',
	'aria-required',
	'aria-placeholder',
]);

/**
 * The value that the HTML attribute equivalent to the state gives when HTML-AAM exposes it over the `aria-*`
 * attribute: only where the element has the attribute as one of its own (its condition holding: `checked` of a
 * checkbox or radio, `disabled` of a form control), and a `placeholder` that is not empty.
 *
 * @param specs - The full markup language specification
 * @param el - The element
 * @param spec - The state
 * @returns The value ({@link valueOfAttr}), or `null` if the attribute does not give it over the `aria-*` attribute
 */
function equivalentOverAria(
	specs: MLMLSpec,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	spec: ARIAProperty,
): { readonly value: string | undefined } | null {
	const equivalent = spec.equivalentHtmlAttrs?.find(attr => !attr.condition);
	if (!equivalent || !el.hasAttribute(equivalent.htmlAttrName)) {
		return null;
	}
	const attrSpec = getAttrSpecs(el.localName, el.namespaceURI as NamespaceURI | null, specs)?.find(
		attr => attr.name === equivalent.htmlAttrName,
	);
	if (!attrSpec) {
		return null;
	}
	const conditions = attrSpec.condition == null ? [] : [attrSpec.condition].flat();
	if (conditions.length > 0 && !conditions.some(condition => matchesSpecSelector(el, condition))) {
		return null;
	}
	const given = valueOfAttr(el, equivalent);
	return given?.value === '' ? null : given;
}

/**
 * The value that an HTML attribute that the element has gives its equivalent state or property: the fixed keyword of
 * the equivalence, or the value of the attribute. Where the markup does not tell it (code gives the value, or may
 * override it), the state has no value: not the code of the expression, and not the value that the element would have
 * without the attribute. A keyword is given by the presence of the attribute, which a template language keeps whatever
 * its code gives.
 *
 * @param el - The element
 * @param equivalent - The equivalent HTML attribute of the state or property
 * @returns The value (`undefined` when it is not told), or `null` if the attribute gives none
 */
function valueOfAttr(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	equivalent: EquivalentHtmlAttr,
): { readonly value: string | undefined } | null {
	const name = equivalent.htmlAttrName;
	const isUnknown =
		equivalent.value == null ? isAttrUnknown(el, name) : mayAttrBeLeftOut(el, name) || mayAttrBeSetByCode(el, name);
	if (isUnknown) {
		return { value: undefined };
	}
	const value = equivalent.value ?? el.getAttribute(name);
	return value == null ? null : { value };
}
