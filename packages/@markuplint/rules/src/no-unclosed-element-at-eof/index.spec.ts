import { mlRuleTest } from 'markuplint';
import { describe, test, expect } from 'vitest';

import rule from './index.js';

test('[no-unclosed-element-at-eof-001] picture left open at the end of the file', async () => {
	expect((await mlRuleTest(rule, '<picture><img src="x" alt="">')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			raw: '<picture>',
			message: 'The "picture" element is not closed at the end of the file',
		},
	]);
});

test('[no-unclosed-element-at-eof-002] nested elements both left open at the end of the file', async () => {
	expect((await mlRuleTest(rule, '<section><div>text')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			raw: '<section>',
			message: 'The "section" element is not closed at the end of the file',
		},
		{
			severity: 'error',
			line: 1,
			col: 10,
			raw: '<div>',
			message: 'The "div" element is not closed at the end of the file',
		},
	]);
});

test('[no-unclosed-element-at-eof-003] properly closed picture', async () => {
	expect((await mlRuleTest(rule, '<picture><img src="x" alt=""></picture>')).violations).toStrictEqual([]);
});

test('[no-unclosed-element-at-eof-004] optional-tag-omission elements left open at EOF are exempt', async () => {
	// `</ul>` implicitly closes the still-open `<li>` (generate implied end tags);
	// only elements outside the exempt list must have an explicit end tag.
	expect((await mlRuleTest(rule, '<ul><li>one<li>two</ul>')).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<li>orphan list item')).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<p>last paragraph')).violations).toStrictEqual([]);
});

test('[no-unclosed-element-at-eof-005] void elements are never flagged', async () => {
	expect((await mlRuleTest(rule, '<img src="x" alt="">')).violations).toStrictEqual([]);
});

test('[no-unclosed-element-at-eof-006] an element autoclosed mid-document by a sibling is not an EOF case', async () => {
	expect((await mlRuleTest(rule, '<p>one<div>two</div>')).violations).toStrictEqual([]);
});

test('[no-unclosed-element-at-eof-007] a parser that never emits close tags (Pug) is exempt entirely', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				`doctype html
html(lang="ja")
	head
		title Sample
		meta(charset="UTF-8")
	body
		div Hello`,
				{
					parser: {
						'.*': '@markuplint/pug-parser',
					},
				},
			)
		).violations,
	).toStrictEqual([]);
});

test('[no-unclosed-element-at-eof-008] the name of the element is shown as written (`time` is also a keyword) with locale ja', async () => {
	const { violations } = await mlRuleTest(rule, '<div><time>', undefined, false, 'ja');

	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: '要素「div」はファイルの終端で閉じられていません',
			raw: '<div>',
		},
		{
			severity: 'error',
			line: 1,
			col: 6,
			message: '要素「time」はファイルの終端で閉じられていません',
			raw: '<time>',
		},
	]);
});

test('[no-unclosed-element-at-eof-009] an element after the end of foreign content is HTML, and `/>` does not close it', async () => {
	const { violations } = await mlRuleTest(rule, '<!doctype html><body><svg><div></div><fooBar />');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 38,
			message: 'The "foobar" element is not closed at the end of the file',
			raw: '<fooBar />',
		},
	]);
});

test.each([
	[
		'<div>xx</b>',
		[
			{
				severity: 'error',
				message: 'The "div" element is not closed at the end of the file',
				line: 1,
				col: 1,
				raw: '<div>',
			},
		],
	],
	[
		'<div>xx</b></i>\n',
		[
			{
				severity: 'error',
				message: 'The "div" element is not closed at the end of the file',
				line: 1,
				col: 1,
				raw: '<div>',
			},
		],
	],
	[
		'<div>xx </b> yy </i> ',
		[
			{
				severity: 'error',
				message: 'The "div" element is not closed at the end of the file',
				line: 1,
				col: 1,
				raw: '<div>',
			},
		],
	],
	[
		'<div></b>',
		[
			{
				severity: 'error',
				message: 'The "div" element is not closed at the end of the file',
				line: 1,
				col: 1,
				raw: '<div>',
			},
		],
	],
	[
		'<div><span>a</b>',
		[
			{
				severity: 'error',
				message: 'The "div" element is not closed at the end of the file',
				line: 1,
				col: 1,
				raw: '<div>',
			},
			{
				severity: 'error',
				message: 'The "span" element is not closed at the end of the file',
				line: 1,
				col: 6,
				raw: '<span>',
			},
		],
	],
	[
		'<div>xx</b><!-- a -->',
		[
			{
				severity: 'error',
				message: 'The "div" element is not closed at the end of the file',
				line: 1,
				col: 1,
				raw: '<div>',
			},
		],
	],
	['<div><span>a</b></div>', []],
	['<div>xx</b></div>', []],
	['<div><p>a</b><p>b</div></b>', []],
])(
	'[no-unclosed-element-at-eof-010] an orphaned end tag at the end of the file closes nothing: %s',
	async (code, expected) => {
		const { violations } = await mlRuleTest(rule, code, { rule: true });
		expect(violations).toStrictEqual(expected);
	},
);

test('[no-unclosed-element-at-eof-011] an element after an orphaned end tag is a child of the element that is open', async () => {
	const { violations } = await mlRuleTest(rule, '<div>xx</b><i>a</i>', { rule: true });
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			message: 'The "div" element is not closed at the end of the file',
			line: 1,
			col: 1,
			raw: '<div>',
		},
	]);
});

test.each([
	['html', '<svg />'],
	['html', '<p>a</p><math />\n'],
	['jsx', '<Footer />'],
	['jsx', '<div />'],
	['svelte', '<h1>a</h1>\n<Footer />\n'],
	['svelte', '<div />\n'],
	['astro', '<Layout />\n'],
	['mdx', '# a\n\n<Footer />\n'],
	['vue', '<template><Footer /></template>'],
])('[no-unclosed-element-at-eof-012] an element that its own tag closes is not open: %s %j', async (language, code) => {
	const { violations } = await mlRuleTest(rule, code, {
		rule: true,
		parser: { '.*': `@markuplint/${language}-parser` },
	});
	expect(violations).toStrictEqual([]);
});

test.each([
	['<div />', 'div', 1, '<div />'],
	['<my-element />', 'my-element', 1, '<my-element />'],
	['<svg><path />', 'svg', 1, '<svg>'],
	['<div><svg />', 'div', 1, '<div>'],
])(
	'[no-unclosed-element-at-eof-013] the HTML parser ignores the `/` of an HTML element, and closes a foreign one alone: %s',
	async (code, name, col, raw) => {
		const { violations } = await mlRuleTest(rule, code, { rule: true });
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				message: `The "${name}" element is not closed at the end of the file`,
				line: 1,
				col,
				raw,
			},
		]);
	},
);

test('[no-unclosed-element-at-eof-014] a component that has a pretender is closed by its own tag', async () => {
	const { violations } = await mlRuleTest(rule, '<SubmitButton />', {
		rule: true,
		parser: { '.*': '@markuplint/jsx-parser' },
		pretenders: { data: [{ selector: 'SubmitButton', as: 'button' }] },
	});
	expect(violations).toStrictEqual([]);
});

describe('the branches of a template language', () => {
	const lint = async (code: string) =>
		(await mlRuleTest(rule, code, { parser: { '.*': '@markuplint/ejs-parser' } })).violations;
	const unclosed = (name: string, col: number, raw: string) => ({
		severity: 'error',
		message: `The "${name}" element is not closed at the end of the file`,
		line: 1,
		col,
		raw,
	});

	test.each([
		'<% if (a) { %><div class="b"><% } else { %><div><% } %>c</div>',
		'<div>a<% if (a) { %></div><% } else { %></div><% } %>',
		'<% if (a) { %><b><% } else { %><i><% } %>c<% if (a) { %></b><% } else { %></i><% } %>',
		'<% if (a) { %><div><% } %>b<% if (a) { %></div><% } %>',
		// `<h3>` ends the `h2` of the other branch, and so would it end this one
		'<% if (a) { %><h2 class="b"><% } else { %><h2><% } %>c<h3>d</h3>',
	])(
		'[no-unclosed-element-at-eof-015] an element that has its end tag in another branch or after them: %s',
		async code => {
			expect(await lint(code)).toStrictEqual([]);
		},
	);

	test.each([
		[
			'<% if (a) { %><div class="b"><% } else { %><div><% } %>c',
			[
				['div', 15, '<div class="b">'],
				['div', 44, '<div>'],
			],
		],
		['<% if (a) { %><div><% } else { %>b<% } %>c', [['div', 15, '<div>']]],
		['<div class="b"><% if (a) { %><div>c<% } else { %>d<% } %></div>', [['div', 1, '<div class="b">']]],
	] as const)('[no-unclosed-element-at-eof-016] an element that has none: %s', async (code, reports) => {
		expect(await lint(code)).toStrictEqual(reports.map(([name, col, raw]) => unclosed(name, col, raw)));
	});

	test.each([
		['<div><% if (a) { %></div><% } %>', 1],
		['<div><% if (a) { %></div><% } else { %>b<% } %>\n', 1],
		// The other end tag closes the element in the branch then
		['<div><div class="b"><% if (a) { %></div><% } %></div>', 1],
		// What is after the statement is in it
		['<div><% if (a) { %></div><% } %><p>b <%= c %></p>', 1],
	])(
		'[no-unclosed-element-at-eof-018] an element that has its end tag in some renders only: %j',
		async (code, col) => {
			expect(await lint(code)).toStrictEqual([unclosed('div', col, '<div>')]);
		},
	);

	test.each([
		'<div><% if (a) { %></div><% } %><% if (b) { %></div><% } %>',
		'<div><% if (a) { %></div><% } else { %><%- b %><% } %>',
		'<p><% if (a) { %></p><% } %>',
		'<div><% if (a) { %></div><% } %><%- b %>',
		// It is not the end of the file that closes it
		'<h1><% if (a) { %></h1><% } %><h2>b</h2>',
		'<section><div><% if (a) { %></div><% } %></section>',
		'<svg><% if (a) { %></svg><% } %><p>b</p>',
		'<p><b><% if (a) { %></b><% } %><%- c %>',
		'<div><dl><div><% if (a) { %></div><% } %></dl></div>',
		'<b><section><section><% if (a) { %></section><% } %></section></b>',
		'<ul><li><b><% if (a) { %></b><% } %></li></ul>',
		// The parser puts the second one before the table, and the end tag of the table closes it
		'<div><table><div><% if (a) { %></div><% } %></table></div>',
		'<button><% if (a) { %></button><% } %><button>b</button>',
		'<a href="b"><% if (a) { %></a><% } %><a href="c">c</a>',
		'<nobr><% if (a) { %></nobr><% } %><nobr>b</nobr>',
		'<select><% if (a) { %></select><% } %><input>',
	])('[no-unclosed-element-at-eof-019] an element that may be closed in every render: %s', async code => {
		expect(await lint(code)).toStrictEqual([]);
	});

	test.each([
		// The `h1` holds an element that would end it, but not after the end tag
		['<h1>a<b>c</b><% if (d) { %></h1><% } %>', [['h1', 1, '<h1>']]],
		[
			'<div><% if (a) { %></div><% } else { %><div><% } %>',
			[
				['div', 1, '<div>'],
				['div', 40, '<div>'],
			],
		],
		[
			'<div><% if (a) { %><div><% } else { %></div><% } %>',
			[
				['div', 1, '<div>'],
				['div', 20, '<div>'],
			],
		],
		['<% if (a) { %><b><% } else { %><i><% } %>c</b>', [['i', 32, '<i>']]],
		['<p><b><% if (a) { %></b><% } %>c', [['b', 4, '<b>']]],
		['<br><div>b<% if (a) { %></div><% } %>', [['div', 5, '<div>']]],
		['<button>b<% if (a) { %></button><% } %><p>c</p>', [['button', 1, '<button>']]],
		// The parser ignores the `</span>` in the `div`
		[
			'<span><div>b<% if (a) { %></div><% } %></span>',
			[
				['span', 1, '<span>'],
				['div', 7, '<div>'],
			],
		],
	] as const)(
		'[no-unclosed-element-at-eof-020] an element that is open in one of the branches: %s',
		async (code, reports) => {
			expect(await lint(code)).toStrictEqual(reports.map(([name, col, raw]) => unclosed(name, col, raw)));
		},
	);

	test.each([
		// What the other branch has is never after it
		['<% if (a) { %><div><p>b</p><% } else { %><p>c</p><% } %>', [['div', 15, '<div>']]],
		['<% if (a) { %><div><% } else { %><br><% } %>', [['div', 15, '<div>']]],
		['<% if (a) { %><div><% } else { %><br><% } %>b', [['div', 15, '<div>']]],
		['<% if (a) { %><i><% } else { %><br><% } %><p>b</p>', [['i', 15, '<i>']]],
		// The second `button` closes the first one, and the end tags after it are for none
		['<button><section><% if (a) { %><button>b</button><% } else { %>c<% } %></section></button>', []],
	] as const)(
		'[no-unclosed-element-at-eof-021] what is in the other branches is not after the element: %s',
		async (code, reports) => {
			expect(await lint(code)).toStrictEqual(reports.map(([name, col, raw]) => unclosed(name, col, raw)));
		},
	);
});

test('[no-unclosed-element-at-eof-017] white space between the solidus and the ">" of a self-closing tag', async () => {
	const lint = async (code: string, language: string) =>
		(await mlRuleTest(rule, code, { parser: { '.*': `@markuplint/${language}-parser` } })).violations;
	expect(await lint('<div / >', 'jsx')).toStrictEqual([]);
	expect(await lint('<div /\n>', 'mdx')).toStrictEqual([]);
	expect(await lint('<div / >', 'astro')).toStrictEqual([]);
	expect(await lint('<div / >', 'html')).toStrictEqual([
		{
			severity: 'error',
			message: 'The "div" element is not closed at the end of the file',
			line: 1,
			col: 1,
			raw: '<div / >',
		},
	]);
});

test.each(['p', 'li', 'br', 'div'])(
	'[no-unclosed-element-at-eof-022] a component needs its end tag, though it stands for a `%s`',
	async as => {
		const lint = async (code: string) =>
			(
				await mlRuleTest(rule, code, {
					parser: { '.*': '@markuplint/ejs-parser' },
					pretenders: { data: [{ selector: 'x-a', as }] },
				})
			).violations;
		const unclosed = {
			severity: 'error',
			message: 'The "x-a" element is not closed at the end of the file',
			line: 1,
			raw: '<x-a>',
		};
		expect(await lint('<x-a>a')).toStrictEqual([{ ...unclosed, col: 1 }]);
		expect(await lint('<x-a>a<% if (a) { %></x-a><% } %>')).toStrictEqual([{ ...unclosed, col: 1 }]);
		// The end tag of the `div` closes it in the other render
		expect(await lint('<div><x-a>a<% if (a) { %></x-a><% } %></div>')).toStrictEqual([]);
	},
);

test.each([
	// A heading closes a heading, and a component that stands for one is none
	['<x-a>a<% if (a) { %></x-a><% } %><h2>b</h2>', [[1, 'x-a', '<x-a>']]],
	['<h1>a<% if (a) { %></h1><% } %><x-b>b</x-b>', [[1, 'h1', '<h1>']]],
	// The element in the place of the one that is cut has the same tag
	['<div><% if (a) { %><x-a class="a"><% } else { %><x-a><% } %>c</div>', []],
	['<div><% if (a) { %><x-a class="a"><% } else { %><x-b><% } %>c</div>', [[20, 'x-a', '<x-a class="a">']]],
] as const)(
	'[no-unclosed-element-at-eof-023] what ends an element is told by the tags, though both components stand for an `h1`: %s',
	async (code, reports) => {
		const { violations } = await mlRuleTest(rule, code, {
			parser: { '.*': '@markuplint/ejs-parser' },
			pretenders: { data: [{ selector: 'x-a, x-b', as: 'h1' }] },
		});
		expect(violations).toStrictEqual(
			reports.map(([col, name, raw]) => ({
				severity: 'error',
				line: 1,
				col,
				message: `The "${name}" element is not closed at the end of the file`,
				raw,
			})),
		);
	},
);

test('[no-unclosed-element-at-eof-024] what a tag of a template language has in it is in the `svg` that it renders', async () => {
	const lint = async (code: string, selector: string) =>
		(await mlRuleTest(rule, code, { pretenders: { data: [{ selector, as: 'svg' }] } })).violations.map(
			({ col, raw }) => ({ col, raw }),
		);
	expect(await lint('<my:icon><path />', 'my\\:icon')).toStrictEqual([{ col: 1, raw: '<my:icon>' }]);
	expect(await lint('<my:icon><path />', 'other')).toStrictEqual([
		{ col: 1, raw: '<my:icon>' },
		{ col: 10, raw: '<path />' },
	]);
	expect(await lint('<x-icon><path />', 'x-icon')).toStrictEqual([
		{ col: 1, raw: '<x-icon>' },
		{ col: 9, raw: '<path />' },
	]);
});
