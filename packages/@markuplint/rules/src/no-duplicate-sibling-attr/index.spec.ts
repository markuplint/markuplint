import { mlRuleTest } from 'markuplint';
import { describe, test, expect } from 'vitest';

import rule from './index.js';

test('[no-duplicate-sibling-attr-001] multiple track default is invalid', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<video><track kind="subtitles" src="a.vtt" default><track kind="captions" src="b.vtt" default></video>',
	);
	expect(violations).toStrictEqual([
		expect.objectContaining({
			severity: 'error',
			raw: '<track kind="captions" src="b.vtt" default>',
			message: 'The "default" attribute must not appear on more than one "track" element within the same parent',
		}),
	]);
});

test('[no-duplicate-sibling-attr-002] single track default is valid', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<video><track kind="subtitles" src="a.vtt" default><track kind="captions" src="b.vtt"></video>',
	);
	expect(violations).toStrictEqual([]);
});

test('[no-duplicate-sibling-attr-003] multiple track default in audio is invalid', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<audio><track kind="subtitles" src="a.vtt" default><track kind="captions" src="b.vtt" default></audio>',
	);
	expect(violations).toStrictEqual([
		expect.objectContaining({
			severity: 'error',
			raw: '<track kind="captions" src="b.vtt" default>',
			message: 'The "default" attribute must not appear on more than one "track" element within the same parent',
		}),
	]);
});

test('[no-duplicate-sibling-attr-004] the message is in Japanese with locale ja', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<video><track kind="subtitles" src="a.vtt" default><track kind="captions" src="b.vtt" default></video>',
		undefined,
		false,
		'ja',
	);

	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 52,
			message: '「default」属性は、同じ親の中にある複数の「track」要素に指定するべきではありません',
			raw: '<track kind="captions" src="b.vtt" default>',
		},
	]);
});

test.each([
	'<video><track default /><T as="track" default /></video>',
	'<video><T as="track" default /><track default /></video>',
])(
	'[no-duplicate-sibling-attr-005] an attribute that a component whose `as` attribute names the element may take for itself is not judged (%s)',
	async source => {
		const { violations } = await mlRuleTest(rule, source, { parser: { '.*': '@markuplint/jsx-parser' } });
		expect(violations).toStrictEqual([]);
	},
);

test.each([
	'<video><track default /><track default {...p} /></video>',
	'<video><track default {...p} /><track default /></video>',
])(
	'[no-duplicate-sibling-attr-006] an attribute that a spread after it may override is not judged (%s)',
	async source => {
		const { violations } = await mlRuleTest(rule, source, { parser: { '.*': '@markuplint/jsx-parser' } });
		expect(violations).toStrictEqual([]);
	},
);

test.each([
	[
		'<video>{#if a}<track default><track default>{/if}</video>',
		{ rule: true, parser: { '.*': '@markuplint/svelte-parser' } },
		[
			{
				severity: 'error',
				message:
					'The "default" attribute must not appear on more than one "track" element within the same parent',
				line: 1,
				col: 30,
				raw: '<track default>',
			},
		],
	],
	[
		'<video><track default>{#if a}<track default>{/if}</video>',
		{ rule: true, parser: { '.*': '@markuplint/svelte-parser' } },
		[
			{
				severity: 'error',
				message:
					'The "default" attribute must not appear on more than one "track" element within the same parent',
				line: 1,
				col: 30,
				raw: '<track default>',
			},
		],
	],
	[
		'<video>{#if a}<track default>{/if}<track default></video>',
		{ rule: true, parser: { '.*': '@markuplint/svelte-parser' } },
		[
			{
				severity: 'error',
				message:
					'The "default" attribute must not appear on more than one "track" element within the same parent',
				line: 1,
				col: 35,
				raw: '<track default>',
			},
		],
	],
	[
		'<video>{#if a}<track default>{/if}<track default><track></video>',
		{ rule: true, parser: { '.*': '@markuplint/svelte-parser' } },
		[
			{
				severity: 'error',
				message:
					'The "default" attribute must not appear on more than one "track" element within the same parent',
				line: 1,
				col: 35,
				raw: '<track default>',
			},
		],
	],
	[
		'<video>{#if a}<track default>{:else}<track default>{/if}</video>',
		{ rule: true, parser: { '.*': '@markuplint/svelte-parser' } },
		[],
	],
	[
		'<video><track default /><><track default /></></video>',
		{ rule: true, parser: { '.*': '@markuplint/jsx-parser' } },
		[
			{
				severity: 'error',
				message:
					'The "default" attribute must not appear on more than one "track" element within the same parent',
				line: 1,
				col: 27,
				raw: '<track default />',
			},
		],
	],
	[
		'<template><video><track default><template v-if="a"><track default></template></video></template>',
		{ rule: true, parser: { '.*': '@markuplint/vue-parser' } },
		[
			{
				severity: 'error',
				message:
					'The "default" attribute must not appear on more than one "track" element within the same parent',
				line: 1,
				col: 52,
				raw: '<track default>',
			},
		],
	],
])(
	'[no-duplicate-sibling-attr-007] siblings of a conditional block and of a fragment: %s %j',
	async (code, config, expected) => {
		const { violations } = await mlRuleTest(rule, code, config);
		expect(violations).toStrictEqual(expected);
	},
);

test('[no-duplicate-sibling-attr-008] an element of SVG that has the name of the HTML one is not it', async () => {
	const { violations } = await mlRuleTest(rule, '<svg><track default /><track default /></svg>');
	expect(violations).toStrictEqual([]);
});

test.each([
	[
		'<template><C><template #a><track default></template><template #b><track default></template></C></template>',
		{ rule: true, parser: { '.*': '@markuplint/vue-parser' } },
		[],
	],
	[
		'<template><C><template #a><track default><track default></template></C></template>',
		{ rule: true, parser: { '.*': '@markuplint/vue-parser' } },
		[
			{
				severity: 'error',
				message:
					'The "default" attribute must not appear on more than one "track" element within the same parent',
				line: 1,
				col: 42,
				raw: '<track default>',
			},
		],
	],
	[
		'<template><C><track default><template #b><track default></template><track default></C></template>',
		{ rule: true, parser: { '.*': '@markuplint/vue-parser' } },
		[
			{
				severity: 'error',
				message:
					'The "default" attribute must not appear on more than one "track" element within the same parent',
				line: 1,
				col: 68,
				raw: '<track default>',
			},
		],
	],
	[
		'<template><video><track default><slot><track default></slot></video></template>',
		{ rule: true, parser: { '.*': '@markuplint/vue-parser' } },
		[
			{
				severity: 'error',
				message:
					'The "default" attribute must not appear on more than one "track" element within the same parent',
				line: 1,
				col: 39,
				raw: '<track default>',
			},
		],
	],
])(
	'[no-duplicate-sibling-attr-009] the content of another slot has a parent of its own: %s %j',
	async (code, config, expected) => {
		const { violations } = await mlRuleTest(rule, code, config);
		expect(violations).toStrictEqual(expected);
	},
);

test.each([
	[
		'<video><track class="x" default><track default></video>',
		{ rule: true, nodeRule: [{ selector: '.x', rule: false }] },
		[],
	],
	[
		'<video><track class="x" default><track default><track default></video>',
		{ rule: true, nodeRule: [{ selector: '.x', rule: false }] },
		[
			{
				severity: 'error',
				message:
					'The "default" attribute must not appear on more than one "track" element within the same parent',
				line: 1,
				col: 48,
				raw: '<track default>',
			},
		],
	],
])(
	'[no-duplicate-sibling-attr-010] an element that nodeRules turn the rule off for makes no other one a duplicate: %s %j',
	async (code, config, expected) => {
		const { violations } = await mlRuleTest(rule, code, config);
		expect(violations).toStrictEqual(expected);
	},
);

describe('the branches of a condition', () => {
	const svelte = { parser: { '.*': '@markuplint/svelte-parser' } };
	const message = 'The "default" attribute must not appear on more than one "track" element within the same parent';

	test.each([
		['<video>{#if a}<track default><track default>{/if}</video>', 30],
		['<video><track default>{#if a}<track default>{/if}</video>', 30],
		['<video>{#if a}<track default>{/if}<track default></video>', 35],
		['<video>{#if a}<track default>{/if}<track default><track></video>', 35],
	])(
		'[no-duplicate-sibling-attr-011] an element of a branch is a sibling of those that are rendered with it (%s)',
		async (source, col) => {
			const { violations } = await mlRuleTest(rule, source, svelte);
			expect(violations).toStrictEqual([{ severity: 'error', line: 1, col, message, raw: '<track default>' }]);
		},
	);

	test('[no-duplicate-sibling-attr-012] an element of another branch is not a sibling', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<video>{#if a}<track default>{:else}<track default>{/if}</video>',
			svelte,
		);
		expect(violations).toStrictEqual([]);
	});
});

describe('components', () => {
	const options = {
		parser: { '.*': '@markuplint/jsx-parser' },
		pretenders: [
			{
				selector: 'Player',
				as: {
					element: 'div',
					contents: [
						{
							element: 'video',
							contents: [{ element: 'track', attrs: [{ name: 'default' }] }, { slot: true as const }],
						},
					],
				},
			},
			{ selector: 'Video', as: { element: 'video', contents: [{ slot: true as const }] } },
			{
				selector: 'Tracks',
				as: { element: '#fragment', contents: [{ element: 'track', attrs: [{ name: 'default' }] }] },
			},
			{
				selector: 'Pair',
				as: {
					element: 'video',
					contents: [
						{ element: 'track', attrs: [{ name: 'default' }] },
						{ element: 'track', attrs: [{ name: 'default' }] },
					],
				},
			},
		],
	};
	const message = 'The "default" attribute must not appear on more than one "track" element within the same parent';

	test.each([
		['<Player><track default /></Player>', { col: 9, raw: '<track default />' }],
		['<Video><track default /><track default /></Video>', { col: 25, raw: '<track default />' }],
		['<video><track default /><Tracks /></video>', { col: 25, raw: '<Tracks />' }],
		['<video><Tracks /><track default /></video>', { col: 18, raw: '<track default />' }],
	])(
		'[no-duplicate-sibling-attr-013] what a component renders next to an element is a sibling (%s)',
		async (source, expected) => {
			const { violations } = await mlRuleTest(rule, source, options);
			expect(violations).toStrictEqual([{ severity: 'error', line: 1, message, ...expected }]);
		},
	);

	test('[no-duplicate-sibling-attr-014] two that one component renders are not judged where it is used', async () => {
		const { violations } = await mlRuleTest(rule, '<Pair />', options);
		expect(violations).toStrictEqual([]);
	});

	test('[no-duplicate-sibling-attr-015] what a component renders is not reported when the rule is disabled for the component', async () => {
		const { violations } = await mlRuleTest(rule, '<video><track default /><Tracks /></video>', {
			...options,
			nodeRule: [{ selector: 'Tracks', rule: false }],
		});
		expect(violations).toStrictEqual([]);
	});
});
