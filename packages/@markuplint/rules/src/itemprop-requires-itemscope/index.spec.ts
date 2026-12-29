import { mlRuleTest } from 'markuplint';
import { describe, test, expect } from 'vitest';

import rule from './index.js';

describe('verify', () => {
	test('[itemprop-requires-itemscope-001] itemprop inside an itemscope ancestor', async () => {
		const { violations } = await mlRuleTest(rule, '<div itemscope><span itemprop="name">x</span></div>');
		expect(violations).toStrictEqual([]);
	});

	test('[itemprop-requires-itemscope-002] itemprop reachable via itemref', async () => {
		// HTML LS does not require the referenced element to be a descendant
		// of the itemscope element. Sibling reachability is sufficient.
		const { violations } = await mlRuleTest(
			rule,
			'<div itemscope itemref="ref-name"></div><span id="ref-name" itemprop="name">y</span>',
		);
		expect(violations).toStrictEqual([]);
	});

	test('[itemprop-requires-itemscope-003] element with both itemscope and itemprop is a property of the item above it', async () => {
		// HTML LS allows an element to be both an item host and contribute a
		// property to an enclosing item: the ancestor itemscope makes the inner
		// element a property, and its own itemscope makes it an item.
		const { violations } = await mlRuleTest(rule, '<div itemscope><div itemscope itemprop="address">x</div></div>');
		expect(violations).toStrictEqual([]);
	});

	test('[itemprop-requires-itemscope-004] whitespace-only itemref contributes no entries; would-be target stays orphan', async () => {
		// `itemref="  "` yields zero non-empty tokens, so the host claims no
		// id at all. Exercises the `if (token)` filter inside the token-
		// collection loop. The standalone span is therefore not reachable
		// via itemref and falls into the orphan branch.
		const { violations } = await mlRuleTest(
			rule,
			'<div itemscope itemref="  "></div><span id="ref-name" itemprop="name">y</span>',
		);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 35,
				message:
					'The element must belong to an item via an ancestor `itemscope` or be referenced by an `itemref`',
				raw: '<span id="ref-name" itemprop="name">',
			},
		]);
	});

	test('[itemprop-requires-itemscope-005] orphan itemprop with no ancestor itemscope and no itemref', async () => {
		const { violations } = await mlRuleTest(rule, '<span itemprop="name">orphan</span>');
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 1,
				message:
					'The element must belong to an item via an ancestor `itemscope` or be referenced by an `itemref`',
				raw: '<span itemprop="name">',
			},
		]);
	});

	test('[itemprop-requires-itemscope-006] itemref token does not match the orphan element id', async () => {
		// `itemref` lists `ref-other` but the orphan span has `id="ref-name"`,
		// so the orphan is NOT reachable via itemref.
		const { violations } = await mlRuleTest(
			rule,
			'<div itemscope itemref="ref-other"></div><span id="ref-name" itemprop="name">orphan</span>',
		);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 42,
				message:
					'The element must belong to an item via an ancestor `itemscope` or be referenced by an `itemref`',
				raw: '<span id="ref-name" itemprop="name">',
			},
		]);
	});

	test('[itemprop-requires-itemscope-007] each orphan in a sequence fires independently', async () => {
		// Loop must process every [itemprop] match, not stop at the first.
		// Pin both violations so a future change that accidentally narrows
		// the loop (or fires for the wrong reason) is caught.
		const { violations } = await mlRuleTest(rule, '<span itemprop="name">a</span><span itemprop="email">b</span>');
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 1,
				message:
					'The element must belong to an item via an ancestor `itemscope` or be referenced by an `itemref`',
				raw: '<span itemprop="name">',
			},
			{
				severity: 'error',
				line: 1,
				col: 31,
				message:
					'The element must belong to an item via an ancestor `itemscope` or be referenced by an `itemref`',
				raw: '<span itemprop="email">',
			},
		]);
	});

	test('[itemprop-requires-itemscope-008] explicit empty id falls into the orphan branch', async () => {
		// `id=""` is not a valid identifier and cannot be an itemref target;
		// the rule must treat such an element the same as having no id at all.
		const { violations } = await mlRuleTest(rule, '<span id="" itemprop="name">orphan</span>');
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 1,
				message:
					'The element must belong to an item via an ancestor `itemscope` or be referenced by an `itemref`',
				raw: '<span id="" itemprop="name">',
			},
		]);
	});
});

describe('trees', () => {
	test('[itemprop-requires-itemscope-009] an itemprop in the content of a template is checked in its tree', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<div itemscope><template><span itemprop="name">x</span></template></div>',
		);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 26,
				message:
					'The element must belong to an item via an ancestor `itemscope` or be referenced by an `itemref`',
				raw: '<span itemprop="name">',
			},
		]);
	});

	test('[itemprop-requires-itemscope-010] an itemscope in the same template makes the item', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<template><div itemscope><span itemprop="name">x</span></div></template>',
		);
		expect(violations).toStrictEqual([]);
	});

	test('[itemprop-requires-itemscope-011] an itemref does not reach an element of another tree', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<div itemscope itemref="n"></div><template><span id="n" itemprop="name">x</span></template>',
		);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 44,
				message:
					'The element must belong to an item via an ancestor `itemscope` or be referenced by an `itemref`',
				raw: '<span id="n" itemprop="name">',
			},
		]);
	});

	test('[itemprop-requires-itemscope-012] an itemref reaches an element of the same template', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<template><div itemscope itemref="n"></div><span id="n" itemprop="name">x</span></template>',
		);
		expect(violations).toStrictEqual([]);
	});

	test('[itemprop-requires-itemscope-013] an itemref that is not known until it is rendered may reach the element', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<div itemscope itemref="{{x}}"></div><span id="foo" itemprop="name">x</span>',
			{ parser: { '.*': '@markuplint/mustache-parser' } },
		);
		expect(violations).toStrictEqual([]);
	});

	test('[itemprop-requires-itemscope-014] an itemref that is not known does not reach into another tree', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<div itemscope itemref="{{x}}"></div><template><span id="foo" itemprop="name">x</span></template>',
			{ parser: { '.*': '@markuplint/mustache-parser' } },
		);
		expect(violations.map(violation => violation.raw)).toStrictEqual(['<span id="foo" itemprop="name">']);
	});

	test('[itemprop-requires-itemscope-015] an itemref reaches an id with the character references resolved', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<div itemscope itemref="&#110;"></div><span id="n" itemprop="name">x</span>',
		);
		expect(violations).toStrictEqual([]);
	});
});

test('[itemprop-requires-itemscope-016] the message is in Japanese with locale ja', async () => {
	const { violations } = await mlRuleTest(rule, '<div itemprop="a"></div>', undefined, false, 'ja');

	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: '要素は祖先の`itemscope`を介してアイテムに属するか、`itemref`から参照される必要があります',
			raw: '<div itemprop="a">',
		},
	]);
});

test('[itemprop-requires-itemscope-017] an id that holds U+00A0 is one token of itemref', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<div itemscope itemref="a\u00A0b"></div><span id="a\u00A0b" itemprop="name">y</span>',
	);
	expect(violations).toStrictEqual([]);
});

test('[itemprop-requires-itemscope-018] an itemscope that is known only when it is rendered may be there', async () => {
	const jsx = { parser: { '.*': '@markuplint/jsx-parser' } };
	expect(
		(await mlRuleTest(rule, '<div {...props}><span itemprop="name">x</span></div>', jsx)).violations,
	).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<div><span itemprop="name">x</span></div>', jsx)).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 6,
			message: 'The element must belong to an item via an ancestor `itemscope` or be referenced by an `itemref`',
			raw: '<span itemprop="name">',
		},
	]);
});

test('[itemprop-requires-itemscope-019] an itemref that a component whose `as` attribute names the element may take for itself may reach the element', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<><S as="div" itemscope itemref="a" /><span id="b" itemprop="name" /></>',
		{ parser: { '.*': '@markuplint/jsx-parser' } },
	);
	expect(violations).toStrictEqual([]);
});

test('[itemprop-requires-itemscope-020] an itemref that a spread may override may reach the element', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<><div itemscope itemref="a" {...props} /><span id="b" itemprop="name" /></>',
		{ parser: { '.*': '@markuplint/jsx-parser' } },
	);
	expect(violations).toStrictEqual([]);
});

test('[itemprop-requires-itemscope-021] an itemref that is not written but a spread may set may reach the element', async () => {
	const { violations } = await mlRuleTest(rule, '<><div itemscope {...props} /><span id="b" itemprop="name" /></>', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([]);
});

test('[itemprop-requires-itemscope-022] an itemref that the element a component stands for by its `as` attribute may have may reach the element', async () => {
	const { violations } = await mlRuleTest(rule, '<><S as="div" /><span id="b" itemprop="name" /></>', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([]);
});

test('[itemprop-requires-itemscope-023] an itemref that is not known does not reach an element that has no id', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<div itemscope itemref="{{x}}"></div><span itemprop="name">x</span>',
		{ parser: { '.*': '@markuplint/mustache-parser' } },
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 38,
			message: 'The element must belong to an item via an ancestor `itemscope` or be referenced by an `itemref`',
			raw: '<span itemprop="name">',
		},
	]);
});

test('[itemprop-requires-itemscope-024] an itemprop element whose id is not known may be what a written itemref refers to', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<><div itemScope itemRef="x" /><span itemProp="name" id={id} /></>',
		{
			parser: { '.*': '@markuplint/jsx-parser' },
		},
	);
	expect(violations).toStrictEqual([]);
});

test('[itemprop-requires-itemscope-025] an itemprop element whose id is not known is reported when no itemref is in the tree', async () => {
	const { violations } = await mlRuleTest(rule, '<><div itemScope /><span itemProp="name" id={id} /></>', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 20,
			message: 'The element must belong to an item via an ancestor `itemscope` or be referenced by an `itemref`',
			raw: '<span itemProp="name" id={id} />',
		},
	]);
});

test('[itemprop-requires-itemscope-026] an element with itemscope and itemprop and no item above it is reported, as its own itemscope does not make it a property', async () => {
	const { violations } = await mlRuleTest(rule, '<div itemscope itemprop="x">x</div>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'The element must belong to an item via an ancestor `itemscope` or be referenced by an `itemref`',
			raw: '<div itemscope itemprop="x">',
		},
	]);
});

test('[itemprop-requires-itemscope-027] an itemprop element whose own spread may make it an item is reported, as that does not make it a property', async () => {
	const { violations } = await mlRuleTest(rule, '<><div itemScope /><span itemProp="name" {...p} /></>', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 20,
			message: 'The element must belong to an item via an ancestor `itemscope` or be referenced by an `itemref`',
			raw: '<span itemProp="name" {...p} />',
		},
	]);
});

test('[itemprop-requires-itemscope-028] an element with an itemref whose itemscope a spread may set may make the element it lists a property', async () => {
	const { violations } = await mlRuleTest(rule, '<><div {...p} itemRef="a" /><p id="a" itemProp="name">x</p></>', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([]);
});

test('[itemprop-requires-itemscope-029] nodeRules turn the rule off for a property', async () => {
	const { violations } = await mlRuleTest(rule, '<p itemprop="a" class="x"></p><p itemprop="b"></p>', {
		rule: true,
		nodeRule: [{ selector: '.x', rule: false }],
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			message: 'The element must belong to an item via an ancestor `itemscope` or be referenced by an `itemref`',
			line: 1,
			col: 31,
			raw: '<p itemprop="b">',
		},
	]);
});

test.each<[string, string[]]>([
	['<div itemscope><template x-teleport="body"><i itemprop="a">a</i></template></div>', []],
	['<template x-if="a"><i itemprop="a">a</i></template>', ['<i itemprop="a">']],
])('[itemprop-requires-itemscope-030] what `x-teleport` renders may be in an item: %s', async (code, raws) => {
	const { violations } = await mlRuleTest(rule, code, {
		parser: { '.*': '@markuplint/alpine-parser' },
		specs: { '.*': '@markuplint/alpine-spec' },
	});
	expect(violations.map(({ raw }) => raw)).toStrictEqual(raws);
});
