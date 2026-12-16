import { fileURLToPath } from 'node:url';

import { mlRuleTest } from 'markuplint';
import { test, expect } from 'vitest';

import rule from './index.js';

/**
 * No attribute of the bundled spec data is ineffective on an `svg` that is the root element (`xmlns` is ineffective
 * only on one that is not), so the rule reaches its report on a root `svg` only with a spec of its own:
 * `ineffective-fixture.mjs` gives `svg` an ineffective `flag`.
 */
const specs = { '.*': fileURLToPath(new URL('ineffective-fixture.mjs', import.meta.url)) };

test('[no-ineffective-attr-008] an upper-case name on an svg element is not the ineffective attribute in JSX, and is in HTML', async () => {
	const parser = { '.*': '@markuplint/jsx-parser' };
	expect((await mlRuleTest(rule, '<svg FLAG="x" />', { parser, specs })).violations).toStrictEqual([]);

	// Control: the lower-case name is reported on the same element
	const { violations } = await mlRuleTest(rule, '<svg flag="x" />', { parser, specs });
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 6,
			message: 'The "flag" attribute is ineffective. It doesn\'t need the attribute',
			raw: 'flag="x"',
		},
	]);

	// The HTML parser folds the name, so the upper-case one is the attribute
	const html = await mlRuleTest(rule, '<svg FLAG="x"></svg>', { specs });
	expect(html.violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 6,
			message: 'The "FLAG" attribute is ineffective. It doesn\'t need the attribute',
			raw: 'FLAG="x"',
		},
	]);
});

test('[no-ineffective-attr-019] a condition on the value of the attribute, in any form of an attribute selector, does not read code as the value', async () => {
	const parser = { '.*': '@markuplint/jsx-parser' };
	expect((await mlRuleTest(rule, '<svg mode={off} level={low} />', { parser, specs })).violations).toStrictEqual([]);

	// Control: the written values are reported
	expect((await mlRuleTest(rule, '<svg mode="OFF" level="low" />', { parser, specs })).violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 6,
			message: 'The "mode" attribute is ineffective. It doesn\'t need the attribute',
			raw: 'mode="OFF"',
		},
		{
			severity: 'warning',
			line: 1,
			col: 17,
			message: 'The "level" attribute is ineffective. It doesn\'t need the attribute',
			raw: 'level="low"',
		},
	]);
});
