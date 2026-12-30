import { mlRuleTest } from 'markuplint';
import { test, expect } from 'vitest';

import rule from './index.js';

test('[no-abstract-role-001] concrete role', async () => {
	expect((await mlRuleTest(rule, '<div role="button"></div>')).violations).toStrictEqual([]);
});

test('[no-abstract-role-002] abstract role', async () => {
	expect((await mlRuleTest(rule, '<div role="roletype"></div>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 12,
			message: 'The "roletype" role is the abstract role',
			raw: 'roletype',
		},
	]);
});

test('[no-abstract-role-003] of two `role` attributes, the one that the element has is checked', async () => {
	const parser = { '.*': '@markuplint/jsx-parser' };
	// In JSX, the later `role` overwrites the first, so the abstract one is never the role
	expect((await mlRuleTest(rule, '<div role="widget" role="button" />', { parser })).violations).toStrictEqual([]);

	// In the HTML syntax, the first is kept and the second dropped
	expect((await mlRuleTest(rule, '<div role="widget" role="button"></div>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 12,
			message: 'The "widget" role is the abstract role',
			raw: 'widget',
		},
	]);
});

test('[no-abstract-role-004] a role that a component whose `as` attribute names the element may take for itself is not judged', async () => {
	const { violations } = await mlRuleTest(rule, '<A as="div" role="widget" />', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([]);
});

test('[no-abstract-role-005] a role that a spread may override is not judged', async () => {
	const { violations } = await mlRuleTest(rule, '<div role="widget" {...props} />', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([]);
});

test('[no-abstract-role-006] Svelte: a token beside an expression is judged, and the expression is not', async () => {
	const options = {
		parser: { '.*': '@markuplint/svelte-parser' },
		specs: { '.*': '@markuplint/svelte-spec' },
	};
	for (const [code, raws] of [
		['<div role="{a} command">a</div>', ['command']],
		['<div role="command{a}">a</div>', []],
	] as const) {
		const { violations } = await mlRuleTest(rule, code, options);
		expect(
			violations.map(({ raw }) => raw),
			code,
		).toStrictEqual(raws);
	}
});
