import { mlRuleTest } from 'markuplint';
import { describe, expect, test } from 'vitest';

import rule from './index.js';

test('[aria-prop-requires-role-001] global prop without role', async () => {
	expect((await mlRuleTest(rule, '<div aria-label="text"></div>')).violations).toStrictEqual([]);
});

test('[aria-prop-requires-role-002] any prop with role', async () => {
	expect((await mlRuleTest(rule, '<div role="button" aria-pressed="true"></div>')).violations).toStrictEqual([]);
});

test('[aria-prop-requires-role-003] a global prop in upper case without role is valid', async () => {
	expect((await mlRuleTest(rule, '<div ARIA-LABEL="text"></div>')).violations).toStrictEqual([]);
});

test('[aria-prop-requires-role-004] a non-global prop in upper case without role is reported by the spelling written', async () => {
	const { violations } = await mlRuleTest(rule, '<cite ARIA-PRESSED="true"></cite>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 7,
			message: 'The "ARIA-PRESSED" ARIA state is not global state',
			raw: 'ARIA-PRESSED="true"',
		},
	]);
});

test('[aria-prop-requires-role-005] JSX: an upper-case aria-* on an HTML element is checked like the lower-case one', async () => {
	const { violations } = await mlRuleTest(rule, '<cite ARIA-PRESSED="true" />', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 7,
			message: 'The "ARIA-PRESSED" ARIA state is not global state',
			raw: 'ARIA-PRESSED="true"',
		},
	]);
});

test('[aria-prop-requires-role-006] JSX: an upper-case aria-* on an svg element is not an ARIA attribute', async () => {
	const parser = { '.*': '@markuplint/jsx-parser' };
	expect((await mlRuleTest(rule, '<svg><circle ARIA-PRESSED="true" /></svg>', { parser })).violations).toStrictEqual(
		[],
	);

	// Control: the lower-case name is reported on the same element
	const { violations } = await mlRuleTest(rule, '<svg><circle aria-pressed="true" /></svg>', { parser });
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 14,
			message: 'The "aria-pressed" ARIA state is not global state',
			raw: 'aria-pressed="true"',
		},
	]);
});

describe('an element in a template that Vue renders away', () => {
	/**
	 * Vue renders a `<template v-if>` away, so the `menuitemradio` in a `group` in it has the `menu` above as the
	 * parent that it requires, and its `aria-checked` is a property of its role, not a global one.
	 */
	const code =
		'<template><div role="menu"><template v-if="x"><div role="group"><button type="button" role="menuitemradio" aria-checked="true">g</button></div></template></div></template>';

	test('[aria-prop-requires-role-007] the role of an element in a template that is rendered away is kept', async () => {
		const { violations } = await mlRuleTest(rule, code, {
			parser: { '.*': '@markuplint/vue-parser' },
			specs: { '.*': '@markuplint/vue-spec' },
		});
		expect(violations).toStrictEqual([]);
	});

	test('[aria-prop-requires-role-008] it is kept without @markuplint/vue-spec as well', async () => {
		const { violations } = await mlRuleTest(rule, code, { parser: { '.*': '@markuplint/vue-parser' } });
		expect(violations).toStrictEqual([]);
	});
});

test.each([
	['ejs', '<td <% if (a) { %>role="checkbox" aria-checked="true"<% } %>>b</td>'],
	['jsx', '<td {...props} aria-checked="true">b</td>'],
	['jsx', '<td role={a} aria-checked="true">b</td>'],
])('[aria-prop-requires-role-009] a role that is not known may have the property: %s %s', async (parser, code) => {
	const { violations } = await mlRuleTest(rule, code, { parser: { '.*': `@markuplint/${parser}-parser` } });
	expect(violations).toStrictEqual([]);
});

describe('the table that a cell is in as it is rendered', () => {
	test.each([
		[
			'jsx',
			'<table role="grid"><tbody><tr>{a.map(b => <Fragment key={b}><td aria-selected="true">a</td></Fragment>)}</tr></tbody></table>',
		],
		['jsx', '<table role="grid"><tbody><><tr><td aria-selected="true">a</td></tr></></tbody></table>'],
		[
			'astro',
			'<table role="grid"><tbody><tr><Fragment><td aria-selected="true">a</td></Fragment></tr></tbody></table>',
		],
		[
			'vue',
			'<template><table role="grid"><tbody><tr><template v-for="b in a" :key="b"><td aria-selected="true">a</td></template></tr></tbody></table></template>',
		],
	])('[aria-prop-requires-role-010] what is rendered away is passed through (%s: %s)', async (language, code) => {
		const { violations } = await mlRuleTest(rule, code, { parser: { '.*': `@markuplint/${language}-parser` } });
		expect(violations).toStrictEqual([]);
	});

	test('[aria-prop-requires-role-011] a component renders the row given to it in its table', async () => {
		const { violations } = await mlRuleTest(rule, '<Grid><tr><td aria-selected="true">a</td></tr></Grid>', {
			parser: { '.*': '@markuplint/jsx-parser' },
			pretenders: [
				{
					selector: 'Grid',
					as: {
						element: 'div',
						contents: [
							{
								element: 'table',
								attrs: [{ name: 'role', value: 'grid' }],
								contents: [{ element: 'tbody', contents: [{ slot: true }] }],
							},
						],
					},
				},
			],
		});
		expect(violations).toStrictEqual([]);
	});
});

describe('an element whose parent is not known', () => {
	const jsx = { parser: { '.*': '@markuplint/jsx-parser' } };

	test.each([
		// A component that nothing resolves may render the parent that gives the element its role, or its role a parent
		'<Unknown><td aria-selected="true">a</td></Unknown>',
		'<Unknown><tr><td aria-selected="true">a</td></tr></Unknown>',
		'<Unknown><th aria-sort="ascending">a</th></Unknown>',
		'<Unknown><option aria-checked="true">a</option></Unknown>',
		'<Unknown><div role="option" aria-selected="true">a</div></Unknown>',
		'<Unknown><div role="listitem" aria-setsize={2} aria-posinset={1}>a</div></Unknown>',
		// The role of the parent is written as code
		'<div role={a}><div role="option" aria-selected="true">b</div></div>',
		'<div {...a}><div role="option" aria-selected="true">b</div></div>',
		// The role of the element is
		'<td {...a} aria-selected="true">b</td>',
		'<label role={a} aria-checked="true">b</label>',
	])('[aria-prop-requires-role-012] is not judged as one that has no role: %s', async code => {
		expect((await mlRuleTest(rule, code, jsx)).violations).toStrictEqual([]);
	});

	test('[aria-prop-requires-role-013] an element whose parent is known is', async () => {
		const selected = (col: number) => [
			{
				severity: 'error',
				line: 1,
				col,
				message: 'The "aria-selected" ARIA state is not global state',
				raw: 'aria-selected="true"',
			},
		];
		const violations = async (code: string) => (await mlRuleTest(rule, code, jsx)).violations;
		expect(await violations('<Unknown><span><td aria-selected="true">a</td></span></Unknown>')).toStrictEqual(
			selected(20),
		);
		expect(await violations('<Unknown><label aria-selected="true">a</label></Unknown>')).toStrictEqual(
			selected(17),
		);
	});
});
