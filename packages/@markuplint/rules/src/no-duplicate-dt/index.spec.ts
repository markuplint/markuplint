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

const duplicated = (col: number) => [
	{ severity: 'warning', line: 1, col, message: 'The name duplicated', raw: '<dt>' },
];

test.each([
	['svelte', '<dl>{#if a}<dt>a</dt>{:else}<dt>a</dt>{/if}<dd>b</dd></dl>'],
	['vue', '<template><dl><dt v-if="a">a</dt><dt v-else>a</dt><dd>b</dd></dl></template>'],
	['jsx', '<dl>{a ? <dt>a</dt> : <dt>a</dt>}<dd>b</dd></dl>'],
])('[no-duplicate-dt-008] two names of which one or the other may be rendered (%s: %s)', async (language, code) => {
	const parser = { '.*': `@markuplint/${language}-parser` };
	expect((await mlRuleTest(rule, code, { parser })).violations).toStrictEqual([]);
});

test.each([
	['svelte', '<dl><dt>a</dt><dd>b</dd>{#if a}<dt>a</dt><dd>c</dd>{/if}</dl>', 32],
	['jsx', '<dl><dt>a</dt><dd>b</dd><><dt>a</dt><dd>c</dd></></dl>', 27],
	['jsx', '<dl><dt>{"a"}</dt><dd>b</dd><dt>a</dt><dd>c</dd></dl>', 29],
])('[no-duplicate-dt-009] two names that a render has together (%s: %s)', async (language, code, col) => {
	const parser = { '.*': `@markuplint/${language}-parser` };
	expect((await mlRuleTest(rule, code, { parser })).violations).toStrictEqual(duplicated(col));
});

test.each([
	'<dl><dt>{a}</dt><dd>b</dd><dt>{b}</dt><dd>c</dd></dl>',
	'<dl><dt>a{b}</dt><dd>b</dd><dt>a</dt><dd>c</dd></dl>',
	'<dl><dt><Name /></dt><dd>b</dd><dt><Name /></dt><dd>c</dd></dl>',
])('[no-duplicate-dt-010] a name that the markup does not tell is not compared: %s', async code => {
	const parser = { '.*': '@markuplint/jsx-parser' };
	expect((await mlRuleTest(rule, code, { parser })).violations).toStrictEqual([]);
});

test('[no-duplicate-dt-011] the names in the list that a component renders its children in, and its own', async () => {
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
