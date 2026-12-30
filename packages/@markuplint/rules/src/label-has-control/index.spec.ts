import type { Pretender } from '@markuplint/ml-config';

import { mlRuleTest } from 'markuplint';
import { describe, test, expect } from 'vitest';

import rule from './index.js';

test('[label-has-control-001] No control', async () => {
	const { violations } = await mlRuleTest(rule, '<label>foo</label>');
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 1,
			raw: '<label>',
			message: 'The "label" element should associate with a control',
		},
	]);
});

test('[label-has-control-002] A single control is associated', async () => {
	const { violations } = await mlRuleTest(rule, '<label><input></label>');
	expect(violations).toStrictEqual([]);
});

test('[label-has-control-003] Multiple controls are still associated (excess controls are label-no-multiple-controls’s responsibility)', async () => {
	const { violations } = await mlRuleTest(rule, '<label><input><select></select></label>');
	expect(violations).toStrictEqual([]);
});

test('[label-has-control-004] The `for` attribute counts as an association even without descendants', async () => {
	const { violations } = await mlRuleTest(rule, '<label for="x">foo</label><input id="x">');
	expect(violations).toStrictEqual([]);
});

test('[label-has-control-005] The `as` attribute makes descendants known, and a single control is associated', async () => {
	const { violations } = await mlRuleTest(rule, '<x-label as="label"><input></x-label>');
	expect(violations).toStrictEqual([]);
});

describe('a control that a template block or a component renders', () => {
	const svelte = { parser: { '.*': '@markuplint/svelte-parser' } };

	test('[label-has-control-006] a control in one branch of a conditional block associates the label', async () => {
		const { violations } = await mlRuleTest(rule, '<label>{#if x}<input>{/if}</label>', svelte);
		expect(violations).toStrictEqual([]);
	});

	test('[label-has-control-007] a control in an each block associates the label', async () => {
		const { violations } = await mlRuleTest(rule, '<label>{#each xs as x}<input>{/each}</label>', svelte);
		expect(violations).toStrictEqual([]);
	});

	test('[label-has-control-008] a conditional block with no element still leaves the label unassociated', async () => {
		const { violations } = await mlRuleTest(rule, '<label>{#if x}text{/if}</label>', svelte);
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 1,
				raw: '<label>',
				message: 'The "label" element should associate with a control',
			},
		]);
	});

	test('[label-has-control-009] a control only in the else branch associates the label', async () => {
		const { violations } = await mlRuleTest(rule, '<label>{#if x}text{:else}<input>{/if}</label>', svelte);
		expect(violations).toStrictEqual([]);
	});

	test('[label-has-control-010] any element in a branch is enough, as a direct child element is', async () => {
		const { violations } = await mlRuleTest(rule, '<label>{#if x}<span></span>{/if}</label>', svelte);
		expect(violations).toStrictEqual([]);
	});

	test('[label-has-control-011] a control in an await branch associates the label', async () => {
		const { violations } = await mlRuleTest(rule, '<label>{#await p}wait{:then}<input>{/await}</label>', svelte);
		expect(violations).toStrictEqual([]);
	});

	test('[label-has-control-012] a control in an each else branch associates the label', async () => {
		const { violations } = await mlRuleTest(rule, '<label>{#each xs as x}{:else}<input>{/each}</label>', svelte);
		expect(violations).toStrictEqual([]);
	});

	test('[label-has-control-013] a control in a nested conditional block associates the label', async () => {
		const { violations } = await mlRuleTest(rule, '<label>{#if a}{#if b}<input>{/if}{/if}</label>', svelte);
		expect(violations).toStrictEqual([]);
	});

	test('[label-has-control-014] a snippet definition is not a rendered branch', async () => {
		const { violations } = await mlRuleTest(rule, '<label>{#snippet name()}<input>{/snippet}</label>', svelte);
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 1,
				raw: '<label>',
				message: 'The "label" element should associate with a control',
			},
		]);
	});

	test('[label-has-control-015] a component pretended as a label with no content declared is reported, as the children given are its whole content', async () => {
		const { violations } = await mlRuleTest(rule, '<Component></Component>', {
			parser: {
				'.*': '@markuplint/jsx-parser',
			},
			pretenders: [
				{
					selector: 'Component',
					as: {
						element: 'label',
						inheritAttrs: true,
					},
				},
			],
		});
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 1,
				message: 'The "label" element should associate with a control',
				raw: '<Component>',
			},
		]);
	});
});

test('[label-has-control-016] a component whose `as` attribute names the element is checked as that element', async () => {
	const { violations } = await mlRuleTest(rule, '<x-label as="label">a</x-label>');
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 1,
			message: 'The "label" element should associate with a control',
			raw: '<x-label as="label">',
		},
	]);
});

test('[label-has-control-017] a component of a framework whose `as` attribute names the element is not judged by the props it may take for itself', async () => {
	const { violations } = await mlRuleTest(rule, '<Label as="label">a</Label>', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([]);
});

test('[label-has-control-018] a component that the `elementFromAttr` of a pretender names the element, with the attributes not passed on, is not judged', async () => {
	const { violations } = await mlRuleTest(rule, '<Field tag="label">a</Field>', {
		parser: { '.*': '@markuplint/jsx-parser' },
		pretenders: [{ selector: 'Field', as: { element: 'div', elementFromAttr: 'tag' } }],
	});
	expect(violations).toStrictEqual([]);
});

test('[label-has-control-019] a `for` attribute that a spread may set is not read as absent', async () => {
	const { violations } = await mlRuleTest(rule, '<label {...props}>a</label>', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([]);
});

test('[label-has-control-020] a control that the pretender declares in the contents of the label associates it', async () => {
	const { violations } = await mlRuleTest(rule, '<Field>Name</Field>', {
		parser: { '.*': '@markuplint/jsx-parser' },
		pretenders: [
			{
				selector: 'Field',
				as: { element: 'label', inheritAttrs: true, contents: [{ element: 'input' }, { slot: true }] },
			},
		],
	});
	expect(violations).toStrictEqual([]);
});

test('[label-has-control-021] the control is in the label that goes on after the branches', async () => {
	const lint = async (code: string) =>
		(await mlRuleTest(rule, code, { parser: { '.*': '@markuplint/ejs-parser' } })).violations;
	const start = '<% if (a) { %><label class="b"><% } else { %><label><% } %>';
	expect(await lint(`${start}c <input></label>`)).toStrictEqual([]);
	expect(await lint(`${start}c</label>`)).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 46,
			message: 'The "label" element should associate with a control',
			raw: '<label>',
		},
	]);
});

test('[label-has-control-022] the label that a component renders its children in is judged where the component is used', async () => {
	const options = {
		parser: { '.*': '@markuplint/jsx-parser' },
		pretenders: [
			{ selector: 'Field', as: { element: 'div', contents: [{ element: 'label', contents: [{ slot: true }] }] } },
		] satisfies Pretender[],
	};
	expect((await mlRuleTest(rule, '<Field><input /></Field>', options)).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<Field>Name</Field>', options)).violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 1,
			raw: '<Field>',
			message: 'The "label" element should associate with a control',
		},
	]);
	const nodeRule = [{ selector: 'Field', rule: false }];
	expect((await mlRuleTest(rule, '<Field>Name</Field>', { ...options, nodeRule })).violations).toStrictEqual([]);
});

test('[label-has-control-023] a label that a component renders on a condition is judged only when it is given something', async () => {
	const options = {
		parser: { '.*': '@markuplint/jsx-parser' },
		pretenders: [
			{
				selector: 'Field',
				as: {
					element: 'div',
					contents: [{ element: 'label', optional: true, contents: [{ slot: true as const }] }],
				},
			},
		],
	};
	expect((await mlRuleTest(rule, '<Field />', options)).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<Field>{/* a */}</Field>', options)).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<Field>Name</Field>', options)).violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 1,
			raw: '<Field>',
			message: 'The "label" element should associate with a control',
		},
	]);
});

const langs = {
	jsx: { parser: { '.*': '@markuplint/jsx-parser' }, specs: { '.*': '@markuplint/react-spec' } },
	vue: { parser: { '.*': '@markuplint/vue-parser' }, specs: { '.*': '@markuplint/vue-spec' } },
	svelte: { parser: { '.*': '@markuplint/svelte-parser' }, specs: { '.*': '@markuplint/svelte-spec' } },
	astro: { parser: { '.*': '@markuplint/astro-parser' } },
	erb: { parser: { '.*': '@markuplint/erb-parser' } },
} as const;

test.each([
	['jsx', '<label>{children}</label>'],
	['jsx', '<label>a <Field /></label>'],
	['jsx', '<label><span>{children}</span></label>'],
	['jsx', '<label>{a ? <b>a</b> : c}</label>'],
	['jsx', '<label dangerouslySetInnerHTML={{ __html: a }} />'],
	['vue', '<template><label v-html="a"></label></template>'],
	['vue', '<template><label><slot /></label></template>'],
	['svelte', '<label>{@render a()}</label>'],
	['svelte', '<label>{@html a}</label>'],
	['svelte', '<label>{#if a}{@render b()}{/if}</label>'],
	['astro', '<label set:html={a} />'],
	['erb', '<label><%= a %></label>'],
] as const)(
	'[label-has-control-024] a label that may hold a control that the markup does not tell is not reported (%s: %s)',
	async (lang, code) => {
		expect((await mlRuleTest(rule, code, langs[lang])).violations).toStrictEqual([]);
	},
);

test.each([
	['jsx', '<label>{"a"}</label>', 1],
	['jsx', '<label>{/* a */}</label>', 1],
	['vue', '<template><label>{{ a }}</label></template>', 11],
	['vue', '<template><label v-text="a"></label></template>', 11],
	['svelte', '<label>{a}</label>', 1],
	['svelte', '<label>{#if a}{b}{/if}</label>', 1],
	['astro', '<label set:text={a} />', 1],
	['erb', '<label><%# a %>b</label>', 1],
] as const)(
	'[label-has-control-025] a label that code gives a text alone is reported (%s: %s)',
	async (lang, code, col) => {
		expect((await mlRuleTest(rule, code, langs[lang])).violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col,
				raw: code.match(/<label[^>]*>/)![0],
				message: 'The "label" element should associate with a control',
			},
		]);
	},
);

describe('content that is known in part', () => {
	const lint = async (language: string, code: string) => {
		const specs: Record<string, string> = {
			jsx: 'react-spec',
			vue: 'vue-spec',
			svelte: 'svelte-spec',
			alpine: 'alpine-spec',
		};
		return (
			await mlRuleTest(rule, code, {
				...(language === 'html' ? {} : { parser: { '.*': `@markuplint/${language}-parser` } }),
				...(specs[language] ? { specs: { '.*': `@markuplint/${specs[language]}` } } : {}),
			})
		).violations;
	};

	test.each([
		['astro', '<label><Fragment set:html={b} /></label>'],
		['vue', '<template><label :innerHTML="a"></label></template>'],
		['jsx', '<label children={a} />'],
	])(
		'[label-has-control-026] nothing is reported of what the markup does not tell (%s: %s)',
		async (language, code) => {
			expect(await lint(language, code)).toStrictEqual([]);
		},
	);

	test.each([
		[
			'erb',
			'<label><% x = 1 %>a</label>',
			[
				{
					severity: 'warning',
					line: 1,
					col: 1,
					message: 'The "label" element should associate with a control',
					raw: '<label>',
				},
			],
		],
	])(
		'[label-has-control-027] what the markup tells is reported, whatever is in code beside it (%s: %s)',
		async (language, code, expected) => {
			expect(await lint(language, code)).toStrictEqual(expected);
		},
	);
});

describe('content that code or a slot may render', () => {
	const lint = async (language: string, code: string) => {
		const specs: Record<string, string> = {
			jsx: 'react-spec',
			vue: 'vue-spec',
			svelte: 'svelte-spec',
			alpine: 'alpine-spec',
		};
		return (
			await mlRuleTest(rule, code, {
				...(language === 'html' ? {} : { parser: { '.*': `@markuplint/${language}-parser` } }),
				...(specs[language] ? { specs: { '.*': `@markuplint/${specs[language]}` } } : {}),
			})
		).violations;
	};

	test.each([
		[
			'jsx',
			'<label children={x}>a</label>',
			[
				{
					severity: 'warning',
					line: 1,
					col: 1,
					message: 'The "label" element should associate with a control',
					raw: '<label children={x}>',
				},
			],
		],
	])(
		'[label-has-control-028] what the markup tells is reported, whatever is in code beside it (%s: %s)',
		async (language, code, expected) => {
			expect(await lint(language, code)).toStrictEqual(expected);
		},
	);
});

test.each<[string, string[]]>([
	['<label>{a.map(({ b = <input /> }) => <b>{b}</b>)}</label>', []],
	['<label>{a.map(({ b = <i /> }) => <></>)}</label>', ['<label>']],
	['<label>{(() => { const b = <input />; return b; })()}</label>', []],
])(
	'[label-has-control-029] Astro: an element that another part of the expression renders is none of the element around it: %s',
	async (code, raws) => {
		const { violations } = await mlRuleTest(rule, code, { parser: { '.*': '@markuplint/astro-parser' } });
		expect(violations.map(({ raw }) => raw)).toStrictEqual(raws);
	},
);
