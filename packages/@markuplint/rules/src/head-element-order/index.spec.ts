import { mlRuleTest } from 'markuplint';
import { describe, test, expect } from 'vitest';

import rule from './index.js';

describe('verify', () => {
	test('[head-element-order-001] correct order: no violations', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<html><head><meta charset="UTF-8"><title>Title</title><link rel="stylesheet" href="style.css"></head><body></body></html>',
			{
				rule: {
					value: ['meta[charset]', 'title', 'link'],
				},
			},
		);
		expect(violations).toHaveLength(0);
	});

	test('[head-element-order-002] wrong order: title before meta[charset]', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<html><head><title>Title</title><meta charset="UTF-8"></head><body></body></html>',
			{
				rule: {
					value: ['meta[charset]', 'title', 'link'],
				},
			},
		);
		expect(violations).toHaveLength(2);
	});

	test('[head-element-order-003] empty head: no violations', async () => {
		const { violations } = await mlRuleTest(rule, '<html><head></head><body></body></html>', {
			rule: {
				value: ['meta[charset]', 'title'],
			},
		});
		expect(violations).toHaveLength(0);
	});

	test('[head-element-order-004] no head: no violations', async () => {
		const { violations } = await mlRuleTest(rule, '<html><body></body></html>', {
			rule: {
				value: ['meta[charset]', 'title'],
			},
		});
		expect(violations).toHaveLength(0);
	});

	test('[head-element-order-005] single child: no violations', async () => {
		const { violations } = await mlRuleTest(rule, '<html><head><title>Title</title></head><body></body></html>', {
			rule: {
				value: ['meta[charset]', 'title'],
			},
		});
		expect(violations).toHaveLength(0);
	});

	test('[head-element-order-006] unmatched elements go to the end', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<html><head><meta charset="UTF-8"><title>Title</title><base href="/"></head><body></body></html>',
			{
				rule: {
					value: ['meta[charset]', 'title'],
				},
			},
		);
		expect(violations).toHaveLength(0);
	});

	test('[head-element-order-007] unmatched element before matched: violation', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<html><head><base href="/"><meta charset="UTF-8"><title>Title</title></head><body></body></html>',
			{
				rule: {
					value: ['meta[charset]', 'title'],
				},
			},
		);
		expect(violations).toHaveLength(3);
	});

	test('[head-element-order-008] same group preserves source order', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<html><head><link rel="stylesheet" href="a.css"><link rel="stylesheet" href="b.css"></head><body></body></html>',
			{
				rule: {
					value: ['link'],
				},
			},
		);
		expect(violations).toHaveLength(0);
	});

	test('[head-element-order-009] selector conflict: more specific selector wins by position', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width"></head><body></body></html>',
			{
				rule: {
					value: ['meta[charset]', 'meta'],
				},
			},
		);
		expect(violations).toHaveLength(0);
	});

	test('[head-element-order-010] selector conflict: meta[charset] matched before meta', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<html><head><meta name="viewport" content="width=device-width"><meta charset="UTF-8"></head><body></body></html>',
			{
				rule: {
					value: ['meta[charset]', 'meta'],
				},
			},
		);
		expect(violations).toHaveLength(2);
	});

	test('[head-element-order-011] custom order setting', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<html><head><title>Title</title><meta charset="UTF-8"></head><body></body></html>',
			{
				rule: {
					value: ['title', 'meta[charset]'],
				},
			},
		);
		expect(violations).toHaveLength(0);
	});

	test('[head-element-order-012] severity setting', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<html><head><title>Title</title><meta charset="UTF-8"></head><body></body></html>',
			{
				rule: {
					severity: 'error',
					value: ['meta[charset]', 'title'],
				},
			},
		);
		expect(violations).toHaveLength(2);
		expect(violations[0]!.severity).toBe('error');
		expect(violations[0]!.message).toBe('The "meta" element must be before the "title" element');
	});
});

describe('default value', () => {
	test('[head-element-order-013] correct order with default value', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<html><head><meta charset="UTF-8"><meta http-equiv="X-UA-Compatible" content="IE=edge"><meta name="viewport" content="width=device-width"><title>Title</title><meta name="description" content="Desc"><link rel="stylesheet" href="style.css"></head><body></body></html>',
		);
		expect(violations).toHaveLength(0);
	});

	test('[head-element-order-014] wrong order with default value', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<html><head><title>Title</title><meta charset="UTF-8"></head><body></body></html>',
		);
		expect(violations.length).toBeGreaterThan(0);
	});
});

describe('selector conflict', () => {
	test('[head-element-order-015] link[rel="stylesheet"] and link: specific selector wins', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<html><head><link rel="stylesheet" href="a.css"><link rel="icon" href="favicon.ico"></head><body></body></html>',
			{
				rule: {
					value: ['link[rel="stylesheet"]', 'link'],
				},
			},
		);
		expect(violations).toHaveLength(0);
	});

	test('[head-element-order-016] link[rel="stylesheet"] and link: wrong order', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<html><head><link rel="icon" href="favicon.ico"><link rel="stylesheet" href="a.css"></head><body></body></html>',
			{
				rule: {
					value: ['link[rel="stylesheet"]', 'link'],
				},
			},
		);
		expect(violations).toHaveLength(2);
	});

	test('[head-element-order-017] object entry and string entry coexistence', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<html><head><meta name="author" content="Test"><meta name="description" content="Desc"><meta charset="UTF-8"></head><body></body></html>',
			{
				rule: {
					value: ['meta[charset]', { selector: 'meta', order: 'alphabetical', attr: 'name' }],
				},
			},
		);
		expect(violations).toHaveLength(3);
	});

	test('[head-element-order-018] elements matching no selector go to the end', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<html><head><meta charset="UTF-8"><title>Title</title><base href="/"><noscript>No JS</noscript></head><body></body></html>',
			{
				rule: {
					value: ['meta[charset]', 'title'],
				},
			},
		);
		expect(violations).toHaveLength(0);
	});
});

describe('alphabetical sort', () => {
	test('[head-element-order-019] correct alphabetical order', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<html><head><meta name="author" content="Test"><meta name="description" content="Desc"><meta name="viewport" content="width=device-width"></head><body></body></html>',
			{
				rule: {
					value: [{ selector: 'meta', order: 'alphabetical', attr: 'name' }],
				},
			},
		);
		expect(violations).toHaveLength(0);
	});

	test('[head-element-order-020] wrong alphabetical order', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<html><head><meta name="viewport" content="width=device-width"><meta name="author" content="Test"><meta name="description" content="Desc"></head><body></body></html>',
			{
				rule: {
					value: [{ selector: 'meta', order: 'alphabetical', attr: 'name' }],
				},
			},
		);
		expect(violations).toHaveLength(3);
	});

	test('[head-element-order-021] elements without attr come first', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<html><head><meta charset="UTF-8"><meta name="author" content="Test"><meta name="description" content="Desc"></head><body></body></html>',
			{
				rule: {
					value: [{ selector: 'meta', order: 'alphabetical', attr: 'name' }],
				},
			},
		);
		expect(violations).toHaveLength(0);
	});

	test('[head-element-order-022] stable sort: same attr value preserves source order', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<html><head><meta name="author" content="Alice"><meta name="author" content="Bob"></head><body></body></html>',
			{
				rule: {
					value: [{ selector: 'meta', order: 'alphabetical', attr: 'name' }],
				},
			},
		);
		expect(violations).toHaveLength(0);
	});

	test('[head-element-order-023] alphabetical without attr: falls back to source order', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<html><head><meta name="b"><meta name="a"></head><body></body></html>',
			{
				rule: {
					value: [{ selector: 'meta', order: 'alphabetical' }],
				},
			},
		);
		expect(violations).toHaveLength(0);
	});
});

describe('i18n', () => {
	test('[head-element-order-024] English message', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<html><head><title>Title</title><meta charset="UTF-8"></head><body></body></html>',
			{
				rule: {
					value: ['meta[charset]', 'title'],
				},
			},
		);
		expect(violations[0]!.message).toBe('The "meta" element should be before the "title" element');
	});

	test('[head-element-order-025] Japanese message', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<html><head><title>Title</title><meta charset="UTF-8"></head><body></body></html>',
			{
				rule: {
					value: ['meta[charset]', 'title'],
				},
			},
			false,
			'ja',
		);
		expect(violations[0]!.message).toBe('要素「meta」は要素「title」より前にしたほうがよいです');
	});
});

describe('fix', () => {
	test('[head-element-order-026] basic swap: title and meta[charset]', async () => {
		const { fixedCode } = await mlRuleTest(
			rule,
			'<html><head><title>Title</title><meta charset="UTF-8"></head><body></body></html>',
			{
				rule: {
					value: ['meta[charset]', 'title'],
				},
			},
			true,
		);
		expect(fixedCode).toBe('<html><head><meta charset="UTF-8"><title>Title</title></head><body></body></html>');
	});

	test('[head-element-order-027] multiple elements reorder', async () => {
		const { fixedCode } = await mlRuleTest(
			rule,
			'<html><head><script src="app.js"></script><title>Title</title><meta charset="UTF-8"></head><body></body></html>',
			{
				rule: {
					value: ['meta[charset]', 'title', 'script'],
				},
			},
			true,
		);
		expect(fixedCode).toBe(
			'<html><head><meta charset="UTF-8"><title>Title</title><script src="app.js"></script></head><body></body></html>',
		);
	});

	test('[head-element-order-028] preserve indentation', async () => {
		const { fixedCode } = await mlRuleTest(
			rule,
			`<html>
<head>
	<title>Title</title>
	<meta charset="UTF-8">
</head>
<body></body>
</html>`,
			{
				rule: {
					value: ['meta[charset]', 'title'],
				},
			},
			true,
		);
		expect(fixedCode).toBe(`<html>
<head>
	<meta charset="UTF-8">
	<title>Title</title>
</head>
<body></body>
</html>`);
	});

	test('[head-element-order-029] alphabetical sort fix', async () => {
		const { fixedCode } = await mlRuleTest(
			rule,
			'<html><head><meta name="viewport" content="width=device-width"><meta name="author" content="Test"><meta name="description" content="Desc"></head><body></body></html>',
			{
				rule: {
					value: [{ selector: 'meta', order: 'alphabetical', attr: 'name' }],
				},
			},
			true,
		);
		expect(fixedCode).toBe(
			'<html><head><meta name="author" content="Test"><meta name="description" content="Desc"><meta name="viewport" content="width=device-width"></head><body></body></html>',
		);
	});

	test('[head-element-order-030] already correct order: no change', async () => {
		const source = '<html><head><meta charset="UTF-8"><title>Title</title></head><body></body></html>';
		const { fixedCode } = await mlRuleTest(
			rule,
			source,
			{
				rule: {
					value: ['meta[charset]', 'title'],
				},
			},
			true,
		);
		expect(fixedCode).toBe(source);
	});

	test('[head-element-order-031] reorder elements with child content (script/style)', async () => {
		const { fixedCode } = await mlRuleTest(
			rule,
			'<html><head><script>console.log("hello")</script><meta charset="UTF-8"></head><body></body></html>',
			{
				rule: {
					value: ['meta[charset]', 'script'],
				},
			},
			true,
		);
		expect(fixedCode).toBe(
			'<html><head><meta charset="UTF-8"><script>console.log("hello")</script></head><body></body></html>',
		);
	});

	test('[head-element-order-032] fix: head without explicit close tag', async () => {
		const { fixedCode } = await mlRuleTest(
			rule,
			'<html><head><title>Title</title><meta charset="UTF-8"><body></body></html>',
			{
				rule: {
					value: ['meta[charset]', 'title'],
				},
			},
			true,
		);
		expect(fixedCode).toBe('<html><head><meta charset="UTF-8"><title>Title</title><body></body></html>');
	});

	test('[head-element-order-033] fix: the end tag of a head whose start tag is omitted stays where it is', async () => {
		const { fixedCode } = await mlRuleTest(
			rule,
			'<!doctype html><title>Title</title><meta charset="UTF-8"></head><body></body>',
			{
				rule: {
					value: ['meta[charset]', 'title'],
				},
			},
			true,
		);
		expect(fixedCode).toBe('<!doctype html><meta charset="UTF-8"><title>Title</title></head><body></body>');
	});
});

test('[head-element-order-034] a prop that a component whose `as` attribute names the element may take for itself is not judged', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<html><head><title>t</title><M as="meta" name="viewport" /></head></html>',
		{ parser: { '.*': '@markuplint/jsx-parser' } },
	);
	expect(violations).toStrictEqual([]);
});

test('[head-element-order-035] an attribute that a spread may set is not read as absent', async () => {
	const { violations } = await mlRuleTest(rule, '<html><head><meta {...props} /><title>t</title></head></html>', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([]);
});

test('[head-element-order-036] an attribute that is known only when it is rendered does not decide the place of the element', async () => {
	const { violations } = await mlRuleTest(rule, '<html><head><meta name={name} /><title>t</title></head></html>', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([]);
});

test('[head-element-order-037] a prop that a component whose `as` attribute names the element may take for itself does not decide the entry that the element matches', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<html><head><title>t</title><M as="meta" charSet="utf-8" /></head></html>',
		{ parser: { '.*': '@markuplint/jsx-parser' } },
	);
	expect(violations).toStrictEqual([]);
});

test('[head-element-order-038] the children whose place is known are judged beside one whose place is not, with no fix', async () => {
	const code = '<html><head><meta name={name} /><title>t</title><meta charSet="utf-8" /></head></html>';
	const { violations, fixedCode } = await mlRuleTest(
		rule,
		code,
		{ parser: { '.*': '@markuplint/jsx-parser' } },
		true,
	);
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 33,
			message: 'The "meta" element should be before the "title" element',
			raw: '<title>',
		},
		{
			severity: 'warning',
			line: 1,
			col: 49,
			message: 'The "meta" element should be before the "title" element',
			raw: '<meta charSet="utf-8" />',
		},
	]);
	expect(fixedCode).toBe(code);
});

test.each([
	[
		'<html><head><title class="x">a</title><meta charset="utf-8"></head><body></body></html>',
		{ rule: true, nodeRule: [{ selector: '.x', rule: false }] },
		[
			{
				severity: 'warning',
				message: 'The "meta" element should be before the "title" element',
				line: 1,
				col: 39,
				raw: '<meta charset="utf-8">',
			},
		],
	],
	[
		'<html><head><title>a</title><meta charset="utf-8"></head><body></body></html>',
		{ rule: true, nodeRule: [{ selector: 'head', rule: false }] },
		[],
	],
	[
		'<html><head><title>a</title><meta charset="utf-8"></head><body></body></html>',
		{ rule: false, nodeRule: [{ selector: 'head', rule: { severity: 'error' as const } }] },
		[
			{
				severity: 'error',
				message: 'The "meta" element must be before the "title" element',
				line: 1,
				col: 13,
				raw: '<title>',
			},
			{
				severity: 'error',
				message: 'The "meta" element must be before the "title" element',
				line: 1,
				col: 29,
				raw: '<meta charset="utf-8">',
			},
		],
	],
])(
	'[head-element-order-039] nodeRules turn the rule off for a child or the head: %s %j',
	async (code, config, expected) => {
		const { violations } = await mlRuleTest(rule, code, config);
		expect(violations).toStrictEqual(expected);
	},
);

test('[head-element-order-040] the message says which one is to be the former, for each that is not in its place', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<html><head><script></script><title>a</title><link rel="a" href="a"><meta charset="utf-8"></head><body></body></html>',
		{ rule: true },
	);
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			message: 'The "meta" element should be before the "script" element',
			line: 1,
			col: 13,
			raw: '<script>',
		},
		{
			severity: 'warning',
			message: 'The "meta" element should be before the "script" element',
			line: 1,
			col: 69,
			raw: '<meta charset="utf-8">',
		},
	]);
});

test('[head-element-order-041] base is before the elements that take a URL, by default', async () => {
	const code =
		'<html><head><meta charset="utf-8"><title>a</title><link rel="a" href="a"><base href="/"></head><body></body></html>';
	const { violations } = await mlRuleTest(rule, code, { rule: true });
	const { fixedCode } = await mlRuleTest(rule, code, { rule: true }, true);
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			message: 'The "base" element should be before the "link" element',
			line: 1,
			col: 51,
			raw: '<link rel="a" href="a">',
		},
		{
			severity: 'warning',
			message: 'The "base" element should be before the "link" element',
			line: 1,
			col: 74,
			raw: '<base href="/">',
		},
	]);
	expect(fixedCode).toBe(
		'<html><head><meta charset="utf-8"><title>a</title><base href="/"><link rel="a" href="a"></head><body></body></html>',
	);
});

test.each([
	[
		'<html><head><title>a</title><link rel="a" href="a"><meta charset="utf-8"></head><body></body></html>',
		{ rule: true },
		[
			{
				severity: 'warning',
				message: 'The "meta" element should be before the "title" element',
				line: 1,
				col: 13,
				raw: '<title>',
			},
			{
				severity: 'warning',
				message: 'The "meta" element should be before the "link" element',
				line: 1,
				col: 29,
				raw: '<link rel="a" href="a">',
			},
			{
				severity: 'warning',
				message: 'The "meta" element should be before the "title" element',
				line: 1,
				col: 52,
				raw: '<meta charset="utf-8">',
			},
		],
	],
	[
		'<html><head><script></script><meta charset="utf-8"><title>a</title><link rel="a" href="a"></head><body></body></html>',
		{ rule: true },
		[
			{
				severity: 'warning',
				message: 'The "link" element should be before the "script" element',
				line: 1,
				col: 13,
				raw: '<script>',
			},
			{
				severity: 'warning',
				message: 'The "meta" element should be before the "script" element',
				line: 1,
				col: 30,
				raw: '<meta charset="utf-8">',
			},
			{
				severity: 'warning',
				message: 'The "title" element should be before the "script" element',
				line: 1,
				col: 52,
				raw: '<title>',
			},
			{
				severity: 'warning',
				message: 'The "link" element should be before the "script" element',
				line: 1,
				col: 68,
				raw: '<link rel="a" href="a">',
			},
		],
	],
])(
	'[head-element-order-042] the message says an order that the markup does not have: %s %j',
	async (code, config, expected) => {
		const { violations } = await mlRuleTest(rule, code, config);
		expect(violations).toStrictEqual(expected);
	},
);

test.each([
	[
		'<html><head><meta name="b"><meta name="a"></head><body></body></html>',
		{ rule: { value: [{ selector: 'meta[name]', order: 'alphabetical' as const, attr: 'name' }] } },
		[
			{
				severity: 'warning',
				message: 'The "<meta name="a">" tag should be before the "<meta name="b">" tag',
				line: 1,
				col: 13,
				raw: '<meta name="b">',
			},
			{
				severity: 'warning',
				message: 'The "<meta name="a">" tag should be before the "<meta name="b">" tag',
				line: 1,
				col: 28,
				raw: '<meta name="a">',
			},
		],
	],
])(
	'[head-element-order-043] the message tells two elements of the same name apart: %s %j',
	async (code, config, expected) => {
		const { violations } = await mlRuleTest(rule, code, config);
		expect(violations).toStrictEqual(expected);
	},
);

test('[head-element-order-044] no fix is given when it would move a child that nodeRules turn the rule off for', async () => {
	const code =
		'<html><head><script></script><title class="x">a</title><meta charset="utf-8"></head><body></body></html>';
	const nodeRule = [{ selector: '.x', rule: false }];
	expect((await mlRuleTest(rule, code, { rule: true }, true)).fixedCode).not.toBe(code);
	expect((await mlRuleTest(rule, code, { rule: true, nodeRule }, true)).fixedCode).toBe(code);
});

test.each([
	[
		'<html><head><title>a</title><meta charset="utf-8"></head><body><p class="z"></p></body></html>',
		{ rule: false, nodeRule: [{ selector: '.z', rule: true }] },
		[],
	],
])(
	'[head-element-order-045] nothing is reported when nodeRules turn the rule on for another element only: %s %j',
	async (code, config, expected) => {
		const { violations } = await mlRuleTest(rule, code, config);
		expect(violations).toStrictEqual(expected);
	},
);

test('[head-element-order-046] children in the branches of a template language', async () => {
	const lint = async (content: string, fix = false) =>
		await mlRuleTest(
			rule,
			`<html><head>${content}</head><body></body></html>`,
			{ parser: { '.*': '@markuplint/ejs-parser' } },
			fix,
		);
	const title = '<title>a</title>';
	const charset = '<meta charset="utf-8">';

	// Those of two branches are in no order
	expect((await lint(`<% if (a) { %>${title}<% } else { %>${charset}<% } %>`)).violations).toStrictEqual([]);
	// No fix is given, as it would take the child out of its branch
	const code = `${title}<% if (a) { %>${charset}<% } %>`;
	expect((await lint(code)).violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 13,
			message: 'The "meta" element should be before the "title" element',
			raw: '<title>',
		},
		{
			severity: 'warning',
			line: 1,
			col: 43,
			message: 'The "meta" element should be before the "title" element',
			raw: '<meta charset="utf-8">',
		},
	]);
	expect((await lint(code, true)).fixedCode).toBe(`<html><head>${code}</head><body></body></html>`);
});

test.each([
	['pug', 'html\n  head\n    +seo("a")\n    title a\n  body'],
	['pug', 'html\n  head\n    #{tag}\n    title a\n  body'],
	['svelte', '<html><head><svelte:component this={Seo} /><title>a</title></head><body></body></html>'],
	['jsx', '<html><head><Seo /><title>a</title></head><body></body></html>'],
])(
	'[head-element-order-047] an element or a component whose element is not told has no place of its own: %s %j',
	async (language, code) => {
		const parser = { '.*': `@markuplint/${language}-parser` };
		const { violations, fixedCode } = await mlRuleTest(rule, code, { rule: true, parser }, true);
		expect(violations).toStrictEqual([]);
		expect(fixedCode).toBe(code);
	},
);

test('[head-element-order-048] a component has the place of the entry that names it', async () => {
	const { violations } = await mlRuleTest(rule, '<html><head><Seo /><title>a</title></head><body></body></html>', {
		rule: { value: ['title', 'Seo'] },
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			message: 'The "title" element should be before the "Seo" element',
			line: 1,
			col: 13,
			raw: '<Seo />',
		},
		{
			severity: 'warning',
			message: 'The "title" element should be before the "Seo" element',
			line: 1,
			col: 20,
			raw: '<title>',
		},
	]);
});

test.each([
	'<html><head><title>x</title><meta charset="utf-8"></head><script>a</script><body>b</body></html>',
	'<html><head><script>a</script><title>x</title></head>\n<meta charset="utf-8">\n<body>b</body></html>',
])('[head-element-order-049] what is written after `head` is not written twice: %s', async code => {
	expect((await mlRuleTest(rule, code)).violations.length).toBeGreaterThan(0);
	expect((await mlRuleTest(rule, code, undefined, true)).fixedCode).toBe(code);
});
