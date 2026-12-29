import type { Pretender, PretenderAttr, PretenderContent, Slot } from '@markuplint/ml-config';

import { mlRuleTest } from 'markuplint';
import { describe, test, expect } from 'vitest';

import rule from './index.js';

test('[no-duplicate-id-001] no-duplicate-id', async () => {
	const { violations } = await mlRuleTest(rule, '<div id="a"><p id="a"></p></div>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			message: 'The value of the "id" attribute is duplicated',
			line: 1,
			col: 16,
			raw: 'id="a"',
		},
	]);
});

test('[no-duplicate-id-002] no-duplicate-id', async () => {
	const { violations } = await mlRuleTest(rule, '<div id="a"></div>');
	expect(violations.length).toBe(0);
});

test('[no-duplicate-id-003] no-duplicate-id', async () => {
	const { violations } = await mlRuleTest(rule, '<div id="a"></div><div id="a"></div><div id="a"></div>');
	expect(violations.length).toBe(2);
});

test('[no-duplicate-id-004] no-duplicate-id', async () => {
	const { violations } = await mlRuleTest(rule, '<div id="a"></div><div id="b"></div><div id="c"></div>');
	expect(violations.length).toBe(0);
});

test('[no-duplicate-id-005] in Vue', async () => {
	const { violations } = await mlRuleTest(
		rule,
		`<template>
	<div v-if="bool"><span :id="uuid"></span></div>
	<div v-else><span :id="uuid"></span></div>
</template>`,
		{
			parser: {
				'.*': '@markuplint/vue-parser',
			},
		},
	);
	expect(violations.length).toBe(0);
});

describe('the id is unique in a tree: the content of a template and a declarative shadow root are trees of their own', () => {
	const vue = { parser: { '.*': '@markuplint/vue-parser' }, specs: { '.*': '@markuplint/vue-spec' } };
	const react = { parser: { '.*': '@markuplint/jsx-parser' }, specs: { '.*': '@markuplint/react-spec' } };

	test('[no-duplicate-id-006] an id in a template and a declarative shadow root is not a duplicate', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><title>t</title></head>
<body>
<div id="a"></div>
<template><div id="a"></div></template>
<div id="b"></div>
<div><template shadowrootmode="open"><div id="b"></div></template></div>
</body>
</html>`,
		);
		expect(violations).toStrictEqual([]);
	});

	test('[no-duplicate-id-007] a duplicate in the content of one template is reported', async () => {
		const { violations } = await mlRuleTest(rule, '<template><div id="a"></div><div id="a"></div></template>');
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				message: 'The value of the "id" attribute is duplicated',
				line: 1,
				col: 34,
				raw: 'id="a"',
			},
		]);
	});

	test('[no-duplicate-id-008] a duplicate in one declarative shadow root is reported', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<div><template shadowrootmode="open"><p id="a"></p><p id="a"></p></template></div>',
		);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				message: 'The value of the "id" attribute is duplicated',
				line: 1,
				col: 55,
				raw: 'id="a"',
			},
		]);
	});

	test('[no-duplicate-id-009] the same id in two templates is not a duplicate', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<template><p id="a"></p></template><template><p id="a"></p></template>',
		);
		expect(violations).toStrictEqual([]);
	});

	test('[no-duplicate-id-010] a template in a template is a tree of its own', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<template><p id="a"></p><template><p id="a"></p></template></template>',
		);
		expect(violations).toStrictEqual([]);
	});

	test('[no-duplicate-id-011] a template whose shadow root is not attached is an element of its tree', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<div id="a"></div><div><template shadowrootmode="open"></template><template shadowrootmode="open" id="a"></template></div>',
		);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				message: 'The value of the "id" attribute is duplicated',
				line: 1,
				col: 99,
				raw: 'id="a"',
			},
		]);
	});

	test('[no-duplicate-id-012] the id of a template that is in no tree does not count', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<div id="a"></div><div><template shadowrootmode="open" id="a"></template></div>',
		);
		expect(violations).toStrictEqual([]);
	});

	test('[no-duplicate-id-013] the ids are compared after the character references are resolved', async () => {
		const { violations } = await mlRuleTest(rule, '<div id="a"></div><div id="&#97;"></div>');
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				message: 'The value of the "id" attribute is duplicated',
				line: 1,
				col: 24,
				raw: 'id="&#97;"',
			},
		]);
	});

	test('[no-duplicate-id-014] the children of a template of Vue are in the tree of the document', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<template><div id="a"></div><template><div id="a"></div></template></template>',
			vue,
		);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				message: 'The value of the "id" attribute is duplicated',
				line: 1,
				col: 44,
				raw: 'id="a"',
			},
		]);
	});

	test('[no-duplicate-id-015] the children of a template of React are in the tree of the document', async () => {
		const { violations } = await mlRuleTest(rule, '<><div id="a" /><template><div id="a" /></template></>', react);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				message: 'The value of the "id" attribute is duplicated',
				line: 1,
				col: 32,
				raw: 'id="a"',
			},
		]);
	});
});

/**
 * What a pretender declares is rendered by the component, so its ids count in the tree of the
 * pretended element.
 */
describe('an element that a pretender declares', () => {
	const jsx = { parser: { '.*': '@markuplint/jsx-parser' } };
	const idOf = (id: string | { readonly dynamic: true }): PretenderAttr[] => [{ name: 'id', value: id }];
	const heading = (contents: readonly PretenderContent[]): Pretender => ({
		selector: 'Heading',
		as: { element: 'div', contents },
	});
	const h2 = (id: string | { readonly dynamic: true }): PretenderContent => ({ element: 'h2', attrs: idOf(id) });
	const duplicated = (col: number, raw: string) => ({
		severity: 'error',
		message: 'The value of the "id" attribute is duplicated',
		line: 1,
		col,
		raw,
	});

	test('[no-duplicate-id-016] a declared id that repeats one of the usage site is reported on the component', async () => {
		const { violations } = await mlRuleTest(rule, '<><p id="t" /><Heading>Q</Heading></>', {
			...jsx,
			pretenders: [heading([h2('t'), { slot: true }])],
		});
		expect(violations).toStrictEqual([duplicated(15, '<Heading>')]);
	});

	test('[no-duplicate-id-017] one pretender used twice renders its declared id twice', async () => {
		const { violations } = await mlRuleTest(rule, '<><Heading>Q</Heading><Heading>R</Heading></>', {
			...jsx,
			pretenders: [heading([h2('t'), { slot: true }])],
		});
		expect(violations).toStrictEqual([duplicated(23, '<Heading>')]);
	});

	test('[no-duplicate-id-018] a declared id that is not known is not compared', async () => {
		const { violations } = await mlRuleTest(rule, '<><Heading>Q</Heading><Heading>R</Heading></>', {
			...jsx,
			pretenders: [heading([h2({ dynamic: true }), { slot: true }])],
		});
		expect(violations).toStrictEqual([]);
	});

	test('[no-duplicate-id-019] a declared id is compared in the order the component renders it: after the children given', async () => {
		const { violations } = await mlRuleTest(rule, '<><Heading><p id="t" /></Heading></>', {
			...jsx,
			pretenders: [heading([{ slot: true }, h2('t')])],
		});
		expect(violations).toStrictEqual([duplicated(3, '<Heading>')]);
	});

	test('[no-duplicate-id-020] a declared id that is before the children given is the first, so the child is the one reported', async () => {
		const { violations } = await mlRuleTest(rule, '<><Heading><p id="t" /></Heading></>', {
			...jsx,
			pretenders: [heading([h2('t'), { slot: true }])],
		});
		expect(violations).toStrictEqual([duplicated(15, 'id="t"')]);
	});

	test('[no-duplicate-id-021] the declared elements of several slots are not compared, as a render may have only one of the wrappers', async () => {
		const slots: Slot[] = [
			{ element: 'p', attrs: idOf('a'), contents: [{ element: 'i', attrs: idOf('b') }, { slot: true }] },
			{ element: 'section', attrs: idOf('c') },
		];
		const { violations } = await mlRuleTest(rule, '<><Heading>Q</Heading><i id="a" /><i id="b" /><i id="c" /></>', {
			...jsx,
			pretenders: [{ selector: 'Heading', as: { element: 'div', slots } }],
		});
		expect(violations).toStrictEqual([]);
	});

	test('[no-duplicate-id-022] a declared element in no tree of the document is not compared with the document', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<div><template><Heading>Q</Heading></template></div><p id="t"></p>',
			{ pretenders: [heading([h2('t'), { slot: true }])] },
		);
		expect(violations).toStrictEqual([]);
		// The pretender applies to `Heading` of this parser: the same markup outside the template is a duplicate,
		// of the declared id that comes first
		const outside = await mlRuleTest(rule, '<div><Heading>Q</Heading></div><p id="t"></p>', {
			pretenders: [heading([h2('t'), { slot: true }])],
		});
		expect(outside.violations).toStrictEqual([duplicated(35, 'id="t"')]);
	});

	test('[no-duplicate-id-023] two declared elements of one pretender with the same id are a duplicate', async () => {
		const { violations } = await mlRuleTest(rule, '<><Heading>Q</Heading></>', {
			...jsx,
			pretenders: [heading([h2('t'), { slot: true }, { element: 'h3', attrs: idOf('t') }])],
		});
		expect(violations).toStrictEqual([duplicated(3, '<Heading>')]);
	});

	test('[no-duplicate-id-024] an id that the usage site gives to both the component and a wrapper that inherits its attributes is rendered twice', async () => {
		const { violations } = await mlRuleTest(rule, '<><Comp id="a" /></>', {
			...jsx,
			pretenders: [
				{
					selector: 'Comp',
					as: { element: 'div', inheritAttrs: true, slots: [{ element: 'p', inheritAttrs: true }] },
				},
			],
		});
		expect(violations).toStrictEqual([duplicated(3, '<Comp id="a" />')]);
	});

	test('[no-duplicate-id-025] an id that only the wrapper inherits is rendered once', async () => {
		const { violations } = await mlRuleTest(rule, '<><Comp id="a" /></>', {
			...jsx,
			pretenders: [
				{
					selector: 'Comp',
					as: { element: 'div', slots: [{ element: 'p', inheritAttrs: true }] },
				},
			],
		});
		expect(violations).toStrictEqual([]);
	});

	test('[no-duplicate-id-026] a declared duplicate is reported at the start tag of the component, whatever its lines', async () => {
		const { violations } = await mlRuleTest(
			rule,
			['<>', '<p id="t" />', '<Heading', '  className="x">Q</Heading>', '</>'].join('\n'),
			{ ...jsx, pretenders: [heading([h2('t'), { slot: true }])] },
		);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				message: 'The value of the "id" attribute is duplicated',
				line: 3,
				col: 1,
				raw: '<Heading\n  className="x">',
			},
		]);
	});
});

describe('of two `id` attributes of one element, the one that the element has', () => {
	const jsxParser = { parser: { '.*': '@markuplint/jsx-parser' } };
	const message = 'The value of the "id" attribute is duplicated';

	test('[no-duplicate-id-027] the HTML parser keeps the first: the second is no id', async () => {
		expect((await mlRuleTest(rule, '<div id="a" id="b"></div><div id="b"></div>')).violations).toStrictEqual([]);
		expect((await mlRuleTest(rule, '<div id="a" id="a"></div>')).violations).toStrictEqual([]);
		expect((await mlRuleTest(rule, '<div id="a" id="b"></div><div id="a"></div>')).violations).toStrictEqual([
			{ severity: 'error', line: 1, col: 31, message, raw: 'id="a"' },
		]);
	});

	test('[no-duplicate-id-028] JSX keeps the last', async () => {
		expect(
			(await mlRuleTest(rule, '<><div id="a" id="b" /><div id="a" /></>', jsxParser)).violations,
		).toStrictEqual([]);
		expect(
			(await mlRuleTest(rule, '<><div id="a" id="b" /><div id="b" /></>', jsxParser)).violations,
		).toStrictEqual([{ severity: 'error', line: 1, col: 29, message, raw: 'id="b"' }]);
	});

	test('[no-duplicate-id-029] the id is the value with its character references decoded', async () => {
		expect((await mlRuleTest(rule, '<div id="a&amp;b"></div><div id="a&b"></div>')).violations).toStrictEqual([
			{ severity: 'error', line: 1, col: 30, message, raw: 'id="a&b"' },
		]);
	});
});

describe('an id that the markup does not tell', () => {
	const jsx = { parser: { '.*': '@markuplint/jsx-parser' } };

	test('[no-duplicate-id-030] an id that a component whose `as` attribute names the element may take for itself is not judged', async () => {
		expect(
			(await mlRuleTest(rule, '<><A as="div" id="x" /><B as="div" id="x" /></>', jsx)).violations,
		).toStrictEqual([]);
	});

	test.each(['<><div id="x" /><div id="x" {...p} /></>', '<><div id="x" {...p} /><div id="x" /></>'])(
		'[no-duplicate-id-031] an id that a spread after it may override is not judged (%s)',
		async source => {
			const { violations } = await mlRuleTest(rule, source, jsx);
			expect(violations).toStrictEqual([]);
		},
	);
});

test.each([
	[
		'{#if a}<p id="a"></p>{:else}<p id="a"></p>{/if}',
		{ rule: true, parser: { '.*': '@markuplint/svelte-parser' } },
		[],
	],
	[
		'<template><p v-if="a" id="a"></p><p v-else id="a"></p></template>',
		{ rule: true, parser: { '.*': '@markuplint/vue-parser' } },
		[],
	],
	['<div>{a ? <p id="a" /> : <p id="a" />}</div>', { rule: true, parser: { '.*': '@markuplint/jsx-parser' } }, []],
	[
		'{#if a}<p id="a"></p>{:else}<p id="a"></p>{/if}<p id="a"></p>',
		{ rule: true, parser: { '.*': '@markuplint/svelte-parser' } },
		[
			{
				severity: 'error',
				message: 'The value of the "id" attribute is duplicated',
				line: 1,
				col: 51,
				raw: 'id="a"',
			},
		],
	],
	[
		'{#if a}<p id="a"></p>{/if}{#if b}<p id="a"></p>{/if}',
		{ rule: true, parser: { '.*': '@markuplint/svelte-parser' } },
		[
			{
				severity: 'error',
				message: 'The value of the "id" attribute is duplicated',
				line: 1,
				col: 37,
				raw: 'id="a"',
			},
		],
	],
])(
	'[no-duplicate-id-032] elements of different branches are not rendered together: %s %j',
	async (code, config, expected) => {
		const { violations } = await mlRuleTest(rule, code, config);
		expect(violations).toStrictEqual(expected);
	},
);

test.each([
	[
		'<p id="a"></p><p id="a" class="x"></p>',
		{ rule: false, nodeRule: [{ selector: '.x', rule: true }] },
		[
			{
				severity: 'error',
				message: 'The value of the "id" attribute is duplicated',
				line: 1,
				col: 18,
				raw: 'id="a"',
			},
		],
	],
	['<p id="a" class="x"></p><p id="a"></p>', { rule: false, nodeRule: [{ selector: '.x', rule: true }] }, []],
	[
		'<p id="a" class="y"></p><p id="a" class="x"></p>',
		{ rule: true, nodeRule: [{ selector: '.y', rule: false }] },
		[],
	],
])(
	'[no-duplicate-id-033] nodeRules turn the rule on for the second one, or off for the first one: %s %j',
	async (code, config, expected) => {
		const { violations } = await mlRuleTest(rule, code, config);
		expect(violations).toStrictEqual(expected);
	},
);

test.each([
	['div\n  if a\n    p#x a\n  else\n    p#x b', []],
	['div\n  unless a\n    p#x a\n  else if b\n    p#x a\n\n  else\n\n    p#x b', []],
	['div\n  case a\n    when 1\n      p#x a\n    when 2\n      p#x b\n    default\n      p#x c', []],
	['div\n  each a in b\n    p= a\n  else\n    p#x a\n  p b', []],
	['div\n  if a\n    p#x a\n    p#x b', [[4, 6]]],
	['div\n  p#x a\n  if a\n    p#x b\n  else\n    p#x c', [[4, 6], [6, 6]]], // prettier-ignore
	['div\n  if a\n    p#x a\n  if b\n    p#x b', [[5, 6]]],
])('[no-duplicate-id-034] the branches of a condition of Pug are not rendered together: %j', async (code, places) => {
	const { violations } = await mlRuleTest(rule, code, { parser: { '.*': '@markuplint/pug-parser' } });
	expect(violations).toStrictEqual(
		places.map(([line, col]) => ({
			severity: 'error',
			message: 'The value of the "id" attribute is duplicated',
			line,
			col,
			raw: '#x',
		})),
	);
});

test('[no-duplicate-id-035] the elements in a `block` of Pug are rendered together', async () => {
	const { violations } = await mlRuleTest(rule, 'block a\n  p#x b\n  p#x c', {
		parser: { '.*': '@markuplint/pug-parser' },
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 3,
			col: 4,
			message: 'The value of the "id" attribute is duplicated',
			raw: '#x',
		},
	]);
});

describe('the branches of a template language', () => {
	/** The tags of a statement, and the column of the attribute that follows it in `-037` */
	const statements = [
		['ejs', '<% if (a) { %>', '<% } else { %>', '<% } %>', 62],
		['erb', '<% if a %>', '<% else %>', '<% end %>', 56],
		['php', '<?php if ($a): ?>', '<?php else: ?>', '<?php endif; ?>', 73],
		['php', '<?php if ($a) { ?>', '<?php } else { ?>', '<?php } ?>', 72],
		['mustache', '{{#if a}}', '{{else}}', '{{/if}}', 51],
		['mustache', '{{#a}}', '{{/a}}{{^a}}', '{{/a}}', 51],
		['mustache', '{{#ifEquals a b}}', '{{else}}', '{{/ifEquals}}', 65],
		['nunjucks', '{% if a %}', '{% else %}', '{% endif %}', 58],
		['liquid', '{% unless a %}', '{% else %}', '{% endunless %}', 66],
		['smarty', '{if $a}', '{else}', '{/if}', 45],
	] as const;
	const lint = async (code: string, language: string) =>
		(await mlRuleTest(rule, code, { parser: { '.*': `@markuplint/${language}-parser` } })).violations;

	test.each(statements)(
		'[no-duplicate-id-036] an element of each branch: %s %s %s %s',
		async (language, open, next, end) => {
			expect(await lint(`<div>${open}<p id="x">a</p>${next}<p id="x">b</p>${end}</div>`, language)).toStrictEqual(
				[],
			);
			expect(await lint(`${open}<div id="x" class="a">${next}<div id="x">${end}b</div>`, language)).toStrictEqual(
				[],
			);
		},
	);

	test.each(statements)(
		'[no-duplicate-id-037] an element of a branch and one that is rendered with it: %s %s %s %s',
		async (language, open, next, end, col) => {
			expect(await lint(`${open}<p id="x">a</p>${next}<p>b</p>${end}<p id="x">c</p>`, language)).toStrictEqual([
				{
					severity: 'error',
					line: 1,
					col,
					message: 'The value of the "id" attribute is duplicated',
					raw: 'id="x"',
				},
			]);
		},
	);

	test('[no-duplicate-id-038] two statements of one condition are not read together', async () => {
		const code = '<% if (a) { %><p id="x">a</p><% } %><% if (!a) { %><p id="x">b</p><% } %>';
		expect(await lint(code, 'ejs')).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 55,
				message: 'The value of the "id" attribute is duplicated',
				raw: 'id="x"',
			},
		]);
	});

	test.each([
		['<p <% if (a) { %> id="x" <% } else { %> id="y" <% } %>>a</p><p id="z">b</p>', 'ejs'],
		['<p <% if (a) { %> id="x" <% } %>>a</p><p id="x">b</p>', 'ejs'],
	])('[no-duplicate-id-039] an id that is written in a branch is not judged: %s', async (code, language) => {
		expect(await lint(code, language)).toStrictEqual([]);
	});
});

describe('two elements of which a render may have only one', () => {
	const message = 'The value of the "id" attribute is duplicated';

	test.each([
		['svelte', '{#if a}<i id="x"></i>{:else}<b id="x"></b>{/if}'],
		['jsx', '<p>{a && <i id="x" />}{!a && <b id="x" />}</p>'],
		['vue', '<template><p><i v-if="a" id="x"></i><b v-else id="x"></b></p></template>'],
		['jsx', '<p>{a ? <i id="x" /> : <b id="x" />}</p>'],
		['jsx', 'const A = () => <i id="x" />; const B = () => <b id="x" />;'],
		['jsx', 'const A = () => { if (a) { return <i id="x" />; } return <b id="x" />; };'],
		['erb', '<% if a %><i id="x"></i><% else %><b id="x"></b><% end %>'],
	])('[no-duplicate-id-040] may share an id (%s: %s)', async (language, code) => {
		const { violations } = await mlRuleTest(rule, code, { parser: { '.*': `@markuplint/${language}-parser` } });
		expect(violations).toStrictEqual([]);
	});

	test.each([
		['svelte', '<i id="x"></i>{#if a}<b id="x"></b>{/if}', 25],
		['svelte', '{#if a}<i id="x"></i>{/if}{#if b}<b id="x"></b>{/if}', 37],
		['jsx', '<p>{a && <i id="x"></i>}<b id="x"></b></p>', 28],
		['jsx', 'const A = () => <p><i id="x"></i><b id="x"></b></p>;', 37],
	])(
		'[no-duplicate-id-041] do not when the markup tells no condition that leaves one of them out (%s: %s)',
		async (language, code, col) => {
			const { violations } = await mlRuleTest(rule, code, { parser: { '.*': `@markuplint/${language}-parser` } });
			expect(violations).toStrictEqual([{ severity: 'error', line: 1, col, message, raw: 'id="x"' }]);
		},
	);
});

test('[no-duplicate-id-042] an id that a component renders on a condition may not be there where it is used', async () => {
	const options = {
		parser: { '.*': '@markuplint/jsx-parser' },
		pretenders: [
			{
				selector: 'Field',
				as: {
					element: 'div',
					contents: [{ element: 'p', attrs: [{ name: 'id', value: 'note' }], optional: true }],
				},
			},
		],
	};
	expect((await mlRuleTest(rule, '<><Field /><p id="note">a</p></>', options)).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<><p id="note">a</p><Field /></>', options)).violations).toStrictEqual([]);
});

test('[no-duplicate-id-043] the wrapper of a slot and the declared elements in it are compared', async () => {
	const { violations } = await mlRuleTest(rule, '<><Heading>Q</Heading><i id="a" /><i id="b" /></>', {
		parser: { '.*': '@markuplint/jsx-parser' },
		pretenders: [
			{
				selector: 'Heading',
				as: {
					element: 'div',
					slots: [
						{
							element: 'p',
							attrs: [{ name: 'id', value: 'a' }],
							contents: [{ element: 'i', attrs: [{ name: 'id', value: 'b' }] }, { slot: true }],
						},
					],
				},
			},
		],
	});
	const message = 'The value of the "id" attribute is duplicated';
	expect(violations).toStrictEqual([
		{ severity: 'error', line: 1, col: 26, message, raw: 'id="a"' },
		{ severity: 'error', line: 1, col: 38, message, raw: 'id="b"' },
	]);
});

test.each<[string, string, readonly (readonly [line: number, col: number, raw: string])[]]>([
	['svelte', '{#key a}<p id="a"></p><p id="a"></p>{/key}', [[1, 26, 'id="a"']]],
	['svelte', '{#key a}<p id="a"></p>{/key}{#key b}<p id="a"></p>{/key}', [[1, 40, 'id="a"']]],
	['svelte', '{#snippet b()}<p id="a"></p><p id="a"></p>{/snippet}', [[1, 32, 'id="a"']]],
	['svelte', '<svelte:boundary><p id="a"></p><p id="a"></p></svelte:boundary>', [[1, 35, 'id="a"']]],
	['pug', 'mixin b\n  p#a\n  p#a', [[3, 4, '#a']]],
	['pug', 'if b\n  p#a\n  p#a\nelse\n  p#a', [[3, 4, '#a']]],
	['pug', 'case b\n  when 1\n    p#a\n  default\n    p#a', []],
	['jsx', '<p>{[<i id="a" />, <i id="a" />]}</p>', [[1, 23, 'id="a"']]],
	['jsx', '<p>{b && [<i id="a" />, <i id="a" />]}</p>', [[1, 28, 'id="a"']]],
	['jsx', '<p>{[b && <i id="a" />, c && <i id="a" />]}</p>', []],
	['astro', '<p>{b && <i id="a" /><i id="a" />}</p>', [[1, 25, 'id="a"']]],
	['astro', '<p>{b ? <i id="a" /><i /> : <i id="a" />}</p>', []],
])(
	'[no-duplicate-id-044] the elements that code renders together are compared, and those that are not are not (%s: %s)',
	async (language, code, expected) => {
		const parser = { '.*': `@markuplint/${language}-parser` };
		const { violations } = await mlRuleTest(rule, code, { parser });
		expect(violations).toStrictEqual(
			expected.map(([line, col, raw]) => ({
				severity: 'error',
				line,
				col,
				message: 'The value of the "id" attribute is duplicated',
				raw,
			})),
		);
	},
);

test.each([
	['svelte', '<p id="a">b</p><svelte:element this={tag} id="a">c</svelte:element>', 1, 43, 'id="a"'],
	['svelte', '<p id="a">b</p><svelte:component this={Item} id="a">c</svelte:component>', 1, 46, 'id="a"'],
	['pug', 'p#a b\n#{tag}#a c', 2, 7, '#a'],
	['pug', 'p#a b\n+item(id="a") c', 2, 7, 'id="a"'],
])(
	'[no-duplicate-id-045] the ID of an element or a component whose name code gives is one of the others (%s: %s)',
	async (language, code, line, col, raw) => {
		const { violations } = await mlRuleTest(rule, code, { parser: { '.*': `@markuplint/${language}-parser` } });
		expect(violations).toStrictEqual([
			{ severity: 'error', line, col, message: 'The value of the "id" attribute is duplicated', raw },
		]);
	},
);

test('[no-duplicate-id-046] an id that a callback of `map` returns is one of the page', async () => {
	const parser = { '.*': '@markuplint/jsx-parser' };
	const { violations } = await mlRuleTest(rule, '<><i id="a" />{b.map(c => { return <i id="a" />; })}</>', {
		parser,
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 39,
			message: 'The value of the "id" attribute is duplicated',
			raw: 'id="a"',
		},
	]);
});

test('[no-duplicate-id-047] the later one in the tree is reported, which a cell is when the other is moved out of the table', async () => {
	const { violations } = await mlRuleTest(rule, '<table><tr><td><b id="a">1</b></td></tr><p id="a">2</p></table>');
	expect(violations.map(({ col, raw }) => ({ col, raw }))).toStrictEqual([{ col: 19, raw: 'id="a"' }]);
});

test.each([
	['alpine-parser', 'alpine-spec', '<template x-ref="t"><p id="a"></p></template><p id="a"></p>', []],
	['alpine-parser', 'alpine-spec', '<template x-data="{}"><p id="a"></p></template><p id="a"></p>', []],
	['alpine-parser', 'alpine-spec', '<template x-if="t"><p id="a"></p></template><p id="a"></p>', [48]],
	['alpine-parser', 'alpine-spec', '<template x-teleport="body"><p id="a"></p></template><p id="a"></p>', [57]],
	['svelte-parser', 'svelte-spec', '<template on:click={f}><p id="a"></p></template><p id="a"></p>', []],
	['html-parser', 'htmx-spec', '<template hx-on:click="f()"><p id="a"></p></template><p id="a"></p>', []],
	['astro-parser', null, '<template is:raw><p id="a"></p></template><p id="a"></p>', []],
] as const)(
	'[no-duplicate-id-048] an id in a template is one of the page only if a directive renders the content (%s, %s): %s',
	async (parser, spec, code, columns) => {
		const { violations } = await mlRuleTest(rule, code, {
			parser: { '.*': `@markuplint/${parser}` },
			...(spec ? { specs: { '.*': `@markuplint/${spec}` } } : {}),
		});
		expect(violations.map(({ col }) => col)).toStrictEqual(columns);
	},
);

test.each<[string, number[]]>([
	['<template x-teleport.append="#m"><p id="a">a</p></template><p id="a">b</p>', [63]],
	['<template x-teleport.prepend="#m"><p id="a">a</p></template><p id="a">b</p>', [64]],
	['<ul><template x-teleport="#m"><li id="a">a</li></template></ul><p id="a">b</p>', [67]],
	['<template x-ref="t"><template x-teleport="#m"><p id="a">a</p></template></template><p id="a">b</p>', []],
])('[no-duplicate-id-049] the id in what `x-teleport` renders is one of the page: %s', async (code, columns) => {
	const { violations } = await mlRuleTest(rule, code, {
		parser: { '.*': '@markuplint/alpine-parser' },
		specs: { '.*': '@markuplint/alpine-spec' },
	});
	expect(violations.map(({ col }) => col)).toStrictEqual(columns);
});

test.each<[string, number[]]>([
	['const f = () => { const a = <b id="a">b</b>; return <><i id="a">c</i>{a}</>; };', [32]],
	['const f = () => { const a = <b id="a">b</b>; return <>{a}<i id="a">c</i></>; };', [61]],
	['const a = () => <b id="a">b</b>; const f = () => <><i id="a">c</i>{a()}</>;', [20]],
	['const f = () => <><b id="a">b</b>{createPortal(<i id="a">c</i>, d)}</>;', [51]],
	// One of them, and not both
	['const f = b => { let a; if (b) a = <b id="a">b</b>; else a = <i id="a">c</i>; return <p>{a}</p>; };', []],
	['const f = b => <p>{createPortal(b ? <b id="a">b</b> : <i id="a">c</i>, d)}</p>;', []],
	// Whether they are in one page is not known
	['const f = () => { const a = <b id="a">b</b>; return c(a); }; const g = () => <i id="a">c</i>;', []],
])('[no-duplicate-id-050] JSX: an id is one of the page where its element is rendered: %s', async (code, columns) => {
	const { violations } = await mlRuleTest(rule, code, { parser: { '.*': '@markuplint/jsx-parser' } });
	expect(violations.map(({ col }) => col)).toStrictEqual(columns);
});
