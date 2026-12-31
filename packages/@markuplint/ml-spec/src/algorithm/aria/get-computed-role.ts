import type { ARIAVersion, ComputedRole, MLMLSpec } from '../../types/index.js';

import { ariaSpecs } from './aria-specs.js';
import { isPresentational } from './is-presentational.js';

import { SVG_NAMESPACE } from '../../const/index.js';
import { hasSvgAccessibleNameSource } from './accname/svg-helpers.js';
import { answerForAnyName, getAnswers, memoizeAnswer } from '../../utils/answer-memo.js';
import { getAttrSpecs } from '../../utils/get-attr-specs.js';
import { getComposedParentElement } from '../dom/tree-boundary.js';
import { getOwningParentElement } from './aria-owns.js';
import { getExplicitRole } from './get-explicit-role.js';
import { getImplicitRole } from './get-implicit-role.js';
import { getNonPresentationalAncestor } from './get-non-presentational-ancestor.js';
import { isRequiredOwnedElement, parseRequiredOwnedElement } from './has-required-owned-elements.js';
import { matchesContextRole, mayMatchContextRole } from './matches-context-role.js';
import { mayBeFocusable } from '../html/may-be-focusable.js';

/**
 * Module-level cache for computed role results.
 *
 * Uses WeakMap so entries are automatically garbage-collected
 * when the Element is released.
 *
 * Invariants:
 * - `specs` is always the same `MLMLSpec` instance within a document traversal,
 *   so it is not included in the cache key.
 * - Recursive calls from `computeRole` (via `getNonPresentationalAncestor`,
 *   `matchesContextRole`, `isNativeContextIntact`) always traverse upward
 *   in the accessibility tree: the DOM parent, or the owner that `aria-owns`
 *   resolves (`getOwningParentElement`). Circular references cannot occur
 *   because the ownership of `aria-owns.ts` has no cycle (it removes the
 *   references of a cycle until none is left); a change there that keeps a
 *   cycle makes these walks loop forever. There are two ways back, each of which
 *   the computation that it goes through ends (`memoizeAnswer`): the name of the
 *   element, which a condition such as `:aria(has name)` reads and which reads
 *   roles in turn, and the ownership, which reads the roles of the ancestors of an
 *   owner. A role that was computed from an unfinished name is kept here only once
 *   what it was computed from has come out. One that was computed from an unfinished
 *   ownership, or on an assumption about a name (`answerForAnyName`), never is.
 * - Cache entries become stale if an element's attributes are mutated after
 *   computation. This is acceptable because markuplint operates on a static
 *   document snapshot, whose elements say when they are settled (`getAnswers`):
 *   nothing is kept before. External consumers that use the algorithm on a live
 *   DOM with dynamic attribute mutations should be aware of this limitation.
 */
const computedRoleCache = new WeakMap<Element, Map<string, ComputedRole>>();

/**
 * Computes the final ARIA role for an element according to the WAI-ARIA specification,
 * applying the Presentational Roles Conflict Resolution algorithm. This considers
 * the explicit role, implicit role, required context roles, focusability,
 * global ARIA properties, and SVG accessibility tree inclusion rules.
 *
 * @param specs - The full markup language specification
 * @param el - The DOM element to compute the role for
 * @param version - The ARIA specification version to use
 * @param assumeSingleNode - When true, skips parent context validation and assumes the element is a standalone fragment
 * @returns The computed role result including the resolved role spec (or null) and any error type
 */
export function getComputedRole(
	specs: MLMLSpec,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	version: ARIAVersion,
	assumeSingleNode = false,
): ComputedRole {
	return memoizeAnswer(getAnswers(computedRoleCache, el, el), el, `role:${version}:${assumeSingleNode}`, () =>
		computeRole(specs, el, version, assumeSingleNode),
	);
}

const roleQuestionCache = new WeakMap<Element, Map<string, boolean>>();

/**
 * Answers a question about the computed role that the computation of a name asks, without the name of an element when the
 * answer is the same with and without it (`answerForAnyName`). That answer is kept, unlike the role that it was tried
 * with: elements that are named by the same content would each compute the roles in it again.
 *
 * It is exported for `@markuplint/ml-core` and is not meant for the author of a rule.
 *
 * @param specs - The full markup language specification
 * @param el - The DOM element to compute the role for
 * @param version - The ARIA specification version to use
 * @param question - The question, unique among all the questions that are asked here
 * @param read - Reads the answer from the role
 * @returns What `read` returns
 */
export function askOfRole(
	specs: MLMLSpec,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	version: ARIAVersion,
	question: string,
	read: (computed: ComputedRole) => boolean,
): boolean {
	return memoizeAnswer(getAnswers(roleQuestionCache, el, el), el, `${question}:${version}`, () =>
		answerForAnyName(() => read(getComputedRole(specs, el, version))),
	);
}

function computeRole(
	specs: MLMLSpec,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	version: ARIAVersion,
	assumeSingleNode: boolean,
): ComputedRole {
	let lazyImplicitRole: ComputedRole | undefined;
	const explicitRole = getExplicitRole(specs, el, version);
	const computedRole = explicitRole.role
		? explicitRole
		: {
				...(lazyImplicitRole = getImplicitRole(specs, el, version)),
				errorType: explicitRole.errorType === 'NO_EXPLICIT' ? undefined : explicitRole.errorType,
			};

	if (assumeSingleNode) {
		return {
			...computedRole,
			errorType: 'NO_OWNER',
		};
	}

	/**
	 * Presentational Roles Conflict Resolution
	 *
	 * @see https://www.w3.org/TR/wai-aria/#conflict_resolution_presentation_none
	 * @see https://w3c.github.io/aria/#conflict_resolution_presentation_none
	 */

	/**
	 * > If the action of exposing the explicit role
	 * > causes the accessibility tree to be malformed,
	 * > the expected results are undefined.
	 *
	 * Determines whether the "Required Accessibility Parent Role" is valid
	 * (called "Required Context Role" in ARIA 1.2).
	 *
	 * In ARIA 1.1/1.2, the spec had not decided whether the context
	 * is a parent or an ancestor. This implementation interprets that
	 * as A PARENT, but `presentation`/`none` elements are treated as
	 * transparent by `getNonPresentationalAncestor`.
	 *
	 * ARIA 1.3 formally resolves this with the definitions of
	 * "accessibility child" and "accessibility parent", and
	 * `matchesContextRole` additionally skips `generic` elements.
	 *
	 * @see https://w3c.github.io/aria/#conflict_resolution_presentation_none
	 * @see https://w3c.github.io/aria/#scope
	 * @see https://github.com/w3c/aria/issues/1033
	 * @see https://github.com/w3c/aria/pull/1454
	 */
	if (inheritsNone(computedRole, el, specs, version)) {
		return {
			el,
			role: null,
			errorType: 'NO_OWNER',
		};
	}

	if (
		computedRole.role &&
		computedRole.role.requiredAccessibilityParentRole.length > 0 &&
		// For implicit roles in native HTML contexts, skip the context role check
		// when the direct parent retains its native semantics (no explicit role override
		// and its own computed role is non-null). This handles spec data mismatches
		// such as <option> inside <select>, where the ARIA spec requires "listbox"
		// context but the HTML-ARIA mapping gives <select> the "combobox" role.
		// When the parent HAS an explicit role or its computed role is null (cascaded
		// from an ancestor override like <table role="none">), the check proceeds
		// normally so that role nullification cascades correctly.
		!isNativeContextIntact(computedRole, el, specs, version)
	) {
		/**
		 * An element fragment that serves as the root without a parent element
		 * (or the top of the content of an ordinary `template` element, whose
		 * placement is not known) cannot satisfy the "Required Accessibility
		 * Parent Role" condition, unless an `aria-owns` gives it a parent.
		 * Therefore, under normal circumstances, the `role` will disappear.
		 * However, in this specific case, it will fall back to both explicit
		 * and implicit roles. Note that the explicit role takes precedence.
		 *
		 * So it does where the role of an ancestor is not known until it is
		 * rendered, and the condition may be satisfied with it.
		 */
		const conditions = computedRole.role.requiredAccessibilityParentRole;
		const isMatched = matchesContextRole(conditions, el, specs, version);
		if (
			getOwningParentElement(el, specs, version) === null ||
			(!isMatched && mayMatchContextRole(conditions, el, specs, version))
		) {
			return {
				...computedRole,
				errorType: 'NO_OWNER',
			};
		}

		const nonPresentationalAncestor = getNonPresentationalAncestor(el, specs, version);
		if (!nonPresentationalAncestor.role) {
			return {
				el,
				role: null,
				errorType: 'NO_OWNER',
			};
		}
		if (!isMatched) {
			return {
				el,
				role: null,
				errorType: 'INVALID_REQUIRED_CONTEXT_ROLE',
			};
		}
	}

	/**
	 * SVG: Including Elements in the Accessibility Tree
	 *
	 * > Many SVG elements—although rendered to the screen—do not have an intrinsic semantic meaning. Instead,
	 * > they represent components of the visual presentation of the document.
	 * > To simplify the accessible representation of the document,
	 * > these purely presentational elements should normally be omitted
	 * > from the accessibility tree, unless the author explicitly provides semantic content.
	 * >
	 * > However, any rendered SVG element may have semantic meaning.
	 * > Authors indicate the significance of the element
	 * > by including alternative text content or WAI-ARIA attributes.
	 * > This section defines the rules for including normally-omitted elements
	 * > in the accessibility tree.
	 * >
	 * > The following graphical and container elements
	 * > in the SVG namespace SHOULD NOT be included in the accessibility tree,
	 * > except as described in this section:
	 * >
	 * > - shape elements (circle, ellipse, line, path, polygon, polyline, rect)
	 * > - the use element
	 * > - the grouping (g) element
	 * > - the image element
	 * > - text formatting elements (textPath, tspan)
	 * > - the foreignObject element
	 *
	 * @see https://www.w3.org/TR/svg-aam/#include_elements
	 */
	if (
		// It doesn't been specified a valid explicit role.
		explicitRole.role === null &&
		// It is an SVG element.
		el.namespaceURI === SVG_NAMESPACE &&
		!hasSvgAccessibleNameSource(el)
	) {
		return {
			el,
			role: null,
		};
	}

	if (computedRole.role && !isPresentational(computedRole.role.name)) {
		return computedRole;
	}

	const implicitRole = lazyImplicitRole ?? getImplicitRole(specs, el, version);

	/**
	 * > If an element is focusable,
	 * > user agents MUST ignore the none/presentation role
	 * > and expose the element with its implicit role,
	 * > in order to ensure that the element is operable.
	 *
	 * @see https://w3c.github.io/aria/#conflict_resolution_presentation_none
	 *
	 * With the issue: What does focusable or otherwise interactive mean](https://github.com/w3c/aria/issues/1192)
	 *
	 * - Focus: https://html.spec.whatwg.org/multipage/interaction.html#focus
	 * - Interactive content: https://html.spec.whatwg.org/multipage/dom.html#interactive-content
	 */
	if (
		/**
		 * If interactive element
		 *
		 * 1. It may be focusable
		 *
		 * ARIA in HTML does not permit the presentational roles on most
		 * interactive elements, but `getExplicitRole` keeps such a role with
		 * `NO_PERMITTED`, as user agents expose it, so this resolves it.
		 */
		mayBeFocusable(el, specs) &&
		/**
		 * 2. No disabled
		 */
		!someAncestors(el, p => isEnabledAttr(p, specs, 'disabled')) &&
		/**
		 * 3. No inert
		 */
		!someAncestors(el, p => isEnabledAttr(p, specs, 'inert')) &&
		/**
		 * 4. No hidden
		 */
		!someAncestors(el, p => isEnabledAttr(p, specs, 'hidden'))
	) {
		return {
			...implicitRole,
			errorType: 'INTERACTIVE_ELEMENT_MUST_NOT_BE_PRESENTATIONAL',
		};
	}

	/**
	 * > If a required owned element has an explicit non-presentational role,
	 * > user agents MUST ignore an inherited presentational role
	 * > and expose the element with its explicit role.
	 *
	 * In other words,
	 * if the element has `role=presentation` and
	 * the role of the parent element has a required owned element,
	 * `role=presentation` is to be ignored absolutely.
	 */
	if (explicitRole.role && isAllowedInSomeRole(implicitRole, specs, version)) {
		const nonPresentationalAncestor = getNonPresentationalAncestor(el, specs, version);
		if (
			nonPresentationalAncestor.role &&
			nonPresentationalAncestor.role?.allowedAccessibilityChildRoles.length > 0 &&
			nonPresentationalAncestor.role.allowedAccessibilityChildRoles.some(expected => {
				// const ancestor = nonPresentationalAncestor.el;
				// const ancestorImplicitRole = getImplicitRole(specs, ancestor, version);
				// console.log({ nonPresentationalAncestor, ancestorImplicitRole });
				return isRequiredOwnedElement(implicitRole.el, implicitRole.role, expected, specs, version);
			})
		) {
			return {
				...implicitRole,
				errorType: 'REQUIRED_OWNED_ELEMENT_MUST_NOT_BE_PRESENTATIONAL',
			};
		}
	}

	/**
	 * > If an element has global WAI-ARIA states or properties,
	 * > user agents MUST ignore the presentation role
	 * > and instead expose the element's implicit role.
	 * > However, if an element has only non-global,
	 * > role-specific WAI-ARIA states or properties,
	 * > the element MUST NOT be exposed
	 * > unless the presentational role is inherited
	 * > and an explicit non-presentational role is applied.
	 */
	const { props } = ariaSpecs(specs, version);
	// Asks the element, not its attribute list: whether `ARIA-LABEL` is `aria-label` is up to the element
	// (a document of the HTML syntax folds the name, one that sets it under the name written does not).
	if (props.some(p => p.isGlobal && el.hasAttribute(p.name))) {
		return {
			...implicitRole,
			errorType: 'GLOBAL_PROP_MUST_NOT_BE_PRESENTATIONAL',
		};
	}

	return computedRole;
}

const allowedChildRoles = new WeakMap<object, ReadonlySet<string>>();

/**
 * Whether some role has the role among its Allowed Accessibility Child Roles. The ancestors of an element whose role is in
 * no such list are not asked for: each would ask for its own ancestors, and for their names.
 *
 * @see https://w3c.github.io/aria/#mustContain
 */
function isAllowedInSomeRole(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	{ role }: ComputedRole,
	specs: MLMLSpec,
	version: ARIAVersion,
): boolean {
	const definition = ariaSpecs(specs, version);
	let names = allowedChildRoles.get(definition);
	if (!names) {
		names = new Set(
			[...definition.roles, ...definition.graphicsRoles, ...definition.dpubRoles]
				.flatMap(owner => owner.requiredOwnedElements ?? owner.allowedAccessibilityChildRoles ?? [])
				.map(query => parseRequiredOwnedElement(query)[0]),
		);
		allowedChildRoles.set(definition, names);
	}
	return !!role && names.has(role.name);
}

/**
 * The attribute is available in its owner element,
 * it has the attribute.
 */
function isEnabledAttr(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	specs: MLMLSpec,
	attrName: string,
) {
	const attrs = getAttrSpecs(el, specs);
	const attr = attrs?.find(attr => attr.name === attrName);
	return !!attr && el.hasAttribute(attrName);
}

/**
 * Determines whether some ancestors match the condition that the specified callback function.
 * The ancestors are those of the accessibility tree: see {@link getComposedParentElement}.
 */
function someAncestors(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	predicate: (
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		ancestor: Element,
	) => boolean,
) {
	const list: Element[] = [];
	let current: Element | null = el;
	while (current) {
		list.push(current);
		current = getComposedParentElement(current);
	}
	return list.some(predicate);
}

/**
 * Whether an element has lost the role of its name because the element that it has to be in has the role `none`: the `tr`
 * of a `<table role="none">`, and the `td` in it, whatever is around the table.
 *
 * > Also, when an explicit or inherited role of none/presentation is applied to a host language element which has
 * > specifically allowed children as defined by the host language specification, in addition to the element with the
 * > explicit role of none/presentation, the user agent MUST apply an inherited role of none to any specifically allowed
 * > children that do not have an explicit role defined.
 *
 * @see https://w3c.github.io/aria/#none
 */
function inheritsNone(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	computedRole: ComputedRole,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	specs: MLMLSpec,
	version: ARIAVersion,
): boolean {
	const required = computedRole.role?.isImplicit ? computedRole.role.requiredAccessibilityParentRole : [];
	const parent = required.length > 0 ? getOwningParentElement(el, specs, version) : null;
	if (!parent) {
		return false;
	}
	const roleOfName = getImplicitRole(specs, parent, version);
	if (!roleOfName.role || !required.some(roles => roles.split(/\s+>\s+/).at(-1) === roleOfName.role?.name)) {
		return false;
	}
	return getExplicitRole(specs, parent, version).role
		? isPresentational(getComputedRole(specs, parent, version).role?.name)
		: inheritsNone(roleOfName, parent, specs, version);
}

/**
 * Checks whether an element with an implicit role is in its native HTML
 * context — i.e., the direct parent has no explicit role override and
 * its own computed role is non-null.
 *
 * When this returns `true`, the context role check can be safely skipped
 * because the native HTML parent-child relationship is intact, even if
 * the ARIA spec data has a mismatch (e.g., `<option>` requires "listbox"
 * but `<select>` maps to "combobox").
 *
 * When the parent has an explicit role (e.g., `<table role="none">`) or
 * its computed role is `null` (cascaded from an ancestor override), the
 * context is NOT considered intact and the check should proceed.
 */
function isNativeContextIntact(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	computedRole: ComputedRole,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	specs: MLMLSpec,
	version: ARIAVersion,
): boolean {
	if (!computedRole.role?.isImplicit) {
		return false;
	}
	const parent = getOwningParentElement(el, specs, version);
	if (!parent) {
		return false;
	}
	const parentExplicit = getExplicitRole(specs, parent, version);
	if (parentExplicit.role) {
		return false;
	}
	const parentComputed = getComputedRole(specs, parent, version);
	return parentComputed.role !== null;
}
