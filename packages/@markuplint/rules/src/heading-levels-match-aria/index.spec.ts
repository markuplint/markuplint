import { mlRuleTest } from 'markuplint';
import { test, expect } from 'vitest';

import rule from './index.js';

test('[heading-levels-match-aria-001] headingoffset that diverges from implicit aria-level is reported', async () => {
	const { violations } = await mlRuleTest(rule, '<section headingoffset="1"><h1>x</h1></section>');
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 28,
			message: 'The HTML heading level and the accessibility heading level do not match',
			raw: '<h1>',
		},
	]);
});

test('[heading-levels-match-aria-002] explicit aria-level that diverges from HTML level is reported', async () => {
	const { violations } = await mlRuleTest(rule, '<h1 aria-level="3">x</h1>');
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 1,
			message: 'The HTML heading level and the accessibility heading level do not match',
			raw: '<h1 aria-level="3">',
		},
	]);
});

test('[heading-levels-match-aria-003] headingreset that restores a matching level is clean', async () => {
	const { violations } = await mlRuleTest(rule, '<div headingoffset="2"><h1 headingreset>x</h1></div>');
	expect(violations).toStrictEqual([]);
});

test('[heading-levels-match-aria-004] role=heading without an HTML level is not compared', async () => {
	const { violations } = await mlRuleTest(rule, '<div role="heading" aria-level="2">x</div>');
	expect(violations).toStrictEqual([]);
});

test('[heading-levels-match-aria-005] a matching native heading is clean', async () => {
	const { violations } = await mlRuleTest(rule, '<h2>x</h2>');
	expect(violations).toStrictEqual([]);
});

test('[heading-levels-match-aria-006] an accessibility level that the dynamic offset may give is not reported', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'const A = () => <section headingoffset={n}><h2 aria-level="3">x</h2></section>;',
		{ parser: { '.*': '@markuplint/jsx-parser' } },
	);
	expect(violations).toStrictEqual([]);
});

test('[heading-levels-match-aria-007] an accessibility level that no offset gives is reported', async () => {
	// An offset only adds, so the HTML level of the `h2` is 2 or more
	const { violations } = await mlRuleTest(
		rule,
		'const A = () => <section headingoffset={n}><h2 aria-level="1">x</h2></section>;',
		{ parser: { '.*': '@markuplint/jsx-parser' } },
	);
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 44,
			message: 'The HTML heading level and the accessibility heading level do not match',
			raw: '<h2 aria-level="1">',
		},
	]);
});
