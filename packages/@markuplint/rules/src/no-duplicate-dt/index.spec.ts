import type { Pretender } from '@markuplint/ml-config';

import { mlRuleTest } from 'markuplint';
import { test, expect } from 'vitest';

import rule from './index.js';

test('[no-duplicate-dt-001] a dl in the content of a template is checked', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<template><dl><dt>name1</dt><dd>d1</dd><dt>name1</dt><dd>d2</dd></dl></template>',
	);
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 40,
			raw: '<dt>',
			message: 'The name duplicated',
		},
	]);
});

test('[no-duplicate-dt-002] Duplicate in content', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				`
<dl>
  <dt>name1</dt>
  <dd>description1</dd>
  <dt>name1</dt>
  <dd>description2</dd>
</dl>
`,
			)
		).violations,
	).toStrictEqual([
		{
			severity: 'warning',
			line: 5,
			col: 3,
			raw: '<dt>',
			message: 'The name duplicated',
		},
	]);
});

test('[no-duplicate-dt-003] Duplicate with <div>', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				`
<dl>
  <div>
    <dt>name1</dt>
    <dd>description1</dd>
  </div>
  <div>
    <dt>name1</dt>
    <dd>description2</dd>
  </div>
</dl>
`,
			)
		).violations,
	).toStrictEqual([
		{
			severity: 'warning',
			line: 8,
			col: 5,
			raw: '<dt>',
			message: 'The name duplicated',
		},
	]);
});

test('[no-duplicate-dt-004] Nested', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				`
<dl>
  <div>
    <dt>name1</dt>
    <dd>description1</dd>
  </div>
  <dd>
    <dl>
      <dt>name1</dt>
      <dd>description2</dd>
    </dl>
  </dd>
</dl>
`,
			)
		).violations,
	).toStrictEqual([]);
});

test('[no-duplicate-dt-005] the message is in Japanese with locale ja', async () => {
	const { violations } = await mlRuleTest(rule, '<dl><dt>a</dt><dt>a</dt><dd></dd></dl>', undefined, false, 'ja');

	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 15,
			message: '名前が重複しています',
			raw: '<dt>',
		},
	]);
});

test('[no-duplicate-dt-006] a name is compared as its characters, with the character references decoded', async () => {
	const { violations } = await mlRuleTest(rule, '<dl><dt>a&amp;b</dt><dd>x</dd><dt>a&b</dt><dd>y</dd></dl>');
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 31,
			message: 'The name duplicated',
			raw: '<dt>',
		},
	]);
});

test('[no-duplicate-dt-007] a no-break space is a character of the name, not white space around it', async () => {
	const { violations } = await mlRuleTest(rule, '<dl><dt>&nbsp;a</dt><dd>x</dd><dt>a</dt><dd>y</dd></dl>');
	expect(violations).toStrictEqual([]);
});

test.each([
	[
		'<dl><dt>a</dt><dd>a</dd><dt class="x">a</dt><dd>a</dd><dt>a</dt><dd>a</dd></dl>',
		{ rule: true, nodeRule: [{ selector: '.x', rule: false }] },
		[{ severity: 'warning', message: 'The name duplicated', line: 1, col: 55, raw: '<dt>' }],
	],
	[
		'<dl><dt>a</dt><dd>a</dd><dt>a</dt><dd>a</dd></dl>',
		{ rule: true, nodeRule: [{ selector: 'dl', rule: false }] },
		[],
	],
	[
		'<dl><dt>a</dt><dd>a</dd><dt>a</dt><dd>a</dd></dl>',
		{ rule: false, nodeRule: [{ selector: 'dl', rule: { severity: 'error' as const, reason: 'the reason' } }] },
		[{ severity: 'error', message: 'The name duplicated', reason: 'the reason', line: 1, col: 25, raw: '<dt>' }],
	],
])(
	'[no-duplicate-dt-008] nodeRules turn the rule off for a term or the list: %s %j',
	async (code, config, expected) => {
		const { violations } = await mlRuleTest(rule, code, config);
		expect(violations).toStrictEqual(expected);
	},
);

test.each([
	[
		'<dl>{#if a}<dt>a</dt>{:else}<dt>a</dt>{/if}<dd>b</dd></dl>',
		{ rule: true, parser: { '.*': '@markuplint/svelte-parser' } },
		[],
	],
	[
		'<dl>{#if a}<div><dt>a</dt></div>{:else}<div><dt>a</dt></div>{/if}</dl>',
		{ rule: true, parser: { '.*': '@markuplint/svelte-parser' } },
		[],
	],
	[
		'<template><dl><dt v-if="a">a</dt><dt v-else>a</dt><dd>b</dd></dl></template>',
		{ rule: true, parser: { '.*': '@markuplint/vue-parser' } },
		[],
	],
	[
		'<dl>{a ? <dt>a</dt> : <dt>a</dt>}<dd>b</dd></dl>',
		{ rule: true, parser: { '.*': '@markuplint/jsx-parser' } },
		[],
	],
	[
		'<dl>{#if a}<dt>a</dt>{/if}{#if b}<dt>a</dt>{/if}<dd>b</dd></dl>',
		{ rule: true, parser: { '.*': '@markuplint/svelte-parser' } },
		[{ severity: 'warning', message: 'The name duplicated', line: 1, col: 34, raw: '<dt>' }],
	],
	[
		'<dl>{#if a}<dt>a</dt>{:else}<dt>a</dt>{/if}<dd>b</dd><dt>a</dt><dd>b</dd></dl>',
		{ rule: true, parser: { '.*': '@markuplint/svelte-parser' } },
		[{ severity: 'warning', message: 'The name duplicated', line: 1, col: 54, raw: '<dt>' }],
	],
])(
	'[no-duplicate-dt-009] terms of different branches are not rendered together: %s %j',
	async (code, config, expected) => {
		const { violations } = await mlRuleTest(rule, code, config);
		expect(violations).toStrictEqual(expected);
	},
);

test.each([
	[
		'<dl><dt>a</dt><dd>b</dd><><dt>a</dt><dd>c</dd></></dl>',
		{ rule: true, parser: { '.*': '@markuplint/jsx-parser' } },
		[{ severity: 'warning', message: 'The name duplicated', line: 1, col: 27, raw: '<dt>' }],
	],
	[
		'<dl><div><><dt>a</dt></></div><div><dt>a</dt></div></dl>',
		{ rule: true, parser: { '.*': '@markuplint/jsx-parser' } },
		[{ severity: 'warning', message: 'The name duplicated', line: 1, col: 36, raw: '<dt>' }],
	],
	[
		'<template><dl><dt>a</dt><template v-if="a"><dt>a</dt></template></dl></template>',
		{ rule: true, parser: { '.*': '@markuplint/vue-parser' } },
		[{ severity: 'warning', message: 'The name duplicated', line: 1, col: 44, raw: '<dt>' }],
	],
])('[no-duplicate-dt-010] a term in a fragment is a child of the list: %s %j', async (code, config, expected) => {
	const { violations } = await mlRuleTest(rule, code, config);
	expect(violations).toStrictEqual(expected);
});

test.each([
	[
		'<dl>{#if a}<dt>x</dt>{:else}<dt>x</dt><dt>x</dt>{/if}<dd>b</dd></dl>',
		{ rule: true, parser: { '.*': '@markuplint/svelte-parser' } },
		[{ severity: 'warning', message: 'The name duplicated', line: 1, col: 39, raw: '<dt>' }],
	],
])(
	'[no-duplicate-dt-011] a term is compared with each one before it, not with the first one alone: %s %j',
	async (code, config, expected) => {
		const { violations } = await mlRuleTest(rule, code, config);
		expect(violations).toStrictEqual(expected);
	},
);

test('[no-duplicate-dt-012] the branches of a condition of Pug are not rendered together', async () => {
	const config = { rule: true, parser: { '.*': '@markuplint/pug-parser' } };
	expect((await mlRuleTest(rule, 'dl\n  if a\n    dt x\n  else\n    dt x\n  dd y', config)).violations).toStrictEqual(
		[],
	);
	expect((await mlRuleTest(rule, 'dl\n  dt x\n  if a\n    dt x\n  dd y', config)).violations).toStrictEqual([
		{ severity: 'warning', message: 'The name duplicated', line: 4, col: 5, raw: 'dt' },
	]);
});

test('[no-duplicate-dt-013] the branches of a template language are not rendered together', async () => {
	const config = { rule: true, parser: { '.*': '@markuplint/ejs-parser' } };
	const branches = '<% if (a) { %><dt>b</dt><% } else { %><dt>b</dt><% } %>';
	expect((await mlRuleTest(rule, `<dl>${branches}<dd>c</dd></dl>`, config)).violations).toStrictEqual([]);
	expect(
		(await mlRuleTest(rule, `<dl><dt>b</dt><% if (a) { %><dt>b</dt><% } %><dd>c</dd></dl>`, config)).violations,
	).toStrictEqual([{ severity: 'warning', message: 'The name duplicated', line: 1, col: 29, raw: '<dt>' }]);
});

const duplicated = (col: number) => [
	{ severity: 'warning', line: 1, col, message: 'The name duplicated', raw: '<dt>' },
];

test.each([
	['svelte', '<dl><dt>a</dt><dd>b</dd>{#if a}<dt>a</dt><dd>c</dd>{/if}</dl>', 32],
	['jsx', '<dl><dt>a</dt><dd>b</dd><><dt>a</dt><dd>c</dd></></dl>', 27],
	['jsx', '<dl><dt>{"a"}</dt><dd>b</dd><dt>a</dt><dd>c</dd></dl>', 29],
])('[no-duplicate-dt-014] two names that a render has together (%s: %s)', async (language, code, col) => {
	const parser = { '.*': `@markuplint/${language}-parser` };
	expect((await mlRuleTest(rule, code, { parser })).violations).toStrictEqual(duplicated(col));
});

test.each([
	'<dl><dt>{a}</dt><dd>b</dd><dt>{b}</dt><dd>c</dd></dl>',
	'<dl><dt>a{b}</dt><dd>b</dd><dt>a</dt><dd>c</dd></dl>',
	'<dl><dt><Name /></dt><dd>b</dd><dt><Name /></dt><dd>c</dd></dl>',
])('[no-duplicate-dt-015] a name that the markup does not tell is not compared: %s', async code => {
	const parser = { '.*': '@markuplint/jsx-parser' };
	expect((await mlRuleTest(rule, code, { parser })).violations).toStrictEqual([]);
});

test('[no-duplicate-dt-016] the names in the list that a component renders its children in, and its own', async () => {
	const options = {
		parser: { '.*': '@markuplint/jsx-parser' },
		pretenders: [
			{ selector: 'Box', as: { element: 'div', contents: [{ element: 'dl', contents: [{ slot: true }] }] } },
			{
				selector: 'List',
				as: {
					element: 'dl',
					contents: [
						{ element: 'dt', contents: [{ text: 'a' }] },
						{ element: 'dd', contents: [{ text: 'b' }] },
						{ slot: true },
					],
				},
			},
		] satisfies Pretender[],
	};
	const twice = '<Box><dt>a</dt><dd>b</dd><dt>a</dt><dd>c</dd></Box>';
	expect((await mlRuleTest(rule, twice, options)).violations).toStrictEqual(duplicated(26));
	const nodeRule = [{ selector: 'Box', rule: false }];
	expect((await mlRuleTest(rule, twice, { ...options, nodeRule })).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<List><dt>b</dt><dd>b</dd></List>', options)).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<List><dt>a</dt><dd>b</dd></List>', options)).violations).toStrictEqual(
		duplicated(7),
	);
});

test('[no-duplicate-dt-017] a string in braces is the name that a `dt` of JSX has', async () => {
	const { violations } = await mlRuleTest(rule, 'const a = <dl><dt>{"a"}</dt><dd>b</dd><dt>a</dt><dd>c</dd></dl>;', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations.map(({ message }) => message)).toStrictEqual(['The name duplicated']);
});
