import type { SelectorElement } from '../types.js';
import type { ARIAVersion, MLMLSpec } from '@markuplint/ml-spec';

import {
	validateAriaVersion,
	ARIA_RECOMMENDED_VERSION,
	hasNameOrAssumed,
	getAccname,
	labelledbyMayReferToUnknownId,
} from '@markuplint/ml-spec';

import { InvalidSelectorError } from '../invalid-selector-error.js';
import { ofRenderedElement } from './of-rendered-element.js';

/**
 * The version in the argument is the version of ARIA that the name is computed with: the recommended one without it.
 *
 * ## Accessible name resolution strategy
 *
 * When the element exposes a `getAccessibleName()` method (i.e. it is an
 * `MLElement` from `@markuplint/ml-core`), that method is called via
 * duck-typing so that its per-element memoization cache is shared with
 * other consumers (`require-accessible-name`, `wai-aria`, etc.).
 *
 * The `@markuplint/selector` package cannot depend on `@markuplint/ml-core`
 * (it sits lower in the dependency graph), so a structural type check
 * (`'getAccessibleName' in el`) is used instead of an `instanceof` guard.
 *
 * An element whose name is in a branch of a conditional block has no name as written, but may have
 * one, so `has name` matches it and `has no name` does not: the same duck-typed
 * `mayHaveAccessibleName()` is asked when the name as written is empty.
 *
 * An element whose `aria-labelledby` may refer to an element that the markup does not tell
 * (`aria-labelledby={id}`, `<p id={id}>`) has a name in the same way: markuplint does not decide what it
 * cannot know (`labelledbyMayReferToUnknownId` of `@markuplint/ml-spec`, which `mayHaveAccessibleName()`
 * reads too).
 *
 * For elements that do **not** have the method (e.g. plain DOM `Element`
 * instances in unit tests), the function falls back to the stateless
 * `getAccname()` from `@markuplint/ml-spec`.
 *
 * The name is asked for through `hasNameOrAssumed()` of `@markuplint/ml-spec`: a condition of the ARIA spec decides a role by
 * this pseudo-class, and the computation of a name asks for such a role without reading a name when the answer is the same
 * either way.
 */
export function ariaPseudoClass(specs: MLMLSpec) {
	return (content: string) => {
		const aria = ariaPseudoClassParser(content);
		return ofRenderedElement(el => {
			const version = aria.version ?? ARIA_RECOMMENDED_VERSION;

			const hasName = hasNameOrAssumed(el, version, () => isNamed(el, specs, version));
			switch (aria.type) {
				case 'hasName': {
					if (hasName) {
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
				}
				case 'hasNoName': {
					if (!hasName) {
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
				}
			}
		});
	};
}

/**
 * Whether the element has a name, or may have one (see {@link ariaPseudoClass}).
 */
function isNamed(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
	specs: MLMLSpec,
	version: ARIAVersion,
): boolean {
	// Prefer MLElement.getAccessibleName() (cached) over ml-spec's
	// stateless getAccname(). The duck-typing check is necessary because
	// SelectorElement is an interface that does not declare
	// getAccessibleName — the concrete MLElement adds it at runtime.
	const name =
		'getAccessibleName' in el && typeof (el as Record<string, unknown>).getAccessibleName === 'function'
			? (el as unknown as { getAccessibleName(v: ARIAVersion): string }).getAccessibleName(version)
			: getAccname(el as Element, specs, version);
	// An element whose name is in a branch of a conditional block, or in an element that its
	// `aria-labelledby` may refer to, may have a name: the markup as written does not say which
	// branch is rendered or what the id is. `MLElement#mayHaveAccessibleName` answers both; a DOM
	// element has no such method, so the reference is asked directly.
	const hasMayHaveAccessibleName =
		'mayHaveAccessibleName' in el && typeof (el as Record<string, unknown>).mayHaveAccessibleName === 'function';
	return (
		!!name ||
		(hasMayHaveAccessibleName
			? (el as unknown as { mayHaveAccessibleName(v: ARIAVersion): boolean }).mayHaveAccessibleName(version)
			: labelledbyMayReferToUnknownId(el as Element))
	);
}

/**
 * Reads the argument of `:aria()`. The registry calls it when the selector is created, so a
 * wrong argument is the fault of the selector, not of an element it meets.
 *
 * @param syntax - What is written in the parentheses
 * @returns What the argument asks for
 * @throws {InvalidSelectorError} When the query or the ARIA version is not supported
 */
export function ariaPseudoClassParser(syntax: string): {
	type: 'hasName' | 'hasNoName';
	version?: ARIAVersion;
} {
	const [_query, _version] = syntax.split('|');
	const query = _query?.replaceAll(/\s+/g, '').toLowerCase();
	const version = _version ?? ARIA_RECOMMENDED_VERSION;

	if (!validateAriaVersion(version)) {
		throw new InvalidSelectorError(`:aria(${syntax})`, `Unsupported ARIA version: ${version}`);
	}

	switch (query) {
		case 'hasname': {
			return {
				type: 'hasName',
				version,
			};
		}
		case 'hasnoname': {
			return {
				type: 'hasNoName',
				version,
			};
		}
	}

	throw new InvalidSelectorError(`:aria(${syntax})`, `Unsupported syntax: ${syntax}`);
}
