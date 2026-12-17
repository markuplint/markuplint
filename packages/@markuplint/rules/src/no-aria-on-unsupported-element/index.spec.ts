import { fileURLToPath } from 'node:url';

import { mlRuleTest } from 'markuplint';
import { describe, expect, test } from 'vitest';

import rule from './index.js';

/**
 * No element in the bundled HTML / SVG / MathML spec data declares
 * `globalAttrs['#ARIAAttrs']: false` — every element that defines the flag at
 * all sets it to `true` (`packages/@markuplint/html-spec` has no `false`
 * occurrence). With the bundled spec the rule therefore has no report path, so
 * the tests of this block exercise only "no false positive on an ordinary,
 * ARIA-supporting element"; the report path is reached with a spec of its own
 * (`custom-spec.spec.ts` and the blocks below).
 */
describe('ordinary elements permit ARIA attributes', () => {
	test('[no-aria-on-unsupported-element-001] div with role and aria-* is valid', async () => {
		const { violations } = await mlRuleTest(rule, '<div role="button" aria-pressed="false"></div>');
		expect(violations).toStrictEqual([]);
	});

	test('[no-aria-on-unsupported-element-002] svg with role and aria-label is valid', async () => {
		const { violations } = await mlRuleTest(rule, '<svg role="img" aria-label="A chart"></svg>');
		expect(violations).toStrictEqual([]);
	});

	test('[no-aria-on-unsupported-element-003] no ARIA attribute at all is valid', async () => {
		const { violations } = await mlRuleTest(rule, '<div></div>');
		expect(violations).toStrictEqual([]);
	});
});

describe('an attribute that the framework outputs or does not output', () => {
	/**
	 * A spec of its own is what makes this rule report (see `custom-spec.spec.ts`).
	 */
	const specs = { '.*': fileURLToPath(new URL('no-aria-fixture.mjs', import.meta.url)) };
	const parser = { '.*': '@markuplint/jsx-parser' };

	test('[no-aria-on-unsupported-element-004] an attribute that the framework outputs is reported', async () => {
		const { violations } = await mlRuleTest(rule, '<div aria-label={"x"}></div>', { parser, specs });
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 6,
				message: 'The "aria-label" attribute is disallowed',
				raw: 'aria-label={"x"}',
			},
		]);
	});

	test('[no-aria-on-unsupported-element-005] an attribute that the framework does not output is not an ARIA attribute of the element', async () => {
		const { violations } = await mlRuleTest(rule, '<div aria-label={null}></div>', { parser, specs });
		expect(violations).toStrictEqual([]);
	});

	test('[no-aria-on-unsupported-element-010] JSX: of two `role` attributes, the later one that code sets is reported', async () => {
		const { violations } = await mlRuleTest(rule, '<div role="button" role="img" />', { parser, specs });
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 20,
				message: 'The "role" attribute is disallowed',
				raw: 'role="img"',
			},
		]);
	});
});

test.each([
	{ name: 'HTML', code: '<div aria-label="x"></div>', options: {} },
	{ name: 'JSX', code: '<div aria-label="x" />', options: { parser: { '.*': '@markuplint/jsx-parser' } } },
])(
	'[no-aria-on-unsupported-element-011] a spec passed to mlRuleTest applies to its own call only, not to the runs before or after it ($name)',
	async ({ code, options }) => {
		const specs = { '.*': fileURLToPath(new URL('no-aria-fixture.mjs', import.meta.url)) };
		const expected = [
			{
				severity: 'error',
				line: 1,
				col: 6,
				message: 'The "aria-label" attribute is disallowed',
				raw: 'aria-label="x"',
			},
		];

		// The bundled spec data gives the rule nothing to report on this element
		expect((await mlRuleTest(rule, code, options)).violations).toStrictEqual([]);

		// The spec of its own, passed after that run, is the one in effect, each time it is passed
		expect((await mlRuleTest(rule, code, { ...options, specs })).violations).toStrictEqual(expected);
		expect((await mlRuleTest(rule, code, { ...options, specs })).violations).toStrictEqual(expected);

		// A run without `specs` after them is back to the bundled spec
		expect((await mlRuleTest(rule, code, options)).violations).toStrictEqual([]);
	},
);
