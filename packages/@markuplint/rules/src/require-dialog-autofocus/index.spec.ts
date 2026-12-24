import { mlRuleTest } from 'markuplint';
import { describe, expect, test } from 'vitest';

import rule from './index.js';

describe('Trees', () => {
	test('[require-dialog-autofocus-001] a trigger and a dialog in the same template', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<template><button command="show-modal" commandfor="d">Open</button><dialog id="d"><p>Content</p></dialog></template>',
		);
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 68,
				message:
					'The "dialog" element referenced by a "show-modal" command requires an element with the "autofocus" attribute',
				raw: '<dialog id="d">',
			},
		]);
	});

	test('[require-dialog-autofocus-002] a dialog in another tree is not the target', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<button command="show-modal" commandfor="d">Open</button><template><dialog id="d"><p>Content</p></dialog></template>',
		);
		expect(violations).toStrictEqual([]);
	});

	test('[require-dialog-autofocus-003] an autofocus in the content of a template in the dialog does not count', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<button command="show-modal" commandfor="d">Open</button><dialog id="d"><template><button autofocus>x</button></template></dialog>',
		);
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 58,
				message:
					'The "dialog" element referenced by a "show-modal" command requires an element with the "autofocus" attribute',
				raw: '<dialog id="d">',
			},
		]);
	});
});

describe('Dialogs of one id', () => {
	test('[require-dialog-autofocus-004] a dialog is reported for each tree that has its id', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<button command="show-modal" commandfor="d">O</button><dialog id="d"></dialog><template><button command="show-modal" commandfor="d">O</button><dialog id="d"></dialog></template>',
		);
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 55,
				message:
					'The "dialog" element referenced by a "show-modal" command requires an element with the "autofocus" attribute',
				raw: '<dialog id="d">',
			},
			{
				severity: 'warning',
				line: 1,
				col: 143,
				message:
					'The "dialog" element referenced by a "show-modal" command requires an element with the "autofocus" attribute',
				raw: '<dialog id="d">',
			},
		]);
	});
});

describe('Violations', () => {
	test('[require-dialog-autofocus-005] dialog without autofocus descendant', async () => {
		expect(
			(
				await mlRuleTest(
					rule,
					'<button command="show-modal" commandfor="d">Open</button><dialog id="d"><p>Content</p></dialog>',
				)
			).violations,
		).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 58,
				message:
					'The "dialog" element referenced by a "show-modal" command requires an element with the "autofocus" attribute',
				raw: '<dialog id="d">',
			},
		]);
	});

	test('[require-dialog-autofocus-006] case-insensitive: SHOW-MODAL', async () => {
		expect(
			(
				await mlRuleTest(
					rule,
					'<button command="SHOW-MODAL" commandfor="d">Open</button><dialog id="d"><p>Content</p></dialog>',
				)
			).violations.length,
		).toBe(1);
	});

	test('[require-dialog-autofocus-007] multiple dialogs: one with autofocus, one without', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`
<button command="show-modal" commandfor="d1">Open 1</button>
<button command="show-modal" commandfor="d2">Open 2</button>
<dialog id="d1"><input autofocus /></dialog>
<dialog id="d2"><p>No autofocus</p></dialog>
`,
		);
		expect(violations.length).toBe(1);
		expect(violations[0]?.raw).toBe('<dialog id="d2">');
	});

	test('[require-dialog-autofocus-008] case-insensitive: Show-Modal (mixed case)', async () => {
		expect(
			(
				await mlRuleTest(
					rule,
					'<button command="Show-Modal" commandfor="d">Open</button><dialog id="d"><p>Content</p></dialog>',
				)
			).violations.length,
		).toBe(1);
	});

	test('[require-dialog-autofocus-009] empty dialog without any children', async () => {
		expect(
			(
				await mlRuleTest(
					rule,
					'<button command="show-modal" commandfor="d">Open</button><dialog id="d"></dialog>',
				)
			).violations.length,
		).toBe(1);
	});
});

describe('No violations', () => {
	test('[require-dialog-autofocus-010] dialog descendant has autofocus', async () => {
		expect(
			(
				await mlRuleTest(
					rule,
					'<button command="show-modal" commandfor="d">Open</button><dialog id="d"><input autofocus /></dialog>',
				)
			).violations.length,
		).toBe(0);
	});

	test('[require-dialog-autofocus-011] dialog itself has autofocus', async () => {
		expect(
			(
				await mlRuleTest(
					rule,
					'<button command="show-modal" commandfor="d">Open</button><dialog id="d" autofocus><p>Content</p></dialog>',
				)
			).violations.length,
		).toBe(0);
	});

	test('[require-dialog-autofocus-012] dialog not referenced by show-modal', async () => {
		expect((await mlRuleTest(rule, '<dialog id="d"><p>Content</p></dialog>')).violations.length).toBe(0);
	});

	test('[require-dialog-autofocus-013] command is close (not show-modal)', async () => {
		expect(
			(
				await mlRuleTest(
					rule,
					'<button command="close" commandfor="d">Close</button><dialog id="d"><p>Content</p></dialog>',
				)
			).violations.length,
		).toBe(0);
	});

	test('[require-dialog-autofocus-014] command is toggle-popover (not show-modal)', async () => {
		expect(
			(
				await mlRuleTest(
					rule,
					'<button command="toggle-popover" commandfor="d">Toggle</button><div id="d" popover>Popover</div>',
				)
			).violations.length,
		).toBe(0);
	});

	test('[require-dialog-autofocus-015] commandfor references non-dialog element', async () => {
		expect(
			(
				await mlRuleTest(
					rule,
					'<button command="show-modal" commandfor="d">Open</button><div id="d"><p>Content</p></div>',
				)
			).violations.length,
		).toBe(0);
	});

	test('[require-dialog-autofocus-016] commandfor references non-existent id', async () => {
		expect(
			(
				await mlRuleTest(
					rule,
					'<button command="show-modal" commandfor="missing">Open</button><dialog id="d"><p>Content</p></dialog>',
				)
			).violations.length,
		).toBe(0);
	});

	test('[require-dialog-autofocus-017] deeply nested autofocus descendant', async () => {
		expect(
			(
				await mlRuleTest(
					rule,
					'<button command="show-modal" commandfor="d">Open</button><dialog id="d"><div><div><input autofocus /></div></div></dialog>',
				)
			).violations.length,
		).toBe(0);
	});

	test('[require-dialog-autofocus-018] autofocus with empty string value (boolean attribute)', async () => {
		expect(
			(
				await mlRuleTest(
					rule,
					'<button command="show-modal" commandfor="d">Open</button><dialog id="d"><input autofocus="" /></dialog>',
				)
			).violations.length,
		).toBe(0);
	});

	test('[require-dialog-autofocus-019] autofocus with redundant value', async () => {
		expect(
			(
				await mlRuleTest(
					rule,
					'<button command="show-modal" commandfor="d">Open</button><dialog id="d"><input autofocus="autofocus" /></dialog>',
				)
			).violations.length,
		).toBe(0);
	});

	test('[require-dialog-autofocus-020] duplicate triggers for same dialog report only once', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`
<button command="show-modal" commandfor="d">Open 1</button>
<button command="show-modal" commandfor="d">Open 2</button>
<dialog id="d"><p>Content</p></dialog>
`,
		);
		expect(violations.length).toBe(1);
	});

	test('[require-dialog-autofocus-021] command without commandfor is ignored', async () => {
		expect(
			(await mlRuleTest(rule, '<button command="show-modal">Open</button><dialog id="d"><p>Content</p></dialog>'))
				.violations.length,
		).toBe(0);
	});

	test('[require-dialog-autofocus-022] commandfor without command is ignored', async () => {
		expect(
			(await mlRuleTest(rule, '<button commandfor="d">Open</button><dialog id="d"><p>Content</p></dialog>'))
				.violations.length,
		).toBe(0);
	});
});

test('[require-dialog-autofocus-023] the message is in Japanese with locale ja', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<template><button command="show-modal" commandfor="d">Open</button><dialog id="d"><p>Content</p></dialog></template>',
		undefined,
		false,
		'ja',
	);

	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 68,
			message: '「show-modal」コマンドが参照する「dialog」要素には、「autofocus」属性を持つ要素が必要です',
			raw: '<dialog id="d">',
		},
	]);
});

test('[require-dialog-autofocus-024] a dialog that a component renders may hold an element with autofocus, so it is not reported', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<><button command="show-modal" commandfor="dlg">Open</button><Dlg /></>',
		{
			parser: { '.*': '@markuplint/jsx-parser' },
			pretenders: [
				{
					selector: 'Dlg',
					as: { element: 'div', contents: [{ element: 'dialog', attrs: [{ name: 'id', value: 'dlg' }] }] },
				},
			],
		},
	);
	expect(violations).toStrictEqual([]);
});

test('[require-dialog-autofocus-025] a dialog that is written before the component with the same id is still the target', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<><button command="show-modal" commandfor="dlg">Open</button><dialog id="dlg" /><Dlg /></>',
		{
			parser: { '.*': '@markuplint/jsx-parser' },
			pretenders: [
				{
					selector: 'Dlg',
					as: { element: 'div', contents: [{ element: 'dialog', attrs: [{ name: 'id', value: 'dlg' }] }] },
				},
			],
		},
	);
	expect(violations.map(v => v.raw)).toStrictEqual(['<dialog id="dlg" />']);
});

test('[require-dialog-autofocus-026] an autofocus that is known only when it is rendered may be there', async () => {
	const jsx = { parser: { '.*': '@markuplint/jsx-parser' } };
	const trigger = '<button command="show-modal" commandfor="d">Open</button>';
	expect(
		(await mlRuleTest(rule, `<>${trigger}<dialog id="d"><input {...props} /></dialog></>`, jsx)).violations,
	).toStrictEqual([]);
	expect((await mlRuleTest(rule, `<>${trigger}<dialog id="d"><input /></dialog></>`, jsx)).violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 60,
			message:
				'The "dialog" element referenced by a "show-modal" command requires an element with the "autofocus" attribute',
			raw: '<dialog id="d">',
		},
	]);
});

test('[require-dialog-autofocus-027] command and commandfor props that a component whose `as` attribute names the trigger may take for itself are not judged', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<><B as="button" command="show-modal" commandFor="d" /><dialog id="d"><p>a</p></dialog></>',
		{ parser: { '.*': '@markuplint/jsx-parser' } },
	);
	expect(violations).toStrictEqual([]);
});

test('[require-dialog-autofocus-028] command and commandfor that a spread after them may override are not judged', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<><button command="show-modal" commandFor="d" {...props} /><dialog id="d"><p>a</p></dialog></>',
		{ parser: { '.*': '@markuplint/jsx-parser' } },
	);
	expect(violations).toStrictEqual([]);
});

test('[require-dialog-autofocus-029] an autofocus attribute that a spread may set is not read as absent', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<><button command="show-modal" commandFor="d" /><dialog {...props} id="d"><p>a</p></dialog></>',
		{ parser: { '.*': '@markuplint/jsx-parser' } },
	);
	expect(violations).toStrictEqual([]);
});

test('[require-dialog-autofocus-030] an autofocus attribute that a component whose `as` attribute names the dialog may set is not read as absent', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<><button command="show-modal" commandFor="d" /><D as="dialog" id="d"><p>a</p></D></>',
		{ parser: { '.*': '@markuplint/jsx-parser' } },
	);
	expect(violations).toStrictEqual([]);
});

test.each([
	[
		'<button command="show-modal" commandfor="a">a</button><dialog id="a" class="x"></dialog><button command="show-modal" commandfor="b">b</button><dialog id="b"></dialog>',
		{ rule: true, nodeRule: [{ selector: '.x', rule: false }] },
		[
			{
				severity: 'warning',
				message:
					'The "dialog" element referenced by a "show-modal" command requires an element with the "autofocus" attribute',
				line: 1,
				col: 143,
				raw: '<dialog id="b">',
			},
		],
	],
	[
		'<button command="show-modal" commandfor="a" class="x">a</button><dialog id="a"></dialog>',
		{ rule: true, nodeRule: [{ selector: '.x', rule: false }] },
		[],
	],
	[
		'<button command="show-modal" commandfor="a" class="x">a</button><button command="show-modal" commandfor="a">b</button><dialog id="a"></dialog>',
		{ rule: true, nodeRule: [{ selector: '.x', rule: false }] },
		[
			{
				severity: 'warning',
				message:
					'The "dialog" element referenced by a "show-modal" command requires an element with the "autofocus" attribute',
				line: 1,
				col: 119,
				raw: '<dialog id="a">',
			},
		],
	],
	[
		'<button command="show-modal" commandfor="a">a</button><dialog id="a"></dialog>',
		{ rule: false, nodeRule: [{ selector: 'button', rule: { severity: 'error' as const } }] },
		[
			{
				severity: 'error',
				message:
					'The "dialog" element referenced by a "show-modal" command requires an element with the "autofocus" attribute',
				line: 1,
				col: 55,
				raw: '<dialog id="a">',
			},
		],
	],
])(
	'[require-dialog-autofocus-031] nodeRules turn the rule off for the dialog or the button: %s %j',
	async (code, config, expected) => {
		const { violations } = await mlRuleTest(rule, code, config);
		expect(violations).toStrictEqual(expected);
	},
);

describe('a component in the dialog, or one that renders it', () => {
	const options = {
		parser: { '.*': '@markuplint/jsx-parser' },
		pretenders: [
			{
				selector: 'Search',
				as: { element: 'div', contents: [{ element: 'input', attrs: [{ name: 'autofocus' }] }] },
			},
			{ selector: 'Any', as: { element: 'div', contents: [{ dynamic: true as const }] } },
			{ selector: 'Text', as: { element: 'p', contents: [{ text: 'a' }] } },
			{
				selector: 'SearchDialog',
				as: {
					element: 'dialog',
					inheritAttrs: true,
					contents: [{ element: 'input', attrs: [{ name: 'autofocus' }] }, { slot: true as const }],
				},
			},
			{
				selector: 'TextDialog',
				as: {
					element: 'dialog',
					inheritAttrs: true,
					contents: [{ element: 'p', contents: [{ text: 'a' }] }, { slot: true as const }],
				},
			},
		],
	};
	const trigger = '<button command="show-modal" commandfor="d">Open</button>';

	test.each([
		'<dialog id="d"><Search /></dialog>',
		'<dialog id="d"><Any /></dialog>',
		'<SearchDialog id="d" />',
		'<TextDialog id="d"><input autofocus /></TextDialog>',
	])('[require-dialog-autofocus-032] has or may have the element with autofocus (%s)', async source => {
		const { violations } = await mlRuleTest(rule, `<>${trigger}${source}</>`, options);
		expect(violations).toStrictEqual([]);
	});

	test.each([
		'<dialog id="d"><Text /></dialog>',
		'<TextDialog id="d" />',
		'<TextDialog id="d"><input /></TextDialog>',
	])('[require-dialog-autofocus-033] is known to have none (%s)', async source => {
		const { violations } = await mlRuleTest(rule, `<>${trigger}${source}</>`, options);
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 60,
				message:
					'The "dialog" element referenced by a "show-modal" command requires an element with the "autofocus" attribute',
				raw: source.slice(0, source.indexOf('>') + 1),
			},
		]);
	});

	test.each([
		'<dialog id="d">{children}</dialog>',
		'<dialog id="d"><p>{children}</p></dialog>',
		'<dialog id="d">{items.map(item => render(item))}</dialog>',
		'<dialog id="d"><Unknown /></dialog>',
		'<dialog id="d"><p><Unknown /></p></dialog>',
		'<PanelDialog id="d" />',
	])('[require-dialog-autofocus-034] what it holds is not told (%s)', async source => {
		const { violations } = await mlRuleTest(rule, `<>${trigger}${source}</>`, {
			...options,
			pretenders: [
				{
					selector: 'PanelDialog',
					as: { element: 'dialog', inheritAttrs: true, contents: [{ element: 'div' }] },
				},
			],
		});
		expect(violations).toStrictEqual([]);
	});

	test.each([
		'<dialog id="d">{/* comment */}</dialog>',
		'<dialog id="d">{\'text\'}</dialog>',
		'<dialog id="d">{ok && <p>a</p>}</dialog>',
		'<dialog id="d">{items.map(item => <p>a</p>)}</dialog>',
	])('[require-dialog-autofocus-035] what the code gives is known to have none (%s)', async source => {
		const { violations } = await mlRuleTest(rule, `<>${trigger}${source}</>`, options);
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 60,
				message:
					'The "dialog" element referenced by a "show-modal" command requires an element with the "autofocus" attribute',
				raw: '<dialog id="d">',
			},
		]);
	});
});
