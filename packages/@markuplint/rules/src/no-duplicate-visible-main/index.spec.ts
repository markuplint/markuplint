import { mlRuleTest } from 'markuplint';
import { test, expect } from 'vitest';

import rule from './index.js';

test('[no-duplicate-visible-main-001] single main', async () => {
	const { violations } = await mlRuleTest(rule, '<body><main>content</main></body>');
	expect(violations).toStrictEqual([]);
});

test('[no-duplicate-visible-main-002] main with hidden main', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<body><main>content</main><main hidden>hidden content</main></body>',
	);
	expect(violations).toStrictEqual([]);
});

test('[no-duplicate-visible-main-003] no main', async () => {
	const { violations } = await mlRuleTest(rule, '<body><div>content</div></body>');
	expect(violations).toStrictEqual([]);
});

test('[no-duplicate-visible-main-004] two visible mains', async () => {
	const { violations } = await mlRuleTest(rule, '<body><main>first</main><main>second</main></body>');
	expect(violations).toStrictEqual([
		expect.objectContaining({
			severity: 'error',
			raw: '<main>',
			message: 'There must not be more than one visible "main" element in a document',
		}),
	]);
});

test('[no-duplicate-visible-main-005] three mains one hidden', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<body><main>first</main><main hidden>hidden</main><main>third</main></body>',
	);
	expect(violations).toStrictEqual([
		expect.objectContaining({
			severity: 'error',
			raw: '<main>',
			col: 51,
			message: 'There must not be more than one visible "main" element in a document',
		}),
	]);
});

test('[no-duplicate-visible-main-006] the message is in Japanese with locale ja', async () => {
	const { violations } = await mlRuleTest(rule, '<main></main><main></main>', undefined, false, 'ja');

	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 14,
			message: '文書内に表示される「main」要素は1つまでであるべきです',
			raw: '<main>',
		},
	]);
});

test.each(['<><main /><A as="main" /></>', '<><A as="main" /><main /></>'])(
	'[no-duplicate-visible-main-007] a main that a component whose `as` attribute names the element stands for is not read as having no hidden attribute (%s)',
	async source => {
		const { violations } = await mlRuleTest(rule, source, { parser: { '.*': '@markuplint/jsx-parser' } });
		expect(violations).toStrictEqual([]);
	},
);

test.each(['<><main /><main {...p} /></>', '<><main {...p} /><main /></>'])(
	'[no-duplicate-visible-main-008] a main whose hidden attribute a spread may set is not read as having none (%s)',
	async source => {
		const { violations } = await mlRuleTest(rule, source, { parser: { '.*': '@markuplint/jsx-parser' } });
		expect(violations).toStrictEqual([]);
	},
);

test.each([
	['{#if a}<main></main>{:else}<main></main>{/if}', []],
	[
		'{#if a}<main></main>{/if}<main></main>',
		[
			{
				severity: 'error',
				message: 'There must not be more than one visible "main" element in a document',
				line: 1,
				col: 26,
				raw: '<main>',
			},
		],
	],
])(
	'[no-duplicate-visible-main-009] elements of different branches are not rendered together: %s',
	async (code, expected) => {
		const { violations } = await mlRuleTest(rule, code, {
			rule: true,
			parser: { '.*': '@markuplint/svelte-parser' },
		});
		expect(violations).toStrictEqual(expected);
	},
);

test.each([
	[
		'<main></main><main class="x"></main>',
		{ rule: false, nodeRule: [{ selector: '.x', rule: true }] },
		[
			{
				severity: 'error',
				message: 'There must not be more than one visible "main" element in a document',
				line: 1,
				col: 14,
				raw: '<main class="x">',
			},
		],
	],
	['<main class="x"></main><main></main>', { rule: false, nodeRule: [{ selector: '.x', rule: true }] }, []],
	['<main class="y"></main><main class="x"></main>', { rule: true, nodeRule: [{ selector: '.y', rule: false }] }, []],
])(
	'[no-duplicate-visible-main-010] nodeRules turn the rule on for the second one, or off for the first one: %s %j',
	async (code, config, expected) => {
		const { violations } = await mlRuleTest(rule, code, config);
		expect(violations).toStrictEqual(expected);
	},
);

test.each([
	['<% if (a) { %><main>b</main><% } else { %><main>c</main><% } %>', []],
	['<% if (a) { %><main class="b"><% } else { %><main><% } %>c</main>', []],
	['<% if (a) { %><main>b</main><% } %><main>c</main>', [36]],
])('[no-duplicate-visible-main-011] the branches of a template language: %s', async (code, cols) => {
	const { violations } = await mlRuleTest(rule, code, { parser: { '.*': '@markuplint/ejs-parser' } });
	expect(violations).toStrictEqual(
		cols.map(col => ({
			severity: 'error',
			message: 'There must not be more than one visible "main" element in a document',
			line: 1,
			col,
			raw: '<main>',
		})),
	);
});
