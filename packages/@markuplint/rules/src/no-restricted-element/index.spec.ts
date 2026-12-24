import { mlRuleTest } from 'markuplint';
import { test, expect } from 'vitest';

import rule from './index.js';

test('[no-restricted-element-001] specifies to global rule', async () => {
	const { violations } = await mlRuleTest(rule, '<div><hgroup><h1>Heading</h1></hgroup></div>', {
		rule: ['hgroup'],
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 6,
			raw: '<hgroup>',
			message: 'The "hgroup" element is disallowed',
		},
	]);
});

test('[no-restricted-element-002] an element in the content of a template is restricted', async () => {
	const { violations } = await mlRuleTest(rule, '<template><div><hgroup><h1>Heading</h1></hgroup></div></template>', {
		rule: ['hgroup'],
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 16,
			raw: '<hgroup>',
			message: 'The "hgroup" element is disallowed',
		},
	]);
});

test('[no-restricted-element-003] an element in a declarative shadow root is restricted', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<div><template shadowrootmode="open"><hgroup><h1>Heading</h1></hgroup></template></div>',
		{
			rule: ['hgroup'],
		},
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 38,
			raw: '<hgroup>',
			message: 'The "hgroup" element is disallowed',
		},
	]);
});

test('[no-restricted-element-004] the template element that a declarative shadow root is attached to is restricted too', async () => {
	const { violations } = await mlRuleTest(rule, '<div><template shadowrootmode="open"></template></div>', {
		rule: ['template'],
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 6,
			raw: '<template shadowrootmode="open">',
			message: 'The "template" element is disallowed',
		},
	]);
});

test('[no-restricted-element-005] a node rule restricts what is in the content of a template in the element', async () => {
	const { violations } = await mlRuleTest(rule, '<h1><template><small>Sub-title</small></template></h1>', {
		nodeRule: [
			{
				selector: 'h1, h2, h3, h4, h5, h6',
				rule: ['small'],
			},
		],
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 15,
			raw: '<small>',
			message: 'The "small" element is disallowed',
		},
	]);
});

test('[no-restricted-element-006] an element is reported once when elements that the node rule applies to are nested', async () => {
	const { violations } = await mlRuleTest(rule, '<div><div><template><p></p></template></div></div>', {
		nodeRule: [
			{
				selector: 'div',
				rule: ['p'],
			},
		],
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 21,
			raw: '<p>',
			message: 'The "p" element is disallowed',
		},
	]);
});

test('[no-restricted-element-007] specifies to node rule', async () => {
	const { violations } = await mlRuleTest(rule, '<h1><span>Title</span><small>Sub-title</small></h1>', {
		nodeRule: [
			{
				selector: 'h1, h2, h3, h4, h5, h6',
				rule: ['small'],
			},
		],
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 23,
			raw: '<small>',
			message: 'The "small" element is disallowed',
		},
	]);
});

test('[no-restricted-element-008] Recommend', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				'<details><summary><label id="foo">foo</label></summary><input id="foo"/></details>',
				{
					nodeRule: [
						{
							selector: 'summary',
							rule: ['label'],
						},
					],
				},
			)
		).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 19,
			raw: '<label id="foo">',
			message: 'The "label" element is disallowed',
		},
	]);

	expect(
		(
			await mlRuleTest(
				rule,
				'<details><summary><label id="foo">foo</label></summary><input id="foo"/></details>',
				{
					nodeRule: [
						{
							selector: 'summary',
							rule: [':model(interactive)'],
						},
					],
				},
			)
		).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 19,
			raw: '<label id="foo">',
			message: 'The ":model(interactive)" element is disallowed',
		},
	]);
});

test('[no-restricted-element-009] base after link via sibling selector', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<head><meta charset="UTF-8"><link rel="stylesheet" href="a.css"><base href="/"></head>',
		{ rule: [':is(link, script) ~ base'] },
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 65,
			raw: '<base href="/">',
			message: 'The ":is(link, script) ~ base" element is disallowed',
		},
	]);
});

test('[no-restricted-element-010] base after script via sibling selector', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<head><meta charset="UTF-8"><script src="a.js"></script><base href="/"></head>',
		{ rule: [':is(link, script) ~ base'] },
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 57,
			raw: '<base href="/">',
			message: 'The ":is(link, script) ~ base" element is disallowed',
		},
	]);
});

test('[no-restricted-element-011] base after link on a later line reports the base line/col', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<head>\n  <meta charset="UTF-8">\n  <link rel="stylesheet" href="a.css">\n  <base href="/">\n</head>',
		{ rule: [':is(link, script) ~ base'] },
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 4,
			col: 3,
			raw: '<base href="/">',
			message: 'The ":is(link, script) ~ base" element is disallowed',
		},
	]);
});

test('[no-restricted-element-012] base after script[type="module"] via sibling selector', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<head><meta charset="UTF-8"><script type="module" src="a.js"></script><base href="/"></head>',
		{ rule: [':is(link, script) ~ base'] },
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 71,
			raw: '<base href="/">',
			message: 'The ":is(link, script) ~ base" element is disallowed',
		},
	]);
});

test('[no-restricted-element-013] base after script[type="importmap"] via sibling selector', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<head><meta charset="UTF-8"><script type="importmap">{}</script><base href="/"></head>',
		{ rule: [':is(link, script) ~ base'] },
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 65,
			raw: '<base href="/">',
			message: 'The ":is(link, script) ~ base" element is disallowed',
		},
	]);
});

test('[no-restricted-element-014] base before link and script is valid', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<head><meta charset="UTF-8"><base href="/"><link rel="stylesheet" href="a.css"><script src="a.js"></script></head>',
		{ rule: [':is(link, script) ~ base'] },
	);
	expect(violations).toStrictEqual([]);
});

test('[no-restricted-element-015] base after non-URL-taking elements (title, style, meta) is valid', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<head><meta charset="UTF-8"><title>t</title><style>p{color:red}</style><base href="/"></head>',
		{ rule: [':is(link, script) ~ base'] },
	);
	expect(violations).toStrictEqual([]);
});

test('[no-restricted-element-016] duplicate meta charset via sibling selector', async () => {
	const { violations } = await mlRuleTest(rule, '<head><meta charset="UTF-8"><meta charset="UTF-8"></head>', {
		rule: ['meta[charset] ~ meta[charset]'],
	});
	expect(violations).toStrictEqual([
		expect.objectContaining({
			severity: 'error',
			col: 29,
			raw: '<meta charset="UTF-8">',
			message: 'The "meta[charset] ~ meta[charset]" element is disallowed',
		}),
	]);
});

test('[no-restricted-element-017] single meta charset is valid', async () => {
	const { violations } = await mlRuleTest(rule, '<head><meta charset="UTF-8"><title>test</title></head>', {
		rule: ['meta[charset] ~ meta[charset]'],
	});
	expect(violations).toStrictEqual([]);
});

test('[no-restricted-element-018] duplicate meta description via sibling selector', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<head><meta name="description" content="a"><meta name="description" content="b"></head>',
		{ rule: ['meta[name="description" i] ~ meta[name="description" i]'] },
	);
	expect(violations).toStrictEqual([
		expect.objectContaining({
			severity: 'error',
			raw: '<meta name="description" content="b">',
		}),
	]);
});

test('[no-restricted-element-019] single meta description is valid', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<head><meta name="description" content="page desc"><title>test</title></head>',
		{ rule: ['meta[name="description" i] ~ meta[name="description" i]'] },
	);
	expect(violations).toStrictEqual([]);
});

test('[no-restricted-element-020] meta charset and http-equiv content-type coexistence', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<head><meta charset="UTF-8"><meta http-equiv="content-type" content="text/html; charset=UTF-8"></head>',
		{
			rule: [
				'meta[charset] ~ meta[http-equiv="content-type" i]',
				'meta[http-equiv="content-type" i] ~ meta[charset]',
			],
		},
	);
	expect(violations).toStrictEqual([
		expect.objectContaining({
			severity: 'error',
			raw: '<meta http-equiv="content-type" content="text/html; charset=UTF-8">',
		}),
	]);
});

test('[no-restricted-element-021] http-equiv content-type before charset coexistence', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<head><meta http-equiv="content-type" content="text/html; charset=UTF-8"><meta charset="UTF-8"></head>',
		{
			rule: [
				'meta[charset] ~ meta[http-equiv="content-type" i]',
				'meta[http-equiv="content-type" i] ~ meta[charset]',
			],
		},
	);
	expect(violations).toStrictEqual([
		expect.objectContaining({
			severity: 'error',
			raw: '<meta charset="UTF-8">',
		}),
	]);
});

test('[no-restricted-element-022] meta charset alone without http-equiv is valid', async () => {
	const { violations } = await mlRuleTest(rule, '<head><meta charset="UTF-8"><title>test</title></head>', {
		rule: [
			'meta[charset] ~ meta[http-equiv="content-type" i]',
			'meta[http-equiv="content-type" i] ~ meta[charset]',
		],
	});
	expect(violations).toStrictEqual([]);
});

test('[no-restricted-element-023] meta description case insensitive match', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<head><meta name="Description" content="a"><meta name="description" content="b"></head>',
		{ rule: ['meta[name="description" i] ~ meta[name="description" i]'] },
	);
	expect(violations).toStrictEqual([
		expect.objectContaining({
			severity: 'error',
			raw: '<meta name="description" content="b">',
		}),
	]);
});

test('[no-restricted-element-024] reasonOnly replaces the selector-based message with reason', async () => {
	const { violations } = await mlRuleTest(rule, '<head><meta charset="UTF-8"><meta charset="UTF-8"></head>', {
		rule: {
			value: ['meta[charset] ~ meta[charset]'],
			reason: 'More than one meta charset is disallowed',
			reasonOnly: true,
		},
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 29,
			raw: '<meta charset="UTF-8">',
			message: 'More than one meta charset is disallowed',
		},
	]);
});

test('[no-restricted-element-025] reason without reasonOnly still appends to the selector-based message', async () => {
	const { violations } = await mlRuleTest(rule, '<head><meta charset="UTF-8"><meta charset="UTF-8"></head>', {
		rule: {
			value: ['meta[charset] ~ meta[charset]'],
			reason: 'More than one meta charset is disallowed',
		},
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 29,
			raw: '<meta charset="UTF-8">',
			message: 'The "meta[charset] ~ meta[charset]" element is disallowed',
			reason: 'More than one meta charset is disallowed',
		},
	]);
});

test('[no-restricted-element-026] node-level severity override on a globally-matched element is respected', async () => {
	const { violations } = await mlRuleTest(rule, '<div><h1><small>Sub-title</small></h1></div>', {
		rule: ['small'],
		nodeRule: [
			{
				selector: 'small',
				rule: {
					severity: 'warning',
				},
			},
		],
	});
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 10,
			raw: '<small>',
			message: 'The "small" element is disallowed',
		},
	]);
});

test('[no-restricted-element-027] reasonOnly without reason falls back to the selector-based message', async () => {
	const { violations } = await mlRuleTest(rule, '<head><meta charset="UTF-8"><meta charset="UTF-8"></head>', {
		rule: {
			value: ['meta[charset] ~ meta[charset]'],
			reasonOnly: true,
		},
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 29,
			raw: '<meta charset="UTF-8">',
			message: 'The "meta[charset] ~ meta[charset]" element is disallowed',
		},
	]);
});

test('[no-restricted-element-028] :model(flow) selects a custom element', async () => {
	const { violations } = await mlRuleTest(rule, '<x-foo></x-foo>', {
		rule: [':model(flow)'],
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			raw: '<x-foo>',
			message: 'The ":model(flow)" element is disallowed',
		},
	]);
});

test('[no-restricted-element-029] :model(phrasing) selects a custom element and a phrasing element, not a flow-only one', async () => {
	const { violations } = await mlRuleTest(rule, '<div></div><x-foo></x-foo><span></span>', {
		rule: [':model(phrasing)'],
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 12,
			raw: '<x-foo>',
			message: 'The ":model(phrasing)" element is disallowed',
		},
		{
			severity: 'error',
			line: 1,
			col: 27,
			raw: '<span>',
			message: 'The ":model(phrasing)" element is disallowed',
		},
	]);
});

test('[no-restricted-element-030] :model(interactive) does not select a custom element', async () => {
	const { violations } = await mlRuleTest(rule, '<x-foo></x-foo>', {
		rule: [':model(interactive)'],
	});
	expect(violations).toStrictEqual([]);
});

test.each([
	[
		'<div><p>a</p></div>',
		{ rule: ['p'], nodeRule: [{ selector: 'div', rule: ['p'] }] },
		[{ severity: 'error', message: 'The "p" element is disallowed', line: 1, col: 6, raw: '<p>' }],
	],
	[
		'<div><section><p>a</p></section></div>',
		{
			nodeRule: [
				{ selector: 'div', rule: { value: ['p'], severity: 'info' as const, reason: 'in div' } },
				{ selector: 'section', rule: { value: ['p'], severity: 'warning' as const, reason: 'in section' } },
			],
			rule: true,
		},
		[
			{
				severity: 'warning',
				message: 'The "p" element is disallowed',
				reason: 'in section',
				line: 1,
				col: 15,
				raw: '<p>',
			},
		],
	],
	[
		'<div><p>a</p></div><p>b</p>',
		{ rule: ['p'], nodeRule: [{ selector: 'div', rule: { severity: 'warning' as const } }] },
		[
			{ severity: 'warning', message: 'The "p" element is disallowed', line: 1, col: 6, raw: '<p>' },
			{ severity: 'error', message: 'The "p" element is disallowed', line: 1, col: 20, raw: '<p>' },
		],
	],
])(
	'[no-restricted-element-031] one element is reported once, with the setting of the innermost element that restricts it: %s %j',
	async (code, config, expected) => {
		const { violations } = await mlRuleTest(rule, code, config);
		expect(violations).toStrictEqual(expected);
	},
);

test.each([
	[
		'<p class="x">a</p><p>b</p>',
		{ rule: ['p'], nodeRule: [{ selector: '.x', rule: false }] },
		[{ severity: 'error', message: 'The "p" element is disallowed', line: 1, col: 19, raw: '<p>' }],
	],
	[
		'<div><p class="x">a</p><p>b</p></div>',
		{
			nodeRule: [
				{ selector: 'div', rule: ['p'] },
				{ selector: '.x', rule: false },
			],
			rule: true,
		},
		[{ severity: 'error', message: 'The "p" element is disallowed', line: 1, col: 24, raw: '<p>' }],
	],
	[
		'<p class="x">a</p>',
		{ rule: ['p'], nodeRule: [{ selector: '.x', rule: { severity: 'warning' as const } }] },
		[{ severity: 'warning', message: 'The "p" element is disallowed', line: 1, col: 1, raw: '<p class="x">' }],
	],
	[
		'<section><h1>a</h1></section>',
		{
			rule: ['section'],
			nodeRule: [
				{
					selector: 'section',
					rule: { value: ['h1'], severity: 'warning' as const, reason: 'no h1 in a section' },
				},
			],
		},
		[
			{ severity: 'error', message: 'The "section" element is disallowed', line: 1, col: 1, raw: '<section>' },
			{
				severity: 'warning',
				message: 'The "h1" element is disallowed',
				reason: 'no h1 in a section',
				line: 1,
				col: 10,
				raw: '<h1>',
			},
		],
	],
])(
	'[no-restricted-element-032] nodeRules for the element that is restricted: %s %j',
	async (code, config, expected) => {
		const { violations } = await mlRuleTest(rule, code, config);
		expect(violations).toStrictEqual(expected);
	},
);

test.each([
	[
		'<template><div><slot></slot></div></template>',
		{ rule: ['slot'], parser: { '.*': '@markuplint/vue-parser' } },
		[{ severity: 'error', message: 'The "slot" element is disallowed', line: 1, col: 16, raw: '<slot>' }],
	],
	[
		'<template><div><slot></slot></div></template>',
		{ nodeRule: [{ selector: 'div', rule: ['slot'] }], parser: { '.*': '@markuplint/vue-parser' }, rule: true },
		[{ severity: 'error', message: 'The "slot" element is disallowed', line: 1, col: 16, raw: '<slot>' }],
	],
	[
		'<div><slot></slot></div>',
		{ rule: ['slot'] },
		[{ severity: 'error', message: 'The "slot" element is disallowed', line: 1, col: 6, raw: '<slot>' }],
	],
	[
		'<div><><p>a</p></></div>',
		{ rule: ['*'], parser: { '.*': '@markuplint/jsx-parser' } },
		[
			{ severity: 'error', message: 'The "*" element is disallowed', line: 1, col: 1, raw: '<div>' },
			{ severity: 'error', message: 'The "*" element is disallowed', line: 1, col: 8, raw: '<p>' },
		],
	],
])(
	'[no-restricted-element-033] a slot of Vue is an element that is written, and a fragment without a name is not: %s %j',
	async (code, config, expected) => {
		const { violations } = await mlRuleTest(rule, code, config);
		expect(violations).toStrictEqual(expected);
	},
);

test('[no-restricted-element-034] the scope of a selector is the element that has the setting', async () => {
	const { violations } = await mlRuleTest(rule, '<div><p>a</p><section><p>b</p></section></div>', {
		nodeRule: [{ selector: 'div', rule: [':scope > p'] }],
		rule: true,
	});
	expect(violations).toStrictEqual([
		{ severity: 'error', message: 'The ":scope > p" element is disallowed', line: 1, col: 6, raw: '<p>' },
	]);
});

test.each([
	['ejs', '<head><% if (a) { %><meta name="b"><% } else { %><meta name="b"><% } %></head>'],
	['vue', '<template><div><meta v-if="a" name="b"><meta v-else name="b"></div></template>'],
	['astro', '<head>{a ? <meta name="b"> : <meta name="b">}</head>'],
])(
	'[no-restricted-element-035] a sibling combinator does not reach an element of another branch: %s %s',
	async (parser, code) => {
		const { violations } = await mlRuleTest(rule, code, {
			parser: { '.*': `@markuplint/${parser}-parser` },
			rule: ['meta[name="b"] ~ meta[name="b"]', 'meta + meta'],
		});
		expect(violations).toStrictEqual([]);
	},
);

test('[no-restricted-element-036] a sibling combinator reaches the elements of a branch from what is after it', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<head><% if (a) { %><meta name="b"><% } else { %><link rel="c"><% } %><meta name="b"></head>',
		{ parser: { '.*': '@markuplint/ejs-parser' }, rule: ['meta[name="b"] ~ meta[name="b"]'] },
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 71,
			message: 'The "meta[name="b"] ~ meta[name="b"]" element is disallowed',
			raw: '<meta name="b">',
		},
	]);
});

test('[no-restricted-element-037] an element of another branch of a condition is no sibling', async () => {
	const disallowed = ['meta[charset] ~ meta[charset]'];
	const jsx = { rule: disallowed, parser: { '.*': '@markuplint/jsx-parser' } };
	const branches = '<head>{a ? <meta charSet="utf-8" /> : <meta charSet="utf-8" />}</head>';
	expect((await mlRuleTest(rule, branches, jsx)).violations).toStrictEqual([]);
	expect(
		(
			await mlRuleTest(rule, '{#if a}<meta charset="utf-8" />{:else}<meta charset="utf-8" />{/if}', {
				rule: disallowed,
				parser: { '.*': '@markuplint/svelte-parser' },
			})
		).violations,
	).toStrictEqual([]);
	// The markup does not tell whether a render has both
	const conditions = '<head>{a && <meta charSet="utf-8" />}{b && <meta charSet="utf-8" />}</head>';
	expect((await mlRuleTest(rule, conditions, jsx)).violations).toStrictEqual([]);
});

test.each([
	['{a && <script src="a.js" />}<base href="/" />', 35],
	['<><script src="a.js" /></><base href="/" />', 33],
	['<Scripts /><base href="/" />', 18],
	['<title>a</title><Base />', undefined],
	['<script src="a.js" /><Base />', 28],
])(
	'[no-restricted-element-038] what a condition, a fragment or a component renders is a sibling of what is around it: %s',
	async (code, col) => {
		const { violations } = await mlRuleTest(rule, `<head>${code}</head>`, {
			rule: ['script ~ base'],
			parser: { '.*': '@markuplint/jsx-parser' },
			pretenders: [
				{ selector: 'Scripts', as: { element: '#fragment', contents: [{ element: 'script' }] } },
				{ selector: 'Base', as: 'base' },
			],
		});
		expect(violations).toStrictEqual(
			col === undefined
				? []
				: [
						{
							severity: 'error',
							line: 1,
							col,
							raw: code.includes('<Base') ? '<Base />' : '<base href="/" />',
							message: 'The "script ~ base" element is disallowed',
						},
					],
		);
	},
);

test.each([
	['Card > p', true],
	['article > p', true],
	['section > p', false],
	['Card p', true],
	['p:closest(Card)', true],
	['Card + aside', false],
])(
	'[no-restricted-element-039] a component is named by a selector as it is written, and as what it renders: %s',
	async (selector, isRestricted) => {
		const { violations } = await mlRuleTest(rule, '<Card><p>a</p></Card>', {
			rule: [selector],
			parser: { '.*': '@markuplint/jsx-parser' },
			pretenders: [
				{
					selector: 'Card',
					as: { element: 'section', slots: [{ element: 'article' }] },
				},
			],
		});
		expect(violations).toStrictEqual(
			isRestricted
				? [
						{
							severity: 'error',
							line: 1,
							col: 7,
							raw: '<p>',
							message: `The "${selector}" element is disallowed`,
						},
					]
				: [],
		);
	},
);

test.each([
	['vue', '<template><div><slot></slot></div></template>', 'slot', 16, '<slot>'],
	[
		'vue',
		'<template><div><template v-for="a in b"><i /></template></div></template>',
		'template',
		16,
		'<template v-for="a in b">',
	],
	['jsx', '<div><Fragment><i /></Fragment></div>', 'Fragment', 6, '<Fragment>'],
	['astro', '<div><slot /></div>', 'slot', 6, '<slot />'],
])(
	'[no-restricted-element-040] an element that the framework does not output is restricted where it is written: %s: %s',
	async (language, code, selector, col, raw) => {
		const parser = { '.*': `@markuplint/${language}-parser` };
		const violation = {
			severity: 'error',
			line: 1,
			col,
			raw,
			message: `The "${selector}" element is disallowed`,
		};
		expect((await mlRuleTest(rule, code, { rule: [selector], parser })).violations).toStrictEqual([violation]);
		expect(
			(await mlRuleTest(rule, code, { nodeRule: [{ selector: 'div', rule: [selector] }], parser })).violations,
		).toStrictEqual([violation]);
	},
);
