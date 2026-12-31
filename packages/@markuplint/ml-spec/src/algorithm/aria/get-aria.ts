import type { ARIA, PermittedRoles } from '../../types/aria.js';
import type { ARIAVersion, Matches, MLMLSpec } from '../../types/index.js';
import type { ReadonlyDeep } from 'type-fest';

import { isFatalError } from '@markuplint/shared';

import { answerForAnyName, getAnswers, memoizeAnswer } from '../../utils/answer-memo.js';
import { getSpecByTagName } from '../../utils/get-spec-by-tag-name.js';
import { getTreeParentElement, rendersUnknownElement } from '../dom/tree-boundary.js';
import { getMatchState } from '../../utils/match-state.js';
import { selectorAttrNames } from '../../utils/selector-attr-names.js';
import { resolveVersion } from '../../utils/resolve-version.js';

/**
 * The resolved ARIA of an element depends on the element specs it is read from, which differ between the base
 * spec and a spec merged with an `ExtendedSpec` that overrides an element, so each `specs` array is cached on its
 * own. How long an array lives, and so how warm the cache stays, is described at `schemaToSpec`.
 */
const caches = new WeakMap<object, Map<string, Omit<ReadonlyDeep<ARIA>, ARIAVersion> | null>>();

/**
 * Retrieves the resolved ARIA specification for an element, taking into account
 * ARIA version differences and conditional overrides based on the element's
 * current attribute state (e.g., `input[type=checkbox]` vs `input[type=text]`).
 *
 * @param specs - The full markup language specification
 * @param localName - The local tag name of the element
 * @param namespace - The namespace URI of the element, or null
 * @param version - The ARIA specification version to use
 * @param matches - A function that tests whether the element matches a CSS selector
 * @returns The resolved ARIA specification for the element, or null if no spec exists
 */
export function getARIA(
	specs: MLMLSpec,
	localName: string,
	namespace: string | null,
	version: ARIAVersion,
	matches: Matches,
): Omit<ReadonlyDeep<ARIA>, ARIAVersion | 'conditions'> | null {
	const aria = getVersionResolvedARIA(specs, localName, namespace, version);
	if (!aria) {
		return null;
	}
	const conditions = aria.conditions;
	if (!conditions) {
		return {
			...aria,
			permittedRoles: optimizePermittedRoles(aria.permittedRoles, version),
		};
	}
	const conditionKeys = Object.keys(conditions);
	let { implicitRole, permittedRoles, implicitProperties, properties, namingProhibited } = aria;
	for (const cond of conditionKeys) {
		let matched: boolean;
		try {
			matched = matches(cond);
		} catch (error: unknown) {
			// Native Element.prototype.matches() cannot evaluate :aria()
			// pseudo-class. When called from getImplicitRoleName() or
			// getPermittedRoles() via accname-computation, native matches
			// is used, which throws a DOMException (name: "SyntaxError").
			// Note: JSDOM's DOMException is context-local, so instanceof
			// checks against the global DOMException/SyntaxError fail.
			if (error instanceof Error && error.name === 'SyntaxError') {
				continue;
			}
			throw error;
		}
		if (!matched) {
			continue;
		}
		const condARIA = conditions[cond];
		if (!condARIA) {
			continue;
		}
		implicitRole = condARIA.implicitRole ?? implicitRole;
		permittedRoles = condARIA.permittedRoles ?? permittedRoles;
		implicitProperties = condARIA.implicitProperties ?? implicitProperties;
		properties = condARIA.properties ?? properties;
		namingProhibited = condARIA.namingProhibited ?? namingProhibited;
	}
	return {
		implicitRole,
		permittedRoles: optimizePermittedRoles(permittedRoles, version),
		implicitProperties,
		properties,
		namingProhibited,
	};
}

/**
 * Whether the selector of a condition names an attribute that the element has as a prop that the component may take
 * for itself (`MLAttr#mayBeConsumed` of `@markuplint/ml-core`; a DOM has none).
 *
 * @param el - The element
 * @param selector - The selector of a condition of the ARIA spec
 * @returns `true` if it names such an attribute
 */
function namesConsumedAttr(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	selector: string,
): boolean {
	return selectorAttrNames(selector).some(
		name => (el.getAttributeNode(name) as (Attr & { readonly mayBeConsumed?: boolean }) | null)?.mayBeConsumed,
	);
}

/**
 * Whether an element is in a component whose output is not known, at any depth.
 */
function isInUnknownElement(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
): boolean {
	for (let parent = getTreeParentElement(el); parent; parent = getTreeParentElement(parent)) {
		if (rendersUnknownElement(parent)) {
			return true;
		}
	}
	return false;
}

const unknownConditionCache = new WeakMap<Element, Map<string, readonly string[]>>();

const ARIA_VERSIONS = ['1.1', '1.2', '1.3'] as const;

/**
 * The conditions of the ARIA spec of the element (`input[type='checkbox' i]` for the role of an `input`) that the
 * markup does not decide: each names a value that is known only when it is rendered (`type={t}`), an attribute that a
 * spread attribute may set, or a prop that the component that a bare `as` attribute makes stand for the element may
 * take for itself (`MLAttr#mayBeConsumed` of `@markuplint/ml-core`). The selector engine reads such a prop as it is
 * written, as a selector of a configuration (`Button[variant="primary"]`) is decided by the prop; the element that is
 * rendered may not have it, so the role that a condition on it gives is not known. {@link getARIA} reads such a
 * condition as not met, so the role it gives is the base one; the element may have what another condition gives, and
 * its role is not known. The conditions of every version of ARIA are asked: which version a rule judges by does not
 * change which attribute decides the role. Only a condition that gives a role (`implicitRole` or `permittedRoles`) is
 * asked: one that gives properties alone (`button[commandfor]` with a popover command) leaves the role as it is. One
 * that gives `permittedRoles` alone (`details > summary:not(summary ~ summary)`) is asked only of an element that has
 * a `role` attribute: the permitted roles are read only for a role that is written.
 *
 * What an element is in is not told either when it is in a component that nothing resolves. An element that has no role
 * but in some element (`td`, `option`) has one that is not known there. One that has a role of its own keeps it, though a
 * condition may take it away (`select > button:first-child`): every element in such a component would have none
 * otherwise, for a parent that few of them have.
 *
 * The answer is kept per element once it is settled (`getAnswers`): it holds as long as the element and its attributes are
 * the ones it was asked of (a verification parses its document anew, so a fix pass asks new elements).
 *
 * @param specs - The full markup language specification
 * @param el - The DOM element
 * @returns The selectors of the conditions that the markup does not decide
 */
export function getUnknownARIAConditions(
	specs: MLMLSpec,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
): readonly string[] {
	return memoizeAnswer(getAnswers(unknownConditionCache, el, el), el, 'unknown-aria-conditions', () =>
		findUnknownARIAConditions(specs, el),
	);
}

function findUnknownARIAConditions(
	specs: MLMLSpec,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
): readonly string[] {
	const aria = getSpecByTagName(specs.specs, el.localName, el.namespaceURI)?.aria;
	const unknown: string[] = [];
	if (aria) {
		const selectors = new Set<string>();
		const selectorsThatGiveRole = new Set<string>();
		for (const { implicitRole, conditions } of [aria, ...ARIA_VERSIONS.map(version => aria[version] ?? {})]) {
			for (const [selector, condition] of Object.entries(conditions || {})) {
				// The fields of a condition that `getARIA` reads into the role; the others give properties. The permitted
				// roles are read only for a role that is written
				if (
					condition.implicitRole !== undefined ||
					(condition.permittedRoles !== undefined && el.hasAttribute('role'))
				) {
					selectors.add(selector);
				}
				if (!(implicitRole ?? aria.implicitRole) && condition.implicitRole) {
					selectorsThatGiveRole.add(selector);
				}
			}
		}
		for (const selector of selectors) {
			if (selector.includes('>') && !selectorsThatGiveRole.has(selector) && isInUnknownElement(el)) {
				continue;
			}
			try {
				// Whether a condition is undecided seldom depends on a name, and a name may be what asks
				if (
					answerForAnyName(() => getMatchState(el, selector) === 'unknown') ||
					namesConsumedAttr(el, selector)
				) {
					unknown.push(selector);
				}
			} catch (error: unknown) {
				// The same as `getARIA`: a DOM `Element` cannot evaluate the `:aria()` pseudo-class
				if (!isFatalError(error) && error instanceof Error && error.name === 'SyntaxError') {
					continue;
				}
				throw error;
			}
		}
	}
	return unknown;
}

/**
 * Whether the role of the element depends on a condition that the markup does not decide
 * ({@link getUnknownARIAConditions}): a rule that judges the role as {@link getARIA} gives it must not report on it.
 *
 * @param specs - The full markup language specification
 * @param el - The DOM element
 * @returns `true` if there is such a condition
 */
export function hasUnknownARIACondition(
	specs: MLMLSpec,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
): boolean {
	return getUnknownARIAConditions(specs, el).length > 0;
}

/**
 * Returns raw ARIA spec without permittedRoles optimization.
 * Callers must apply optimizePermittedRoles() to the result.
 */
function getVersionResolvedARIA(specs: MLMLSpec, localName: string, namespace: string | null, version: ARIAVersion) {
	let cache = caches.get(specs.specs);
	if (!cache) {
		cache = new Map();
		caches.set(specs.specs, cache);
	}
	const key = localName + namespace + version;
	let aria = cache.get(key);
	if (aria !== undefined) {
		return aria;
	}
	const spec = getSpecByTagName(specs.specs, localName, namespace)?.aria;
	if (!spec) {
		cache.set(key, null);
		return null;
	}
	aria = resolveVersion(spec, version);
	cache.set(key, aria);
	return aria;
}

function optimizePermittedRoles(permittedRoles: ReadonlyDeep<PermittedRoles>, version: ARIAVersion) {
	if (!Array.isArray(permittedRoles)) {
		return permittedRoles;
	}
	const unique = new Set(permittedRoles);

	// https://w3c.github.io/aria/#none
	if (unique.has('presentation')) {
		unique.add('none');
	}
	if (unique.has('none')) {
		unique.add('presentation');
	}

	// https://w3c.github.io/aria/#image
	// In ARIA 1.3, `image` is the primary role name and `img` is a synonym.
	if (version === '1.3') {
		if (unique.has('image')) {
			unique.add('img');
		}
		if (unique.has('img')) {
			unique.add('image');
		}
	}

	return [...unique].toSorted();
}
