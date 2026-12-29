import { mlRuleTest } from 'markuplint';
import { describe, test, expect } from 'vitest';

import rule from './index.js';

test('[no-duplicate-autofocus-001] single autofocus', async () => {
	const { violations } = await mlRuleTest(rule, '<div><input autofocus><input></div>');
	expect(violations).toStrictEqual([]);
});

test('[no-duplicate-autofocus-002] no autofocus', async () => {
	const { violations } = await mlRuleTest(rule, '<div><input><input></div>');
	expect(violations).toStrictEqual([]);
});

test('[no-duplicate-autofocus-003] two autofocus', async () => {
	const { violations } = await mlRuleTest(rule, '<div><input autofocus><input autofocus></div>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			raw: '<input autofocus>',
			line: 1,
			col: 23,
			message: 'The "autofocus" attribute must be unique in the document',
		},
	]);
});

test('[no-duplicate-autofocus-004] three autofocus', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<div><input autofocus><button autofocus>x</button><textarea autofocus></textarea></div>',
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			raw: '<button autofocus>',
			line: 1,
			col: 23,
			message: 'The "autofocus" attribute must be unique in the document',
		},
		{
			severity: 'error',
			raw: '<textarea autofocus>',
			line: 1,
			col: 51,
			message: 'The "autofocus" attribute must be unique in the document',
		},
	]);
});

test('[no-duplicate-autofocus-005] each dialog has its own autofocus scoping root', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<dialog><input autofocus></dialog><dialog><button autofocus>x</button></dialog>',
	);
	expect(violations).toStrictEqual([]);
});

test('[no-duplicate-autofocus-006] each popover has its own autofocus scoping root', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<div popover><input autofocus></div><div popover><button autofocus>x</button></div>',
	);
	expect(violations).toStrictEqual([]);
});

test('[no-duplicate-autofocus-007] a dialog-scoped autofocus does not conflict with a document-level autofocus', async () => {
	const { violations } = await mlRuleTest(rule, '<input autofocus><dialog><button autofocus>x</button></dialog>');
	expect(violations).toStrictEqual([]);
});

test('[no-duplicate-autofocus-008] two autofocus elements sharing the same dialog scoping root', async () => {
	const { violations } = await mlRuleTest(rule, '<dialog><input autofocus><button autofocus>x</button></dialog>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			raw: '<button autofocus>',
			line: 1,
			col: 26,
			message: 'The "autofocus" attribute must be unique in the document',
		},
	]);
});

test('[no-duplicate-autofocus-009] a dialog with autofocus and an inner autofocus target share the dialog as their scoping root', async () => {
	const { violations } = await mlRuleTest(rule, '<dialog autofocus><input autofocus></dialog>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			raw: '<input autofocus>',
			line: 1,
			col: 19,
			message: 'The "autofocus" attribute must be unique in the document',
		},
	]);
});

test('[no-duplicate-autofocus-010] the message is in Japanese with locale ja', async () => {
	const { violations } = await mlRuleTest(rule, '<input autofocus><input autofocus>', undefined, false, 'ja');

	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 18,
			message: '「autofocus」属性は文書内で一意であるべきです',
			raw: '<input autofocus>',
		},
	]);
});

test.each(['<><input autoFocus /><A as="input" autoFocus /></>', '<><A as="input" autoFocus /><input autoFocus /></>'])(
	'[no-duplicate-autofocus-011] an autofocus that a component whose `as` attribute names the element may take for itself is not judged (%s)',
	async source => {
		const { violations } = await mlRuleTest(rule, source, { parser: { '.*': '@markuplint/jsx-parser' } });
		expect(violations).toStrictEqual([]);
	},
);

test.each(['<><input autoFocus /><input autoFocus {...p} /></>', '<><input autoFocus {...p} /><input autoFocus /></>'])(
	'[no-duplicate-autofocus-012] an autofocus that a spread after it may override is not judged (%s)',
	async source => {
		const { violations } = await mlRuleTest(rule, source, { parser: { '.*': '@markuplint/jsx-parser' } });
		expect(violations).toStrictEqual([]);
	},
);

test('[no-duplicate-autofocus-013] an ancestor whose popover attribute a spread may set is not read as having none', async () => {
	const { violations } = await mlRuleTest(rule, '<><input autoFocus /><div {...p}><input autoFocus /></div></>', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([]);
});

test('[no-duplicate-autofocus-014] an ancestor that a component whose `as` attribute names the element stands for is not read as having no popover attribute', async () => {
	const { violations } = await mlRuleTest(rule, '<><input autoFocus /><A as="div"><input autoFocus /></A></>', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([]);
});

test.each([
	['{#if a}<input autofocus>{:else}<input autofocus>{/if}', []],
	[
		'{#if a}<input autofocus>{/if}<input autofocus>',
		[
			{
				severity: 'error',
				message: 'The "autofocus" attribute must be unique in the document',
				line: 1,
				col: 30,
				raw: '<input autofocus>',
			},
		],
	],
])(
	'[no-duplicate-autofocus-015] elements of different branches are not rendered together: %s',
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
		'<input autofocus><input autofocus class="x">',
		{ rule: false, nodeRule: [{ selector: '.x', rule: true }] },
		[
			{
				severity: 'error',
				message: 'The "autofocus" attribute must be unique in the document',
				line: 1,
				col: 18,
				raw: '<input autofocus class="x">',
			},
		],
	],
	['<input autofocus class="x"><input autofocus>', { rule: false, nodeRule: [{ selector: '.x', rule: true }] }, []],
	[
		'<input autofocus class="y"><input autofocus class="x">',
		{ rule: true, nodeRule: [{ selector: '.y', rule: false }] },
		[],
	],
])(
	'[no-duplicate-autofocus-016] nodeRules turn the rule on for the second one, or off for the first one: %s %j',
	async (code, config, expected) => {
		const { violations } = await mlRuleTest(rule, code, config);
		expect(violations).toStrictEqual(expected);
	},
);

describe('Elements that are rendered', () => {
	const jsx = { parser: { '.*': '@markuplint/jsx-parser' } };
	const message = 'The "autofocus" attribute must be unique in the document';
	const input = { element: 'input', attrs: [{ name: 'autofocus' }] };

	test.each([
		['svelte', '{#if a}<input autofocus>{:else}<button autofocus>b</button>{/if}'],
		['vue', '<template><p><input v-if="a" autofocus><button v-else autofocus>b</button></p></template>'],
		['jsx', '<p>{a ? <input autoFocus /> : <button autoFocus>b</button>}</p>'],
		['jsx', 'const A = () => <input autoFocus />; const B = () => <button autoFocus>b</button>;'],
	])(
		'[no-duplicate-autofocus-017] two of which a render may have only one do not conflict (%s: %s)',
		async (language, code) => {
			const { violations } = await mlRuleTest(rule, code, { parser: { '.*': `@markuplint/${language}-parser` } });
			expect(violations).toStrictEqual([]);
		},
	);

	test('[no-duplicate-autofocus-018] one that a component renders by itself is reported on the component', async () => {
		const pretenders = [{ selector: 'Field', as: { element: 'div', contents: [input] } }];
		const { violations } = await mlRuleTest(rule, '<><input autoFocus /><Field /></>', { ...jsx, pretenders });
		expect(violations).toStrictEqual([{ severity: 'error', line: 1, col: 22, message, raw: '<Field />' }]);
	});

	test('[no-duplicate-autofocus-019] two that one component renders are judged in its file', async () => {
		const pretenders = [{ selector: 'Fields', as: { element: 'div', contents: [input, input] } }];
		const { violations } = await mlRuleTest(rule, '<Fields />', { ...jsx, pretenders });
		expect(violations).toStrictEqual([]);
	});

	test('[no-duplicate-autofocus-020] a dialog that a component renders by itself is a scoping root', async () => {
		const pretenders = [
			{ selector: 'Dialog', as: { element: 'div', contents: [{ element: 'dialog', contents: [input] }] } },
		];
		const { violations } = await mlRuleTest(rule, '<><input autoFocus /><Dialog /></>', { ...jsx, pretenders });
		expect(violations).toStrictEqual([]);
	});
});

test('[no-duplicate-autofocus-021] what is rendered in another place may be in a dialog there', async () => {
	const lint = (code: string) =>
		mlRuleTest(rule, code, {
			parser: { '.*': '@markuplint/alpine-parser' },
			specs: { '.*': '@markuplint/alpine-spec' },
		});
	const code = '<input autofocus><template x-teleport="#a"><button autofocus>b</button></template>';
	expect((await lint(code)).violations).toStrictEqual([]);
	const inDialog =
		'<template x-teleport="#a"><dialog><input autofocus><button autofocus>b</button></dialog></template>';
	expect((await lint(inDialog)).violations).toHaveLength(1);
});
