import { mlRuleTest } from 'markuplint';
import { test, expect } from 'vitest';

import rule from './index.js';

test('[tab-requires-tabpanel-001] active tab with aria-controls pointing to a tabpanel', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<div role="tablist"><button role="tab" aria-selected="true" aria-controls="panel">Tab</button></div><div id="panel" role="tabpanel">Content</div>',
	);
	expect(violations).toStrictEqual([]);
});

test('[tab-requires-tabpanel-002] active tab referenced by a tabpanel via aria-labelledby', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<div role="tablist"><button id="tab1" role="tab" aria-selected="true">Tab</button></div><div role="tabpanel" aria-labelledby="tab1">Content</div>',
	);
	expect(violations).toStrictEqual([]);
});

test('[tab-requires-tabpanel-003] inactive tab does not require a tabpanel', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<div role="tablist"><button role="tab" aria-selected="false">Tab</button></div>',
	);
	expect(violations).toStrictEqual([]);
});

test('[tab-requires-tabpanel-004] tab without aria-selected does not require a tabpanel', async () => {
	const { violations } = await mlRuleTest(rule, '<div role="tablist"><button role="tab">Tab</button></div>');
	expect(violations).toStrictEqual([]);
});

test('[tab-requires-tabpanel-005] non-tab role is ignored', async () => {
	const { violations } = await mlRuleTest(rule, '<button aria-selected="true">Not a tab</button>');
	expect(violations).toStrictEqual([]);
});

test('[tab-requires-tabpanel-006] active tab with no tabpanel anywhere in the document', async () => {
	// Mirrors tests/external/validator/tests/html-aria/misc/role-tab-with-no-role-tabpanel-novalid.html
	const { violations } = await mlRuleTest(
		rule,
		'<div role="tablist">\n  <button role="tab" aria-selected="false">foo</button>\n  <button role="tab" aria-selected="true">bar</button>\n</div>',
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 3,
			col: 3,
			message: 'An active "tab" role requires a corresponding "tabpanel" role',
			raw: '<button role="tab" aria-selected="true">',
		},
	]);
});

test('[tab-requires-tabpanel-007] aria-controls points to a non-tabpanel element', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<div role="tablist"><button role="tab" aria-selected="true" aria-controls="notpanel">Tab</button></div><div id="notpanel">Not a panel</div>',
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 21,
			message: 'An active "tab" role requires a corresponding "tabpanel" role',
			raw: '<button role="tab" aria-selected="true" aria-controls="notpanel">',
		},
	]);
});

test('[tab-requires-tabpanel-008] a tabpanel in the same template as the tab', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<template><div role="tablist"><button role="tab" aria-selected="true" aria-controls="panel">Tab</button></div><div id="panel" role="tabpanel">Content</div></template>',
	);
	expect(violations).toStrictEqual([]);
});

test('[tab-requires-tabpanel-009] a tabpanel in another tree does not correspond to the tab', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<div role="tablist"><button role="tab" aria-selected="true" aria-controls="panel">Tab</button></div><template><div id="panel" role="tabpanel">Content</div></template>',
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 21,
			raw: '<button role="tab" aria-selected="true" aria-controls="panel">',
			message: 'An active "tab" role requires a corresponding "tabpanel" role',
		},
	]);
});

test('[tab-requires-tabpanel-010] the id of the tab is compared after the character references are resolved', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<div role="tablist"><button id="&#116;ab1" role="tab" aria-selected="true">Tab</button></div><div role="tabpanel" aria-labelledby="tab1">Content</div>',
	);
	expect(violations).toStrictEqual([]);
});

test('[tab-requires-tabpanel-011] aria-controls written as a string in code resolves as it is', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<><div role="tablist"><button role="tab" aria-selected="true" aria-controls={"p&amp;1"}>Tab</button></div><div id="p&amp;amp;1" role="tabpanel">Content</div></>',
		{ parser: { '.*': '@markuplint/jsx-parser' } },
	);
	expect(violations).toStrictEqual([]);
});

test('[tab-requires-tabpanel-012] tabpanel aria-labelledby references a different tab', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<div role="tablist"><button id="tab1" role="tab" aria-selected="true">Tab</button></div><div role="tabpanel" aria-labelledby="othertab">Content</div>',
	);
	expect(violations.length).toBe(1);
	expect(violations[0]!.message).toBe('An active "tab" role requires a corresponding "tabpanel" role');
});

test('[tab-requires-tabpanel-013] the message is in Japanese with locale ja', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<div role="tablist"><div role="tab" aria-selected="true">a</div></div>',
		undefined,
		false,
		'ja',
	);

	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 21,
			message: 'アクティブなロール「tab」に対応するロール「tabpanel」が必要です',
			raw: '<div role="tab" aria-selected="true">',
		},
	]);
});

test('[tab-requires-tabpanel-014] aria-selected is true ASCII case-insensitively', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<div role="tablist"><div role="tab" aria-selected="TRUE">a</div></div>',
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 21,
			message: 'An active "tab" role requires a corresponding "tabpanel" role',
			raw: '<div role="tab" aria-selected="TRUE">',
		},
	]);
});

test.each([
	['labels', '<div role="tablist"><div role="tab" aria-selected="true" id="tab">a</div></div>'],
	['controls', '<div role="tablist"><div role="tab" aria-selected="true" aria-controls="panel">a</div></div>'],
])(
	'[tab-requires-tabpanel-015] a tabpanel that a component renders by itself is the one that the tab %s',
	async (_, tab) => {
		const panel = (role: string) => ({
			pretenders: [
				{
					selector: 'x-panel',
					as: {
						element: 'div',
						contents: [
							{
								element: 'div',
								attrs: [
									{ name: 'role', value: role },
									{ name: 'id', value: 'panel' },
									{ name: 'aria-labelledby', value: 'tab' },
								],
							},
						],
					},
				},
			],
		});
		const source = `${tab}<x-panel></x-panel>`;
		expect((await mlRuleTest(rule, source, panel('tabpanel'))).violations).toStrictEqual([]);
		expect((await mlRuleTest(rule, source, panel('group'))).violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 21,
				message: 'An active "tab" role requires a corresponding "tabpanel" role',
				raw: tab.slice(20, tab.indexOf('>', 20) + 1),
			},
		]);
	},
);
