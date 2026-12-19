import type { SpecElement } from '../../types/spec-element.js';
import type { ARIARoleOwnedProperties, ARIAVersion, MLMLSpec } from '../../types/index.js';

import { mayBeFocusable } from '../html/may-be-focusable.js';

import { getMatchState } from '../../utils/match-state.js';

import { ariaSpecs } from './aria-specs.js';
import { getARIA } from './get-aria.js';
import { getNativeStateValue } from './native-state.js';

/**
 * How a state or property that the role of an element owns is required of the element.
 */
export type ARIARequiredState = {
	/**
	 * Whether the role requires it of this element: `required` of the role, with its `requiredCondition` resolved
	 * against the element (`separator`'s `aria-valuenow` only when the element may be focusable).
	 */
	readonly required: boolean;
	/**
	 * Whether the element itself satisfies the requirement, so that the author need not write it. Always `false`
	 * when `required` is `false`. The element satisfies it in two ways:
	 *
	 * - The role is the implicit role of the element (the quote below).
	 * - A native attribute of the element gives it in its place: `properties.without[].alt` with `method: 'set-attr'`
	 *   of the element's ARIA spec, which records what ARIA in HTML says of the element (the `checked` attribute of
	 *   `input[type=checkbox]` in place of `aria-checked` under the role `switch`; the sources of `@markuplint/html-spec`
	 *   cite the passage at each entry). A condition of the ARIA spec that the markup does not decide (`command={cmd}`
	 *   beside `commandfor`, a spread attribute) may hold, so the alternative it gives counts as well: the element is
	 *   not told to write what it may already give.
	 * - A native state of the element gives it (`getNativeStateValue`: `defaultindeterminate` gives `aria-checked`).
	 *
	 * > Features with implicit WAI-ARIA semantics satisfy WAI-ARIA structural requirements such as Required Accessibility Parent Roles, Allowed Accessibility Child Roles, required states and properties, etc. and do not require explicit WAI-ARIA semantics to be provided.
	 *
	 * @see https://w3c.github.io/aria/#implicit_semantics
	 */
	readonly satisfiedByElement: boolean;
};

/**
 * Resolves how each state and property that the role of an element owns is required of the element. This is the
 * one resolution that the accessibility properties (`getComputedAriaProps`) and the rules of `@markuplint/rules`
 * (`require-aria-prop`, `no-invalid-aria-prop-value`) share: a property is reported missing when it is `required`
 * and not `satisfiedByElement`.
 *
 * Whether the element may be focusable and the ARIA spec of the element are looked up once per element, and only
 * when a property needs them.
 *
 * @param specs - The full markup language specification
 * @param el - The element
 * @param role - The computed role of the element (`isImplicit` when it is the element's implicit role); its name
 * decides whether a native state is a value that the role takes (`mixed` is not for `switch`)
 * @param version - The ARIA specification version to use
 * @returns The required state of each owned property, by its name
 */
export function getARIARequiredStates(
	specs: MLMLSpec,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SpecElement,
	role: {
		readonly name: string;
		readonly ownedProperties: readonly ARIARoleOwnedProperties[];
		readonly isImplicit?: boolean;
	},
	version: ARIAVersion,
): ReadonlyMap<string, ARIARequiredState> {
	let focusable: boolean | undefined;
	// `null` is a result (an element with no ARIA spec), so `undefined` alone marks "not looked up"
	let elAriaSpec: ReturnType<typeof getARIA> | undefined;
	// The ARIA specs read with each condition that the markup does not decide taken as holding, one at a time: a
	// later condition replaces the properties an earlier one gives (`getARIA`), so taking them all at once would hide
	// the alternative of every condition but the last (`input` with `type={t}`)
	let elAriaSpecsIfUnknownHolds: ReturnType<typeof getARIA>[] | undefined;

	const states = new Map<string, ARIARequiredState>();
	for (const ownedProp of role.ownedProperties) {
		const required =
			!!ownedProp.required &&
			(ownedProp.requiredCondition !== 'focusable' || (focusable ??= mayBeFocusable(el, specs)));
		if (!required || role.isImplicit) {
			states.set(ownedProp.name, { required, satisfiedByElement: required });
			continue;
		}
		if (elAriaSpec === undefined) {
			elAriaSpec = getARIA(specs, el.localName, el.namespaceURI, version, el.matches.bind(el));
		}
		const propSpec = ariaSpecs(specs, version).props.find(spec => spec.name === ownedProp.name);
		let satisfiedByElement =
			givenByAttr(elAriaSpec, ownedProp.name, el) ||
			(propSpec !== undefined && getNativeStateValue(el, propSpec, role.name) !== null);
		if (!satisfiedByElement) {
			elAriaSpecsIfUnknownHolds ??= ariaSpecsIfUnknownHolds(specs, el, version);
			satisfiedByElement = elAriaSpecsIfUnknownHolds.some(ariaSpec => givenByAttr(ariaSpec, ownedProp.name, el));
		}
		states.set(ownedProp.name, { required, satisfiedByElement });
	}
	return states;
}

/**
 * The ARIA spec of the element read once for each condition that the markup does not decide (`getMatchState` is
 * `unknown`), with that condition taken as holding and the others as the markup decides them.
 *
 * @param specs - The full markup language specification
 * @param el - The element
 * @param version - The ARIA specification version to use
 * @returns One ARIA spec per undecided condition
 */
function ariaSpecsIfUnknownHolds(
	specs: MLMLSpec,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SpecElement,
	version: ARIAVersion,
): ReturnType<typeof getARIA>[] {
	const unknown: string[] = [];
	getARIA(specs, el.localName, el.namespaceURI, version, selector => {
		const state = getMatchState(el, selector);
		if (state === 'unknown') {
			unknown.push(selector);
		}
		return state === 'matched';
	});
	return unknown.map(condition =>
		getARIA(
			specs,
			el.localName,
			el.namespaceURI,
			version,
			selector => selector === condition || getMatchState(el, selector) === 'matched',
		),
	);
}

/**
 * Whether a native attribute of the element gives the property in its place (`properties.without[].alt` with
 * `method: 'set-attr'`).
 *
 * @param ariaSpec - The ARIA spec of the element
 * @param name - The name of the property
 * @param el - The element
 * @returns `true` if the attribute that gives it is on the element
 */
function givenByAttr(
	ariaSpec: ReturnType<typeof getARIA>,
	name: string,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SpecElement,
): boolean {
	if (!ariaSpec || ariaSpec.properties === false) {
		return false;
	}
	const alt = ariaSpec.properties?.without?.find(p => p.name === name)?.alt;
	return alt?.method === 'set-attr' && el.hasAttr(alt.target);
}
