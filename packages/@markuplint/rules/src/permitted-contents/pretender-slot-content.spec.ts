import { mlRuleTest } from 'markuplint';
import { describe, test, expect } from 'vitest';

import rule from './index.js';

describe('Pretender slot content', () => {
	const jsxRuleOn = {
		parser: {
			'.*': '@markuplint/jsx-parser',
		},
	};

	test('[permitted-contents-279] static-only content with slots: null satisfies the required child', async () => {
		const { violations } = await mlRuleTest(rule, '<Picture />', {
			...jsxRuleOn,
			pretenders: [
				{
					selector: 'Picture',
					as: {
						element: 'picture',
						slots: null,
						contents: [
							{
								element: 'img',
								attrs: [
									{ name: 'src', value: 'a.gif' },
									{ name: 'alt', value: 'Example' },
								],
							},
						],
					},
				},
			],
		});
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-280] children given to a component with slots: null are still reported', async () => {
		const { violations } = await mlRuleTest(rule, '<Picture><div></div></Picture>', {
			...jsxRuleOn,
			pretenders: [
				{
					selector: 'Picture',
					as: {
						element: 'picture',
						slots: null,
						contents: [{ element: 'img', attrs: [{ name: 'src', value: 'a.gif' }] }],
					},
				},
			],
		});
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 10,
				raw: '<div>',
				message: 'The "div" element is not allowed in the "picture" element in this context',
			},
		]);
	});

	const pic = {
		selector: 'Pic',
		as: {
			element: 'picture',
			slots: true as const,
			contents: [{ slot: true as const }, { element: 'img', attrs: [{ name: 'src', value: 'a.gif' }] }],
		},
	};

	test('[permitted-contents-281] static content after the slot completes what the given children lack', async () => {
		const { violations } = await mlRuleTest(rule, '<Pic><source srcSet="a.webp" /></Pic>', {
			...jsxRuleOn,
			pretenders: [pic],
		});
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-282] an element given at the slot that duplicates static content is reported', async () => {
		const { violations } = await mlRuleTest(rule, '<Pic><img src="b.gif" /></Pic>', {
			...jsxRuleOn,
			pretenders: [pic],
		});
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 1,
				raw: '<Pic>',
				message: 'The "img" element is not allowed in the "picture" element in this context',
			},
		]);
	});

	const details = {
		selector: 'Details',
		as: { element: 'details', slots: true as const, contents: [{ slot: true as const }] },
	};

	test('[permitted-contents-283] a missing required child is still reported when the slot is the whole content', async () => {
		const { violations } = await mlRuleTest(rule, '<Details></Details>', {
			...jsxRuleOn,
			pretenders: [details],
		});
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 1,
				raw: '<Details>',
				message: 'Require an element. (Need "summary")',
			},
		]);
	});

	test('[permitted-contents-284] a required child given at the slot is accepted', async () => {
		const { violations } = await mlRuleTest(rule, '<Details><summary>t</summary></Details>', {
			...jsxRuleOn,
			pretenders: [details],
		});
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-285] a required child rendered by the component itself is accepted', async () => {
		const { violations } = await mlRuleTest(rule, '<Details></Details>', {
			...jsxRuleOn,
			pretenders: [
				{
					selector: 'Details',
					as: {
						element: 'details',
						slots: true,
						contents: [{ element: 'summary' }, { slot: true }],
					},
				},
			],
		});
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-286] a dynamic entry in contents skips the missing-child report', async () => {
		const { violations } = await mlRuleTest(rule, '<Details></Details>', {
			...jsxRuleOn,
			pretenders: [
				{
					selector: 'Details',
					as: {
						element: 'details',
						slots: true,
						contents: [{ dynamic: true }, { slot: true }],
					},
				},
			],
		});
		expect(violations).toStrictEqual([]);
	});

	const card = {
		selector: 'Card',
		as: {
			element: 'div',
			slots: [{ element: 'p', contents: [{ slot: true as const }] }],
		},
	};

	test('[permitted-contents-287] given children are evaluated against the slot wrapper, not the outer element', async () => {
		const { violations } = await mlRuleTest(rule, '<Card><div></div></Card>', {
			...jsxRuleOn,
			pretenders: [card],
		});
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 7,
				raw: '<div>',
				message: 'The "div" element is not allowed in the "p" element in this context',
			},
		]);
	});

	test('[permitted-contents-288] children allowed by the slot wrapper are accepted', async () => {
		const { violations } = await mlRuleTest(rule, '<Card><span>x</span></Card>', {
			...jsxRuleOn,
			pretenders: [card],
		});
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-289] the outer element still governs the component as a child', async () => {
		const { violations } = await mlRuleTest(rule, '<ul><Card></Card></ul>', {
			...jsxRuleOn,
			pretenders: [card],
		});
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 5,
				raw: '<Card>',
				message: 'The "div" element is not allowed in the "ul" element in this context',
			},
		]);
	});

	test('[permitted-contents-290] children are not validated when several slot wrappers exist', async () => {
		const { violations } = await mlRuleTest(rule, '<Card><div></div></Card>', {
			...jsxRuleOn,
			pretenders: [
				{
					selector: 'Card',
					as: {
						element: 'div',
						slots: [
							{ element: 'p', contents: [{ slot: true }] },
							{ element: 'ul', contents: [{ slot: true }] },
						],
					},
				},
			],
		});
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-291] the attrs of a slot wrapper select its conditional content model (colgroup[span] is empty)', async () => {
		const { violations } = await mlRuleTest(rule, '<Cols><div></div></Cols>', {
			...jsxRuleOn,
			pretenders: [
				{
					selector: 'Cols',
					as: {
						element: 'div',
						slots: [
							{ element: 'colgroup', attrs: [{ name: 'span', value: '2' }], contents: [{ slot: true }] },
						],
					},
				},
			],
		});
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 1,
				raw: '<Cols>',
				message: 'The element disallows contents',
			},
		]);
	});

	test('[permitted-contents-292] a fragment pretender contributes its contents to the parent', async () => {
		const fragment = {
			selector: 'Field',
			as: {
				element: '#fragment',
				slots: null,
				contents: [{ element: 'li' }],
			},
		};
		const { violations: valid } = await mlRuleTest(rule, '<ul><Field /></ul>', {
			...jsxRuleOn,
			pretenders: [fragment],
		});
		expect(valid).toStrictEqual([]);

		const { violations: invalid } = await mlRuleTest(rule, '<span><Field /></span>', {
			...jsxRuleOn,
			pretenders: [fragment],
		});
		expect(invalid).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 7,
				raw: '<Field />',
				message: 'The "li" element is not allowed in the "span" element in this context',
			},
		]);
	});
});

describe('Pretender slot content: elements of other namespaces and fragments', () => {
	const jsxRuleOn = {
		parser: {
			'.*': '@markuplint/jsx-parser',
		},
	};

	test('[permitted-contents-293] svg, math and custom elements the component renders are allowed where they are in the markup', async () => {
		const { violations } = await mlRuleTest(rule, '<IconButton>Label</IconButton>', {
			...jsxRuleOn,
			pretenders: [
				{
					selector: 'IconButton',
					as: {
						element: 'button',
						slots: true,
						contents: [{ element: 'svg' }, { element: 'my-icon' }, { slot: true }],
					},
				},
			],
		});
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-294] an unknown content in a fragment stands in the parent too', async () => {
		const { violations } = await mlRuleTest(rule, '<picture><Sources /></picture>', {
			...jsxRuleOn,
			pretenders: [
				{
					selector: 'Sources',
					as: {
						element: '#fragment',
						slots: null,
						contents: [
							{ element: 'source', attrs: [{ name: 'srcSet', value: 'a.webp' }] },
							{ dynamic: true },
						],
					},
				},
			],
		});
		expect(violations).toStrictEqual([]);
	});
});

describe('Pretender slot content: evaluation on the side of the parent', () => {
	const jsxRuleOn = {
		parser: {
			'.*': '@markuplint/jsx-parser',
		},
	};

	test('[permitted-contents-295] a transparent component whose children sit in an inner wrapper is not looked through', async () => {
		// Looked through as `a`, the `div` would be reported as disallowed by the `p` around it.
		// Only the wrapper (`span`) decides what the given children may be.
		const { violations } = await mlRuleTest(rule, '<p><Link><div></div></Link></p>', {
			...jsxRuleOn,
			pretenders: [
				{
					selector: 'Link',
					as: { element: 'a', slots: [{ element: 'span', contents: [{ slot: true }] }] },
				},
			],
		});
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 10,
				raw: '<div>',
				message: 'The "div" element is not allowed in the "span" element in this context',
			},
		]);
	});

	test('[permitted-contents-296] static content of a transparent component is looked through and reported on the component', async () => {
		const { violations } = await mlRuleTest(rule, '<p><Link></Link></p>', {
			...jsxRuleOn,
			pretenders: [
				{
					selector: 'Link',
					as: { element: 'a', slots: true, contents: [{ element: 'div' }, { slot: true }] },
				},
			],
		});
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 4,
				raw: '<Link>',
				message:
					'The "div" element is not allowed in the "p" element through the transparent model in this context',
			},
		]);
	});

	test('[permitted-contents-297] the static content applies when the conditional child nodes are evaluated', async () => {
		const options = { evaluateConditionalChildNodes: true };
		const pretenders = [
			{
				selector: 'Details',
				as: { element: 'details', slots: true, contents: [{ element: 'summary' }, { slot: true }] },
			},
		] as const;

		const { violations: satisfied } = await mlRuleTest(rule, '<Details></Details>', {
			...jsxRuleOn,
			pretenders,
			rule: { options },
		});
		expect(satisfied).toStrictEqual([]);

		const { violations: duplicated } = await mlRuleTest(rule, '<Details><summary></summary></Details>', {
			...jsxRuleOn,
			pretenders,
			rule: { options },
		});
		expect(duplicated).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 10,
				raw: '<summary>',
				message: 'The "summary" element is not allowed in the "details" element in this context',
			},
		]);
	});
});

describe('Pretender slot content: what the elements around the given children disallow of their descendants', () => {
	const jsx = { parser: { '.*': '@markuplint/jsx-parser' } };
	const slot = { slot: true } as const;
	const notAllowed = (col: number, raw: string, child: string, parent: string) => ({
		severity: 'error',
		line: 1,
		col,
		raw,
		message: `The "${child}" element is not allowed in the "${parent}" element in this context`,
	});
	const lint = async (code: string, as: unknown, config: object = jsx) =>
		(await mlRuleTest(rule, code, { ...config, pretenders: [{ selector: 'X', as: as as never }] })).violations;

	test.each([
		['the wrapper', { element: 'button', contents: [{ element: 'span', contents: [slot] }] }],
		[
			'two elements, one of which holds the other',
			{ element: 'button', contents: [{ element: 'span', contents: [{ element: 'b', contents: [slot] }] }] },
		],
		[
			'an element in the component',
			{
				element: 'div',
				contents: [{ element: 'button', contents: [{ element: 'span', contents: [slot] }] }],
			},
		],
		[
			'one of several wrappers',
			{
				element: 'button',
				contents: [
					{ element: 'span', optional: true, contents: [slot] },
					{ element: 'b', optional: true, contents: [slot] },
				],
			},
		],
		['the wrappers of `slots` alone', { element: 'button', slots: [{ element: 'span' }, { element: 'b' }] }],
		['code that is given the children', { element: 'button', slots: null, contents: [{ dynamic: true }] }],
	])('[permitted-contents-374] an interactive element is reported in a button around %s', async (_, as) => {
		expect(await lint('<X><a href="/">b</a></X>', as)).toStrictEqual([
			notAllowed(4, '<a href="/">', 'a', 'button'),
		]);
		expect(await lint('<X>c<i><a href="/">b</a></i></X>', as)).toStrictEqual([
			notAllowed(8, '<a href="/">', 'a', 'button'),
		]);
		expect(await lint('<X>c<i><a>b</a></i></X>', as)).toStrictEqual([]);
	});

	test('[permitted-contents-375] what the component renders itself is not reported, and does not hide what is given to it', async () => {
		const as = {
			element: 'button',
			contents: [{ element: 'span', contents: [{ element: 'input' }, { element: 'b', contents: [slot] }] }],
		};
		expect(await lint('<X>c</X>', as)).toStrictEqual([]);
		expect(await lint('<X><a href="/">b</a></X>', as)).toStrictEqual([
			notAllowed(4, '<a href="/">', 'a', 'button'),
		]);
	});

	test('[permitted-contents-376] what the markup does not decide is not reported', async () => {
		const as = { element: 'button', contents: [{ element: 'span', contents: [slot] }] };
		expect(await lint('<X><i tabIndex={a}>b</i></X>', as)).toStrictEqual([
			notAllowed(4, '<i tabIndex={a}>', 'i', 'button'),
		]);
		expect(await lint('<X><a {...b}>c</a></X>', as)).toStrictEqual([]);
		expect(await lint('<X><Unknown /></X>', as)).toStrictEqual([]);
	});

	test('[permitted-contents-377] an element whose content model a condition decides is read with every model that it may have', async () => {
		// A `th` takes no heading at any depth, a `div` does
		const as = { element: 'th', contents: [{ element: 'div', contents: [slot] }] };
		expect(await lint('<X><h2>a</h2></X>', as)).toStrictEqual([notAllowed(4, '<h2>', 'h2', 'th')]);
	});

	test('[permitted-contents-378] a transparent element around the wrapper disallows too', async () => {
		const as = {
			element: 'a',
			attrs: [{ name: 'href', value: '/' }],
			contents: [{ element: 'span', contents: [slot] }],
		};
		expect(await lint('<X><b><button type="button">c</button></b></X>', as)).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 7,
				raw: '<button type="button">',
				message:
					'The "a" element is a transparent model but also disallows the "button" element in this context',
			},
		]);
	});

	test('[permitted-contents-379] an element that another component renders is reported on that component', async () => {
		const { violations } = await mlRuleTest(rule, '<X><Y /></X>', {
			...jsx,
			pretenders: [
				{ selector: 'X', as: { element: 'button', contents: [{ element: 'span', contents: [slot] }] } },
				{ selector: 'Y', as: { element: 'span', contents: [{ element: 'input' }] } },
			],
		});
		expect(violations).toStrictEqual([notAllowed(4, '<Y />', 'input', 'button')]);
	});

	describe('what is given to a slot that the pretender does not tell the place of', () => {
		const vue = { parser: { '.*': '@markuplint/vue-parser' } };
		const svelte = { parser: { '.*': '@markuplint/svelte-parser' } };

		test.each([
			['a name', 'button'],
			['an element with a place that is not told', { element: 'button', contents: [slot, { dynamic: true }] }],
			[
				'elements around a place that is not told',
				{ element: 'button', contents: [{ element: 'span', contents: [slot, { dynamic: true }] }] },
			],
		])(
			'[permitted-contents-380] an interactive element is reported in a component of a button: %s',
			async (_, as) => {
				const link = '<a href="/">b</a>';
				expect(
					await lint(`<template><X>a<template #icon>${link}</template></X></template>`, as, vue),
				).toStrictEqual([notAllowed(31, '<a href="/">', 'a', 'button')]);
				expect(await lint(`<X>a<i slot="icon">${link}</i></X>`, as, svelte)).toStrictEqual([
					notAllowed(20, '<a href="/">', 'a', 'button'),
				]);
				expect(await lint(`<X>a{#snippet icon()}${link}{/snippet}</X>`, as, svelte)).toStrictEqual([
					notAllowed(22, '<a href="/">', 'a', 'button'),
				]);
			},
		);

		test('[permitted-contents-381] it is not taken for a child of the elements that the component renders', async () => {
			const list = { element: 'section', contents: [{ element: 'ul', contents: [slot] }, { dynamic: true }] };
			expect(await lint('<X><li>a</li><p slot="b">c</p></X>', list, svelte)).toStrictEqual([]);
			expect(await lint('<X><li>a</li><p slot="b">c</p></X>', 'ul', svelte)).toStrictEqual([]);
			expect(await lint('<X><li>a</li><p>c</p></X>', 'ul', svelte)).toStrictEqual([
				notAllowed(14, '<p>', 'p', 'ul'),
			]);
			// A place that is not told is not in the button
			const button = { element: 'div', contents: [{ element: 'button', contents: [slot] }, { dynamic: true }] };
			expect(await lint('<X>a<a href="/" slot="b">c</a></X>', button, svelte)).toStrictEqual([]);
		});

		test('[permitted-contents-382] a child that the content model requires may be in it', async () => {
			// A `div` in a `dl`, or in an element that is not told
			const list = { element: 'dl', contents: [{ dynamic: true }] };
			expect(await lint('<X><div slot="b"><dt>a</dt><dd>c</dd></div></X>', list, svelte)).toStrictEqual([]);
			expect(await lint('<X><rt slot="b">a</rt></X>', 'ruby', svelte)).toStrictEqual([]);
			expect(await lint('<X><b>a</b></X>', 'ruby', svelte)).toStrictEqual([
				{
					severity: 'error',
					line: 1,
					col: 1,
					raw: '<X>',
					message: 'Require one or more elements. (Need "rt")',
				},
			]);
		});

		test('[permitted-contents-383] an element that disallows any content disallows it', async () => {
			expect(await lint('<X><b slot="a">c</b></X>', 'iframe', svelte)).toStrictEqual([
				{ severity: 'error', line: 1, col: 1, raw: '<X>', message: 'The element disallows contents' },
			]);
		});

		test('[permitted-contents-384] a component that stands for a fragment renders it in the element around the component', async () => {
			const as = { element: '#fragment', contents: [{ element: 'b', contents: [slot] }, { dynamic: true }] };
			const inside = (parent: string) => `<${parent}><X>a<a href="/" slot="b">c</a></X></${parent}>`;
			expect(await lint(inside('button'), as, svelte)).toStrictEqual([
				notAllowed(13, '<a href="/" slot="b">', 'a', 'button'),
			]);
			expect(await lint(inside('div'), as, svelte)).toStrictEqual([]);
			expect(await lint('<ul><X><li slot="b">c</li></X></ul>', as, svelte)).toStrictEqual([
				notAllowed(5, '<X>', 'b', 'ul'),
			]);
		});
	});
});

describe('A tag rule for the element that a component stands for', () => {
	test('[permitted-contents-388] what every content model that the element may have disallows is reported before the others', async () => {
		const { violations } = await mlRuleTest(rule, '<X><i>a</i><b>c</b></X>', {
			parser: { '.*': '@markuplint/jsx-parser' },
			pretenders: [
				{
					selector: 'X',
					as: {
						element: 'x-box',
						attrs: [{ name: 'data-a', value: { dynamic: true } }],
						contents: [{ element: 'p', contents: [{ slot: true }] }],
					},
				},
			],
			rule: [
				{
					tag: 'x-box',
					contents: [{ zeroOrMore: ':not(:has(b))' }],
					conditional: [{ condition: '[data-a="1"]', contents: [{ zeroOrMore: ':not(:has(i, b))' }] }],
				},
			],
		});
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 12,
				raw: '<b>',
				message: 'The "b" element is not allowed in the "x-box" element in this context',
			},
		]);
	});
});

describe('A condition on the parent of an element', () => {
	test('[permitted-contents-387] is met or not in a component that nothing resolves', async () => {
		const jsx = { parser: { '.*': '@markuplint/jsx-parser' } };
		const violations = async (code: string) => (await mlRuleTest(rule, code, jsx)).violations;
		// `dl > div`
		expect(await violations('<Unknown><div><dt>a</dt><dd>b</dd></div></Unknown>')).toStrictEqual([]);
		expect(await violations('<Unknown><div><p>a</p></div></Unknown>')).toStrictEqual([]);
		const disallowed = (col: number, name: string, parent = 'div') => ({
			severity: 'error',
			line: 1,
			col,
			raw: `<${name}>`,
			message: `The "${name}" element is not allowed in the "${parent}" element in this context`,
		});
		expect(await violations('<b><div><dt>a</dt><dd>b</dd></div></b>')).toStrictEqual([
			disallowed(4, 'div', 'b'),
			disallowed(9, 'dt'),
		]);
		// Both content models disallow something: the same child, or not
		expect(await violations('<Unknown><div><li>a</li></div></Unknown>')).toStrictEqual([disallowed(15, 'li')]);
		expect(await violations('<Unknown><div><p>a</p><li>b</li></div></Unknown>')).toStrictEqual([
			disallowed(23, 'li'),
		]);
	});
});

describe('A custom element in an element that disallows a descendant', () => {
	test('[permitted-contents-385] the children of a custom element are its descendants too', async () => {
		const { violations } = await mlRuleTest(rule, '<button><my-el><a href="/">b</a></my-el></button>');
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 16,
				raw: '<a href="/">',
				message: 'The "a" element is not allowed in the "button" element in this context',
			},
		]);
		expect((await mlRuleTest(rule, '<label>a<my-el><label>b</label></my-el></label>')).violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 16,
				raw: '<label>',
				message: 'The "label" element is not allowed in the "label" element in this context',
			},
		]);
		expect((await mlRuleTest(rule, '<button><my-el><b>b</b></my-el></button>')).violations).toStrictEqual([]);
		expect(
			(await mlRuleTest(rule, '<div><audio><my-el><video></video></my-el></audio></div>')).violations,
		).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 20,
				raw: '<video>',
				message:
					'The "audio" element is a transparent model but also disallows the "video" element in this context',
			},
		]);
	});

	test('[permitted-contents-386] a custom element with `tabindex` is no phrasing content that a button takes', async () => {
		const { violations } = await mlRuleTest(rule, '<button><my-el tabindex="0"></my-el></button>');
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 9,
				raw: '<my-el tabindex="0">',
				message: 'The "my-el" element is not allowed in the "button" element in this context',
			},
		]);
	});
});
