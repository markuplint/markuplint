import { mlRuleTest } from 'markuplint';
import { describe, expect, test } from 'vitest';

import rule from './index.js';

const EJS = { '.*': '@markuplint/ejs-parser' };
const PHP = { '.*': '@markuplint/php-parser' };
const PUG = { '.*': '@markuplint/pug-parser' };

type Config = Parameters<typeof mlRuleTest<boolean, undefined>>[2];

const lint = async (code: string, config?: Config, locale?: 'en' | 'ja') =>
	(await mlRuleTest(rule, code, config, false, locale)).violations;

/** The violation of what is detected */
const detected = (line: number, col: number, what: string, raw: string) => ({
	severity: 'error',
	line,
	col,
	message: `${what} detected`,
	raw,
});

test('[no-stray-start-tag-or-doctype-001] a cell out of a table', async () => {
	expect(await lint('<div>\n\t<td class="a">b</td>\n</div>')).toStrictEqual([
		{
			severity: 'error',
			line: 2,
			col: 2,
			message: 'A stray "td" start tag detected',
			raw: '<td class="a">',
		},
	]);
});

// https://html.spec.whatwg.org/multipage/parsing.html#parsing-main-inbody
test.each([
	'caption',
	'col',
	'colgroup',
	'frame',
	'frameset',
	'head',
	'html',
	'tbody',
	'td',
	'tfoot',
	'th',
	'thead',
	'tr',
])('[no-stray-start-tag-or-doctype-002] a start tag that is ignored in the body: %s', async name => {
	expect(await lint(`<div><p>a</p><${name} class="x"><p>b</p></div>`)).toStrictEqual([
		detected(1, 14, `A stray "${name}" start tag`, `<${name} class="x">`),
	]);
});

test('[no-stray-start-tag-or-doctype-003] a form in a form', async () => {
	expect(await lint('<form><div><FORM action="b"></FORM></div></form>')).toStrictEqual([
		detected(1, 12, 'A stray "form" start tag', '<FORM action="b">'),
	]);
});

test.each([
	['<table><tr><td>a</td></tr></table>'],
	['<form></form><form></form>'],
	['<table><caption>a</caption><colgroup><col></colgroup><thead></thead><tbody></tbody></table>'],
	['<!doctype html><html><head><title>a</title></head><body><p>b</p></body></html>'],
	['<!doctype html><frameset><frame></frameset>'],
	['<select><option><b>a</b></option><optgroup></optgroup><hr></select>'],
	['<div><!-- <td> --><script>"<td>"</script><textarea><td></textarea><p title="<td>">&lt;td></p></div>'],
	['<svg><td></td></svg>'],
	['<template><td></td></template>'],
])('[no-stray-start-tag-or-doctype-004] a tag that is not ignored: %s', async code => {
	expect(await lint(code)).toStrictEqual([]);
});

test('[no-stray-start-tag-or-doctype-005] a doctype that is not at the start', async () => {
	expect(await lint('<!doctype html><html><body><!DOCTYPE html PUBLIC "a"></body></html>')).toStrictEqual([
		detected(1, 28, 'A stray doctype', '<!DOCTYPE html PUBLIC "a">'),
	]);
	expect(await lint('<p>a<!doctype html>b</p>')).toStrictEqual([
		detected(1, 5, 'A stray doctype', '<!doctype html>'),
	]);
});

test.each([
	['<p>a<b class="c', [detected(1, 5, 'An unclosed "b" start tag', '<b class="c')]],
	['<div class="a>b</div>', [detected(1, 1, 'An unclosed "div" start tag', '<div class="a>b')]],
	['<div class="a>b</div><p>c</p>', [detected(1, 1, 'An unclosed "div" start tag', '<div class="a>b</div><p>c</p>')]],
	[
		'<head><title>a</title></head><body class="b',
		[detected(1, 30, 'An unclosed "body" start tag', '<body class="b')],
	],
	['<p>a</p><td', [detected(1, 9, 'An unclosed "td" start tag', '<td')]],
])('[no-stray-start-tag-or-doctype-006] a start tag that the file ends in: %j', async (code, reports) => {
	expect(await lint(code)).toStrictEqual(reports);
});

test('[no-stray-start-tag-or-doctype-007] a second `body` is of `no-stray-head-or-body-tag`', async () => {
	expect(await lint('<html><body><p>a</p><body class="b"></body></html>')).toStrictEqual([]);
});

test.each([
	'<tr><td>a</td></tr>',
	'<p>a</p><td>b</td>',
	'<col>\n<tr></tr>',
	'<frame>',
	'<p>a</p><frameset></frameset>',
])('[no-stray-start-tag-or-doctype-008] the top of a file that is a part of a page: %j', async code => {
	expect(await lint(code)).toStrictEqual([]);
});

test('[no-stray-start-tag-or-doctype-009] in a `select`', async () => {
	expect(await lint('<select><option>a</option><tr></select>')).toStrictEqual([
		detected(1, 27, 'A stray "tr" start tag', '<tr>'),
	]);
});

describe('with a template language', () => {
	test.each([
		['the other branch', '<% if (a) { %><form class="a"><% } else { %><form class="b"><% } %>c</form>', EJS],
		[
			'the other branch, in the body',
			'<body><?php if ($a): ?><form><?php else: ?><form><?php endif ?></form></body>',
			PHP,
		],
		['a block may open a table', '<div><?php table_start(); ?><tr><td>a</td></tr></div>', PHP],
		['a block is before it in its parent', '<div><p>a</p><% b %><p>c</p><td>d</td></div>', EJS],
		['a block is between the two forms', '<form><% if (a) { %></form><% } %><div><form></form></div>', EJS],
		[
			'a second document',
			'<% if (a) { %><!doctype html><html lang="a"><% } else { %><!doctype html><html lang="b"><% } %>',
			EJS,
		],
		[
			'a block is in the outer form, before the element that it is in',
			'<form><% a %><div><form></form></div></form>',
			EJS,
		],
		['a branch is before it', 'div\n  | <section>\n  if a\n    p b\n  | <td>c</td>\n  | </section>', PUG],
		['the name of the element around is code', '<<% tag %>><td>a</td></<% tag %>>', EJS],
	])('[no-stray-start-tag-or-doctype-010] may be in the page: %s', async (_, code, parser) => {
		expect(await lint(code, { parser })).toStrictEqual([]);
	});

	test.each([
		[
			'a comment is before it',
			'<div><%# a %><td>b</td></div>',
			[detected(1, 14, 'A stray "td" start tag', '<td>')],
		],
		['the block is after it', '<div><td>b</td><% a %></div>', [detected(1, 6, 'A stray "td" start tag', '<td>')]],
		[
			'the block is out of its parent',
			'<% a %><div><td>b</td></div>',
			[detected(1, 13, 'A stray "td" start tag', '<td>')],
		],
		[
			'the block is before the outer form',
			'<% a %><form><div><form></form></div></form>',
			[detected(1, 19, 'A stray "form" start tag', '<form>')],
		],
		[
			'the block is out of its parent, which is not the outer form',
			'<div><% a %><p><td>b</td></p></div>',
			[detected(1, 16, 'A stray "td" start tag', '<td>')],
		],
		[
			'the block is in an element beside it',
			'<form><div><% a %></div><form></form></form>',
			[detected(1, 25, 'A stray "form" start tag', '<form>')],
		],
		[
			'the block is in it',
			'<div><td class="<%= a %>">b</td></div>',
			[detected(1, 6, 'A stray "td" start tag', '<td class="<%= a %>">')],
		],
		[
			'the file ends in it',
			'<div><% a %><b class="c</div>',
			[detected(1, 13, 'An unclosed "b" start tag', '<b class="c')],
		],
	])('[no-stray-start-tag-or-doctype-011] is not in the page: %s', async (_, code, reports) => {
		expect(await lint(code, { parser: EJS })).toStrictEqual(reports);
	});

	test('[no-stray-start-tag-or-doctype-012] the front matter is not a block', async () => {
		expect(await lint('---\na: b\n---\n<div><td>b</td></div>')).toStrictEqual([
			detected(4, 6, 'A stray "td" start tag', '<td>'),
		]);
	});

	test('[no-stray-start-tag-or-doctype-013] a tag whose name HTML does not have may be of a template language', async () => {
		expect(await lint('<cfset a = 1><div><td>b</td></div>')).toStrictEqual([]);
		expect(await lint('<div><c:import url="a"></c:import><tr></tr></div>')).toStrictEqual([]);
		expect(await lint('<div><x-a></x-a><tr></tr></div>')).toStrictEqual([
			detected(1, 17, 'A stray "tr" start tag', '<tr>'),
		]);
	});

	test('[no-stray-start-tag-or-doctype-017] a branch that it is in renders it where the branch is', async () => {
		expect(await lint('div\n  if a\n    | <b><td>c</td></b>', { parser: PUG })).toStrictEqual([
			detected(3, 10, 'A stray "td" start tag', '<td>'),
		]);
	});
});

test('[no-stray-start-tag-or-doctype-018] a doctype of Pug', async () => {
	expect(await lint('<!DOCTYPE html>\nhtml', { parser: PUG })).toStrictEqual([]);
	expect(await lint('if a\n  doctype html\nhtml', { parser: PUG })).toStrictEqual([]);
	expect(await lint('p a\ndoctype html', { parser: PUG })).toStrictEqual([
		detected(2, 1, 'A stray doctype', 'doctype html'),
	]);
});

test('[no-stray-start-tag-or-doctype-014] the setting of the element that the tag is written in', async () => {
	const code = '<div><td></div><section><td></section>';
	expect(await lint(code, { rule: true, nodeRule: [{ selector: 'div', rule: false }] })).toStrictEqual([
		detected(1, 25, 'A stray "td" start tag', '<td>'),
	]);
});

test('[no-stray-start-tag-or-doctype-015] there is no fix', async () => {
	const code = '<div><td></div>';
	const { fixedCode } = await mlRuleTest(rule, code, undefined, true);
	expect(fixedCode).toBe(code);
});

test('[no-stray-start-tag-or-doctype-016] the messages are translated into Japanese', async () => {
	const violations = await lint('<div><td><!doctype html><b class="c', undefined, 'ja');
	expect(violations).toStrictEqual([
		{ severity: 'error', line: 1, col: 6, message: '迷子の「td」開始タグが検出されました', raw: '<td>' },
		{ severity: 'error', line: 1, col: 10, message: '迷子のDOCTYPEが検出されました', raw: '<!doctype html>' },
		{
			severity: 'error',
			line: 1,
			col: 25,
			message: '「>」で閉じられていない「b」開始タグが検出されました',
			raw: '<b class="c',
		},
	]);
});

test.each([
	['<% if (a) { %><form action="b"><% } else { %><form action="c"><% } %>d</form>', []],
	['<form action="a"><% if (b) { %><form><% } %></form>', [[32, 'form', '<form>']]],
	['<div><% if (a) { %>b<% } %><td>c</div>', [[28, 'td', '<td>']]],
	['<div><% if (a) { %><td>b<% } %></div>', [[20, 'td', '<td>']]],
	['<% if (a) { %><table><% } else { %><ul><% } %><% if (a) { %><tr><% } else { %><li>b<% } %>', []],
	['<table><tr><td>a<% if (b) { %></td></tr></table><p><% } else { %></td><td><% } %>c', []],
	['<div><table><% if (a > 1) { %></table><% } %><% if (a <= 1) { %><tr><td>b</td></tr></table><% } %></div>', []],
	[
		'<div><% if (a) { %><tr><% } %><table><tr><td>b</td></tr><% if (c) { %></table><% } %></div>',
		[[20, 'tr', '<tr>']],
	],
	['<div><% if (a) { %><p>b</p><% } %><tr></div>', [[35, 'tr', '<tr>']]],
	// The `html` of the SVG is not that of the document
	[
		'<svg><html></html></svg><% if (a) { %><html class="b"><% } else { %><html class="c"><% } %><body></body></html>',
		[[39, 'html', '<html class="b">']],
	],
] as const)('[no-stray-start-tag-or-doctype-019] the branches of a template language: %s', async (code, reports) => {
	expect(await lint(code, { rule: true, parser: EJS })).toStrictEqual(
		reports.map(([col, name, raw]) => ({
			severity: 'error',
			line: 1,
			col,
			message: `A stray "${name}" start tag detected`,
			raw,
		})),
	);
});

test('[no-stray-start-tag-or-doctype-020] a doctype and an `html` tag in each branch of a template language', async () => {
	const start = '<!doctype html><html lang="a">';
	expect(
		await lint(`<% if (a) { %>${start}<% } else { %>${start}<% } %><body></body></html>`, {
			rule: true,
			parser: EJS,
		}),
	).toStrictEqual([]);
});

test.each(['html', 'head', 'body', 'div'])(
	'[no-stray-start-tag-or-doctype-021] a component in a branch is where it is written, though it stands for a `%s`',
	async as => {
		// The `tr` is in the component in each render that has the `tr`, or in none that is told
		expect(
			await lint('<% if (a) { %><x-a><% } %><% if (a) { %><tr><% } %>b</tr></x-a>', {
				rule: true,
				parser: EJS,
				pretenders: { data: [{ selector: 'x-a', as }] },
			}),
		).toStrictEqual([]);
	},
);

test('[no-stray-start-tag-or-doctype-022] a component that stands for a `form` is no `form` that a tag is ignored for', async () => {
	const pretenders = { data: [{ selector: 'x-form', as: 'form' }] };
	const lintForms = (code: string) => lint(code, { rule: true, parser: EJS, pretenders });
	expect(await lintForms('<x-form><form>a</form></x-form>')).toStrictEqual([]);
	expect(await lintForms('<form><%= a %><x-form><form>b</form></x-form></form>')).toStrictEqual([]);
	// One in a `form` is ignored
	expect(await lintForms('<form><x-form><form>b</form></x-form></form>')).toStrictEqual([
		detected(1, 15, 'A stray "form" start tag', '<form>'),
	]);
});

test.each([
	['div', '<foobar><tr>a</tr></foobar>', [[9, 'tr']]],
	['div', '<div><foobar>a</foobar><tr>b</tr></div>', [[24, 'tr']]],
	['div', '<foobar><div><td>a</td></div></foobar>', [[14, 'td']]],
	['div', '<form><foobar><form>b</form></foobar></form>', [[15, 'form']]],
	['table', '<foobar><tr>a</tr></foobar>', []],
	['tbody', '<foobar><tr>a</tr></foobar>', []],
	['template', '<foobar><tr>a</tr></foobar>', []],
	['svg', '<foobar><tr>a</tr></foobar>', []],
	[
		{ element: 'svg', contents: [{ element: 'foreignObject', contents: [{ slot: true }] }] },
		'<foobar><tr>a</tr></foobar>',
		[[9, 'tr']],
	],
	// A `table` makes only the tags of a table right
	['table', '<form><foobar><form>b</form></foobar></form>', [[15, 'form']]],
	['template', '<form><foobar><form>b</form></foobar></form>', []],
	['svg', '<form><foobar><form>b</form></foobar></form>', []],
	['table', '<foobar><head>a</head></foobar>', [[9, 'head']]],
	['template', '<foobar><head>a</head></foobar>', [[9, 'head']]],
	['svg', '<foobar><head>a</head></foobar>', [[9, 'head']]],
	['html', '<foobar><head>a</head></foobar>', []],
	// Nothing is known of what it renders
	['x-y', '<foobar><tr>a</tr></foobar>', []],
	['x-y', '<div><foobar>a</foobar><tr>b</tr></div>', []],
	[
		{ element: 'div', contents: [{ element: 'table', contents: [{ slot: true }] }] },
		'<foobar><tr>a</tr></foobar>',
		[],
	],
	[
		{ element: 'table', contents: [{ element: 'td', contents: [{ slot: true }] }] },
		'<foobar><tr>a</tr></foobar>',
		[[9, 'tr']],
	],
] as const)(
	'[no-stray-start-tag-or-doctype-023] what a tag of a template language renders is told by its pretender: %j: %s',
	async (as, code, reports) => {
		expect(await lint(code, { rule: true, pretenders: { data: [{ selector: 'foobar', as }] } })).toStrictEqual(
			reports.map(([col, name]) => detected(1, col, `A stray "${name}" start tag`, `<${name}>`)),
		);
		// Without one, nothing is known
		expect(await lint(code)).toStrictEqual([]);
	},
);

test.each(['html', 'head', 'body', 'table', 'template'])(
	'[no-stray-start-tag-or-doctype-024] a tag that is ignored in a component is reported, though it stands for a `%s`',
	async as => {
		expect(
			await lint('<x-a><tr>a</tr></x-a>', { rule: true, pretenders: { data: [{ selector: 'x-a', as }] } }),
		).toStrictEqual([detected(1, 6, 'A stray "tr" start tag', '<tr>')]);
	},
);

test.each(['div', 'table', 'template', 'svg', 'html'])(
	'[no-stray-start-tag-or-doctype-025] a doctype is right in no element that a tag of a template language renders: `%s`',
	async as => {
		const pretenders = { data: [{ selector: 'foobar', as }] };
		expect(await lint('<foobar><!doctype html></foobar>', { rule: true, pretenders })).toStrictEqual([
			detected(1, 9, 'A stray doctype', '<!doctype html>'),
		]);
	},
);

test('[no-stray-start-tag-or-doctype-026] an `image` is an `img`, which opens no table for the tags after it', async () => {
	expect(await lint('<div><image src="a"><tr></div>', { rule: true })).toStrictEqual([
		detected(1, 21, 'A stray "tr" start tag', '<tr>'),
	]);
});
