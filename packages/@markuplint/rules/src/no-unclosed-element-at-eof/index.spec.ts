import { mlRuleTest } from 'markuplint';
import { test, expect } from 'vitest';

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

test('[no-unclosed-element-at-eof-014] a component that a pretender stands for is closed by its own tag', async () => {
	const { violations } = await mlRuleTest(rule, '<SubmitButton />', {
		rule: true,
		parser: { '.*': '@markuplint/jsx-parser' },
		pretenders: { data: [{ selector: 'SubmitButton', as: 'button' }] },
	});
	expect(violations).toStrictEqual([]);
});
