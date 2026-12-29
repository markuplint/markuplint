import { mlRuleTest } from 'markuplint';
import { test, expect } from 'vitest';

import rule from './index.js';

test('[no-duplicate-h1-001] h1', async () => {
	const { violations } = await mlRuleTest(rule, '<html><body><h1>text</h1><h1>text</h1></body></html>');
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			message: 'A heading of level 1 is duplicated',
			line: 1,
			col: 26,
			raw: '<h1>',
		},
	]);
});

test('[no-duplicate-h1-002] an h1 in the content of a template is not a duplicate of the one of the document', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<html><body><h1>text</h1><template><h1>text</h1></template></body></html>',
	);
	expect(violations).toStrictEqual([]);
});

test('[no-duplicate-h1-003] the h1 elements in the content of a template are checked by themselves', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<html><body><h1>text</h1><template><h1>text</h1><h1>text</h1></template></body></html>',
	);
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			message: 'A heading of level 1 is duplicated',
			line: 1,
			col: 49,
			raw: '<h1>',
		},
	]);
});

test('[no-duplicate-h1-004] each tree reports its own duplicate', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<html><body><h1>a</h1><h1>b</h1><template><h1>c</h1><h1>d</h1></template></body></html>',
	);
	expect(violations.map(violation => violation.col)).toStrictEqual([23, 53]);
});

test('[no-duplicate-h1-005] h1', async () => {
	const { violations } = await mlRuleTest(rule, '<html><body><h1>text</h1></body></html>');
	expect(violations.length).toBe(0);
});

test('[no-duplicate-h1-006] rule disabled', async () => {
	const { violations } = await mlRuleTest(rule, '<html><body><h1>text</h1><h1>text</h1></body></html>', {
		rule: false,
	});
	expect(violations.length).toBe(0);
});

test('[no-duplicate-h1-007] fragment without in-document-fragment option', async () => {
	const { violations } = await mlRuleTest(rule, '<div><h1>text</h1><h1>text</h1></div>');
	expect(violations.length).toBe(0);
});

test('[no-duplicate-h1-008] enable option "in-document-fragment"', async () => {
	const { violations } = await mlRuleTest(rule, '<div><h1>text</h1><h1>text</h1></div>', {
		rule: {
			options: {
				'in-document-fragment': true,
			},
		},
	});
	expect(violations.length).toBe(1);
});

test('[no-duplicate-h1-009] Issue #57', async () => {
	const { violations } = await mlRuleTest(rule, '');
	expect(violations.length).toBe(0);
});

test('[no-duplicate-h1-010] two role=heading aria-level=1 are duplicated', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<html><body><div role="heading" aria-level="1">a</div><div role="heading" aria-level="1">b</div></body></html>',
	);
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			message: 'A heading of level 1 is duplicated',
			line: 1,
			col: 55,
			raw: '<div role="heading" aria-level="1">',
		},
	]);
});

test('[no-duplicate-h1-011] h1 and role=heading aria-level=1 are duplicated', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<html><body><h1>a</h1><div role="heading" aria-level="1">b</div></body></html>',
	);
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			message: 'A heading of level 1 is duplicated',
			line: 1,
			col: 23,
			raw: '<div role="heading" aria-level="1">',
		},
	]);
});

test('[no-duplicate-h1-012] h1 and h1 with aria-level=2 are still duplicated via HTML level 1', async () => {
	const { violations } = await mlRuleTest(rule, '<html><body><h1>a</h1><h1 aria-level="2">b</h1></body></html>');
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			message: 'A heading of level 1 is duplicated',
			line: 1,
			col: 23,
			raw: '<h1 aria-level="2">',
		},
	]);
});

test('[no-duplicate-h1-013] an h1 whose HTML level may be 1 under a dynamic headingreset is not counted as a second one', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'const A = () => <><h1>a</h1><section headingoffset="1"><div headingreset={c}><h1 aria-level="2">b</h1></div></section></>;',
		{ parser: { '.*': '@markuplint/jsx-parser' }, rule: { options: { 'in-document-fragment': true } } },
	);
	expect(violations).toStrictEqual([]);
});

test('[no-duplicate-h1-014] an h1 whose HTML level is 1 for every value of a dynamic headingreset is counted', async () => {
	// No offset is above the reset, so the level is 1 with and without it
	const { violations } = await mlRuleTest(
		rule,
		'const A = () => <><h1>a</h1><div headingreset={c}><h1 aria-level="2">b</h1></div></>;',
		{ parser: { '.*': '@markuplint/jsx-parser' }, rule: { options: { 'in-document-fragment': true } } },
	);
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			message: 'A heading of level 1 is duplicated',
			line: 1,
			col: 51,
			raw: '<h1 aria-level="2">',
		},
	]);
});

test('[no-duplicate-h1-015] an h1 under a spread attribute that may give an offset is not counted as a second one', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'const A = () => <><h1>a</h1><section {...p}><h1 aria-level="2">b</h1></section></>;',
		{ parser: { '.*': '@markuplint/jsx-parser' }, rule: { options: { 'in-document-fragment': true } } },
	);
	expect(violations).toStrictEqual([]);
});

test('[no-duplicate-h1-016] an h1 under a component that no pretender resolved is not counted as a second one', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'const A = () => <><h1>a</h1><Section><h1 aria-level="2">b</h1></Section></>;',
		{ parser: { '.*': '@markuplint/jsx-parser' }, rule: { options: { 'in-document-fragment': true } } },
	);
	expect(violations).toStrictEqual([]);
});

test.each([
	[
		'<html><body><h1>a</h1><h1 class="x">b</h1></body></html>',
		{ rule: true, nodeRule: [{ selector: '.x', rule: false }] },
		[],
	],
	[
		'<html><body><h1 class="x">a</h1><h1>b</h1></body></html>',
		{ rule: true, nodeRule: [{ selector: '.x', rule: false }] },
		[],
	],
	[
		'<html><body><h1>a</h1><h1 class="x">b</h1><h1>c</h1></body></html>',
		{ rule: true, nodeRule: [{ selector: '.x', rule: false }] },
		[{ severity: 'warning', message: 'A heading of level 1 is duplicated', line: 1, col: 43, raw: '<h1>' }],
	],
	[
		'<html><body><h1>a</h1><h1>b</h1></body></html>',
		{ rule: false, nodeRule: [{ selector: 'h1', rule: { severity: 'error' as const } }] },
		[{ severity: 'error', message: 'A heading of level 1 is duplicated', line: 1, col: 23, raw: '<h1>' }],
	],
])('[no-duplicate-h1-017] nodeRules turn the rule off for a heading: %s %j', async (code, config, expected) => {
	const { violations } = await mlRuleTest(rule, code, config);
	expect(violations).toStrictEqual(expected);
});

test.each([
	['{#if a}<h1>a</h1>{:else}<h1>b</h1>{/if}', []],
	['{#if a}<h1>a</h1>{/if}', []],
	[
		'{#if a}<h1>a</h1>{:else}<h1>b</h1>{/if}<h1>c</h1>',
		[{ severity: 'warning', message: 'A heading of level 1 is duplicated', line: 1, col: 40, raw: '<h1>' }],
	],
])('[no-duplicate-h1-018] headings of different branches, and one heading in a block: %s', async (code, expected) => {
	const { violations } = await mlRuleTest(rule, code, {
		rule: { options: { 'in-document-fragment': true } },
		parser: { '.*': '@markuplint/svelte-parser' },
	});
	expect(violations).toStrictEqual(expected);
});

test.each([
	['<% if (a) { %><h1>b</h1><% } else { %><h1>c</h1><% } %>', []],
	['<% if (a) { %><h1 class="b"><% } else { %><h1><% } %>c</h1>', []],
	['<% if (a) { %><h1>b</h1><% } else { %><h1>c</h1><% } %><h1>d</h1>', [56]],
	['<% if (a) { %><h1>b</h1><% } %><% if (c) { %><h1>d</h1><% } %>', [46]],
])('[no-duplicate-h1-019] headings in the branches of a template language: %s', async (code, cols) => {
	const { violations } = await mlRuleTest(rule, code, {
		rule: { options: { 'in-document-fragment': true } },
		parser: { '.*': '@markuplint/ejs-parser' },
	});
	expect(violations).toStrictEqual(
		cols.map(col => ({
			severity: 'warning',
			message: 'A heading of level 1 is duplicated',
			line: 1,
			col,
			raw: '<h1>',
		})),
	);
});

test.each([
	['<x-hero></x-hero><h1>b</h1>', { col: 84, raw: '<h1>' }],
	['<h1>b</h1><x-hero></x-hero>', { col: 77, raw: '<x-hero>' }],
	['<x-hero></x-hero><x-hero></x-hero>', { col: 84, raw: '<x-hero>' }],
])(
	'[no-duplicate-h1-020] an h1 that a component renders by itself is counted, and reported on the component (%s)',
	async (body, expected) => {
		const { violations } = await mlRuleTest(
			rule,
			`<!doctype html><html lang="en"><head><title>a</title></head><body>${body}</body></html>`,
			{ pretenders: [{ selector: 'x-hero', as: { element: 'header', contents: [{ element: 'h1' }] } }] },
		);
		expect(violations).toStrictEqual([
			{ severity: 'warning', line: 1, message: 'A heading of level 1 is duplicated', ...expected },
		]);
	},
);

test('[no-duplicate-h1-021] two that one component renders are reported where it is used, unless its own file is judged', async () => {
	const pretenders = [
		{ selector: 'x-hero', as: { element: 'div', contents: [{ element: 'h1' }, { element: 'h1' }] } },
	];
	expect(
		(await mlRuleTest(rule, '<!doctype html><html lang="en"><body><x-hero></x-hero></body></html>', { pretenders }))
			.violations,
	).toStrictEqual([
		{ severity: 'warning', line: 1, col: 38, message: 'A heading of level 1 is duplicated', raw: '<x-hero>' },
	]);
	const options = { pretenders, rule: { options: { 'in-document-fragment': true } } };
	expect((await mlRuleTest(rule, '<x-hero></x-hero>', options)).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<x-hero></x-hero><h1>a</h1>', options)).violations).toStrictEqual([
		{ severity: 'warning', line: 1, col: 18, message: 'A heading of level 1 is duplicated', raw: '<h1>' },
	]);
});

test('[no-duplicate-h1-022] the h1 of another branch is not counted', async () => {
	const svelte = {
		parser: { '.*': '@markuplint/svelte-parser' },
		rule: { options: { 'in-document-fragment': true } },
	};
	expect((await mlRuleTest(rule, '{#if a}<h1>a</h1>{:else}<h1>b</h1>{/if}', svelte)).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '{#if a}<h1>a</h1>{/if}<h1>b</h1>', svelte)).violations).toStrictEqual([
		{ severity: 'warning', line: 1, col: 23, message: 'A heading of level 1 is duplicated', raw: '<h1>' },
	]);
});

test.each([
	['<template x-ref="t"><h1>a</h1></template><h1>b</h1>', []],
	['<template x-if="t"><h1>a</h1></template><h1>b</h1>', [41]],
])(
	'[no-duplicate-h1-023] the h1 in a template is counted only if a directive renders the content: %s',
	async (code, columns) => {
		const { violations } = await mlRuleTest(rule, code, {
			rule: { options: { 'in-document-fragment': true } },
			parser: { '.*': '@markuplint/alpine-parser' },
			specs: { '.*': '@markuplint/alpine-spec' },
		});
		expect(violations.map(({ col }) => col)).toStrictEqual(columns);
	},
);

test.each<[string, number[]]>([
	['<h1>a</h1><template x-teleport="body"><h1>b</h1></template>', [39]],
	['<h1>a</h1><template x-teleport.append="body"><h1>b</h1></template>', [46]],
])('[no-duplicate-h1-024] the h1 in what `x-teleport` renders is counted: %s', async (code, columns) => {
	const { violations } = await mlRuleTest(rule, code, {
		rule: { options: { 'in-document-fragment': true } },
		parser: { '.*': '@markuplint/alpine-parser' },
		specs: { '.*': '@markuplint/alpine-spec' },
	});
	expect(violations.map(({ col }) => col)).toStrictEqual(columns);
});

test.each<[string, string[]]>([
	// It is of the level 2 when it is rendered in the `main`
	[
		'<!doctype html><html><body><h1>a</h1><main headingoffset="1"><div id="m"></div></main><template x-teleport="#m"><h1 aria-level="2">b</h1></template></body></html>',
		[],
	],
	// No element of the page has an offset
	[
		'<!doctype html><html><body><h1>a</h1><main><div id="m"></div></main><template x-teleport="#m"><h1 aria-level="2">b</h1></template></body></html>',
		['<h1 aria-level="2">'],
	],
	// The offset is told where the heading is rendered
	[
		'<!doctype html><html><body><h1>a</h1><main headingoffset="1"></main><template x-teleport="body"><div headingreset><h1 aria-level="2">b</h1></div></template></body></html>',
		['<h1 aria-level="2">'],
	],
])('[no-duplicate-h1-025] the offset above what `x-teleport` renders is not known: %s', async (code, raws) => {
	const { violations } = await mlRuleTest(rule, code, {
		parser: { '.*': '@markuplint/alpine-parser' },
		specs: { '.*': '@markuplint/alpine-spec' },
	});
	expect(violations.map(({ raw }) => raw)).toStrictEqual(raws);
});
