import { mlRuleTest } from 'markuplint';
import { test, expect } from 'vitest';

import rule from './index.js';

test('[no-duplicate-aria-owns-001] each element has one owner', async () => {
	expect(
		(await mlRuleTest(rule, '<div aria-owns="a"></div><div aria-owns="b"></div><p id="a"></p><p id="b"></p>'))
			.violations,
	).toStrictEqual([]);
});

test('[no-duplicate-aria-owns-002] an ID listed twice in one aria-owns is one owner', async () => {
	expect((await mlRuleTest(rule, '<div aria-owns="a a"></div><p id="a"></p>')).violations).toStrictEqual([]);
});

test('[no-duplicate-aria-owns-003] an ID that no element has is left to no-refer-to-non-existent-id', async () => {
	expect((await mlRuleTest(rule, '<div aria-owns="a"></div><div aria-owns="a"></div>')).violations).toStrictEqual([]);
});

test('[no-duplicate-aria-owns-004] an ID is resolved in the tree of the aria-owns', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				'<div aria-owns="a"></div><p id="a"></p><template><div aria-owns="a"></div><p id="a"></p></template>',
			)
		).violations,
	).toStrictEqual([]);
});

test('[no-duplicate-aria-owns-005] a dynamic value is not judged', async () => {
	expect(
		(
			await mlRuleTest(rule, '<><div aria-owns="a"></div><div aria-owns={owns}></div><p id="a"></p></>', {
				parser: { '.*': '@markuplint/jsx-parser' },
			})
		).violations,
	).toStrictEqual([]);
});

test('[no-duplicate-aria-owns-006] a later aria-owns that lists an ID an earlier one lists', async () => {
	expect(
		(await mlRuleTest(rule, '<div aria-owns="a"></div><div aria-owns="b a"></div><p id="a"></p><p id="b"></p>'))
			.violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 44,
			message: 'The "a" ID is already referred to by the "aria-owns" of another element',
			raw: 'a',
		},
	]);
});

test('[no-duplicate-aria-owns-007] with locale ja', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				'<div aria-owns="a"></div><div aria-owns="a"></div><p id="a"></p>',
				undefined,
				false,
				'ja',
			)
		).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 42,
			message: 'ID「a」はすでに別の要素のaria-owns属性で参照されています',
			raw: 'a',
		},
	]);
});

test('[no-duplicate-aria-owns-008] an element that lists its own ID is not an owner of it', async () => {
	expect(
		(await mlRuleTest(rule, '<div id="a" aria-owns="a"></div><div aria-owns="a"></div>')).violations,
	).toStrictEqual([]);
});

test('[no-duplicate-aria-owns-009] an id is read with its character references decoded', async () => {
	expect(
		(await mlRuleTest(rule, '<div aria-owns="x"></div><div aria-owns="&#120;"></div><span id="x"></span>'))
			.violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 42,
			message: 'The "x" ID is already referred to by the "aria-owns" of another element',
			raw: '&#120;',
		},
	]);
});

test('[no-duplicate-aria-owns-010] the earlier aria-owns may be one of an element that a component renders', async () => {
	const { violations } = await mlRuleTest(rule, '<><List /><div aria-owns="i"></div><div id="i"></div></>', {
		parser: { '.*': '@markuplint/jsx-parser' },
		pretenders: [
			{
				selector: 'List',
				as: { element: 'div', contents: [{ element: 'div', attrs: [{ name: 'aria-owns', value: 'i' }] }] },
			},
		],
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 27,
			message: 'The "i" ID is already referred to by the "aria-owns" of another element',
			raw: 'i',
		},
	]);
});

test('[no-duplicate-aria-owns-011] two aria-owns that refer to an element a component renders', async () => {
	const { violations } = await mlRuleTest(rule, '<><div aria-owns="i"></div><div aria-owns="i"></div><Item /></>', {
		parser: { '.*': '@markuplint/jsx-parser' },
		pretenders: [
			{
				selector: 'Item',
				as: { element: 'div', contents: [{ element: 'div', attrs: [{ name: 'id', value: 'i' }] }] },
			},
		],
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 44,
			message: 'The "i" ID is already referred to by the "aria-owns" of another element',
			raw: 'i',
		},
	]);
});

test('[no-duplicate-aria-owns-012] an aria-owns that a component whose `as` attribute names the element may take for itself is not judged', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<><div aria-owns="x" /><A as="div" aria-owns="x" /><span id="x" /></>',
		{ parser: { '.*': '@markuplint/jsx-parser' } },
	);
	expect(violations).toStrictEqual([]);
});

test('[no-duplicate-aria-owns-013] an aria-owns that a spread after it may override is not judged', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<><div aria-owns="x" /><div aria-owns="x" {...p} /><span id="x" /></>',
		{ parser: { '.*': '@markuplint/jsx-parser' } },
	);
	expect(violations).toStrictEqual([]);
});

test('[no-duplicate-aria-owns-014] an earlier aria-owns that a component may take for itself does not make a later one a second owner', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<><A as="div" aria-owns="x" /><div aria-owns="x" /><span id="x" /></>',
		{ parser: { '.*': '@markuplint/jsx-parser' } },
	);
	expect(violations).toStrictEqual([]);
});

test('[no-duplicate-aria-owns-015] an earlier aria-owns that a spread after it may override does not make a later one a second owner', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<><div aria-owns="x" {...p} /><div aria-owns="x" /><span id="x" /></>',
		{ parser: { '.*': '@markuplint/jsx-parser' } },
	);
	expect(violations).toStrictEqual([]);
});

test('[no-duplicate-aria-owns-016] after an aria-owns that the markup does not tell, the second known one that lists the ID is reported', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<><A as="div" aria-owns="x" /><div aria-owns="x" /><div aria-owns="x" /><span id="x" /></>',
		{ parser: { '.*': '@markuplint/jsx-parser' } },
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 68,
			message: 'The "x" ID is already referred to by the "aria-owns" of another element',
			raw: 'x',
		},
	]);
});

test('[no-duplicate-aria-owns-017] an element whose id a component may take for itself is not known to be the one that the aria-owns refer to', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<><div aria-owns="x" /><div aria-owns="x" /><A as="span" id="x" /></>',
		{ parser: { '.*': '@markuplint/jsx-parser' } },
	);
	expect(violations).toStrictEqual([]);
});

test('[no-duplicate-aria-owns-018] an element whose id a spread after it may override is not known to be the one that the aria-owns refer to', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<><div aria-owns="x" /><div aria-owns="x" /><span id="x" {...p} /></>',
		{ parser: { '.*': '@markuplint/jsx-parser' } },
	);
	expect(violations).toStrictEqual([]);
});

test.each([
	[
		'<p id="x"></p><div aria-owns="x"></div><div aria-owns="x" class="x"></div>',
		{ rule: false, nodeRule: [{ selector: '.x', rule: true }] },
		[
			{
				severity: 'error',
				message: 'The "x" ID is already referred to by the "aria-owns" of another element',
				line: 1,
				col: 56,
				raw: 'x',
			},
		],
	],
	[
		'<p id="x"></p><div aria-owns="x" class="y"></div><div aria-owns="x"></div><div aria-owns="x"></div>',
		{ rule: true, nodeRule: [{ selector: '.y', rule: false }] },
		[
			{
				severity: 'error',
				message: 'The "x" ID is already referred to by the "aria-owns" of another element',
				line: 1,
				col: 91,
				raw: 'x',
			},
		],
	],
])(
	'[no-duplicate-aria-owns-019] nodeRules turn the rule on for the second one, or off for the first one: %s %j',
	async (code, config, expected) => {
		const { violations } = await mlRuleTest(rule, code, config);
		expect(violations).toStrictEqual(expected);
	},
);

test.each([
	['vue', '<template><p><i v-if="a" aria-owns="x"></i><b v-else aria-owns="x"></b><i id="x"></i></p></template>'],
	['jsx', 'const A = () => <i aria-owns="x" />; const B = () => <b aria-owns="x" />; const C = () => <i id="x" />;'],
	[
		'jsx',
		'const A = () => <p><i aria-owns="x" /><i id="x" /></p>; const B = () => <p><i aria-owns="x" /><i id="x" /></p>;',
	],
])(
	'[no-duplicate-aria-owns-020] two of which a render may have only one do not refer to an element at the same time (%s: %s)',
	async (language, code) => {
		const { violations } = await mlRuleTest(rule, code, { parser: { '.*': `@markuplint/${language}-parser` } });
		expect(violations).toStrictEqual([]);
	},
);

test('[no-duplicate-aria-owns-021] the first one that is rendered with another is the first referrer', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<template><p><i v-if="a" aria-owns="x"></i><b v-else aria-owns="x"></b><i aria-owns="x"></i><i id="x"></i></p></template>',
		{ parser: { '.*': '@markuplint/vue-parser' } },
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 86,
			message: 'The "x" ID is already referred to by the "aria-owns" of another element',
			raw: 'x',
		},
	]);
});
