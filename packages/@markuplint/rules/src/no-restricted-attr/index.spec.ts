import { mlRuleTest } from 'markuplint';
import { describe, test, expect } from 'vitest';

import rule from './index.js';

test('[no-restricted-attr-001] Add disallow attr', async () => {
	expect((await mlRuleTest(rule, '<x-div x-attr></x-div>')).violations).toStrictEqual([]);

	expect(
		(
			await mlRuleTest(rule, '<x-div x-attr></x-div>', {
				rule: {
					options: {
						disallowAttrs: ['x-attr'],
					},
				},
			})
		).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 8,
			message: 'The "x-attr" attribute is disallowed',
			raw: 'x-attr',
		},
	]);
});

test('[no-restricted-attr-002] Add disallow attr', async () => {
	expect(
		(
			await mlRuleTest(rule, '<x-div x-attr="a"></x-div>', {
				rule: {
					options: {
						disallowAttrs: [
							{
								name: 'x-attr',
								value: { enum: ['b'] },
							},
						],
					},
				},
			})
		).violations,
	).toStrictEqual([]);

	expect(
		(
			await mlRuleTest(rule, '<x-div x-attr="b"></x-div>', {
				rule: {
					options: {
						disallowAttrs: [
							{
								name: 'x-attr',
								value: { enum: ['a', 'b', 'c'] },
							},
						],
					},
				},
			})
		).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 16,
			message: 'The "x-attr" attribute is disallowed to accept the following values: "a", "b", "c"',
			raw: 'b',
		},
	]);
});

test('[no-restricted-attr-003] Add disallow attr', async () => {
	expect(
		(
			await mlRuleTest(rule, '<x-div x-attr="a"></x-div>', {
				rule: {
					options: {
						disallowAttrs: [
							{
								name: 'x-attr',
								value: { pattern: '/^a{2,}$/' },
							},
						],
					},
				},
			})
		).violations,
	).toStrictEqual([]);

	expect(
		(
			await mlRuleTest(rule, '<x-div x-attr="aa"></x-div>', {
				rule: {
					options: {
						disallowAttrs: [
							{
								name: 'x-attr',
								value: { pattern: '/^a{2,}$/' },
							},
						],
					},
				},
			})
		).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 16,
			message: 'The "x-attr" attribute is matched with the below disallowed patterns: /^a{2,}$/',
			raw: 'aa',
		},
	]);
});

test('[no-restricted-attr-004] Add disallow attr', async () => {
	expect(
		(
			await mlRuleTest(rule, '<x-div x-attr="a"></x-div>', {
				rule: {
					options: {
						disallowAttrs: {
							'x-attr': { pattern: '/^a{2,}$/' },
						},
					},
				},
			})
		).violations,
	).toStrictEqual([]);

	expect(
		(
			await mlRuleTest(rule, '<x-div x-attr="aa"></x-div>', {
				rule: {
					options: {
						disallowAttrs: {
							'x-attr': { pattern: '/^a{2,}$/' },
						},
					},
				},
			})
		).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 16,
			message: 'The "x-attr" attribute is matched with the below disallowed patterns: /^a{2,}$/',
			raw: 'aa',
		},
	]);
});

test('[no-restricted-attr-005] Add disallow attr', async () => {
	expect(
		(
			await mlRuleTest(rule, '<x-div x-attr="1.1"></x-div>', {
				rule: {
					options: {
						disallowAttrs: [
							{
								name: 'x-attr',
								value: 'Int',
							},
						],
					},
				},
			})
		).violations,
	).toStrictEqual([]);

	expect(
		(
			await mlRuleTest(rule, '<x-div x-attr="1"></x-div>', {
				rule: {
					options: {
						disallowAttrs: [
							{
								name: 'x-attr',
								value: 'Int',
							},
						],
					},
				},
			})
		).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 16,
			message: 'The type of the "x-attr" attribute is disallowed',
			raw: '1',
		},
	]);
});

test('[no-restricted-attr-006] custom rule: disallowed', async () => {
	const { violations } = await mlRuleTest(rule, '<a onclick="fn()"></>', {
		rule: {
			options: {
				disallowAttrs: ['onclick'],
			},
		},
	});

	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 4,
			message: 'The "onclick" attribute is disallowed',
			raw: 'onclick',
		},
	]);
});

describe('user-scalable=no in a viewport meta', () => {
	const viewportConfig = {
		nodeRule: [
			{
				selector: "meta[name='viewport' i]",
				rule: {
					options: {
						disallowAttrs: [
							{
								name: 'content',
								value: {
									pattern: '/user-scalable\\s*=\\s*(no|0)\\b/i',
								},
							},
						],
					},
				},
			},
		],
	};

	const expectedMessage =
		'The "content" attribute is matched with the below disallowed patterns: /user-scalable\\s*=\\s*(no|0)\\b/i';

	test('[no-restricted-attr-007] violation: user-scalable=no', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<meta name="viewport" content="width=device-width, initial-scale=1, user-scalable=no">',
			viewportConfig,
		);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 32,
				message: expectedMessage,
				raw: 'width=device-width, initial-scale=1, user-scalable=no',
			},
		]);
	});

	test('[no-restricted-attr-008] violation: user-scalable=0', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<meta name="viewport" content="width=device-width, user-scalable=0">',
			viewportConfig,
		);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 32,
				message: expectedMessage,
				raw: 'width=device-width, user-scalable=0',
			},
		]);
	});

	test('[no-restricted-attr-009] violation: user-scalable=NO (case insensitive)', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<meta name="viewport" content="width=device-width, user-scalable=NO">',
			viewportConfig,
		);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 32,
				message: expectedMessage,
				raw: 'width=device-width, user-scalable=NO',
			},
		]);
	});

	test('[no-restricted-attr-010] violation: spaces around = sign', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<meta name="viewport" content="width=device-width, user-scalable = no">',
			viewportConfig,
		);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 32,
				message: expectedMessage,
				raw: 'width=device-width, user-scalable = no',
			},
		]);
	});

	test('[no-restricted-attr-011] no violation: normal viewport', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<meta name="viewport" content="width=device-width, initial-scale=1">',
			viewportConfig,
		);
		expect(violations).toStrictEqual([]);
	});

	test('[no-restricted-attr-012] no violation: user-scalable=yes', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<meta name="viewport" content="width=device-width, user-scalable=yes">',
			viewportConfig,
		);
		expect(violations).toStrictEqual([]);
	});

	test('[no-restricted-attr-013] no violation: user-scalable=1', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<meta name="viewport" content="width=device-width, user-scalable=1">',
			viewportConfig,
		);
		expect(violations).toStrictEqual([]);
	});

	test('[no-restricted-attr-014] no violation: non-viewport meta is not affected', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<meta name="description" content="user-scalable=no">',
			viewportConfig,
		);
		expect(violations).toStrictEqual([]);
	});
});

test('[no-restricted-attr-015] HTML: a bare name of disallowAttrs matches the name in any spelling the DOM makes the same', async () => {
	expect(
		(await mlRuleTest(rule, '<div X-ATTR></div>', { rule: { options: { disallowAttrs: ['x-attr'] } } })).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 6,
			message: 'The "X-ATTR" attribute is disallowed',
			raw: 'X-ATTR',
		},
	]);
	expect(
		(await mlRuleTest(rule, '<div x-attr></div>', { rule: { options: { disallowAttrs: ['X-ATTR'] } } })).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 6,
			message: 'The "x-attr" attribute is disallowed',
			raw: 'x-attr',
		},
	]);
	expect(
		(await mlRuleTest(rule, '<div X-OTHER></div>', { rule: { options: { disallowAttrs: ['x-attr'] } } }))
			.violations,
	).toStrictEqual([]);
});

test('[no-restricted-attr-016] HTML: a { name, value } entry matches the name in any spelling the DOM makes the same', async () => {
	expect(
		(
			await mlRuleTest(rule, '<div X-ATTR="b"></div>', {
				rule: { options: { disallowAttrs: [{ name: 'x-attr', value: { enum: ['a', 'b'] } }] } },
			})
		).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 14,
			message: 'The "X-ATTR" attribute is disallowed to accept the following values: "a", "b"',
			raw: 'b',
		},
	]);
	expect(
		(
			await mlRuleTest(rule, '<div x-attr="b"></div>', {
				rule: { options: { disallowAttrs: [{ name: 'X-ATTR', value: { pattern: '/^b$/' } }] } },
			})
		).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 14,
			message: 'The "x-attr" attribute is matched with the below disallowed patterns: /^b$/',
			raw: 'b',
		},
	]);
	expect(
		(
			await mlRuleTest(rule, '<div X-ATTR="c"></div>', {
				rule: { options: { disallowAttrs: [{ name: 'x-attr', value: { enum: ['a', 'b'] } }] } },
			})
		).violations,
	).toStrictEqual([]);
});

test('[no-restricted-attr-017] HTML: the record form matches the name in any spelling the DOM makes the same', async () => {
	expect(
		(
			await mlRuleTest(rule, '<div X-ATTR="b"></div>', {
				rule: { options: { disallowAttrs: { 'x-attr': { enum: ['a', 'b'] } } } },
			})
		).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 14,
			message: 'The "X-ATTR" attribute is disallowed to accept the following values: "a", "b"',
			raw: 'b',
		},
	]);
	expect(
		(
			await mlRuleTest(rule, '<div x-attr="b"></div>', {
				rule: { options: { disallowAttrs: { 'X-ATTR': { enum: ['a'] } } } },
			})
		).violations,
	).toStrictEqual([]);
});

test('[no-restricted-attr-018] JSX: an HTML element folds the name, an SVG element keeps it as written', async () => {
	const parser = { '.*': '@markuplint/jsx-parser' };
	expect(
		(await mlRuleTest(rule, '<div X-ATTR />', { parser, rule: { options: { disallowAttrs: ['x-attr'] } } }))
			.violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 6,
			message: 'The "X-ATTR" attribute is disallowed',
			raw: 'X-ATTR',
		},
	]);
	expect(
		(await mlRuleTest(rule, '<svg X-ATTR />', { parser, rule: { options: { disallowAttrs: ['x-attr'] } } }))
			.violations,
	).toStrictEqual([]);
	expect(
		(await mlRuleTest(rule, '<svg X-ATTR />', { parser, rule: { options: { disallowAttrs: ['X-ATTR'] } } }))
			.violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 6,
			message: 'The "X-ATTR" attribute is disallowed',
			raw: 'X-ATTR',
		},
	]);
});

test('[no-restricted-attr-019] the disallowed values are shown as written (`list` is also a keyword) with locale ja', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<div x-attr="a"></div>',
		{ rule: { options: { disallowAttrs: [{ name: 'x-attr', value: { enum: ['a', 'list'] } }] } } },
		false,
		'ja',
	);

	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 14,
			message: '属性「x-attr」は次の値を受け取ることを禁止しています: 「a」「list」',
			raw: 'a',
		},
	]);
});

test('[no-restricted-attr-020] a prop of a component that its `as` attribute makes stand for an element is not judged against the element', async () => {
	const config = { parser: { '.*': '@markuplint/jsx-parser' }, rule: { options: { disallowAttrs: ['title'] } } };
	expect((await mlRuleTest(rule, '<p title="a">t</p>', config)).violations.length).toBe(1);
	expect((await mlRuleTest(rule, '<Box title="a" as="p">t</Box>', config)).violations).toStrictEqual([]);
});

test.each([
	['html', '&lang;', '\u27E8', '\u2329'],
	['html', '&rang;', '\u27E9', '\u232A'],
	['html', '&#x10FFFF;', '\u{10FFFF}', '\uFFFD'],
	['mdx', '&lang;', '\u27E8', '\u2329'],
	['mdx', '&rang;', '\u27E9', '\u232A'],
	['mdx', '&#x10FFFF;', '\u{10FFFF}', '\uFFFD'],
	// JSX has the characters of XHTML 1.0
	['jsx', '&lang;', '\u2329', '\u27E8'],
	['jsx', '&rang;', '\u232A', '\u27E9'],
	['jsx', '&#x10FFFF;', '\u{10FFFF}', '\uFFFD'],
])(
	'[no-restricted-attr-021] in %s, the value %s is the character that the language gives it',
	async (language, reference, character, other) => {
		const lintWith = async (value: string) => {
			const { violations } = await mlRuleTest(rule, `<p title="${reference}"></p>`, {
				parser: { '.*': `@markuplint/${language}-parser` },
				rule: { options: { disallowAttrs: [{ name: 'title', value: { enum: [value] } }] } },
			});
			return violations;
		};

		expect(await lintWith(character)).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 11,
				message: `The "title" attribute is disallowed to accept the following values: "${character}"`,
				raw: reference,
			},
		]);
		expect(await lintWith(other)).toStrictEqual([]);
	},
);

test('[no-restricted-attr-022] `raw` is the value as it is written', async () => {
	const value: { enum: [string] } = { enum: ['a&b'] };
	const config = { rule: { options: { disallowAttrs: [{ name: 'title', value }] } } };
	const message = 'The "title" attribute is disallowed to accept the following values: "a&b"';

	expect((await mlRuleTest(rule, '<p title="a&amp;b"></p>', config)).violations).toStrictEqual([
		{ severity: 'error', line: 1, col: 11, message, raw: 'a&amp;b' },
	]);
	expect(
		(await mlRuleTest(rule, '<p title={"a&b"} />', { ...config, parser: { '.*': '@markuplint/jsx-parser' } }))
			.violations,
	).toStrictEqual([{ severity: 'error', line: 1, col: 11, message, raw: '"a&b"' }]);
});
