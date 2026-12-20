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
			message: 'The "title" element should be before the "meta" element',
			raw: '<meta charSet="utf-8" />',
		},
	]);
	expect(fixedCode).toBe(code);
});
