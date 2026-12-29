import { mlRuleTest } from 'markuplint';
import { describe, test, expect } from 'vitest';

import rule from './index.js';

test('[no-duplicate-visible-main-001] single main', async () => {
	const { violations } = await mlRuleTest(rule, '<body><main>content</main></body>');
	expect(violations).toStrictEqual([]);
});

test('[no-duplicate-visible-main-002] main with hidden main', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<body><main>content</main><main hidden>hidden content</main></body>',
	);
	expect(violations).toStrictEqual([]);
});

test('[no-duplicate-visible-main-003] no main', async () => {
	const { violations } = await mlRuleTest(rule, '<body><div>content</div></body>');
	expect(violations).toStrictEqual([]);
});

test('[no-duplicate-visible-main-004] two visible mains', async () => {
	const { violations } = await mlRuleTest(rule, '<body><main>first</main><main>second</main></body>');
	expect(violations).toStrictEqual([
		expect.objectContaining({
			severity: 'error',
			raw: '<main>',
			message: 'There must not be more than one visible "main" element in a document',
		}),
	]);
});

test('[no-duplicate-visible-main-005] three mains one hidden', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<body><main>first</main><main hidden>hidden</main><main>third</main></body>',
	);
	expect(violations).toStrictEqual([
		expect.objectContaining({
			severity: 'error',
			raw: '<main>',
			col: 51,
			message: 'There must not be more than one visible "main" element in a document',
		}),
	]);
});

test('[no-duplicate-visible-main-006] the message is in Japanese with locale ja', async () => {
	const { violations } = await mlRuleTest(rule, '<main></main><main></main>', undefined, false, 'ja');

	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 14,
			message: '文書内に表示される「main」要素は1つまでであるべきです',
			raw: '<main>',
		},
	]);
});

test.each(['<><main /><A as="main" /></>', '<><A as="main" /><main /></>'])(
	'[no-duplicate-visible-main-007] a main that a component whose `as` attribute names the element stands for is not read as having no hidden attribute (%s)',
	async source => {
		const { violations } = await mlRuleTest(rule, source, { parser: { '.*': '@markuplint/jsx-parser' } });
		expect(violations).toStrictEqual([]);
	},
);

test.each(['<><main /><main {...p} /></>', '<><main {...p} /><main /></>'])(
	'[no-duplicate-visible-main-008] a main whose hidden attribute a spread may set is not read as having none (%s)',
	async source => {
		const { violations } = await mlRuleTest(rule, source, { parser: { '.*': '@markuplint/jsx-parser' } });
		expect(violations).toStrictEqual([]);
	},
);

test.each([
	['{#if a}<main></main>{:else}<main></main>{/if}', []],
	[
		'{#if a}<main></main>{/if}<main></main>',
		[
			{
				severity: 'error',
				message: 'There must not be more than one visible "main" element in a document',
				line: 1,
				col: 26,
				raw: '<main>',
			},
		],
	],
])(
	'[no-duplicate-visible-main-009] elements of different branches are not rendered together: %s',
	async (code, expected) => {
		const { violations } = await mlRuleTest(rule, code, {
			rule: true,
			parser: { '.*': '@markuplint/svelte-parser' },
		});
		expect(violations).toStrictEqual(expected);
	},
);

test.each([
	[
		'<main></main><main class="x"></main>',
		{ rule: false, nodeRule: [{ selector: '.x', rule: true }] },
		[
			{
				severity: 'error',
				message: 'There must not be more than one visible "main" element in a document',
				line: 1,
				col: 14,
				raw: '<main class="x">',
			},
		],
	],
	['<main class="x"></main><main></main>', { rule: false, nodeRule: [{ selector: '.x', rule: true }] }, []],
	['<main class="y"></main><main class="x"></main>', { rule: true, nodeRule: [{ selector: '.y', rule: false }] }, []],
])(
	'[no-duplicate-visible-main-010] nodeRules turn the rule on for the second one, or off for the first one: %s %j',
	async (code, config, expected) => {
		const { violations } = await mlRuleTest(rule, code, config);
		expect(violations).toStrictEqual(expected);
	},
);

test.each([
	['<% if (a) { %><main>b</main><% } else { %><main>c</main><% } %>', []],
	['<% if (a) { %><main class="b"><% } else { %><main><% } %>c</main>', []],
	['<% if (a) { %><main>b</main><% } %><main>c</main>', [36]],
])('[no-duplicate-visible-main-011] the branches of a template language: %s', async (code, cols) => {
	const { violations } = await mlRuleTest(rule, code, { parser: { '.*': '@markuplint/ejs-parser' } });
	expect(violations).toStrictEqual(
		cols.map(col => ({
			severity: 'error',
			message: 'There must not be more than one visible "main" element in a document',
			line: 1,
			col,
			raw: '<main>',
		})),
	);
});

describe('a main that a component renders by itself', () => {
	const options = {
		parser: { '.*': '@markuplint/jsx-parser' },
		pretenders: [
			{
				selector: 'Layout',
				as: { element: 'div', contents: [{ element: 'main', contents: [{ slot: true as const }] }] },
			},
			{ selector: 'Panes', as: { element: 'div', contents: [{ element: 'main' }, { element: 'main' }] } },
			{
				selector: 'Hidden',
				as: { element: 'div', contents: [{ element: 'main', attrs: [{ name: 'hidden' }] }] },
			},
			{
				selector: 'Toggled',
				as: {
					element: 'div',
					contents: [{ element: 'main', attrs: [{ name: 'hidden', value: { dynamic: true as const } }] }],
				},
			},
		],
	};

	test.each([
		['<Layout><main>b</main></Layout>', { col: 9, raw: '<main>' }],
		['<><Layout /><main>b</main></>', { col: 13, raw: '<main>' }],
		['<><main>b</main><Layout /></>', { col: 17, raw: '<Layout />' }],
		['<><Layout /><Layout /></>', { col: 13, raw: '<Layout />' }],
	])('[no-duplicate-visible-main-012] is counted, and reported on the component (%s)', async (source, expected) => {
		const { violations } = await mlRuleTest(rule, source, options);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				message: 'There must not be more than one visible "main" element in a document',
				...expected,
			},
		]);
	});

	test.each(['<Panes />', '<><Hidden /><main>b</main></>', '<><Toggled /><main>b</main></>'])(
		'[no-duplicate-visible-main-013] is not counted with one of the same component, nor when it is or may be hidden (%s)',
		async source => {
			const { violations } = await mlRuleTest(rule, source, options);
			expect(violations).toStrictEqual([]);
		},
	);

	test('[no-duplicate-visible-main-014] is not counted when the rule is disabled for the component', async () => {
		const { violations } = await mlRuleTest(rule, '<><main>b</main><Layout /></>', {
			...options,
			nodeRule: [{ selector: 'Layout', rule: false }],
		});
		expect(violations).toStrictEqual([]);
	});
});

test('[no-duplicate-visible-main-015] the mains of two branches are never in one document', async () => {
	const svelte = { parser: { '.*': '@markuplint/svelte-parser' } };
	expect(
		(await mlRuleTest(rule, '{#if a}<main>a</main>{:else}<main>b</main>{/if}', svelte)).violations,
	).toStrictEqual([]);
	expect((await mlRuleTest(rule, '{#if a}<main>a</main>{/if}<main>b</main>', svelte)).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 27,
			message: 'There must not be more than one visible "main" element in a document',
			raw: '<main>',
		},
	]);
});

test('[no-duplicate-visible-main-016] the content of a template is not in the document', async () => {
	expect((await mlRuleTest(rule, '<main></main><template><main></main></template>')).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<template><main></main><main></main></template>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 24,
			message: 'There must not be more than one visible "main" element in a document',
			raw: '<main>',
		},
	]);
});

describe('two of which the markup does not tell whether a render has both', () => {
	const jsx = { parser: { '.*': '@markuplint/jsx-parser' } };

	test.each([
		'const A = () => <main>a</main>; const B = () => <main>b</main>;',
		'const A = () => { if (a) { return <main>a</main>; } return <main>b</main>; };',
		'const A = () => a ? <main>a</main> : <main>b</main>;',
		'<X icon={<main>a</main>}><main>b</main></X>',
	])('[no-duplicate-visible-main-017] are not counted together (%s)', async code => {
		expect((await mlRuleTest(rule, code, jsx)).violations).toStrictEqual([]);
	});

	test('[no-duplicate-visible-main-018] two of one component of the file are', async () => {
		const code = 'const A = () => <main>a</main>; const B = () => <><main>b</main><main>c</main></>;';
		expect((await mlRuleTest(rule, code, jsx)).violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 65,
				message: 'There must not be more than one visible "main" element in a document',
				raw: '<main>',
			},
		]);
	});
});

describe('a `main` that a component renders on a condition', () => {
	const slot = { slot: true as const };
	const main = { element: 'main', optional: true, contents: [slot] };
	const options = {
		parser: { '.*': '@markuplint/jsx-parser' },
		pretenders: [
			{ selector: 'Page', as: { element: 'div', contents: [main, slot] } },
			{ selector: 'OldPage', as: { element: 'div', slots: [{ element: 'div' }, { element: 'main' }] } },
			{ selector: 'Panel', as: { element: 'div', contents: [main] } },
			{
				selector: 'Box',
				as: { element: 'div', contents: [{ element: 'section', optional: true, contents: [slot] }] },
			},
		],
	};
	const duplicated = (col: number) => ({
		severity: 'error',
		line: 1,
		col,
		message: 'There must not be more than one visible "main" element in a document',
		raw: '<main>',
	});

	test.each([
		'<Page noMain><main>a</main></Page>',
		'<OldPage noMain><main>a</main></OldPage>',
		'<><Page noMain>a</Page><main>b</main></>',
		'<><main>a</main><Page noMain>b</Page></>',
		'<><Page>a</Page><Page noMain>b</Page></>',
		'<><Panel /><main>a</main></>',
	])('[no-duplicate-visible-main-019] is not counted, as the usage may not have it (%s)', async code => {
		expect((await mlRuleTest(rule, code, options)).violations).toStrictEqual([]);
	});

	test('[no-duplicate-visible-main-020] is counted with what is given to the component when it is rendered in it, and nowhere else', async () => {
		const { violations } = await mlRuleTest(rule, '<Panel><main>a</main></Panel>', options);
		expect(violations).toStrictEqual([duplicated(8)]);
	});

	test('[no-duplicate-visible-main-021] what is given to a component is counted, in an element that it renders on a condition too', async () => {
		const { violations } = await mlRuleTest(rule, '<><Box><main>a</main></Box><main>b</main></>', options);
		expect(violations).toStrictEqual([duplicated(28)]);
	});
});

test.each([
	['jsx', '<div>{a ? [b ? <main>c</main> : <main>d</main>] : <p>e</p>}</div>'],
	['jsx', '<div>{[[b ? <main>c</main> : <main>d</main>], <p key="e">e</p>]}</div>'],
	['astro', '<div>{a ? [b ? <main>c</main> : <main>d</main>] : <p>e</p>}</div>'],
])(
	'[no-duplicate-visible-main-022] the branches of a condition in an array are not rendered together (%s: %s)',
	async (language, code) => {
		const { violations } = await mlRuleTest(rule, code, { parser: { '.*': `@markuplint/${language}-parser` } });
		expect(violations).toStrictEqual([]);
	},
);

test('[no-duplicate-visible-main-023] a main that a callback of `map` returns is one of the page', async () => {
	const parser = { '.*': '@markuplint/jsx-parser' };
	const { violations } = await mlRuleTest(rule, '<><main>a</main>{b.map(c => { return <main>{c}</main>; })}</>', {
		parser,
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 38,
			message: 'There must not be more than one visible "main" element in a document',
			raw: '<main>',
		},
	]);
});

test.each([
	['<template x-ref="t"><main>a</main></template><main>b</main>', []],
	['<template x-if="t"><main>a</main></template><main>b</main>', [45]],
])(
	'[no-duplicate-visible-main-024] the main in a template is counted only if a directive renders the content: %s',
	async (code, columns) => {
		const { violations } = await mlRuleTest(rule, code, {
			parser: { '.*': '@markuplint/alpine-parser' },
			specs: { '.*': '@markuplint/alpine-spec' },
		});
		expect(violations.map(({ col }) => col)).toStrictEqual(columns);
	},
);

test.each<[string, number[]]>([
	['<main>a</main><template x-teleport="body"><main>b</main></template>', [43]],
	['<main>a</main><template x-teleport.append="body"><main>b</main></template>', [50]],
])('[no-duplicate-visible-main-025] the main in what `x-teleport` renders is counted: %s', async (code, columns) => {
	const { violations } = await mlRuleTest(rule, code, {
		parser: { '.*': '@markuplint/alpine-parser' },
		specs: { '.*': '@markuplint/alpine-spec' },
	});
	expect(violations.map(({ col }) => col)).toStrictEqual(columns);
});

test.each<[string, number[]]>([
	['const f = () => { const a = <main>b</main>; return <><main>a</main>{a}</>; };', [29]],
	['const f = () => { const a = <main>b</main>; return <>{a}<main>a</main></>; };', [57]],
	['const f = b => { const a = b ? <main>b</main> : <main>c</main>; return <div>{a}</div>; };', []],
])('[no-duplicate-visible-main-026] JSX: the main that a variable gives is counted: %s', async (code, columns) => {
	const { violations } = await mlRuleTest(rule, code, { parser: { '.*': '@markuplint/jsx-parser' } });
	expect(violations.map(({ col }) => col)).toStrictEqual(columns);
});
