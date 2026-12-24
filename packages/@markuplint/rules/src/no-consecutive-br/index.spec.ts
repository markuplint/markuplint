import type { Pretender } from '@markuplint/ml-config';

import { mlRuleTest } from 'markuplint';
import { describe, test, expect } from 'vitest';

import rule from './index.js';

test('[no-consecutive-br-001] Consecutive', async () => {
	const { violations } = await mlRuleTest(rule, '<p>A<br data-first> <br data-second>B</p>');
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 21,
			raw: '<br data-second>',
			message: 'Consecutive "br" elements detected',
		},
	]);
});

test('[no-consecutive-br-002] a br in the content of a template is checked', async () => {
	const { violations } = await mlRuleTest(rule, '<template><p>A<br data-first> <br data-second>B</p></template>');
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 31,
			raw: '<br data-second>',
			message: 'Consecutive "br" elements detected',
		},
	]);
});

test('[no-consecutive-br-003] No consecutive', async () => {
	const { violations } = await mlRuleTest(rule, '<p>A<br data-first>B<br data-second>C</p>');
	expect(violations.length).toBe(0);
});

describe('fix', () => {
	test('[no-consecutive-br-004] remove second consecutive br', async () => {
		const { fixedCode } = await mlRuleTest(rule, '<p>text<br><br></p>', undefined, true);
		expect(fixedCode).toBe('<p>text<br></p>');
	});

	test('[no-consecutive-br-005] three consecutive br elements', async () => {
		const { fixedCode } = await mlRuleTest(rule, '<p>text<br><br><br></p>', undefined, true);
		expect(fixedCode).toBe('<p>text<br></p>');
	});

	test('[no-consecutive-br-006] consecutive br with whitespace between', async () => {
		const { fixedCode } = await mlRuleTest(rule, '<p>text<br>  \n  <br></p>', undefined, true);
		expect(fixedCode).toBe('<p>text<br>  \n  </p>');
	});
});

describe('fix with parsers', () => {
	test('[no-consecutive-br-007] fix: Pug remove consecutive br', async () => {
		const { fixedCode } = await mlRuleTest(
			rule,
			'p\n\tbr\n\tbr',
			{ parser: { '.*': '@markuplint/pug-parser' } },
			true,
		);
		// The br tag is removed but the preceding whitespace (newline + tab) remains
		expect(fixedCode).toBe('p\n\tbr\n\t');
	});

	test('[no-consecutive-br-008] fix: Markdown raw HTML remove consecutive br', async () => {
		const { fixedCode } = await mlRuleTest(
			rule,
			'Paragraph\n\n<p>text<br><br></p>\n',
			{ parser: { '.*': '@markuplint/markdown-parser' } },
			true,
		);
		expect(fixedCode).toBe('Paragraph\n\n<p>text<br></p>\n');
	});
});

test('[no-consecutive-br-009] a reference to U+0020 between two br is white space between them', async () => {
	const { violations } = await mlRuleTest(rule, '<div><br>&#32;<br></div>');
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 15,
			message: 'Consecutive "br" elements detected',
			raw: '<br>',
		},
	]);
});

test.each([
	['&nbsp;', 16],
	['\u00A0', 11],
])('[no-consecutive-br-010] a no-break space between two br does not fill the blank line: %j', async (content, col) => {
	expect((await mlRuleTest(rule, `<div><br>${content}<br></div>`)).violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col,
			message: 'Consecutive "br" elements detected',
			raw: '<br>',
		},
	]);
});

test('[no-consecutive-br-011] an ideographic space between two br does not fill the blank line', async () => {
	expect((await mlRuleTest(rule, '<div><br>\u3000<br></div>')).violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 11,
			message: 'Consecutive "br" elements detected',
			raw: '<br>',
		},
	]);
});

const consecutive = (col: number, raw = '<br />') => [
	{ severity: 'warning', line: 1, col, message: 'Consecutive "br" elements detected', raw },
];

test.each([
	['jsx', 'const A = () => <br />; const B = () => <br />;'],
	['jsx', '<p>a{b ? <br /> : <br />}</p>'],
	['svelte', '<p>a{#if b}<br>{:else}<br>{/if}</p>'],
	['vue', '<template><p>a<br v-if="b"><br v-else></p></template>'],
	['vue', '<template><p>a<template v-if="b"><br></template><template v-else><br></template></p></template>'],
	['erb', '<p>a<% if b %><br><% else %><br><% end %></p>'],
])('[no-consecutive-br-012] two of which a render has one or the other (%s: %s)', async (language, code) => {
	const parser = { '.*': `@markuplint/${language}-parser` };
	expect((await mlRuleTest(rule, code, { parser })).violations).toStrictEqual([]);
});

test.each([
	['jsx', '<p>a<br />{b}<br /></p>'],
	['jsx', '<p>a<br />{"b"}<br /></p>'],
	['jsx', '<p>a<br />{b && <i>b</i>}<br /></p>'],
	['jsx', '<p>a<br /><Text /><br /></p>'],
	['svelte', '<p>a<br>{b}<br></p>'],
	['svelte', '<p>a<br>{#if b}b{/if}<br></p>'],
	['vue', '<template><p>a<br><slot></slot><br></p></template>'],
	['astro', '<p>a<br /><slot /><br /></p>'],
	['erb', '<p>a<br><%= b %><br></p>'],
])('[no-consecutive-br-013] code between two may render something (%s: %s)', async (language, code) => {
	const parser = { '.*': `@markuplint/${language}-parser` };
	expect((await mlRuleTest(rule, code, { parser })).violations).toStrictEqual([]);
});

test.each([
	['jsx', '<p>a<br /><><br /></></p>', 13, '<br />'],
	['jsx', '<p>a<br />{" "}<br /></p>', 16, '<br />'],
	['jsx', '<p>a<br />{/* b */}<br /></p>', 20, '<br />'],
	['jsx', '<p>a{b ? <br /> : <br />}<br /></p>', 26, '<br />'],
	['svelte', '<p>a<br>{#if b}<br>{/if}</p>', 16, '<br>'],
	['svelte', '<p>a{#if b}<br>{/if}<br></p>', 21, '<br>'],
	['vue', '<template><p>a<br><br v-if="b"></p></template>', 19, '<br v-if="b">'],
	['erb', '<p>a<br><%# b %><br></p>', 17, '<br>'],
	['html', '<p>a<br><!-- b --><br></p>', 19, '<br>'],
])('[no-consecutive-br-014] two that a render has one after the other (%s: %s)', async (language, code, col, raw) => {
	const parser = { '.*': `@markuplint/${language}-parser` };
	expect((await mlRuleTest(rule, code, { parser })).violations).toStrictEqual(consecutive(col, raw));
});

test('[no-consecutive-br-015] a component is read as what it renders, and is left as it is', async () => {
	const br = { element: 'br' };
	const config = {
		parser: { '.*': '@markuplint/jsx-parser' },
		pretenders: [
			{ selector: 'Pass', as: '#fragment' },
			{ selector: 'Before', as: { element: 'p', contents: [br, { slot: true }] } },
			{ selector: 'After', as: { element: 'p', contents: [{ slot: true }, br] } },
			{ selector: 'Twice', as: { element: 'p', contents: [{ slot: true }, br, br] } },
		] satisfies Pretender[],
	};
	const violations = async (code: string, options = {}) =>
		(await mlRuleTest(rule, code, { ...config, ...options })).violations;
	expect(await violations('<p>a<br /><Pass><br /></Pass></p>')).toStrictEqual(consecutive(17));
	expect(await violations('<Before><br />a</Before>')).toStrictEqual(consecutive(9));
	const after = '<After>a<br /></After>';
	expect(await violations(after)).toStrictEqual(consecutive(1, '<After>'));
	expect(await violations(after, { nodeRule: [{ selector: 'After', rule: false }] })).toStrictEqual([]);
	const fixed = await mlRuleTest(rule, after, config, true);
	expect(fixed.violations).toStrictEqual(consecutive(1, '<After>'));
	expect(fixed.fixedCode).toBe(after);
	// Those that the component renders by itself are judged in its file
	expect(await violations('<Twice>a</Twice>')).toStrictEqual([]);
});

test.each<[string, string, readonly (readonly [col: number, raw: string])[]]>([
	[
		'svelte',
		'<p>a<br>{#if b}<br>{:else}<br>{/if}</p>',
		[
			[16, '<br>'],
			[27, '<br>'],
		],
	],
	['svelte', '<p>a<br>{#if b}<i></i>{:else}<br>{/if}</p>', [[30, '<br>']]],
	['svelte', '<p>a{#if b}<br>{:else}<i></i>{/if}<br></p>', [[35, '<br>']]],
	['svelte', '<p>a{#if b}<br>{:else if c}<br><i></i>{:else}d{/if}<br></p>', [[52, '<br>']]],
	['svelte', '<p>a{#if b}<br>c{:else}<br><i></i>{/if}<br></p>', []],
	['svelte', '<p>a<br>{#if b}<i></i>{/if}<br></p>', []],
	['vue', '<template><p>a<br><i v-if="b" /><br v-else></p></template>', [[33, '<br v-else>']]],
	['vue', '<template><p>a<br v-if="b"><i v-else /><br></p></template>', [[40, '<br>']]],
])(
	'[no-consecutive-br-016] each branch of a condition has its own neighbors (%s: %s)',
	async (language, code, expected) => {
		const parser = { '.*': `@markuplint/${language}-parser` };
		const { violations } = await mlRuleTest(rule, code, { parser });
		expect(violations).toStrictEqual(expected.flatMap(([col, raw]) => consecutive(col, raw)));
	},
);
