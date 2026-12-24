import type { Pretender, PretenderContent } from '@markuplint/ml-config';

import { mlRuleTest } from 'markuplint';
import { describe, expect, test } from 'vitest';

import rule from './index.js';

test('[require-datetime-001] Valid', async () => {
	expect((await mlRuleTest(rule, '<time>2000-01-01</time>')).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<time datetime="2000-01-01">2000/01/01</time>')).violations).toStrictEqual([]);
});

test('[require-datetime-002] Mutable', async () => {
	expect(
		(
			await mlRuleTest(rule, '<time>{foo}</time>', {
				parser: {
					'.*': '@markuplint/jsx-parser',
				},
			})
		).violations,
	).toStrictEqual([]);
});

test('[require-datetime-003] a time in the content of a template is checked', async () => {
	expect((await mlRuleTest(rule, '<template><time>Content</time></template>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 11,
			raw: '<time>',
			message: 'Need the "datetime" attribute',
		},
	]);
});

test('[require-datetime-004] Need', async () => {
	expect((await mlRuleTest(rule, '<time>Content</time>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			raw: '<time>',
			message: 'Need the "datetime" attribute',
		},
	]);
});

test('[require-datetime-005] Candidates', async () => {
	expect((await mlRuleTest(rule, '<time>2000/01/01</time>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			raw: '<time>',
			message: 'Need datetime="2000-01-01"',
		},
	]);

	expect((await mlRuleTest(rule, '<time>令和5年1月3日</time>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			raw: '<time>',
			message: 'Need datetime="2023-01-03"',
		},
	]);
});

test('[require-datetime-006] The `as` attribute', async () => {
	expect((await mlRuleTest(rule, '<x-time as="time">2000/01/01</x-time>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			raw: '<x-time as="time">',
			message: 'Need datetime="2000-01-01"',
		},
	]);

	expect((await mlRuleTest(rule, '<x-time as="time">令和5年1月3日</x-time>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			raw: '<x-time as="time">',
			message: 'Need datetime="2023-01-03"',
		},
	]);
});

/**
 * A component that no pretender resolved renders something that is not known: it may render
 * the text that is a valid date and time.
 */
describe('A component that no pretender resolved', () => {
	const jsx = {
		parser: {
			'.*': '@markuplint/jsx-parser',
		},
	};

	test('[require-datetime-007] the component in time may render the date and time', async () => {
		expect((await mlRuleTest(rule, '<time><FormattedDate /></time>', jsx)).violations).toStrictEqual([]);
	});

	test('[require-datetime-008] a component in a descendant of time may render the date and time', async () => {
		expect((await mlRuleTest(rule, '<time><b><FormattedDate /></b></time>', jsx)).violations).toStrictEqual([]);
	});

	test('[require-datetime-009] a component that a pretender resolved is the element that it renders', async () => {
		const { violations } = await mlRuleTest(rule, '<time><FormattedDate /></time>', {
			...jsx,
			pretenders: [{ selector: 'FormattedDate', as: 'span' }],
		});
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 1,
				raw: '<time>',
				message: 'Need the "datetime" attribute',
			},
		]);
	});

	test('[require-datetime-010] text beside a component may be completed by it', async () => {
		expect((await mlRuleTest(rule, '<time>2026<FormattedDate /></time>', jsx)).violations).toStrictEqual([]);
	});

	test('[require-datetime-011] a component inside an element that a pretender resolved is not known either', async () => {
		const { violations } = await mlRuleTest(rule, '<time><span><FormattedDate /></span></time>', {
			...jsx,
			pretenders: [{ selector: 'span', as: 'span' }],
		});
		expect(violations).toStrictEqual([]);
	});
});

describe('an expression, a component or a loop block that may render the date and time', () => {
	const svelte = { parser: { '.*': '@markuplint/svelte-parser' } };

	test('[require-datetime-012] an expression in a branch of a conditional block may render the date and time', async () => {
		expect((await mlRuleTest(rule, '<time>{#if a}{date}{/if}</time>', svelte)).violations).toStrictEqual([]);
	});

	test('[require-datetime-013] a component in a branch of a conditional block may render the date and time', async () => {
		expect((await mlRuleTest(rule, '<time>{#if a}<FormattedDate />{/if}</time>', svelte)).violations).toStrictEqual(
			[],
		);
	});

	test('[require-datetime-014] an expression in a loop block may render the date and time', async () => {
		expect((await mlRuleTest(rule, '<time>{#each xs as x}{x}{/each}</time>', svelte)).violations).toStrictEqual([]);
	});
});

test('[require-datetime-015] the content is read with its character references decoded', async () => {
	expect((await mlRuleTest(rule, '<time>2024&#x2D;01&#x2D;01</time>')).violations).toStrictEqual([]);
});

const needsDatetime = (raw: string, message = 'Need the "datetime" attribute') => [
	{ severity: 'error', line: 1, col: 1, message, raw },
];

test.each([
	['jsx', '<time>{"a"}</time>'],
	['erb', '<time>a<%# b %></time>'],
])('[require-datetime-031] code whose text is known is read (%s: %s)', async (language, code) => {
	const parser = { '.*': `@markuplint/${language}-parser` };
	expect((await mlRuleTest(rule, code, { parser })).violations).toStrictEqual(needsDatetime('<time>'));
});

test.each([
	['jsx', '<time>{"2024-01-01"}</time>'],
	['jsx', '<time>a{b}</time>'],
	['jsx', '<time>{a ? "a" : "b"}</time>'],
	['erb', '<time><%= b %></time>'],
	['svelte', '<time>{#if a}2024-01-01{:else}b{/if}</time>'],
	['svelte', '<time>{#each as as a}b{/each}</time>'],
	['svelte', '<time>{@html a}</time>'],
	['vue', '<template><time><slot></slot></time></template>'],
])(
	'[require-datetime-032] a text that the markup does not tell may be the date and time (%s: %s)',
	async (language, code) => {
		const parser = { '.*': `@markuplint/${language}-parser` };
		expect((await mlRuleTest(rule, code, { parser })).violations).toStrictEqual([]);
	},
);

test('[require-datetime-033] the text that a component renders by itself, and what is given to it', async () => {
	const time = (contents: readonly PretenderContent[]) => ({ element: 'time', contents });
	const violations = async (
		code: string,
		as: Exclude<Pretender['as'], string>,
		nodeRule?: { readonly selector: string; readonly rule: boolean }[],
	) =>
		(
			await mlRuleTest(rule, code, {
				parser: { '.*': '@markuplint/jsx-parser' },
				pretenders: [{ selector: 'Time', as }],
				nodeRule,
			})
		).violations;
	const date = { element: 'span', contents: [{ text: '2024-01-01' }] };
	expect(await violations('<Time />', time([date]))).toStrictEqual([]);
	expect(await violations('<Time />', time([{ dynamic: true }]))).toStrictEqual([]);
	expect(await violations('<Time />', time([{ text: 'a' }]))).toStrictEqual(needsDatetime('<Time />'));
	expect(await violations('<Time />', time([{ text: 'a' }]), [{ selector: 'Time', rule: false }])).toStrictEqual([]);
	expect(await violations('<Time>2024-01-01</Time>', time([{ slot: true }, { text: ' ago' }]))).toStrictEqual(
		needsDatetime('<Time>', 'Need datetime="2024-01-01"'),
	);
	const wrapped = { element: 'div', contents: [time([{ slot: true }])] };
	expect(await violations('<Time>2024-01-01</Time>', wrapped)).toStrictEqual([]);
	expect(await violations('<Time>a</Time>', wrapped)).toStrictEqual(needsDatetime('<Time>'));
});
