import { mlRuleTest } from 'markuplint';
import { describe, test, expect } from 'vitest';

import rule from './index.js';

describe('verify', () => {
	test('[case-sensitive-tag-name-001] lower case', async () => {
		const { violations } = await mlRuleTest(rule, '<div data-lowercase></div>');
		expect(violations).toStrictEqual([]);
	});

	test('[case-sensitive-tag-name-002] upper case', async () => {
		const { violations } = await mlRuleTest(rule, '<DIV data-lowercase></DIV>');
		expect(violations[0]?.severity).toBe('warning');
		expect(violations[0]?.message).toBe('Tag names of HTML elements should be lowercase');
		expect(violations[0]?.raw).toBe('DIV');
	});

	test('[case-sensitive-tag-name-003] upper case', async () => {
		const { violations } = await mlRuleTest(rule, '<div data-UPPERCASE="value"></div>', {
			rule: {
				severity: 'error',
				value: 'upper',
			},
		});
		expect(violations[0]?.severity).toBe('error');
		expect(violations[0]?.message).toBe('Tag names of HTML elements must be uppercase');
	});

	test('[case-sensitive-tag-name-004] upper case', async () => {
		const { violations } = await mlRuleTest(rule, '<DIV data-uppercase="value"></DIV>', {
			rule: {
				severity: 'error',
				value: 'upper',
			},
		});
		expect(violations.length).toBe(0);
	});

	test('[case-sensitive-tag-name-005] upper case', async () => {
		const { violations } = await mlRuleTest(rule, '<DIV DATA-UPPERCASE="value"></div>', {
			rule: {
				severity: 'error',
				value: 'upper',
			},
		});
		expect(violations.length).toBe(1);
	});

	test('[case-sensitive-tag-name-006] upper case', async () => {
		const { violations } = await mlRuleTest(rule, '<div DATA-UPPERCASE="value"></DIV>', {
			rule: {
				severity: 'error',
				value: 'upper',
			},
		});
		expect(violations.length).toBe(1);
	});

	test('[case-sensitive-tag-name-007] svg', async () => {
		const { violations } = await mlRuleTest(rule, '<svg viewBox="0 0 100 100"><textPath></textPath></svg>');
		expect(violations.length).toBe(0);
	});

	test('[case-sensitive-tag-name-008] custom elements', async () => {
		const { violations } = await mlRuleTest(rule, '<xxx-hoge>lorem</xxx-hoge>');
		expect(violations.length).toBe(0);
	});

	test('[case-sensitive-tag-name-009] no custom elements (Started upper-case)', async () => {
		const { violations } = await mlRuleTest(rule, '<XXX-hoge>lorem</XXX-hoge>');
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 2,
				message: 'Tag names of HTML elements should be lowercase',
				raw: 'XXX-hoge',
			},
			{
				severity: 'warning',
				line: 1,
				col: 16,
				message: 'Tag names of HTML elements should be lowercase',
				raw: '</XXX-hoge>',
			},
		]);
	});

	test('[case-sensitive-tag-name-010] custom elements end tag', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`<MyComponent>
  <h1 X>Hello world!</h1>
</MyComponent>`,
			{
				parser: {
					'.*': '@markuplint/astro-parser',
				},
			},
		);
		expect(violations.length).toBe(0);
	});
});

describe('fix', () => {
	test('[case-sensitive-tag-name-011] upper case', async () => {
		const { fixedCode } = await mlRuleTest(rule, '<DIV data-lowercase></DIV>', undefined, true);
		expect(fixedCode).toBe('<div data-lowercase></div>');
	});
});

test('[case-sensitive-tag-name-012] an element in a foreign namespace is left to the HTML parser, which names it as the standard says whatever case it is written in', async () => {
	const { violations } = await mlRuleTest(rule, '<svg><FOREIGNOBJECT></FOREIGNOBJECT><textPath></textPath></svg>');
	expect(violations).toStrictEqual([]);
});

test('[case-sensitive-tag-name-016] the end tag of an element whose start tag is omitted is fixed at its own name', async () => {
	const code = '<!doctype html><head></head><body></body></HTML>';
	const { violations, fixedCode } = await mlRuleTest(rule, code, undefined, true);
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 42,
			raw: '</HTML>',
			message: 'Tag names of HTML elements should be lowercase',
			fix: { edits: [{ range: [43, 47], text: 'html' }] },
		},
	]);
	expect(fixedCode).toBe('<!doctype html><head></head><body></body></html>');
});

test('[case-sensitive-tag-name-017] of two end tags of `body`, the first one is the end tag of the element', async () => {
	const { violations } = await mlRuleTest(rule, '<!doctype html><html><head></head><body></BODY></body></html>');
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 41,
			raw: '</BODY>',
			message: 'Tag names of HTML elements should be lowercase',
		},
	]);
});

test('[case-sensitive-tag-name-018] of two end tags of `body`, the second one is not the end tag of the element that is checked', async () => {
	const { violations } = await mlRuleTest(rule, '<!doctype html><html><head></head><body></body></BODY></html>');
	expect(violations).toStrictEqual([]);
});

test.each([
	'<TABLE><TR><TD>a</TD></TR></TABLE>',
	'<HTML><BODY>a</BODY></HTML>',
	'<!DOCTYPE HTML><TITLE>a</TITLE><P>b</P>',
	'<TITLE>a</TITLE><P>b</P></body></HTML>',
])('[case-sensitive-tag-name-019] the start tag that is omitted has no name to report: %s', async code => {
	const { violations, fixedCode } = await mlRuleTest(rule, code, { rule: 'upper' as const }, true);
	expect(violations).toStrictEqual([]);
	expect(fixedCode).toBe(code);
});

test.each([
	[
		'<div><p></p></div>',
		{ rule: 'lower' as const, childNodeRule: [{ selector: '*', rule: 'upper' as const }] },
		[
			{
				severity: 'warning',
				message: 'Tag names of HTML elements should be uppercase',
				line: 1,
				col: 7,
				raw: 'p',
			},
			{
				severity: 'warning',
				message: 'Tag names of HTML elements should be uppercase',
				line: 1,
				col: 9,
				raw: '</p>',
			},
		],
	],
	[
		'<div><p></p></div>',
		{ rule: 'lower' as const, childNodeRule: [{ selector: 'div', rule: 'upper' as const }] },
		[
			{
				severity: 'warning',
				message: 'Tag names of HTML elements should be uppercase',
				line: 1,
				col: 7,
				raw: 'p',
			},
			{
				severity: 'warning',
				message: 'Tag names of HTML elements should be uppercase',
				line: 1,
				col: 9,
				raw: '</p>',
			},
		],
	],
	[
		'<div><p></p></div>',
		{ rule: 'lower' as const, childNodeRule: [{ selector: ':where(div)', rule: 'upper' as const }] },
		[
			{
				severity: 'warning',
				message: 'Tag names of HTML elements should be uppercase',
				line: 1,
				col: 7,
				raw: 'p',
			},
			{
				severity: 'warning',
				message: 'Tag names of HTML elements should be uppercase',
				line: 1,
				col: 9,
				raw: '</p>',
			},
		],
	],
])(
	'[case-sensitive-tag-name-020] childNodeRules win over rules whatever the selector is: %s %j',
	async (code, config, expected) => {
		const { violations } = await mlRuleTest(rule, code, config);
		expect(violations).toStrictEqual(expected);
	},
);

test('[case-sensitive-tag-name-021] the end tag in each branch of a template language', async () => {
	const code = '<p><% if (a) { %>b</P><% } else { %>c</P><% } %>';
	const parser = { '.*': '@markuplint/ejs-parser' };
	const { violations } = await mlRuleTest(rule, code, { parser });
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 19,
			message: 'Tag names of HTML elements should be lowercase',
			raw: '</P>',
		},
		{
			severity: 'warning',
			line: 1,
			col: 38,
			message: 'Tag names of HTML elements should be lowercase',
			raw: '</P>',
		},
	]);
	expect((await mlRuleTest(rule, code, { rule: true, parser }, true)).fixedCode).toBe(
		'<p><% if (a) { %>b</p><% } else { %>c</p><% } %>',
	);
});

test('[case-sensitive-tag-name-024] what a tag of a template language has in it is in the `svg` that it renders', async () => {
	const lint = async (code: string, selector: string) =>
		(await mlRuleTest(rule, code, { pretenders: { data: [{ selector, as: 'svg' }] } })).violations.map(
			({ col, raw }) => ({ col, raw }),
		);
	const reports = [
		{ col: 11, raw: 'Path' },
		{ col: 16, raw: '</Path>' },
	];
	expect(await lint('<my:icon><Path></Path></my:icon>', 'my\\:icon')).toStrictEqual([]);
	expect(await lint('<my:icon><Path></Path></my:icon>', 'other')).toStrictEqual(reports);
});

test('[case-sensitive-tag-name-025] the name of an `image`, which the HTML parser makes an `img`, is the one that is written', async () => {
	const raws = async (code: string) => (await mlRuleTest(rule, code)).violations.map(({ raw }) => raw);
	expect(await raws('<div><IMAGE src="a"></div>')).toStrictEqual(['IMAGE']);
	expect(await raws('<div><image src="a"></div>')).toStrictEqual([]);
});
