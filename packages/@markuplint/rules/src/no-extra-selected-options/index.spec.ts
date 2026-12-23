import { mlRuleTest } from 'markuplint';
import { test, expect } from 'vitest';

import rule from './index.js';

test('[no-extra-selected-options-001] zero selected options', async () => {
	const { violations } = await mlRuleTest(rule, '<select><option>a</option><option>b</option></select>');
	expect(violations.length).toBe(0);
});

test('[no-extra-selected-options-002] exactly one selected option', async () => {
	const { violations } = await mlRuleTest(rule, '<select><option selected>a</option><option>b</option></select>');
	expect(violations.length).toBe(0);
});

test('[no-extra-selected-options-003] multiple selected with multiple attribute', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<select multiple><option selected>a</option><option selected>b</option></select>',
	);
	expect(violations.length).toBe(0);
});

test('[no-extra-selected-options-004] selected options inside optgroup respected', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<select><optgroup label="g"><option selected>a</option><option>b</option></optgroup></select>',
	);
	expect(violations.length).toBe(0);
});

test('[no-extra-selected-options-005] two selected options without multiple', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<select><option selected>a</option><option selected>b</option></select>',
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 36,
			message:
				'The "select" element cannot have more than one selected "option" descendant unless the "multiple" attribute is specified',
			raw: '<option selected>',
		},
	]);
});

test('[no-extra-selected-options-006] selected spans select and optgroup descendants', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<select><option selected>a</option><optgroup label="g"><option selected>b</option></optgroup></select>',
	);
	expect(violations.length).toBe(1);
	expect(violations[0]?.line).toBe(1);
	expect(violations[0]?.col).toBe(56);
});

test('[no-extra-selected-options-007] three selected reports two excess', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<select><option selected>a</option><option selected>b</option><option selected>c</option></select>',
	);
	expect(violations.length).toBe(2);
	expect(violations.map(v => v.col)).toStrictEqual([36, 63]);
});

test('[no-extra-selected-options-008] the message is in Japanese with locale ja', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<select><option selected></option><option selected></option></select>',
		undefined,
		false,
		'ja',
	);

	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 35,
			message:
				'「multiple」属性が指定されていない場合、「select」要素は選択された「option」の子孫を複数持つことはできません',
			raw: '<option selected>',
		},
	]);
});

test('[no-extra-selected-options-009] a component whose `as` attribute names the element is checked as that element', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<x-select as="select"><option selected>a</option><option selected>b</option></x-select>',
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 50,
			message:
				'The "select" element cannot have more than one selected "option" descendant unless the "multiple" attribute is specified',
			raw: '<option selected>',
		},
	]);
});

test('[no-extra-selected-options-010] a component of a framework whose `as` attribute names the element is not judged by the props it may take for itself', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<Select as="select"><option selected>a</option><option selected>b</option></Select>',
		{ parser: { '.*': '@markuplint/jsx-parser' } },
	);
	expect(violations).toStrictEqual([]);
});

test('[no-extra-selected-options-011] a component that a pretender with `inheritAttrs` makes the element is judged, with no `as` written', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<x-select><option selected>a</option><option selected>b</option></x-select>',
		{ pretenders: [{ selector: 'x-select', as: { element: 'select', inheritAttrs: true } }] },
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 38,
			message:
				'The "select" element cannot have more than one selected "option" descendant unless the "multiple" attribute is specified',
			raw: '<option selected>',
		},
	]);
});

test('[no-extra-selected-options-012] a `multiple` attribute that a spread may set is not read as absent', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<select {...props}><option selected>a</option><option selected>b</option></select>',
		{ parser: { '.*': '@markuplint/jsx-parser' } },
	);
	expect(violations).toStrictEqual([]);
});

test('[no-extra-selected-options-013] an option that the pretender declares in the contents of the select is one of its options', async () => {
	const { violations } = await mlRuleTest(rule, '<Sel><option selected>b</option></Sel>', {
		parser: { '.*': '@markuplint/jsx-parser' },
		pretenders: [
			{
				selector: 'Sel',
				as: {
					element: 'select',
					inheritAttrs: true,
					contents: [{ element: 'option', attrs: [{ name: 'selected' }] }, { slot: true }],
				},
			},
		],
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 6,
			message:
				'The "select" element cannot have more than one selected "option" descendant unless the "multiple" attribute is specified',
			raw: '<option selected>',
		},
	]);
});

test.each([
	[
		'<select><option selected>a</option><option selected class="x">b</option><option selected>c</option></select>',
		{ rule: true, nodeRule: [{ selector: '.x', rule: false }] },
		[
			{
				severity: 'error',
				message:
					'The "select" element cannot have more than one selected "option" descendant unless the "multiple" attribute is specified',
				line: 1,
				col: 73,
				raw: '<option selected>',
			},
		],
	],
	[
		'<select><option selected>a</option><option selected>b</option></select>',
		{ rule: true, nodeRule: [{ selector: 'select', rule: false }] },
		[],
	],
	[
		'<select><option selected>a</option><option selected>b</option></select>',
		{ rule: false, nodeRule: [{ selector: 'select', rule: { severity: 'info' as const } }] },
		[
			{
				severity: 'info',
				message:
					'The "select" element cannot have more than one selected "option" descendant unless the "multiple" attribute is specified',
				line: 1,
				col: 36,
				raw: '<option selected>',
			},
		],
	],
	[
		'<select><option selected>a</option><option selected>b</option></select>',
		{ rule: false, nodeRule: [{ selector: 'option', rule: true }] },
		[
			{
				severity: 'error',
				message:
					'The "select" element cannot have more than one selected "option" descendant unless the "multiple" attribute is specified',
				line: 1,
				col: 36,
				raw: '<option selected>',
			},
		],
	],
])(
	'[no-extra-selected-options-014] nodeRules turn the rule off for an option or the select: %s %j',
	async (code, config, expected) => {
		const { violations } = await mlRuleTest(rule, code, config);
		expect(violations).toStrictEqual(expected);
	},
);

test.each([
	[
		'<select>{#if a}<option selected>a</option>{:else}<option selected>b</option>{/if}</select>',
		{ rule: true, parser: { '.*': '@markuplint/svelte-parser' } },
		[],
	],
	[
		'<select>{#if a}<optgroup label="a"><option selected>a</option></optgroup>{:else}<option selected>b</option>{/if}</select>',
		{ rule: true, parser: { '.*': '@markuplint/svelte-parser' } },
		[],
	],
	[
		'<select>{a ? <option selected>a</option> : <option selected>b</option>}</select>',
		{ rule: true, parser: { '.*': '@markuplint/jsx-parser' } },
		[],
	],
	[
		'<select>{#if a}<option selected>a</option>{/if}<option selected>b</option></select>',
		{ rule: true, parser: { '.*': '@markuplint/svelte-parser' } },
		[
			{
				severity: 'error',
				message:
					'The "select" element cannot have more than one selected "option" descendant unless the "multiple" attribute is specified',
				line: 1,
				col: 48,
				raw: '<option selected>',
			},
		],
	],
	[
		'<select><><option selected>a</option></><option selected>b</option></select>',
		{ rule: true, parser: { '.*': '@markuplint/jsx-parser' } },
		[
			{
				severity: 'error',
				message:
					'The "select" element cannot have more than one selected "option" descendant unless the "multiple" attribute is specified',
				line: 1,
				col: 41,
				raw: '<option selected>',
			},
		],
	],
])(
	'[no-extra-selected-options-015] options of different branches are not rendered together: %s %j',
	async (code, config, expected) => {
		const { violations } = await mlRuleTest(rule, code, config);
		expect(violations).toStrictEqual(expected);
	},
);
