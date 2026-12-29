import type { Options, TagRule } from './types.js';
import type { Pretender } from '@markuplint/ml-config';

import { mlRuleTest } from 'markuplint';
import { describe, expect, test } from 'vitest';

import rule from './index.js';

type Setting = {
	readonly language?: string;
	readonly pretenders?: Pretender[];
	readonly options?: Partial<Options>;
};
type Place = readonly [col: number, raw: string, message: string];

async function lint(code: string, value: readonly TagRule[], { language = 'html', pretenders, options }: Setting = {}) {
	const { violations } = await mlRuleTest(rule, code, {
		parser: { '.*': `@markuplint/${language}-parser` },
		rule: { value: [...value], ...(options && { options }) },
		...(pretenders && { pretenders }),
	});
	return violations;
}

const at = ([col, raw, message]: Place) => ({ severity: 'error', line: 1, col, raw, message });
const NOTHING = 'The element disallows contents';
const need = (name: string) => `Require an element. (Need "${name}")`;
const notAllowed = (name: string, owner: string) =>
	`The "${name}" element is not allowed in the "${owner}" element in this context`;
const as = (selector: string, as: Pretender['as']): Pretender => ({ selector, as });

const NEEDS_H1: TagRule = { tag: 'header', contents: [{ require: 'h1' }, { zeroOrMore: '#flow' }] };

describe('a tag rule for an element of the specification', () => {
	test.each<[TagRule, string, Place[]]>([
		[{ tag: 'header', contents: [{ require: 'h1' }] }, '<header><p>x</p></header>', [[1, '<header>', need('h1')]]],
		[{ tag: 'header', contents: [{ require: 'h1' }] }, '<header><h1>x</h1></header>', []],
		[{ tag: 'div', contents: false }, '<div><p>x</p></div>', [[1, '<div>', NOTHING]]],
		[{ tag: 'div', contents: true }, '<div><p>x</p></div>', []],
		[{ tag: 'ul', contents: [{ zeroOrMore: 'p' }] }, '<ul><li>x</li></ul>', [[5, '<li>', notAllowed('li', 'ul')]]],
		[{ tag: 'center', contents: false }, '<center><p>x</p></center>', [[1, '<center>', NOTHING]]],
		[
			{ tag: 'g', contents: [{ require: 'circle' }] },
			'<svg><g><path d=""/></g></svg>',
			[[6, '<g>', need('circle')]],
		],
	])('[permitted-contents-491] is checked besides its content model: %j %s', async (tagRule, code, expected) => {
		expect(await lint(code, [tagRule])).toStrictEqual(expected.map(at));
	});

	test('[permitted-contents-492] does not allow what the content model does not', async () => {
		const rules: TagRule[] = [{ tag: 'ul', contents: [{ zeroOrMore: 'p' }] }];
		expect(await lint('<ul><p>x</p></ul>', rules)).toStrictEqual([at([5, '<p>', notAllowed('p', 'ul')])]);
	});

	test('[permitted-contents-493] the same violation of both is reported once', async () => {
		const p = at([5, '<p>', notAllowed('p', 'ul')]);
		expect(await lint('<ul><p>x</p></ul>', [{ tag: 'ul', contents: [{ zeroOrMore: 'li' }] }])).toStrictEqual([p]);
		// What only the tag rule tells is reported besides
		expect(await lint('<ul><p>x</p></ul>', [{ tag: 'ul', contents: [{ oneOrMore: 'li' }] }])).toStrictEqual([
			p,
			at([1, '<ul>', 'Require one or more elements. (Need "li")']),
		]);
	});

	test('[permitted-contents-494] the conditions are those of the element', async () => {
		const rules: TagRule[] = [
			{ tag: 'header', contents: true, conditional: [{ condition: '[hidden]', contents: false }] },
		];
		const disallowed = [at([1, '<header hidden>', NOTHING])];
		expect(await lint('<header hidden><p>x</p></header>', rules)).toStrictEqual(disallowed);
		expect(await lint('<header><p>x</p></header>', rules)).toStrictEqual([]);
		// It is not told whether the element has the attribute
		expect(await lint('<header {...p}><p>x</p></header>', rules, { language: 'jsx' })).toStrictEqual([]);
	});

	test('[permitted-contents-495] an element that the parser inserts is a child', async () => {
		const code = '<table><tr><td>x</td></tr></table>';
		expect(await lint(code, [{ tag: 'table', contents: [{ oneOrMore: 'tbody' }] }])).toStrictEqual([]);
		expect(await lint(code, [{ tag: 'tbody', contents: [{ require: 'tr', min: 2, max: 2 }] }])).toStrictEqual([
			at([8, '', need('tr')]),
		]);
	});

	test('[permitted-contents-496] the first of two rules is the one', async () => {
		const [any, none]: TagRule[] = [
			{ tag: 'header', contents: true },
			{ tag: 'header', contents: false },
		];
		expect(await lint('<header><p>x</p></header>', [any!, none!])).toStrictEqual([]);
		expect(await lint('<header><p>x</p></header>', [none!, any!])).toStrictEqual([at([1, '<header>', NOTHING])]);
	});

	test('[permitted-contents-497] what a block renders may be the missing child', async () => {
		const setting = { language: 'ejs' };
		expect(await lint('<header><%- x %></header>', [NEEDS_H1], setting)).toStrictEqual([]);
		expect(await lint('<header><p>x</p></header>', [NEEDS_H1], setting)).toStrictEqual([
			at([1, '<header>', need('h1')]),
		]);
	});
});

describe('the name of a tag rule', () => {
	test.each<[string, string, string, [col: number, raw: string][]]>([
		['html', 'HEADER', '<header><p>x</p></header>', [[1, '<header>']]],
		['html', 'X-A', '<x-a><p>x</p></x-a>', [[1, '<x-a>']]],
		['html', 'foreignobject', '<svg><foreignObject><p>x</p></foreignObject></svg>', [[6, '<foreignObject>']]],
		['pug', 'HEADER', 'header: p x', [[1, 'header']]],
		['php', 'HEADER', '<header><p>x</p></header>', [[1, '<header>']]],
		['mdx', 'HEADER', '<header><p>x</p></header>', []],
		// The name of a mixin is one of JavaScript
		['pug', '+Foo', '+foo: p x', []],
		// A component and an element are two names
		['jsx', 'Button', '<div><Button><i /></Button><button>x</button></div>', [[6, '<Button>']]],
		['svelte', 'Button', '<div><Button><i /></Button><button>x</button></div>', [[6, '<Button>']]],
		['astro', 'Button', '<div><Button><i /></Button><button>x</button></div>', [[6, '<Button>']]],
		['vue', 'Button', '<template><Button><i /></Button><button>x</button></template>', [[11, '<Button>']]],
		[
			'vue',
			'Circle',
			'<template><svg><Circle><i /></Circle><circle>x</circle></svg></template>',
			[[16, '<Circle>']],
		],
		['vue', 'Text', '<template><svg><text>a</text></svg></template>', []],
		// A component in an `svg`
		['jsx', 'Icon', '<svg><Icon><path /></Icon></svg>', [[6, '<Icon>']]],
		['jsx', 'Button', '<svg><Button><path /></Button></svg>', [[6, '<Button>']]],
		['vue', 'Title', '<template><svg><Title><path /></Title></svg></template>', [[16, '<Title>']]],
		// Without a prefix it is the element of HTML when HTML has one
		['html', 'a', '<div><a>x</a><svg><a><path d=""/></a></svg></div>', [[6, '<a>']]],
		['html', 'svg:a', '<div><a>x</a><svg><a><path d=""/></a></svg></div>', [[19, '<a>']]],
		['html', 'svg:g', '<svg><g><path d=""/></g></svg>', [[6, '<g>']]],
		['html', 'title', '<svg><title>x</title></svg>', []],
		['html', 'mml:mi', '<math><mi>x</mi></math>', [[7, '<mi>']]],
		['html', 'mi', '<math><mi>x</mi></math>', [[7, '<mi>']]],
		// Another prefix is a part of the name
		['html', 'svg:a', '<svg><foo:a><path d=""/></foo:a></svg>', []],
	])('[permitted-contents-498] %s: %s in %s', async (language, tag, code, expected) => {
		const violations = await lint(code, [{ tag, contents: false }], { language });
		// Without the rule, for what the specification tells of the same code
		const besides = await lint(code, [], { language });
		expect(
			violations.filter(({ col, message }) => !besides.some(b => b.col === col && b.message === message)),
		).toStrictEqual(expected.map(([col, raw]) => at([col, raw, NOTHING])));
	});

	test.each<[string, string, string]>([
		['html', 'MY-BOX', '<my-box><p>x</p></my-box>'],
		['html', 'my-box', '<My-Box><p>x</p></My-Box>'],
		['vue', 'MyBox', '<my-box><p>x</p></my-box>'],
	])(
		'[permitted-contents-499] the case of a component with a pretender is that of the language: %s %s',
		async (language, tag, code) => {
			const setting = { language, pretenders: [as('my-box', 'header')] };
			const isVue = language === 'vue';
			const source = isVue ? `<template>${code}</template>` : code;
			expect(await lint(source, [{ tag, contents: [{ require: 'h1' }] }], setting)).toStrictEqual([
				at([isVue ? 11 : 1, code.slice(0, '<my-box>'.length), need('h1')]),
			]);
		},
	);

	test('[permitted-contents-500] each of the rules for `Button` and `button` is for its own', async () => {
		const rules: TagRule[] = [
			{ tag: 'Button', contents: [{ require: 'Icon' }] },
			{ tag: 'button', contents: [{ require: 'b' }] },
		];
		const code = '<div><Button><Icon /></Button><button><i>x</i></button></div>';
		const expected = [at([31, '<button>', need('b')])];
		expect(await lint(code, rules, { language: 'jsx' })).toStrictEqual(expected);
		expect(await lint(code, rules.toReversed(), { language: 'jsx' })).toStrictEqual(expected);
	});
});

describe('components in an element that has a tag rule', () => {
	const jsx = { language: 'jsx' };

	test('[permitted-contents-501] the check by the specification leaves out a component that nothing resolves', async () => {
		const code = '<ul><Item /></ul>';
		expect(await lint(code, [{ tag: 'ul', contents: [{ zeroOrMore: 'Item' }] }], jsx)).toStrictEqual([]);
		expect(await lint(code, [{ tag: 'ul', contents: [{ zeroOrMore: 'li' }] }], jsx)).toStrictEqual([
			at([5, '<Item />', notAllowed('Item', 'ul')]),
		]);
		expect(
			await lint('<header><Title /></header>', [{ tag: 'header', contents: [{ require: 'h1' }] }], jsx),
		).toStrictEqual([at([1, '<header>', need('h1')])]);
	});

	test.each(['ul', 'x-a'])(
		'[permitted-contents-502] a component is taken by its own name and by that of the element it stands for: %s',
		async tag => {
			const setting = { ...jsx, pretenders: [as('Item', 'li')] };
			const code = `<${tag}><Item /></${tag}>`;
			for (const name of ['Item', 'li', ':is(Item, b)', 'Item:not(b)']) {
				expect(await lint(code, [{ tag, contents: [{ oneOrMore: name }] }], setting)).toStrictEqual([]);
			}
			expect(await lint(code, [{ tag, contents: [{ zeroOrMore: 'b' }] }], setting)).toStrictEqual([
				at([tag.length + 3, '<Item />', notAllowed('li', tag)]),
			]);
		},
	);

	test.each(['header', 'x-a'])(
		'[permitted-contents-503] it is not taken for not being what it stands for, nor for being a component: %s',
		async tag => {
			const setting = { ...jsx, pretenders: [as('Btn', 'button'), as('Panel', 'div')] };
			const col = tag.length + 3;
			expect(
				await lint(`<${tag}><Btn /></${tag}>`, [{ tag, contents: [{ zeroOrMore: ':not(button)' }] }], setting),
			).toStrictEqual([at([col, '<Btn />', notAllowed('button', tag)])]);
			expect(
				await lint(`<${tag}><Panel /></${tag}>`, [{ tag, contents: [{ zeroOrMore: '#phrasing' }] }], setting),
			).toStrictEqual([at([col, '<Panel />', notAllowed('div', tag)])]);
		},
	);

	test('[permitted-contents-504] a transparent entry takes a component by both names', async () => {
		const setting = { ...jsx, pretenders: [as('Item', 'b')] };
		const code = '<div><x-a><Item /></x-a></div>';
		expect(await lint(code, [{ tag: 'x-a', contents: [{ transparent: 'Item' }] }], setting)).toStrictEqual([]);
		expect(await lint(code, [{ tag: 'x-a', contents: [{ transparent: 'b' }] }], setting)).toStrictEqual([]);
		expect(await lint(code, [{ tag: 'x-a', contents: [{ transparent: 'i' }] }], setting)).toStrictEqual([
			at([
				11,
				'<Item />',
				'The "x-a" element is a transparent model but also disallows the "b" element in this context',
			]),
		]);
	});

	test('[permitted-contents-515] what it takes so is checked as a child of the element around it', async () => {
		const setting = { ...jsx, pretenders: [as('Item', 'div')] };
		const code = '<p><x-a><Item /></x-a></p>';
		const expected = [
			at([
				9,
				'<Item />',
				'The "div" element is not allowed in the "p" element through the transparent model in this context',
			]),
		];
		for (const name of ['div', 'Item']) {
			const either: TagRule['contents'] = [{ choice: [[{ require: 'b' }], [{ transparent: name }]] }];
			expect(await lint(code, [{ tag: 'x-a', contents: [{ transparent: name }] }], setting)).toStrictEqual(
				expected,
			);
			expect(await lint(code, [{ tag: 'x-a', contents: either }], setting)).toStrictEqual(expected);
		}
	});

	test('[permitted-contents-505] a component is checked by the rule for the element that it stands for', async () => {
		const setting = { ...jsx, pretenders: [as('Box', 'header')] };
		const rules: TagRule[] = [{ tag: 'header', contents: [{ require: 'h1' }] }];
		expect(await lint('<Box><p>x</p></Box>', rules, setting)).toStrictEqual([at([1, '<Box>', need('h1')])]);
		expect(await lint('<Box><h1>x</h1></Box>', rules, setting)).toStrictEqual([]);
	});

	test('[permitted-contents-506] and by the one for its own name, on its own', async () => {
		const setting = { ...jsx, pretenders: [as('Section', 'section'), as('Icon', 'svg'), as('Button', 'button')] };
		const needs = (tag: string, name: string): TagRule => ({ tag, contents: [{ require: name }] });
		expect(
			await lint('<Section><p>x</p></Section>', [needs('section', 'h1'), needs('Section', 'h1')], setting),
		).toStrictEqual([at([1, '<Section>', need('h1')])]);
		expect(
			await lint('<Section><p>x</p></Section>', [needs('section', 'h1'), needs('Section', 'h2')], setting),
		).toStrictEqual([at([1, '<Section>', need('h1')]), at([1, '<Section>', need('h2')])]);
		// The rule for `Button` is not one for `button`
		expect(await lint('<Button><Icon /></Button>', [needs('Button', 'Icon')], setting)).toStrictEqual([]);
	});

	test('[permitted-contents-507] the rule is that of the element that holds what is given to the component', async () => {
		const setting = {
			...jsx,
			pretenders: [
				as('Box', { element: 'div', contents: [{ element: 'ul', contents: [{ slot: true }] }] } as never),
			],
		};
		const rules: TagRule[] = [{ tag: 'ul', contents: [{ zeroOrMore: 'p' }] }];
		expect(await lint('<Box><li>x</li></Box>', rules, setting)).toStrictEqual([
			at([6, '<li>', notAllowed('li', 'ul')]),
		]);
	});

	test.each<[string, TagRule['contents']]>([
		['x-b', [{ zeroOrMore: ':not(:has(b))' }]],
		['button', [{ zeroOrMore: ':not(:has(b))' }]],
	])(
		'[permitted-contents-508] a rule for an element around that one is asked as well: %s',
		async (element, contents) => {
			const setting = {
				...jsx,
				pretenders: [
					as('Box', { element, contents: [{ element: 'span', contents: [{ slot: true }] }] } as never),
				],
			};
			expect(await lint('<Box><b>x</b></Box>', [{ tag: element, contents }], setting)).toStrictEqual([
				at([6, '<b>', notAllowed('b', element)]),
			]);
		},
	);

	test('[permitted-contents-509] a `template` that Vue renders away is no `template`', async () => {
		const rules: TagRule[] = [{ tag: 'template', contents: false }];
		const lintVue = (code: string) => lint(`<template>${code}</template>`, rules, { language: 'vue' });
		expect(await lintVue('<div><template v-if="a"><p>x</p></template></div>')).toStrictEqual([]);
		expect(await lintVue('<Foo><template #a><p>x</p></template></Foo>')).toStrictEqual([]);
		expect(await lintVue('<div><template><p>x</p></template></div>')).toStrictEqual([
			at([16, '<template>', NOTHING]),
		]);
	});

	test.each<[string, string]>([
		['Item[title]', '<Item {...p} />'],
		['Item[title="a"]', '<Item title={t} />'],
		['[title="a"]', '<Item title={t} />'],
		['Item:not([title="a"])', '<Item title={t} />'],
	])('[permitted-contents-517] a component that may match is not reported: %s %s', async (selector, item) => {
		const setting = { ...jsx, pretenders: [as('Item', 'li')] };
		for (const tag of ['ul', 'x-a']) {
			const rules: TagRule[] = [{ tag, contents: [{ zeroOrMore: selector }] }];
			expect(await lint(`<${tag}>${item}</${tag}>`, rules, setting)).toStrictEqual([]);
			expect(
				await lint(
					`<${tag}><Item title="a" lang="b" /></${tag}>`,
					[{ tag, contents: [{ zeroOrMore: 'Item[title="b"]' }] }],
					setting,
				),
			).toStrictEqual([at([tag.length + 3, '<Item title="a" lang="b" />', notAllowed('li', tag)])]);
		}
	});

	test('[permitted-contents-518] an element that a component without one of its own renders has its rule', async () => {
		const setting = {
			...jsx,
			pretenders: [
				as('Box', { element: '#fragment', contents: [{ element: 'ul', contents: [{ slot: true }] }] } as never),
			],
		};
		const rules: TagRule[] = [{ tag: 'ul', contents: [{ zeroOrMore: 'p' }] }];
		expect(await lint('<div><Box><li>x</li></Box></div>', rules, setting)).toStrictEqual([
			at([11, '<li>', notAllowed('li', 'ul')]),
		]);
	});

	test('[permitted-contents-519] a `template` that Vue renders away is none around a component either', async () => {
		const setting = {
			language: 'vue',
			pretenders: [as('Frag', { element: '#fragment', contents: [{ slot: true }] } as never)],
		};
		const code =
			'<template><div><template v-if="a"><Frag><template #x><i><b>1</b></i></template></Frag></template></div></template>';
		const rules: TagRule[] = [{ tag: 'template', contents: [{ zeroOrMore: ':not(:has(b))' }] }];
		expect(await lint(code, rules, setting)).toStrictEqual([]);
	});

	test('[permitted-contents-520] a condition is asked of the element that the component stands for', async () => {
		const pretender: Pretender = {
			selector: 'Box',
			as: { element: 'header', attrs: [{ name: 'title', value: 'a' }] },
		};
		const rules: TagRule[] = [
			{ tag: 'header', contents: true, conditional: [{ condition: '[title]', contents: false }] },
		];
		expect(await lint('<Box><p>x</p></Box>', rules, { ...jsx, pretenders: [pretender] })).toStrictEqual([
			at([1, '<Box>', NOTHING]),
		]);
	});

	test('[permitted-contents-521] a component that nothing resolves counts for an element around it', async () => {
		const setting = {
			...jsx,
			pretenders: [
				as('Box', { element: 'header', contents: [{ element: 'div', contents: [{ slot: true }] }] } as never),
			],
		};
		const rules: TagRule[] = [{ tag: 'header', contents: [{ zeroOrMore: ':not(:has(Bold))' }] }];
		expect(await lint('<Box><Bold>x</Bold></Box>', rules, setting)).toStrictEqual([
			at([6, '<Bold>', notAllowed('Bold', 'header')]),
		]);
	});

	test('[permitted-contents-522] a component is of the category of the element that it stands for', async () => {
		const heading = { ...jsx, pretenders: [as('T', 'h1')] };
		expect(
			await lint('<header><T /></header>', [{ tag: 'header', contents: [{ zeroOrMore: '#custom' }] }], heading),
		).toStrictEqual([at([9, '<T />', notAllowed('h1', 'header')])]);
		const custom = { ...jsx, pretenders: [as('T', 'x-y')] };
		const rules: TagRule[] = [{ tag: 'div', contents: [{ zeroOrMore: ':model(phrasing):not(:has(a))' }] }];
		expect(await lint('<div><T><i /></T></div>', rules, custom)).toStrictEqual([]);
		expect(await lint('<div><T><a href="#">x</a></T></div>', rules, custom)).toStrictEqual([
			at([9, '<a href="#">', notAllowed('a', 'div')]),
		]);
	});

	test('[permitted-contents-526] the check by the specification looks through a component that a rule makes transparent', async () => {
		const transparent: TagRule = { tag: 'X', contents: [{ transparent: '*' }] };
		const through = (name: string, parent: string) =>
			`The "${name}" element is not allowed in the "${parent}" element through the transparent model in this context`;
		const code = '<p><X><div /></X></p>';
		const violation = at([7, '<div />', through('div', 'p')]);
		expect(await lint(code, [transparent], jsx)).toStrictEqual([violation]);
		// Whether the element around it has a rule or not
		const allows: TagRule = { tag: 'p', contents: [{ zeroOrMore: ['X', 'div'] }] };
		expect(await lint(code, [transparent, allows], jsx)).toStrictEqual([violation]);
		expect(await lint('<p><X><b /></X></p>', [transparent], jsx)).toStrictEqual([]);
		expect(await lint('<ul><X><li /></X></ul>', [transparent], jsx)).toStrictEqual([]);
		expect(await lint('<ul><X><p /></X></ul>', [transparent], jsx)).toStrictEqual([
			at([8, '<p />', through('p', 'ul')]),
		]);
		expect(await lint('<title>a<X>b</X>c</title>', [transparent], jsx)).toStrictEqual([]);
		// Not transparent
		expect(await lint(code, [{ tag: 'X', contents: true }], jsx)).toStrictEqual([]);
	});

	test('[permitted-contents-527] a child that may be transparent is judged by both of its content models', async () => {
		const through = (name: string, parent: string) =>
			`The "${name}" element is not allowed in the "${parent}" element through the transparent model in this context`;
		const X: TagRule = {
			tag: 'X',
			contents: [{ transparent: '*' }],
			conditional: [{ condition: '[k="li"]', contents: true }],
		};
		expect(await lint('<ul><X k={y}><p /></X></ul>', [X], jsx)).toStrictEqual([]);
		expect(await lint('<p><X {...p}><div /></X></p>', [X], jsx)).toStrictEqual([]);
		expect(await lint('<ul><X k="li"><p /></X></ul>', [X], jsx)).toStrictEqual([]);
		expect(await lint('<ul><X k="a"><p /></X></ul>', [X], jsx)).toStrictEqual([
			at([14, '<p />', through('p', 'ul')]),
		]);
		const conditional = [{ condition: '[title]', contents: true }];
		const section: TagRule = { tag: 'section', contents: [{ transparent: '*' }], conditional };
		const reverse: TagRule = {
			tag: 'section',
			contents: true,
			conditional: [{ condition: '[title]', contents: [{ transparent: '*' }] }],
		};
		const header: TagRule = { tag: 'header', contents: [{ require: 'h1' }, { zeroOrMore: 'section' }] };
		const only: TagRule = { tag: 'header', contents: [{ zeroOrMore: 'section' }] };
		for (const rule of [section, reverse]) {
			expect(await lint('<header><section {...p}><b /></section></header>', [rule, only], jsx)).toStrictEqual([]);
		}
		// Something is wrong whichever it is: what is so by the content model that applies without the condition is told
		const code = '<header><section {...p}><b /></section><i /></header>';
		expect(await lint(code, [section, only], jsx)).toStrictEqual([at([25, '<b />', through('b', 'header')])]);
		expect(await lint(code, [reverse, only], jsx)).toStrictEqual([at([40, '<i />', notAllowed('i', 'header')])]);
		// The `h1` is a child of the `header` when the `section` is transparent
		const some: TagRule = { tag: 'header', contents: [{ oneOrMore: ['h1', 'section:has(h1)'] }] };
		expect(await lint('<header><section {...p}><h1 /></section></header>', [reverse, some], jsx)).toStrictEqual([]);
		expect(await lint('<header><section {...p}><i /></section></header>', [section, header], jsx)).toStrictEqual([
			at([1, '<header>', need('h1')]),
		]);
	});

	test('[permitted-contents-528] what a `template` passes to a slot is what a transparent component has', async () => {
		const Foo: TagRule = { tag: 'Foo', contents: [{ transparent: '*' }] };
		const vue = { language: 'vue' };
		const inTemplate = (code: string) => `<template>${code}</template>`;
		expect(await lint(inTemplate('<svg><Foo><template #a><g /></template></Foo></svg>'), [Foo], vue)).toStrictEqual(
			[],
		);
		const header: TagRule = { tag: 'header', contents: [{ require: 'h1' }, { zeroOrMore: 'Foo' }] };
		const either: TagRule = { tag: 'header', contents: [{ oneOrMore: ['Foo', 'h1'] }] };
		expect(
			await lint(inTemplate('<header><Foo><template #a><h1 /></template></Foo></header>'), [Foo, either], vue),
		).toStrictEqual([]);
		expect(
			await lint(inTemplate('<header><Foo><template #a><i /></template></Foo></header>'), [Foo, either], vue),
		).toStrictEqual([
			at([
				37,
				'<i />',
				'The "i" element is not allowed in the "header" element through the transparent model in this context',
			]),
		]);
		expect(
			await lint(inTemplate('<header><h1 /><Foo><template #a></template></Foo></header>'), [Foo, header], vue),
		).toStrictEqual([]);
	});

	test('[permitted-contents-529] a transparent element is one for a component with a pretender as well', async () => {
		const rules: TagRule[] = [
			{ tag: 'Crumbs', contents: [{ zeroOrMore: 'section' }] },
			{ tag: 'section', contents: [{ transparent: '*' }] },
		];
		const code = '<Crumbs><section><b /></section></Crumbs>';
		const expected = [
			at([
				18,
				'<b />',
				'The "b" element is not allowed in the "Crumbs" element through the transparent model in this context',
			]),
		];
		expect(await lint(code, rules, jsx)).toStrictEqual(expected);
		expect(await lint(code, rules, { ...jsx, pretenders: [as('Crumbs', 'nav')] })).toStrictEqual(expected);
	});

	test('[permitted-contents-530] a shadow tree is no child', async () => {
		const shadow = '<template shadowrootmode="open"><p>x</p></template>';
		for (const tag of ['div', 'x-a']) {
			expect(
				await lint(`<${tag}>${shadow}<h1>x</h1></${tag}>`, [{ tag, contents: [{ require: 'h1' }] }]),
			).toStrictEqual([]);
			expect(await lint(`<${tag}>${shadow}</${tag}>`, [{ tag, contents: false }])).toStrictEqual([]);
			expect(await lint(`<${tag}>${shadow}</${tag}>`, [{ tag, contents: [{ require: 'h1' }] }])).toStrictEqual([
				at([1, `<${tag}>`, need('h1')]),
			]);
			// Unless the rule names it
			const names: TagRule[] = [{ tag, contents: [{ require: 'template[shadowrootmode]' }] }];
			expect(await lint(`<${tag}>${shadow}</${tag}>`, names)).toStrictEqual([]);
			expect(await lint(`<${tag}></${tag}>`, names)).toStrictEqual([
				at([1, `<${tag}>`, need('template[shadowrootmode]')]),
			]);
			// One that no shadow root is attached to is a child
			expect(await lint(`<${tag}><template></template></${tag}>`, [{ tag, contents: false }])).toStrictEqual([
				at([1, `<${tag}>`, NOTHING]),
			]);
		}
	});
});

describe('what the README says', () => {
	test.each<[TagRule['contents'], Place[]]>([
		[[{ zeroOrMore: ['h1', 'ins'] }], []],
		[
			[{ zeroOrMore: ['p', 'ins'] }],
			[
				[
					14,
					'<h1>',
					'The "h1" element is not allowed in the "header" element through the transparent model in this context',
				],
			],
		],
		[[{ zeroOrMore: 'h1' }], [[9, '<ins>', notAllowed('ins', 'header')]]],
		[[{ require: 'h1' }], [[1, '<header>', need('h1')]]],
	])(
		'[permitted-contents-523] a transparent element is one of the contents, and so is what it has: %j',
		async (contents, expected) => {
			expect(await lint('<header><ins><h1>x</h1></ins></header>', [{ tag: 'header', contents }])).toStrictEqual(
				expected.map(at),
			);
		},
	);

	test('[permitted-contents-524] the options apply to the check by a tag rule', async () => {
		const pug = { language: 'pug' };
		const strict = { ignoreHasMutableChildren: false };
		expect(await lint('header\n  include a.pug', [NEEDS_H1], pug)).toStrictEqual([]);
		expect(await lint('header\n  include a.pug', [NEEDS_H1], { ...pug, options: strict })).toStrictEqual([
			at([1, 'header', need('h1')]),
		]);
		const code = '<header>{#if a}<h1>x</h1>{:else}<p>y</p>{/if}</header>';
		const rules: TagRule[] = [{ tag: 'header', contents: [{ require: 'h1' }] }];
		const options = { evaluateConditionalChildNodes: true };
		expect(await lint(code, rules, { language: 'svelte', options })).toStrictEqual([
			at([1, '<header>', need('h1')]),
		]);
	});

	test('[permitted-contents-525] a category that does not exist is an error of the configuration', async () => {
		const violations = await lint('<div><p>x</p></div>', [{ tag: 'div', contents: [{ zeroOrMore: '#foo' }] }]);
		expect(violations.map(({ message }) => message)).toStrictEqual([
			'Unknown category of the content model: "#foo" in the "<current-rule>" rule',
		]);
	});
});

describe('tag rules of more than one element', () => {
	test('[permitted-contents-510] an element is checked by its own setting, whatever that of the parent is', async () => {
		const { violations } = await mlRuleTest(rule, '<x-b><x-a><i>1</i></x-a></x-b>', {
			rule: {
				value: [
					{ tag: 'x-b', contents: [{ zeroOrMore: 'x-a' }] },
					{ tag: 'x-a', contents: [{ zeroOrMore: 'i' }] },
				],
			},
			nodeRule: [
				{
					selector: 'x-a',
					rule: { value: [{ tag: 'x-a', contents: [{ require: 'b' }] }] },
				},
			],
		});
		expect(violations).toStrictEqual([at([6, '<x-a>', need('b')])]);
	});

	test('[permitted-contents-511] an element that its rule makes transparent is looked through', async () => {
		const div: TagRule = { tag: 'div', contents: [{ zeroOrMore: ['section', 'p'] }] };
		const code = '<div><section><table></table></section></div>';
		expect(await lint(code, [div, { tag: 'section', contents: [{ transparent: '*' }] }])).toStrictEqual([
			at([
				15,
				'<table>',
				'The "table" element is not allowed in the "div" element through the transparent model in this context',
			]),
		]);
		expect(await lint(code, [div])).toStrictEqual([]);
	});

	test('[permitted-contents-512] an element that the specification makes transparent is, whatever its rule is', async () => {
		const rules: TagRule[] = [
			{ tag: 'header', contents: [{ zeroOrMore: 'a' }, { zeroOrMore: 'b' }] },
			{ tag: 'a', contents: [{ zeroOrMore: ['b', 'i'] }] },
		];
		expect(await lint('<header><a><b>x</b></a></header>', rules)).toStrictEqual([]);
		const i = at([
			12,
			'<i>',
			'The "i" element is not allowed in the "header" element through the transparent model in this context',
		]);
		expect(await lint('<header><a><i>x</i></a></header>', rules)).toStrictEqual([i]);
		// Another content model of the rule, which this `a` does not have, is transparent
		const conditional = [{ condition: '[download]', contents: [{ transparent: '*' }] }];
		expect(
			await lint('<header><a><i>x</i></a></header>', [rules[0]!, { ...rules[1]!, conditional }]),
		).toStrictEqual([i]);
	});
});

describe('a child in a branch', () => {
	test.each([
		['svelte', '<x-a>{#if a}<h1>x</h1>{:else}<p>y</p>{/if}</x-a>'],
		['svelte', '<x-a>{#if a}<p>y</p>{:else}<h1>x</h1>{/if}</x-a>'],
		['svelte', '<header>{#if a}<h1>x</h1>{:else}<p>y</p>{/if}</header>'],
		['svelte', '<header>{#if a}<p>y</p>{/if}<h1>x</h1></header>'],
		['svelte', '<header><h1>x</h1>{#if a}<p>y</p>{/if}</header>'],
		['vue', '<template><header><template v-if="a"><p>y</p></template><h1>x</h1></header></template>'],
		['vue', '<template><header><h1>x</h1><template v-if="a"><p>y</p></template></header></template>'],
	])('[permitted-contents-513] nothing is reported when one of the ways is right: %s %s', async (language, code) => {
		const rules: TagRule[] = ['x-a', 'header'].map(tag => ({ tag, contents: [{ require: 'h1' }] }));
		expect(await lint(code, rules, { language })).toStrictEqual([]);
	});

	test('[permitted-contents-514] what no way has a place for is reported', async () => {
		const rules: TagRule[] = [{ tag: 'x-a', contents: [{ require: 'h1' }] }];
		const code = '<x-a>{#if a}<h1>x</h1><p>y</p>{:else}<h1>x</h1><i>z</i>{/if}</x-a>';
		expect(await lint(code, rules, { language: 'svelte' })).toStrictEqual([
			at([31, '{:else}', 'There is more content than it needs. The max number of elements required is one']),
		]);
	});

	test.each<[string, number, string]>([
		['<x-a><h1>x</h1>{#if a}<h1>y</h1>{/if}</x-a>', 16, '{#if a}'],
		['<header><h1>x</h1>{#if a}<h1>y</h1><p>z</p>{/if}</header>', 19, '{#if a}'],
	])('[permitted-contents-516] one child too many is reported when one way has it: %s', async (code, col, raw) => {
		const rules: TagRule[] = ['x-a', 'header'].map(tag => ({ tag, contents: [{ require: 'h1' }] }));
		expect(await lint(code, rules, { language: 'svelte' })).toStrictEqual([
			at([col, raw, 'There is more content than it needs. The max number of elements required is one']),
		]);
	});
});
