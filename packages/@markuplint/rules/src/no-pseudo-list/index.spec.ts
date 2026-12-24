import { mlRuleTest } from 'markuplint';
import { test, expect } from 'vitest';

import rule from './index.js';

test('[no-pseudo-list-001] use bullets', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				`<div>
	•A<br>
	•B<br>
	•C
</div>`,
			)
		).violations.length,
	).toBe(3);
});

test('[no-pseudo-list-002] use bullets (character reference)', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				`<div>
	&bullet;A<br>
	&bullet;B<br>
	&bullet;C
</div>`,
			)
		).violations.length,
	).toBe(3);
});

test('[no-pseudo-list-003] use katakana middle', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				`<div>
	<span>・りんご</span>
	<span>・みかん</span>
	<span>・ぶどう</span>
</div>`,
			)
		).violations.length,
	).toBe(3);
});

test('[no-pseudo-list-004] Markdown like', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				`<div>
	- A<br>
	- B<br>
	- C
</div>`,
			)
		).violations.length,
	).toBe(3);
});

test('[no-pseudo-list-005] Markdown list marker character with no space', async () => {
	expect((await mlRuleTest(rule, '<div>-MINUS</div>')).violations.length).toBe(0);
});

test('[no-pseudo-list-006] Character only', async () => {
	expect((await mlRuleTest(rule, '<div>●</div>')).violations.length).toBe(0);
});

test('[no-pseudo-list-007] continuous', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				`<div>
	<span>‣‣‣</span><span>It is not a list item</span>
</div>`,
			)
		).violations.length,
	).toBe(0);
});

test('[no-pseudo-list-008] emoji (surrogate pair character)', async () => {
	/**
	 * surrogate pair character
	 */
	const sp = '\u{1F846}';
	expect(sp.length).toBe(2);
	expect(
		(
			await mlRuleTest(
				rule,
				`<div>
	${sp}A<br/>
	${sp}B<br/>
	${sp}C
</div>`,
				{
					rule: {
						value: [sp],
					},
				},
			)
		).violations.length,
	).toBe(3);
});

test('[no-pseudo-list-009] braces of Svelte are not the mark of a list, unless prevCodeBlock is on', async () => {
	expect(
		(
			await mlRuleTest(rule, '<p>{count} * 2 = {doubled}</p>', {
				parser: {
					'.*': '@markuplint/svelte-parser',
				},
			})
		).violations.length,
	).toBe(0);

	expect(
		(
			await mlRuleTest(rule, '<p>{count} * 2 = {doubled}</p>', {
				rule: {
					options: {
						prevCodeBlock: true,
					},
				},
				parser: {
					'.*': '@markuplint/svelte-parser',
				},
			})
		).violations.length,
	).toBe(1);
});

test('[no-pseudo-list-010] a leading reference to U+0020 is white space before the bullet', async () => {
	const { violations } = await mlRuleTest(rule, '<p>&#32;・ item</p>');
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 4,
			message: 'Use the "li" element',
			raw: '&#32;・ item',
		},
	]);
});

test('[no-pseudo-list-011] Markdown: a bullet that a backslash escapes is a character of the paragraph', async () => {
	const parser = { '.*': '@markuplint/markdown-parser' };
	const { violations } = await mlRuleTest(rule, '\\- item', { parser });
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 1,
			message: 'Use the "li" element',
			raw: '\\- item',
		},
	]);
});

test.each([
	['\u3000・項目', '\u3000・項目'],
	['&nbsp;- item', '&nbsp;- item'],
])(
	'[no-pseudo-list-012] a bullet indented with a space that is not ASCII is still a bullet: %j',
	async (content, raw) => {
		const { violations } = await mlRuleTest(rule, `<p>${content}</p>`);
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 4,
				message: 'Use the "li" element',
				raw,
			},
		]);
	},
);

test.each([
	[
		'<p class="x">・a</p><p>・b</p>',
		{ rule: true, nodeRule: [{ selector: '.x', rule: false }] },
		[{ severity: 'warning', message: 'Use the "li" element', line: 1, col: 23, raw: '・b' }],
	],
	[
		'<p><>- a</></p>',
		{ rule: true, nodeRule: [{ selector: 'p', rule: false }], parser: { '.*': '@markuplint/jsx-parser' } },
		[],
	],
	[
		'<p>・a</p><div>・b</div>',
		{ rule: false, nodeRule: [{ selector: 'p', rule: true }] },
		[{ severity: 'warning', message: 'Use the "li" element', line: 1, col: 4, raw: '・a' }],
	],
	[
		'<p class="x">・a</p><p>・b</p>',
		{ rule: false, nodeRule: [{ selector: '.x', rule: { severity: 'error' as const } }] },
		[{ severity: 'error', message: 'Use the "li" element', line: 1, col: 14, raw: '・a' }],
	],
])('[no-pseudo-list-013] nodeRules for the element that has the text: %s %j', async (code, config, expected) => {
	const { violations } = await mlRuleTest(rule, code, config);
	expect(violations).toStrictEqual(expected);
});

test.each([
	[
		'<p>🔴 a</p>',
		{ rule: ['🔴'] },
		[{ severity: 'warning', message: 'Use the "li" element', line: 1, col: 4, raw: '🔴 a' }],
	],
	['<p>🔴</p>', { rule: ['🔴'] }, []],
	[
		'<p>😀 a<br>😀 b</p>',
		{ rule: { value: ['😀'], options: { spaceNeededBullets: ['😀'] } } },
		[
			{ severity: 'warning', message: 'Use the "li" element', line: 1, col: 4, raw: '😀 a' },
			{ severity: 'warning', message: 'Use the "li" element', line: 1, col: 12, raw: '😀 b' },
		],
	],
	['<p>🔴🔴 a</p>', { rule: ['🔴'] }, []],
	['<p>🔴a</p>', { rule: { value: ['🔴'], options: { spaceNeededBullets: ['🔴'] } } }, []],
	[
		'<p>🔴 a</p>',
		{ rule: { value: ['🔴'], options: { spaceNeededBullets: ['🔴'] } } },
		[{ severity: 'warning', message: 'Use the "li" element', line: 1, col: 4, raw: '🔴 a' }],
	],
])('[no-pseudo-list-014] a character outside the Basic Multilingual Plane: %s %j', async (code, config, expected) => {
	const { violations } = await mlRuleTest(rule, code, config);
	expect(violations).toStrictEqual(expected);
});
