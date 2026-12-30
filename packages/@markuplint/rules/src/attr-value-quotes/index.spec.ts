import { mlRuleTest } from 'markuplint';
import { describe, expect, test } from 'vitest';

import rule from './index.js';

describe('verify', () => {
	test('[attr-value-quotes-001] default', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`
		<div data-attr="value" data-Attr='db' data-attR=tr>
			lorem
			<p>ipsam</p>
		</div>
		`,
		);
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				message: 'Attribute value must be quoted with double quotation marks',
				line: 2,
				col: 26,
				raw: "data-Attr='db'",
			},
			{
				severity: 'warning',
				message: 'Attribute value must be quoted with double quotation marks',
				line: 2,
				col: 41,
				raw: 'data-attR=tr',
			},
		]);
	});

	test('[attr-value-quotes-002] double', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`
		<div data-attr="value" data-Attr='db' data-attR=tr>
			lorem
			<p>ipsam</p>
		</div>
		`,
			{
				rule: {
					severity: 'error',
					value: 'double',
				},
			},
		);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				message: 'Attribute value must be quoted with double quotation marks',
				line: 2,
				col: 26,
				raw: "data-Attr='db'",
			},
			{
				severity: 'error',
				message: 'Attribute value must be quoted with double quotation marks',
				line: 2,
				col: 41,
				raw: 'data-attR=tr',
			},
		]);
	});

	test('[attr-value-quotes-003] single', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`
		<div data-attr="value" data-Attr='db' data-attR=tr>
			lorem
			<p>ipsam</p>
		</div>
		`,
			{
				rule: {
					severity: 'error',
					value: 'single',
				},
			},
		);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				message: 'Attribute value must be quoted with single quotation marks',
				line: 2,
				col: 8,
				raw: 'data-attr="value"',
			},
			{
				severity: 'error',
				message: 'Attribute value must be quoted with single quotation marks',
				line: 2,
				col: 41,
				raw: 'data-attR=tr',
			},
		]);
	});

	test('[attr-value-quotes-004] empty', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`
		<div data-attr>
			lorem
			<p>ipsam</p>
		</div>
		`,
		);
		expect(violations.length).toBe(0);
	});
});

describe('fix', () => {
	test('[attr-value-quotes-005] empty', async () => {
		const { fixedCode } = await mlRuleTest(rule, '<div attr noop=noop foo="bar" hoge=\'fuga\'>', undefined, true);
		expect(fixedCode).toEqual('<div attr noop="noop" foo="bar" hoge="fuga">');
	});

	test('[attr-value-quotes-006] empty', async () => {
		const { fixedCode } = await mlRuleTest(
			rule,
			'<div attr noop=noop foo="bar" hoge=\'fuga\'>',
			{ rule: 'single' },
			true,
		);
		expect(fixedCode).toEqual("<div attr noop='noop' foo='bar' hoge='fuga'>");
	});
});

describe('fix with parsers', () => {
	test('[attr-value-quotes-007] fix: Pug is not fixed, its value is code', async () => {
		const { fixedCode } = await mlRuleTest(
			rule,
			"div(class='foo')",
			{ rule: { severity: 'error', value: 'double' }, parser: { '.*': '@markuplint/pug-parser' } },
			true,
		);
		expect(fixedCode).toBe("div(class='foo')");
	});

	test('[attr-value-quotes-008] fix: Vue single → double', async () => {
		const { fixedCode } = await mlRuleTest(
			rule,
			"<template><div :class='foo'></div></template>",
			{ rule: { severity: 'error', value: 'double' }, parser: { '.*': '@markuplint/vue-parser' } },
			true,
		);
		expect(fixedCode).toBe('<template><div :class="foo"></div></template>');
	});

	test('[attr-value-quotes-009] fix: Markdown raw HTML single → double', async () => {
		const { fixedCode } = await mlRuleTest(
			rule,
			"Some text\n\n<div data-attr='value'>content</div>\n",
			{ rule: { severity: 'error', value: 'double' }, parser: { '.*': '@markuplint/markdown-parser' } },
			true,
		);
		expect(fixedCode).toBe('Some text\n\n<div data-attr="value">content</div>\n');
	});
});

test('[attr-value-quotes-010] the message is in Japanese (single) with locale ja', async () => {
	const { violations } = await mlRuleTest(rule, '<div class="a"></div>', { rule: 'single' }, false, 'ja');

	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 6,
			message: '属性値はシングルクオートで囲むべきです',
			raw: 'class="a"',
		},
	]);
});

test('[attr-value-quotes-011] the message is in Japanese (double) with locale ja', async () => {
	const { violations } = await mlRuleTest(rule, "<div class='a'></div>", undefined, false, 'ja');

	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 6,
			message: '属性値はダブルクオートで囲むべきです',
			raw: "class='a'",
		},
	]);
});

test('[attr-value-quotes-012] a literal in {…} is written as code and is not judged', async () => {
	const { violations } = await mlRuleTest(rule, "<div title={'x'} aria-busy={true} disabled={false}></div>", {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([]);
});

test('[attr-value-quotes-013] a single expression in quotes of Svelte is an expression', async () => {
	const { violations } = await mlRuleTest(rule, "<button disabled='{false}'></button>", {
		parser: { '.*': '@markuplint/svelte-parser' },
		specs: { '.*': '@markuplint/svelte-spec' },
	});
	expect(violations).toStrictEqual([]);
});

test('[attr-value-quotes-014] a value of Pug is code and is not judged', async () => {
	const { violations } = await mlRuleTest(rule, "a(href='x')", { parser: { '.*': '@markuplint/pug-parser' } });
	expect(violations).toStrictEqual([]);
});

test('[attr-value-quotes-015] an attribute value in single quotes is reported in a plain HTML string', async () => {
	const { violations } = await mlRuleTest(rule, "<div title='x'></div>");
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 6,
			message: 'Attribute value must be quoted with double quotation marks',
			raw: "title='x'",
		},
	]);
});

test.each([
	['@markuplint/nunjucks-parser', '{# {% if a %} #}'],
	['@markuplint/smarty-parser', '{ {*a*} }'],
	['@markuplint/smarty-parser', '<p>{}</p>'],
	['@markuplint/smarty-parser', '<!-- {$a} -->'],
])(
	'[attr-value-quotes-016] the fix of a value after a block of a template language changes only the value: %s %s',
	async (parser, block) => {
		const { fixedCode } = await mlRuleTest(
			rule,
			`${block}<p id='a'></p><p id=b></p>`,
			{ parser: { '.*': parser } },
			true,
		);
		expect(fixedCode).toBe(`${block}<p id="a"></p><p id="b"></p>`);
	},
);

describe('a tag that has a block of a template language in it', () => {
	const ejs = { parser: { '.*': '@markuplint/ejs-parser' } };
	const mustache = { parser: { '.*': '@markuplint/mustache-parser' } };

	test.each([
		[
			ejs,
			"<div><h<%= n %> class='a'>x</h<%= n %>></div>",
			'<div><h<%= n %> class="a">x</h<%= n %>></div>',
			17,
			"class='a'",
		],
		[ejs, '<<%= t %> class=a>x</<%= t %>>', '<<%= t %> class="a">x</<%= t %>>', 11, 'class=a'],
		[mustache, "<h{{ n }} class='a'>x</h{{ n }}>", '<h{{ n }} class="a">x</h{{ n }}>', 11, "class='a'"],
	])('[attr-value-quotes-017] in its name: %j %s', async (config, code, expected, col, raw) => {
		const { violations } = await mlRuleTest(rule, code, config);
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col,
				message: 'Attribute value must be quoted with double quotation marks',
				raw,
			},
		]);
		expect((await mlRuleTest(rule, code, config, true)).fixedCode).toBe(expected);
	});

	test.each([
		['<p>a<a href=x<%= a %></p>', '<p>a<a href=x<%= a %></p>'],
		['<p>a<b class=x <%= a %></p>', '<p>a<b class="x" <%= a %></p>'],
		['<div title="<%= a %>>b</div>', '<div title="<%= a %>>b</div>'],
	])(
		'[attr-value-quotes-018] a fix does not change a block in a tag that is not closed: %s',
		async (code, expected) => {
			expect((await mlRuleTest(rule, code, ejs, true)).fixedCode).toBe(expected);
		},
	);
});

test.each(['<a title=`a`>b</a>', '<a title=`a "b" ${c}` class="d">b</a>', '<a class:list=`a ${b}`>b</a>'])(
	'[attr-value-quotes-019] a template literal of Astro is code, and has no quotes: %s',
	async code => {
		const { violations, fixedCode } = await mlRuleTest(
			rule,
			code,
			{ parser: { '.*': '@markuplint/astro-parser' } },
			true,
		);
		expect(violations).toStrictEqual([]);
		expect(fixedCode).toBe(code);
	},
);

test.each([
	[
		'vue',
		"<template><component is='p'>a</component></template>",
		'<template><component is="p">a</component></template>',
	],
	[
		'vue',
		'<template><component is=p>a</component></template>',
		'<template><component is="p">a</component></template>',
	],
	['svelte', "<svelte:element this='p'>a</svelte:element>", '<svelte:element this="p">a</svelte:element>'],
])('[attr-value-quotes-020] %s: a string that names the element: %s', async (language, code, expected) => {
	const config = { parser: { '.*': `@markuplint/${language}-parser` } };
	expect((await mlRuleTest(rule, code, config)).violations).toHaveLength(1);
	expect((await mlRuleTest(rule, code, config, true)).fixedCode).toBe(expected);
});

test.each([
	['vue', `<template><component :is="'p'">a</component></template>`],
	['vue', `<template><component :is='"p"'>a</component></template>`],
	['svelte', "<svelte:element this={'p'}>a</svelte:element>"],
])('[attr-value-quotes-021] %s: code that names the element: %s', async (language, code) => {
	const { violations } = await mlRuleTest(rule, code, {
		parser: { '.*': `@markuplint/${language}-parser` },
		specs: { '.*': `@markuplint/${language}-spec` },
	});
	expect(violations).toStrictEqual([]);
});

test.each([
	["<p class='a {b}'>c</p>", '<p class="a {b}">c</p>'],
	['<p class=\'a{b ? "c" : "d"}\'>c</p>', '<p class="a{b ? "c" : "d"}">c</p>'],
	['<p class=a{b}>c</p>', '<p class="a{b}">c</p>'],
	['<p class={a}{b}>c</p>', '<p class="{a}{b}">c</p>'],
])(
	'[attr-value-quotes-022] Svelte: a text with an expression in it is quoted as any text is: %s',
	async (code, fixed) => {
		const config = { parser: { '.*': '@markuplint/svelte-parser' } };
		expect((await mlRuleTest(rule, code, config)).violations).toHaveLength(1);
		expect((await mlRuleTest(rule, code, config, true)).fixedCode).toBe(fixed);
		expect((await mlRuleTest(rule, fixed, config)).violations).toStrictEqual([]);
	},
);
