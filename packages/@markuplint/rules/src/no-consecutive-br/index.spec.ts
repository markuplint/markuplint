import type { Pretender } from '@markuplint/ml-config';

import { mlRuleTest } from 'markuplint';
import { describe, test, expect } from 'vitest';

import rule from './index.js';

test('[no-consecutive-br-001] Consecutive', async () => {
	const { violations } = await mlRuleTest(rule, '<p>A<br data-first> <br data-second>B</p>');
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 21,
			raw: '<br data-second>',
			message: 'Consecutive "br" elements detected',
		},
	]);
});

test('[no-consecutive-br-002] a br in the content of a template is checked', async () => {
	const { violations } = await mlRuleTest(rule, '<template><p>A<br data-first> <br data-second>B</p></template>');
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 31,
			raw: '<br data-second>',
			message: 'Consecutive "br" elements detected',
		},
	]);
});

test('[no-consecutive-br-003] No consecutive', async () => {
	const { violations } = await mlRuleTest(rule, '<p>A<br data-first>B<br data-second>C</p>');
	expect(violations.length).toBe(0);
});

describe('fix', () => {
	test('[no-consecutive-br-004] remove second consecutive br', async () => {
		const { fixedCode } = await mlRuleTest(rule, '<p>text<br><br></p>', undefined, true);
		expect(fixedCode).toBe('<p>text<br></p>');
	});

	test('[no-consecutive-br-005] three consecutive br elements', async () => {
		const { fixedCode } = await mlRuleTest(rule, '<p>text<br><br><br></p>', undefined, true);
		expect(fixedCode).toBe('<p>text<br></p>');
	});

	test('[no-consecutive-br-006] consecutive br with whitespace between', async () => {
		const { fixedCode } = await mlRuleTest(rule, '<p>text<br>  \n  <br></p>', undefined, true);
		expect(fixedCode).toBe('<p>text<br>  \n  </p>');
	});
});

describe('fix with parsers', () => {
	test('[no-consecutive-br-007] fix: Pug remove consecutive br', async () => {
		const { fixedCode } = await mlRuleTest(
			rule,
			'p\n\tbr\n\tbr',
			{ parser: { '.*': '@markuplint/pug-parser' } },
			true,
		);
		// The br tag is removed but the preceding whitespace (newline + tab) remains
		expect(fixedCode).toBe('p\n\tbr\n\t');
	});

	test('[no-consecutive-br-008] fix: Markdown raw HTML remove consecutive br', async () => {
		const { fixedCode } = await mlRuleTest(
			rule,
			'Paragraph\n\n<p>text<br><br></p>\n',
			{ parser: { '.*': '@markuplint/markdown-parser' } },
			true,
		);
		expect(fixedCode).toBe('Paragraph\n\n<p>text<br></p>\n');
	});
});

test('[no-consecutive-br-009] a reference to U+0020 between two br is white space between them', async () => {
	const { violations } = await mlRuleTest(rule, '<div><br>&#32;<br></div>');
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 15,
			message: 'Consecutive "br" elements detected',
			raw: '<br>',
		},
	]);
});

test.each([
	['&nbsp;', 16],
	['\u00A0', 11],
])('[no-consecutive-br-010] a no-break space between two br does not fill the blank line: %j', async (content, col) => {
	expect((await mlRuleTest(rule, `<div><br>${content}<br></div>`)).violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col,
			message: 'Consecutive "br" elements detected',
			raw: '<br>',
		},
	]);
});

test('[no-consecutive-br-011] an ideographic space between two br does not fill the blank line', async () => {
	expect((await mlRuleTest(rule, '<div><br>\u3000<br></div>')).violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 11,
			message: 'Consecutive "br" elements detected',
			raw: '<br>',
		},
	]);
});

test.each([
	[
		'<p>a<br><br class="x">b</p><p>a<br><br>b</p>',
		{ rule: true, nodeRule: [{ selector: '.x', rule: false }] },
		[{ severity: 'warning', message: 'Consecutive "br" elements detected', line: 1, col: 36, raw: '<br>' }],
	],
	['<p>a<br class="x"><br>b</p>', { rule: true, nodeRule: [{ selector: '.x', rule: false }] }, []],
	[
		'<p>a<br><br class="x">b<br><br></p>',
		{ rule: false, nodeRule: [{ selector: '.x', rule: { severity: 'error' as const } }] },
		[{ severity: 'error', message: 'Consecutive "br" elements detected', line: 1, col: 9, raw: '<br class="x">' }],
	],
])(
	'[no-consecutive-br-012] nodeRules turn the rule off for either of the two: %s %j',
	async (code, config, expected) => {
		const { violations } = await mlRuleTest(rule, code, config);
		expect(violations).toStrictEqual(expected);
	},
);

test.each([
	['<p>{#if a}<br>{:else}<br>{/if}</p>', { rule: true, parser: { '.*': '@markuplint/svelte-parser' } }, []],
	[
		'<p>{#if a}<br>{/if}<br></p>',
		{ rule: true, parser: { '.*': '@markuplint/svelte-parser' } },
		[{ severity: 'warning', message: 'Consecutive "br" elements detected', line: 1, col: 20, raw: '<br>' }],
	],
	[
		'<p><br>{#if a}<br>{/if}</p>',
		{ rule: true, parser: { '.*': '@markuplint/svelte-parser' } },
		[{ severity: 'warning', message: 'Consecutive "br" elements detected', line: 1, col: 15, raw: '<br>' }],
	],
	[
		'<p>{#if a}<br><br>{/if}</p>',
		{ rule: true, parser: { '.*': '@markuplint/svelte-parser' } },
		[{ severity: 'warning', message: 'Consecutive "br" elements detected', line: 1, col: 15, raw: '<br>' }],
	],
	['<p><br>{#if a}<b>b</b>{/if}<br></p>', { rule: true, parser: { '.*': '@markuplint/svelte-parser' } }, []],
	[
		'<p><br />{a ? <br /> : null}</p>',
		{ rule: true, parser: { '.*': '@markuplint/jsx-parser' } },
		[{ severity: 'warning', message: 'Consecutive "br" elements detected', line: 1, col: 15, raw: '<br />' }],
	],
	[
		'<p><br /><><br /></></p>',
		{ rule: true, parser: { '.*': '@markuplint/jsx-parser' } },
		[{ severity: 'warning', message: 'Consecutive "br" elements detected', line: 1, col: 12, raw: '<br />' }],
	],
	['<p><br />{a}</p>', { rule: true, parser: { '.*': '@markuplint/jsx-parser' } }, []],
])('[no-consecutive-br-013] elements of a conditional block: %s %j', async (code, config, expected) => {
	const { violations } = await mlRuleTest(rule, code, config);
	expect(violations).toStrictEqual(expected);
});

test.each([
	['<p><br />{name}<br /></p>', { rule: true, parser: { '.*': '@markuplint/jsx-parser' } }, []],
	['<p><br />{a && <b>b</b>}<br /></p>', { rule: true, parser: { '.*': '@markuplint/jsx-parser' } }, []],
	[
		"<p><br />{' '}\n<br /></p>",
		{ rule: true, parser: { '.*': '@markuplint/jsx-parser' } },
		[{ severity: 'warning', message: 'Consecutive "br" elements detected', line: 2, col: 1, raw: '<br />' }],
	],
	[
		'<p><br />{/* a */}<br /></p>',
		{ rule: true, parser: { '.*': '@markuplint/jsx-parser' } },
		[{ severity: 'warning', message: 'Consecutive "br" elements detected', line: 1, col: 19, raw: '<br />' }],
	],
	["<p><br />{'/* a */'}<br /></p>", { rule: true, parser: { '.*': '@markuplint/jsx-parser' } }, []],
	['<template><p><br>{{ name }}<br></p></template>', { rule: true, parser: { '.*': '@markuplint/vue-parser' } }, []],
	[
		'<template><p><br><slot></slot><br></p></template>',
		{ rule: true, parser: { '.*': '@markuplint/vue-parser' } },
		[],
	],
	[
		'<p><br>{#if a}{/if}<br></p>',
		{ rule: true, parser: { '.*': '@markuplint/svelte-parser' } },
		[{ severity: 'warning', message: 'Consecutive "br" elements detected', line: 1, col: 20, raw: '<br>' }],
	],
])('[no-consecutive-br-014] what is between the two: %s %j', async (code, config, expected) => {
	const { violations } = await mlRuleTest(rule, code, config);
	expect(violations).toStrictEqual(expected);
});

test.each([
	[
		'<template><div><br><slot>c<br>d</slot></div></template>',
		{ rule: true, parser: { '.*': '@markuplint/vue-parser' } },
		[],
	],
	[
		'<template><div><slot><br><br></slot></div></template>',
		{ rule: true, parser: { '.*': '@markuplint/vue-parser' } },
		[{ severity: 'warning', message: 'Consecutive "br" elements detected', line: 1, col: 26, raw: '<br>' }],
	],
	[
		'<template><C><template #a>x<br></template><template #b><br>y</template></C></template>',
		{ rule: true, parser: { '.*': '@markuplint/vue-parser' } },
		[],
	],
	[
		'<template><C><template #a><br><br></template></C></template>',
		{ rule: true, parser: { '.*': '@markuplint/vue-parser' } },
		[{ severity: 'warning', message: 'Consecutive "br" elements detected', line: 1, col: 31, raw: '<br>' }],
	],
	[
		'<template><C><br><template #b>y</template><br></C></template>',
		{ rule: true, parser: { '.*': '@markuplint/vue-parser' } },
		[{ severity: 'warning', message: 'Consecutive "br" elements detected', line: 1, col: 43, raw: '<br>' }],
	],
	[
		'<template><C><br><template #default><br></template></C></template>',
		{ rule: true, parser: { '.*': '@markuplint/vue-parser' } },
		[{ severity: 'warning', message: 'Consecutive "br" elements detected', line: 1, col: 37, raw: '<br>' }],
	],
])(
	'[no-consecutive-br-015] what is in a slot, or for another slot, is next to what is in the same one: %s %j',
	async (code, config, expected) => {
		const { violations } = await mlRuleTest(rule, code, config);
		expect(violations).toStrictEqual(expected);
	},
);

test.each([
	[
		'<p>{#if a}<br>b{:else}<br>{/if}<br></p>',
		{ rule: true, parser: { '.*': '@markuplint/svelte-parser' } },
		[{ severity: 'warning', message: 'Consecutive "br" elements detected', line: 1, col: 32, raw: '<br>' }],
	],
	[
		'<p>{#if a}<br>{:else}<br>{/if}<br></p>',
		{ rule: true, parser: { '.*': '@markuplint/svelte-parser' } },
		[{ severity: 'warning', message: 'Consecutive "br" elements detected', line: 1, col: 31, raw: '<br>' }],
	],
	[
		'<p><br>{#if a}<b>b</b>{:else}<br>{/if}</p>',
		{ rule: true, parser: { '.*': '@markuplint/svelte-parser' } },
		[{ severity: 'warning', message: 'Consecutive "br" elements detected', line: 1, col: 30, raw: '<br>' }],
	],
	[
		'<p><br>{#if a}<b>b</b>{:else}<br>{/if}<br></p>',
		{ rule: true, parser: { '.*': '@markuplint/svelte-parser' } },
		[
			{ severity: 'warning', message: 'Consecutive "br" elements detected', line: 1, col: 30, raw: '<br>' },
			{ severity: 'warning', message: 'Consecutive "br" elements detected', line: 1, col: 39, raw: '<br>' },
		],
	],
	[
		'<p><br>{#if a}<b>b</b>{/if}{#if c}<br>{/if}</p>',
		{ rule: true, parser: { '.*': '@markuplint/svelte-parser' } },
		[],
	],
	[
		'<template><p><br><b v-if="a">b</b><br v-else></p></template>',
		{ rule: true, parser: { '.*': '@markuplint/vue-parser' } },
		[{ severity: 'warning', message: 'Consecutive "br" elements detected', line: 1, col: 35, raw: '<br v-else>' }],
	],
])('[no-consecutive-br-016] the first of each branch may be next: %s %j', async (code, config, expected) => {
	const { violations } = await mlRuleTest(rule, code, config);
	expect(violations).toStrictEqual(expected);
});

test.each([
	[
		'<p><br><!-- a --><br></p>',
		{ rule: true },
		[{ severity: 'warning', message: 'Consecutive "br" elements detected', line: 1, col: 18, raw: '<br>' }],
	],
	[
		'<p><br />{// a\n}<br /></p>',
		{ rule: true, parser: { '.*': '@markuplint/jsx-parser' } },
		[{ severity: 'warning', message: 'Consecutive "br" elements detected', line: 2, col: 2, raw: '<br />' }],
	],
])('[no-consecutive-br-017] a comment between the two renders nothing: %s %j', async (code, config, expected) => {
	const { violations } = await mlRuleTest(rule, code, config);
	expect(violations).toStrictEqual(expected);
});

test.each([
	['p\n  if a\n    br\n  else\n    br', { rule: true, parser: { '.*': '@markuplint/pug-parser' } }, []],
	[
		'p\n  if a\n    br\n  br',
		{ rule: true, parser: { '.*': '@markuplint/pug-parser' } },
		[{ severity: 'warning', message: 'Consecutive "br" elements detected', line: 4, col: 3, raw: 'br' }],
	],
	[
		'p\n  if a\n    br\n    br',
		{ rule: true, parser: { '.*': '@markuplint/pug-parser' } },
		[{ severity: 'warning', message: 'Consecutive "br" elements detected', line: 4, col: 5, raw: 'br' }],
	],
	['<p>{a && <br />}{!a && <br />}</p>', { rule: true, parser: { '.*': '@markuplint/jsx-parser' } }, []],
	[
		'<p>{a && <br />}<br /></p>',
		{ rule: true, parser: { '.*': '@markuplint/jsx-parser' } },
		[{ severity: 'warning', message: 'Consecutive "br" elements detected', line: 1, col: 17, raw: '<br />' }],
	],
])(
	'[no-consecutive-br-018] whether two blocks whose code is not read are rendered together is not known: %s %j',
	async (code, config, expected) => {
		const { violations } = await mlRuleTest(rule, code, config);
		expect(violations).toStrictEqual(expected);
	},
);

test.each([
	['<p>a<% if (a) { %><br><% } else { %><br><% } %>b</p>', []],
	['<p>a<br><% if (a) { %>b<% } %><br>c</p>', []],
	['<p>a<br><% if (a) { %>b<% } else { %>c<% } %><br>d</p>', []],
	['<p>a<br><% if (a) { %><br><% } else { %>b<% } %></p>', [23]],
	['<p>a<% if (a) { %><br><% } %><br>b</p>', [30]],
])('[no-consecutive-br-019] `br` elements in the branches of a template language: %s', async (code, cols) => {
	const { violations } = await mlRuleTest(rule, code, { parser: { '.*': '@markuplint/ejs-parser' } });
	expect(violations).toStrictEqual(
		cols.map(col => ({
			severity: 'warning',
			message: 'Consecutive "br" elements detected',
			line: 1,
			col,
			raw: '<br>',
		})),
	);
});

const consecutive = (col: number, raw = '<br />') => [
	{ severity: 'warning', line: 1, col, message: 'Consecutive "br" elements detected', raw },
];

test.each([
	['jsx', 'const A = () => <br />; const B = () => <br />;'],
	['jsx', '<p>a{b ? <br /> : <br />}</p>'],
	['svelte', '<p>a{#if b}<br>{:else}<br>{/if}</p>'],
	['vue', '<template><p>a<br v-if="b"><br v-else></p></template>'],
	['vue', '<template><p>a<template v-if="b"><br></template><template v-else><br></template></p></template>'],
	['erb', '<p>a<% if b %><br><% else %><br><% end %></p>'],
])('[no-consecutive-br-020] two of which a render has one or the other (%s: %s)', async (language, code) => {
	const parser = { '.*': `@markuplint/${language}-parser` };
	expect((await mlRuleTest(rule, code, { parser })).violations).toStrictEqual([]);
});

test.each([
	['jsx', '<p>a<br />{b}<br /></p>'],
	['jsx', '<p>a<br />{"b"}<br /></p>'],
	['jsx', '<p>a<br />{b && <i>b</i>}<br /></p>'],
	['jsx', '<p>a<br /><Text /><br /></p>'],
	['svelte', '<p>a<br>{b}<br></p>'],
	['svelte', '<p>a<br>{#if b}b{/if}<br></p>'],
	['vue', '<template><p>a<br><slot></slot><br></p></template>'],
	['astro', '<p>a<br /><slot /><br /></p>'],
	['erb', '<p>a<br><%= b %><br></p>'],
])('[no-consecutive-br-021] code between two may render something (%s: %s)', async (language, code) => {
	const parser = { '.*': `@markuplint/${language}-parser` };
	expect((await mlRuleTest(rule, code, { parser })).violations).toStrictEqual([]);
});

test.each([
	['jsx', '<p>a<br /><><br /></></p>', 13, '<br />'],
	['jsx', '<p>a<br />{" "}<br /></p>', 16, '<br />'],
	['jsx', '<p>a<br />{/* b */}<br /></p>', 20, '<br />'],
	['jsx', '<p>a{b ? <br /> : <br />}<br /></p>', 26, '<br />'],
	['svelte', '<p>a<br>{#if b}<br>{/if}</p>', 16, '<br>'],
	['svelte', '<p>a{#if b}<br>{/if}<br></p>', 21, '<br>'],
	['vue', '<template><p>a<br><br v-if="b"></p></template>', 19, '<br v-if="b">'],
	['erb', '<p>a<br><%# b %><br></p>', 17, '<br>'],
	['html', '<p>a<br><!-- b --><br></p>', 19, '<br>'],
])('[no-consecutive-br-022] two that a render has one after the other (%s: %s)', async (language, code, col, raw) => {
	const parser = { '.*': `@markuplint/${language}-parser` };
	expect((await mlRuleTest(rule, code, { parser })).violations).toStrictEqual(consecutive(col, raw));
});

test('[no-consecutive-br-023] a component is read as what it renders, and is left as it is', async () => {
	const br = { element: 'br' };
	const config = {
		parser: { '.*': '@markuplint/jsx-parser' },
		pretenders: [
			{ selector: 'Pass', as: '#fragment' },
			{ selector: 'Before', as: { element: 'p', contents: [br, { slot: true }] } },
			{ selector: 'After', as: { element: 'p', contents: [{ slot: true }, br] } },
			{ selector: 'Twice', as: { element: 'p', contents: [{ slot: true }, br, br] } },
		] satisfies Pretender[],
	};
	const violations = async (code: string, options = {}) =>
		(await mlRuleTest(rule, code, { ...config, ...options })).violations;
	expect(await violations('<p>a<br /><Pass><br /></Pass></p>')).toStrictEqual(consecutive(17));
	expect(await violations('<Before><br />a</Before>')).toStrictEqual(consecutive(9));
	const after = '<After>a<br /></After>';
	expect(await violations(after)).toStrictEqual(consecutive(1, '<After>'));
	expect(await violations(after, { nodeRule: [{ selector: 'After', rule: false }] })).toStrictEqual([]);
	const fixed = await mlRuleTest(rule, after, config, true);
	expect(fixed.violations).toStrictEqual(consecutive(1, '<After>'));
	expect(fixed.fixedCode).toBe(after);
	// Those that the component renders by itself are judged in its file
	expect(await violations('<Twice>a</Twice>')).toStrictEqual([]);
});

test.each<[string, string, readonly (readonly [col: number, raw: string])[]]>([
	[
		'svelte',
		'<p>a<br>{#if b}<br>{:else}<br>{/if}</p>',
		[
			[16, '<br>'],
			[27, '<br>'],
		],
	],
	['svelte', '<p>a<br>{#if b}<i></i>{:else}<br>{/if}</p>', [[30, '<br>']]],
	['svelte', '<p>a{#if b}<br>{:else}<i></i>{/if}<br></p>', [[35, '<br>']]],
	['svelte', '<p>a{#if b}<br>{:else if c}<br><i></i>{:else}d{/if}<br></p>', [[52, '<br>']]],
	['svelte', '<p>a{#if b}<br>c{:else}<br><i></i>{/if}<br></p>', []],
	['svelte', '<p>a<br>{#if b}<i></i>{/if}<br></p>', []],
	['vue', '<template><p>a<br><i v-if="b" /><br v-else></p></template>', [[33, '<br v-else>']]],
	['vue', '<template><p>a<br v-if="b"><i v-else /><br></p></template>', [[40, '<br>']]],
])(
	'[no-consecutive-br-024] each branch of a condition has its own neighbors (%s: %s)',
	async (language, code, expected) => {
		const parser = { '.*': `@markuplint/${language}-parser` };
		const { violations } = await mlRuleTest(rule, code, { parser });
		expect(violations).toStrictEqual(expected.flatMap(([col, raw]) => consecutive(col, raw)));
	},
);

test.each<[string, readonly (readonly [col: number, raw: string])[]]>([
	['<p>a{b && <br />}<br />c</p>', [[18, '<br />']]],
	['<p>a{b ? <br /> : <br />}<br />c</p>', [[26, '<br />']]],
	['<p>a{b.map(c => (<br />))}<br />d</p>', [[27, '<br />']]],
	['<p>a{b ? <br /> : c}<br />d</p>', []],
])(
	'[no-consecutive-br-025] the end of an expression of Astro separates them when it may render something: %s',
	async (code, expected) => {
		const { violations } = await mlRuleTest(rule, code, { parser: { '.*': '@markuplint/astro-parser' } });
		expect(violations).toStrictEqual(expected.flatMap(([col, raw]) => consecutive(col, raw)));
	},
);

test.each([
	['astro', '<p>a<br />{" "}<br /></p>', 16, '<br />'],
	['svelte', '<p>a<br>{""}<br></p>', 13, '<br>'],
	['vue', '<template><p>a<br>{{ " " }}<br></p></template>', 28, '<br>'],
])(
	'[no-consecutive-br-026] white space that an expression renders is between two (%s: %s)',
	async (language, code, col, raw) => {
		const parser = { '.*': `@markuplint/${language}-parser` };
		expect((await mlRuleTest(rule, code, { parser })).violations).toStrictEqual(consecutive(col, raw));
	},
);

test.each([
	// Both are moved to the place before the table
	['<div><table><br><tr><td>a</td></tr><br></table></div>', 1],
	['<div>a<br><table><br><tr><td>a</td></tr></table></div>', 1],
	// The table is between the two
	['<div><table><tr><td>a</td></tr><br></table><br></div>', 0],
])('[no-consecutive-br-027] the order is that of the tree: %s', async (code, count) => {
	expect((await mlRuleTest(rule, code)).violations).toHaveLength(count);
});

test.each([
	['<table><br><%= x %><br></table>', 0],
	['<table><%= x %><br><br></table>', 1],
	['<table><br><tr><td><%= x %></td></tr><br></table>', 1],
])(
	'[no-consecutive-br-028] what a block renders directly in a table is moved with the `br`: %s',
	async (code, count) => {
		const parser = { '.*': '@markuplint/ejs-parser' };
		expect((await mlRuleTest(rule, code, { parser })).violations).toHaveLength(count);
	},
);

test('[no-consecutive-br-029] the parser makes a `br` of each `</br>`, where it is', async () => {
	const { violations } = await mlRuleTest(rule, '<div></br></br></br>x</div>');
	expect(violations.map(({ col }) => col)).toStrictEqual([11, 16]);
});

test('[no-consecutive-br-030] what a block renders in a table in a cell stays in the cell', async () => {
	const code = '<table><br><tr><td><table><%- x %></table></td></tr><br></table>';
	const { violations } = await mlRuleTest(rule, code, { parser: { '.*': '@markuplint/ejs-parser' } });
	expect(violations.map(({ col }) => col)).toStrictEqual([53]);
});
