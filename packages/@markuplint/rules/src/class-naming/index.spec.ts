import { mlRuleTest } from 'markuplint';
import { test, expect } from 'vitest';

import rule from './index.js';

test('[class-naming-001] pass class name', async () => {
	const { violations } = await mlRuleTest(
		rule,
		`
		<div class="c-root">
			<div class="c-root__el"></div>
			<div class="c-root__el2"></div>
		</div>
		`,
		{
			rule: {
				severity: 'error',
				value: '/^c-[a-z]+/',
			},
		},
	);
	expect(violations.length).toBe(0);
});

test('[class-naming-002] unmatched class name', async () => {
	const { violations } = await mlRuleTest(
		rule,
		`
		<div class="c-root">
			<div class="c-root__el"></div>
			<div class="c-root__el2"></div>
		</div>
		`,
		{
			rule: {
				severity: 'error',
				value: '/^c-[a-z]+/',
			},
			nodeRule: [
				{
					selector: '[class^="c-"]:not([class*="__"])',
					rule: {
						severity: 'error',
						value: '/^c-[a-z]+__[a-z0-9]+/',
					},
				},
			],
		},
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			message: 'The "c-root" class name is unmatched with the below patterns: "/^c-[a-z]+__[a-z0-9]+/"',
			line: 2,
			col: 15,
			raw: 'c-root',
		},
	]);
});

test('[class-naming-003] childNodeRules', async () => {
	const { violations } = await mlRuleTest(
		rule,
		`
		<div class="c-root">
			<div class="c-root_x"></div>
		</div>
		`,
		{
			rule: {
				severity: 'error',
				value: '/^c-[a-z]+/',
			},
			childNodeRule: [
				{
					selector: '[class^="c-"]:not([class*="__"])',
					rule: {
						severity: 'error',
						value: '/^c-[a-z]+__[a-z0-9]+/',
					},
				},
			],
		},
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			message: 'The "c-root_x" class name is unmatched with the below patterns: "/^c-[a-z]+__[a-z0-9]+/"',
			line: 3,
			col: 16,
			raw: 'c-root_x',
		},
	]);
});

test('[class-naming-004] unmatched class name (2)', async () => {
	const { violations } = await mlRuleTest(
		rule,
		`
		<div class="c-root">
			<div class="c-root__x">
				<div class="c-root__y"></div>
				<main>
					<div class="hoge"></div>
				</main>
			</div>
		</div>
		`,
		{
			rule: {
				severity: 'error',
				value: '/^c-[a-z]+/',
			},
		},
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			message: 'The "hoge" class name is unmatched with the below patterns: "/^c-[a-z]+/"',
			line: 6,
			col: 18,
			raw: 'hoge',
		},
	]);
});

test('[class-naming-005] multi pattern', async () => {
	const { violations } = await mlRuleTest(
		rule,
		`
		<div class="c-root">
			<div class="c-root__el"></div>
			<div class="exceptional"></div>
		</div>
		`,
		{
			rule: {
				severity: 'error',
				value: ['/^c-[a-z]+/', 'exceptional'],
			},
		},
	);
	expect(violations.length).toBe(0);
});

test('[class-naming-006] childNodeRules multi selectors', async () => {
	const { violations } = await mlRuleTest(
		rule,
		`
		<div class="c-root">
			<div class="c-root__x">
				<div class="c-root__y"></div>
				<main>
					<div class="hoge"></div>
				</main>
			</div>
		</div>
		`,
		{
			rule: {
				severity: 'error',
				value: '/^c-[a-z]+/',
			},
			childNodeRule: [
				{
					selector: ':where([class^="c-"]:not([class*="__"]))',
					rule: {
						severity: 'error',
						value: '/^c-[a-z]+__[a-z0-9]+/',
					},
					inheritance: true,
				},
				{
					selector: 'main',
					rule: {
						severity: 'error',
						value: 'hoge2',
					},
					inheritance: true,
				},
			],
		},
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			message: 'The "hoge" class name is unmatched with the below patterns: "hoge2"',
			line: 6,
			col: 18,
			raw: 'hoge',
		},
	]);
});

test('[class-naming-007] childNodeRules multi selectors (No error)', async () => {
	const { violations } = await mlRuleTest(
		rule,
		`
		<div class="c-root">
			<div class="c-root__x">
				<div class="c-root__y"></div>
				<main>
					<div class="hoge"></div>
				</main>
			</div>
		</div>
		`,
		{
			rule: {
				severity: 'error',
				value: '/^c-[a-z]+/',
			},
			childNodeRule: [
				{
					selector: ':where([class^="c-"]:not([class*="__"]))',
					rule: {
						severity: 'error',
						value: '/^c-[a-z]+__[a-z0-9]+/',
					},
					inheritance: true,
				},
				{
					selector: 'main',
					rule: {
						severity: 'error',
						value: '/^(?!c-).+$/',
					},
					inheritance: true,
				},
			],
		},
	);
	expect(violations.length).toBe(0);
});

test('[class-naming-008] Dynamic value', async () => {
	const { violations } = await mlRuleTest(rule, '<div className={style}></div>', {
		rule: {
			value: '/^c-[a-z]+/',
		},
		parser: {
			'.*': '@markuplint/jsx-parser',
		},
	});
	expect(violations.length).toBe(0);
});

test('[class-naming-009] regexSelector', async () => {
	const { violations } = await mlRuleTest(
		rule,
		`<section class="Card">
	<div class="Card__header">
		<div class="Heading"><h3 class="Heading__lv3">Title</h3></div>
	</div>
	<div class="Card__body">
		<div class="List">
			<ul class="List__group">
				<li>...</li>
				<li>...</li>
				<li>...</li>
			</ul>
		</div>
	</div>
</section>

<section class="Card">
	<div class="Card__header">
		<!-- 👎 It is "Card" scope, Don't use the element owned "Heading" -->
		<h3 class="Heading__lv3">Title</h3>
	</div>
	<div class="Card__body">
		<div class="Card__body-el">...</div>
		<!-- 👎 It is "Card" scope, Don't use the element owned "List" -->
		<ul class="List__group">
			<li>...</li>
			<li>...</li>
			<li>...</li>
		</ul>
		<div class="List">
			<!-- 👎 It is not "Card" scope instead of "List" scope here -->
			<ul class="Card__list">
				<li>...</li>
				<li>...</li>
				<li>...</li>
			</ul>
		</div>
	</div>
</section>
`,
		{
			rule: '/.+/',
			childNodeRule: [
				{
					regexSelector: {
						attrName: 'class',
						attrValue: '/^(?<BlockName>[A-Z][a-z0-9]+)(?:__[a-z][a-z0-9-]+)?$/',
					},
					rule: {
						value: ['/^{{BlockName}}__[a-z][a-z0-9-]+$/', '/^([A-Z][a-z0-9]+)$/'],
						reason: 'Do not allow include the element in a no-own block.',
					},
				},
			],
		},
	);
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 19,
			col: 14,
			raw: 'Heading__lv3',
			message:
				'The "Heading__lv3" class name is unmatched with the below patterns: "/^Card__[a-z][a-z0-9-]+$/", "/^([A-Z][a-z0-9]+)$/"',
			reason: 'Do not allow include the element in a no-own block.',
		},
		{
			severity: 'warning',
			line: 24,
			col: 14,
			raw: 'List__group',
			message:
				'The "List__group" class name is unmatched with the below patterns: "/^Card__[a-z][a-z0-9-]+$/", "/^([A-Z][a-z0-9]+)$/"',
			reason: 'Do not allow include the element in a no-own block.',
		},
		{
			severity: 'warning',
			line: 31,
			col: 15,
			raw: 'Card__list',
			message:
				'The "Card__list" class name is unmatched with the below patterns: "/^List__[a-z][a-z0-9-]+$/", "/^([A-Z][a-z0-9]+)$/"',
			reason: 'Do not allow include the element in a no-own block.',
		},
	]);
});

test('[class-naming-010] regexSelector inheritance', async () => {
	const { violations } = await mlRuleTest(
		rule,
		`<html>
<body class="Card">
	<div class="Card__heading">
		<div class="Heading">
			<div class="Heading__text"></div>
		</div>
	</div>
	<div class="Card__text"></div>
	<div class="Heading_text"></div>
	<div class="Card_text"></div>
</body>
</html>
`,
		{
			rule: '/.+/',
			childNodeRule: [
				{
					regexSelector: {
						attrName: 'class',
						attrValue: '/^(?<BlockName>[A-Z][a-z0-9]+)(?:__[a-z][a-z0-9-]+)?$/',
					},
					inheritance: true,
					rule: {
						value: ['/^{{BlockName}}__[a-z][a-z0-9-]+$/', '/^([A-Z][a-z0-9]+)$/'],
						reason: 'Do not allow include the element in a no-own block.',
					},
				},
			],
		},
	);
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 9,
			col: 14,
			message:
				'The "Heading_text" class name is unmatched with the below patterns: "/^Card__[a-z][a-z0-9-]+$/", "/^([A-Z][a-z0-9]+)$/"',
			raw: 'Heading_text',
			reason: 'Do not allow include the element in a no-own block.',
		},
		{
			severity: 'warning',
			line: 10,
			col: 14,
			message:
				'The "Card_text" class name is unmatched with the below patterns: "/^Card__[a-z][a-z0-9-]+$/", "/^([A-Z][a-z0-9]+)$/"',
			raw: 'Card_text',
			reason: 'Do not allow include the element in a no-own block.',
		},
	]);
});

test('[class-naming-011] pug + regexSelector', async () => {
	const { violations } = await mlRuleTest(
		rule,
		`section.Card
	.Card__header
		.Heading
			h3.Heading__lv3 Title
	.Card__body
		.List
			ul.List__group
				li ...
				li ...
				li ...
section.Card
	.Card__header
		// 👎 It is "Card" scope, Don't use the element owned "Heading"
		h3.Heading__lv3 Title
	.Card__body
		.Card__body-el ...
		// 👎 It is "Card" scope, Don't use the element owned "List"
		ul.List__group
			li ...
			li ...
			li ...
		.List
			// 👎 It is not "Card" scope instead of "List" scope here
			ul.Card__list
				li ...
				li ...
				li ...
`,
		{
			parser: {
				'.*': '@markuplint/pug-parser',
			},
			rule: '/.+/',
			childNodeRule: [
				{
					regexSelector: {
						attrName: 'class',
						attrValue: '/^(?<BlockName>[A-Z][a-z0-9]+)(?:__[a-z][a-z0-9-]+)?$/',
					},
					rule: {
						value: ['/^{{BlockName}}__[a-z][a-z0-9-]+$/', '/^([A-Z][a-z0-9]+)$/'],
						reason: 'Do not allow include the element in a no-own block.',
					},
				},
			],
		},
	);
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 14,
			col: 5,
			message:
				'The "Heading__lv3" class name is unmatched with the below patterns: "/^Card__[a-z][a-z0-9-]+$/", "/^([A-Z][a-z0-9]+)$/"',
			raw: '.Heading__lv3',
			reason: 'Do not allow include the element in a no-own block.',
		},
		{
			severity: 'warning',
			line: 18,
			col: 5,
			message:
				'The "List__group" class name is unmatched with the below patterns: "/^Card__[a-z][a-z0-9-]+$/", "/^([A-Z][a-z0-9]+)$/"',
			raw: '.List__group',
			reason: 'Do not allow include the element in a no-own block.',
		},
		{
			severity: 'warning',
			line: 24,
			col: 6,
			message:
				'The "Card__list" class name is unmatched with the below patterns: "/^List__[a-z][a-z0-9-]+$/", "/^([A-Z][a-z0-9]+)$/"',
			raw: '.Card__list',
			reason: 'Do not allow include the element in a no-own block.',
		},
	]);
});

test('[class-naming-012] the block name that a child node rule captures from the parent class is applied to the element names under it', async () => {
	const { violations } = await mlRuleTest(
		rule,
		`
			<div class="Carousel">
				<div class="Carousel__slides" aria-live="off" >
					<div class="Carousel__slide">
					<p class="Carousel__label">slide 1</p>
					</div>
				</div>
			</div>
		`,
		{
			rule: '/.+/',
			childNodeRule: [
				{
					regexSelector: {
						attrName: 'class',
						attrValue: '/^(?<BlockName>[A-Z][a-z0-9]+)(?:__[a-z][a-z0-9-]+)?$/',
					},
					rule: {
						value: ['/^{{BlockName}}__[a-z][a-z0-9-]+$/', '/^([A-Z][a-z0-9]+)$/'],
					},
				},
			],
		},
	);
	expect(violations).toStrictEqual([]);
});

test('[class-naming-013] enabled without a pattern is a no-op', async () => {
	const { violations } = await mlRuleTest(rule, '<img class="a">', { rule: true });
	expect(violations).toStrictEqual([]);
});

test('[class-naming-014] empty pattern array is a no-op', async () => {
	const { violations } = await mlRuleTest(rule, '<img class="a">', { rule: { value: [] } });
	expect(violations).toStrictEqual([]);
});

test('[class-naming-015] null value is a no-op', async () => {
	const { violations } = await mlRuleTest(rule, '<img class="a">', { rule: { value: null } });
	expect(violations).toStrictEqual([]);
});

test('[class-naming-016] a pattern set only by childNodeRule still applies', async () => {
	const { violations } = await mlRuleTest(rule, '<div class="a"><p class="b"></p></div>', {
		rule: true,
		childNodeRule: [
			{
				selector: 'div',
				rule: { value: 'a' },
			},
		],
	});
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 26,
			message: 'The "b" class name is unmatched with the below patterns: "a"',
			raw: 'b',
		},
	]);
});

test('[class-naming-017] a class name that holds U+00A0 is one class name', async () => {
	const { violations } = await mlRuleTest(rule, '<div class="a\u00A0b"></div>', {
		rule: { value: 'a\u00A0b' },
	});
	expect(violations).toStrictEqual([]);
});

test('[class-naming-018] a severity alone gives the rule that is off its default value, which has no pattern', async () => {
	const { violations } = await mlRuleTest(rule, '<p class="a"></p>', {
		rule: false,
		nodeRule: [{ selector: 'p', rule: { severity: 'info' } }],
	});
	expect(violations).toStrictEqual([]);
});

test.each([
	['<p id="a/b" class="a/b"></p>', []],
	[
		'<p id="a/b" class="a&#x2F;c"></p>',
		[
			{
				severity: 'warning',
				message: 'The "a/c" class name is unmatched with the below patterns: "a/b"',
				line: 1,
				col: 20,
				raw: 'a&#x2F;c',
			},
		],
	],
])('[class-naming-019] a capture of regexSelector is inserted as it is: %s', async (code, expected) => {
	const { violations } = await mlRuleTest(rule, code, {
		rule: false,
		nodeRule: [{ regexSelector: { attrName: 'id', attrValue: '/^(?<v>.+)$/' }, rule: '{{ v }}' }],
	});
	expect(violations).toStrictEqual(expected);
});

test.each([
	['<p class="a {b}">c</p>', []],
	['<p class="B {b}">c</p>', ['B']],
	['<p class="B-{b} {b} a{b}">c</p>', []],
	['<p class="\'{b}\'">c</p>', []],
	['<p class={b}>c</p>', []],
])('[class-naming-020] Svelte: only the classes that are known are judged: %s', async (code, expected) => {
	const { violations } = await mlRuleTest(rule, code, {
		parser: { '.*': '@markuplint/svelte-parser' },
		rule: '/^[a-z]+$/',
	});
	expect(violations.map(violation => violation.message)).toStrictEqual(
		expected.map(name => `The "${name}" class name is unmatched with the below patterns: "/^[a-z]+$/"`),
	);
});
