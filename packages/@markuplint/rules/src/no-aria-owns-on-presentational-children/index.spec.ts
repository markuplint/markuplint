import { mlRuleTest } from 'markuplint';
import { test, expect } from 'vitest';

import rule from './index.js';

test('[no-aria-owns-on-presentational-children-001] aria-owns on a role whose children are not presentational', async () => {
	expect(
		(await mlRuleTest(rule, '<div role="listbox" aria-owns="o"></div><div id="o" role="option"></div>')).violations,
	).toStrictEqual([]);
});

test('[no-aria-owns-on-presentational-children-002] an implicit role whose children are presentational', async () => {
	expect(
		(await mlRuleTest(rule, '<button type="button" aria-owns="x">Save</button><span id="x"></span>')).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 23,
			message:
				'"aria-owns" must not be specified on an element with the "button" role, whose children are presentational',
			raw: 'aria-owns="x"',
		},
	]);
});

test('[no-aria-owns-on-presentational-children-003] an explicit role whose children are presentational', async () => {
	expect(
		(await mlRuleTest(rule, '<div role="img" aria-label="Logo" aria-owns="x"></div><span id="x"></span>'))
			.violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 35,
			message:
				'"aria-owns" must not be specified on an element with the "img" role, whose children are presentational',
			raw: 'aria-owns="x"',
		},
	]);
});

test('[no-aria-owns-on-presentational-children-004] with locale ja', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				'<button type="button" aria-owns="x">Save</button><span id="x"></span>',
				undefined,
				false,
				'ja',
			)
		).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 23,
			message: '子孫がプレゼンテーショナルになる「button」ロールの要素にaria-owns属性を指定してはいけません',
			raw: 'aria-owns="x"',
		},
	]);
});

test('[no-aria-owns-on-presentational-children-005] reported under WAI-ARIA 1.2 as well', async () => {
	expect(
		(
			await mlRuleTest(rule, '<button type="button" aria-owns="x">Save</button><span id="x"></span>', {
				ruleCommonSettings: { ariaVersion: '1.2' },
			})
		).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 23,
			message:
				'"aria-owns" must not be specified on an element with the "button" role, whose children are presentational',
			raw: 'aria-owns="x"',
		},
	]);
});

test('[no-aria-owns-on-presentational-children-006] an empty aria-owns is still specified', async () => {
	expect((await mlRuleTest(rule, '<button type="button" aria-owns="">Save</button>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 23,
			message:
				'"aria-owns" must not be specified on an element with the "button" role, whose children are presentational',
			raw: 'aria-owns=""',
		},
	]);
});

test('[no-aria-owns-on-presentational-children-007] a prop that a component whose `as` attribute names the element may take for itself is not judged', async () => {
	const { violations } = await mlRuleTest(rule, '<><A as="button" aria-owns="x" /><div id="x" /></>', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([]);
});

test('[no-aria-owns-on-presentational-children-008] an aria-owns that a spread may override is not judged', async () => {
	const { violations } = await mlRuleTest(rule, '<><div aria-owns="x" {...props} role="button" /><div id="x" /></>', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([]);
});

test('[no-aria-owns-on-presentational-children-009] a role that a spread may override does not decide the role', async () => {
	const { violations } = await mlRuleTest(rule, '<><div role="button" {...props} aria-owns="x" /><div id="x" /></>', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([]);
});

test('[no-aria-owns-on-presentational-children-010] a role that is not written but a spread may set does not leave the implicit role', async () => {
	const { violations } = await mlRuleTest(rule, '<><button {...props} aria-owns="x" /><div id="x" /></>', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([]);
});
