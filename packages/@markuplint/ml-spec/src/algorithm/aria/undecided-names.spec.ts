import type { ARIAVersion } from '../../types/index.js';

import specs from '@markuplint/html-spec';
import { createSelector } from '@markuplint/selector';
import { createJSDOMElement } from '@markuplint/test-tools';
import { describe, test, expect } from 'vitest';

import { EMBEDDED_CONTROL_ROLES } from '../../const/index.js';
import { ariaSpecs } from './aria-specs.js';
import { getComputedRole } from './get-computed-role.js';
import { isExposedAsPresentational, isTransparentForOwnership } from './is-presentational.js';
import { areNamesUndecided, withNamesUndecided } from './undecided-names.js';

const VERSIONS: readonly ARIAVersion[] = ['1.1', '1.2', '1.3'];

describe('withNamesUndecided', () => {
	test('leaves the names undecided until the outermost call ends', () => {
		expect(areNamesUndecided()).toBe(false);
		const inside = withNamesUndecided(() => [
			areNamesUndecided(),
			withNamesUndecided(() => areNamesUndecided()),
			areNamesUndecided(),
		]);
		expect(inside).toStrictEqual([true, true, true]);
		expect(areNamesUndecided()).toBe(false);
	});

	test('ends when what it runs throws', () => {
		expect(() =>
			withNamesUndecided(() => {
				throw new Error('broken');
			}),
		).toThrow('broken');
		expect(areNamesUndecided()).toBe(false);
	});
});

/**
 * The computation of a name reads roles while no name is decided. What it reads of them is the same whichever way the
 * condition on the name would be decided, so it loses nothing.
 */
describe('the roles between which a condition on the name decides', () => {
	const names = specs.specs.filter(({ aria }) => JSON.stringify(aria).includes(':aria(')).map(({ name }) => name);

	/**
	 * What the computation of a name, or the role of a descendant that it asks for, reads of the role of the element.
	 */
	function read(name: string, attr: string, version: ARIAVersion, hasName: boolean) {
		// An `article` around the element, as the `aside` has a condition on its ancestors too
		const el = createJSDOMElement(`<article><${name}${attr}></${name}></article>`, name, function (selector) {
			const decided = selector.replaceAll(/:aria\(has (no )?name\)/g, (_, no) =>
				hasName === !no ? ':is(*)' : ':not(*)',
			);
			return createSelector(decided, specs).match(this) !== false;
		});
		const computed = getComputedRole(specs, el, version);
		const role = computed.role;
		const requiredParents = ariaSpecs(specs, version).roles.flatMap(
			({ requiredContextRole }) => requiredContextRole?.flatMap(condition => condition.split(/\s*>\s*/)) ?? [],
		);
		return {
			role: role?.name ?? null,
			reading: {
				nameFromContent: role?.accessibleNameFromContent ?? false,
				embeddedControl: EMBEDDED_CONTROL_ROLES.has(role?.name ?? ''),
				presentational: isExposedAsPresentational(computed),
				childrenPresentational: role?.childrenPresentational ?? false,
				requiredByChildren: requiredParents.includes(role?.name ?? ''),
				allowedChildren: role?.allowedAccessibilityChildRoles ?? [],
			},
			transparent: isTransparentForOwnership(role?.name, version),
		};
	}

	test('are those of a few elements', () => {
		const roles = names.map(name => [name, ...[true, false].map(hasName => read(name, '', '1.3', hasName).role)]);
		expect(roles).toStrictEqual([
			['aside', 'complementary', 'generic'],
			['form', 'form', null],
			['img', 'img', 'img'],
			['section', 'region', null],
		]);
	});

	const cases = names.flatMap(name =>
		['', ' role="none"'].flatMap(attr =>
			VERSIONS.map(version => [`<${name}${attr}>`, version, name, attr] as const),
		),
	);

	test.each(cases)('are read in the same way: %s of ARIA %s', (_, version, name, attr) => {
		expect(read(name, attr, version, true).reading).toStrictEqual(read(name, attr, version, false).reading);
	});

	test('differ in whether a descendant finds its parent through the element, for the aside of ARIA 1.3 only', () => {
		const differing = cases
			.map(([label, version, name, attr]) => ({
				label,
				version,
				named: read(name, attr, version, true),
				unnamed: read(name, attr, version, false),
			}))
			.filter(({ named, unnamed }) => named.transparent !== unnamed.transparent)
			.map(({ label, version, named, unnamed }) => [label, version, named.role, unnamed.role]);
		expect(differing).toStrictEqual([['<aside>', '1.3', 'complementary', 'generic']]);
	});
});
