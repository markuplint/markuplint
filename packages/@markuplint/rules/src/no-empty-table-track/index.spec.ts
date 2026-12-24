import { mlRuleTest } from 'markuplint';
import { test, expect, describe } from 'vitest';

import rule from './index.js';

describe('Basic', () => {
	test('[no-empty-table-track-001] Missing columns (with colspan)', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`
<table>
  <tr>
    <th></th>
    <th colspan="3"></th>
    <th></th>
  </tr>
  <tr class="missing">
    <td></td>
  </tr>
</table>
`,
		);
		// HTML LS §4.9.12.1 Step 20 — no cell is ever anchored to the two columns the `colspan`
		// stretches the table over, which is a table model error.
		// https://html.spec.whatwg.org/multipage/tables.html#forming-a-table
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 5,
				col: 9,
				message: 'Two columns have no cells beginning in them',
				raw: 'colspan="3"',
			},
		]);
	});

	test('[no-empty-table-track-002] a table in the content of a template is checked', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<template><table><tr><th></th><th colspan="3"></th><th></th></tr><tr class="missing"><td></td></tr></table></template>',
		);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 35,
				message: 'Two columns have no cells beginning in them',
				raw: 'colspan="3"',
			},
		]);
	});

	test('[no-empty-table-track-003] Overflow', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`
<table>
  <thead class="overflow">
    <tr>
      <th rowspan="3"></th>
      <th></th>
      <th></th>
    </tr>
  </thead>
  <tr>
    <td></td>
    <td colspan="8"></td>
  </tr>
  <tr class="missing1">
    <td></td>
    <td></td>
  </tr>
  <tr>
    <td></td>
    <td></td>
    <td></td>
    <td class="extra1"></td>
    <td class="extra2"></td>
  </tr>
</table>
`,
		);
		// HTML LS §4.9.12.1 Step 20 — the last four columns the `colspan="8"` cell stretches the
		// table over have no cell anchored to them.
		// https://html.spec.whatwg.org/multipage/tables.html#forming-a-table
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 12,
				col: 9,
				message: 'Four columns have no cells beginning in them',
				raw: 'colspan="8"',
			},
		]);
	});
});

describe('Table model errors', () => {
	test('[no-empty-table-track-004] Colspan anchored past a rowspan continuation', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`
<table>
  <tr>
    <td rowspan="2">Cell 1</td>
    <td>Cell 2</td>
  </tr>
  <tr>
    <td colspan="2">Overlapping cell</td>
  </tr>
</table>
`,
		);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 8,
				col: 9,
				message: 'One column has no cells beginning in it',
				raw: 'colspan="2"',
			},
		]);
	});

	test('[no-empty-table-track-005] Colspan reaching past the last anchored column', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`
<table>
  <tr>
    <td>A</td>
    <td colspan="5">B</td>
  </tr>
</table>
`,
		);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 5,
				col: 9,
				message: 'Four columns have no cells beginning in them',
				raw: 'colspan="5"',
			},
		]);
	});

	test('[no-empty-table-track-006] Column markup declaring a column no cell starts in', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`
<table>
  <colgroup>
    <col><col><col>
  </colgroup>
  <tr><td>Cell 1</td><td>Cell 2</td></tr>
</table>
`,
		);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 4,
				col: 15,
				message: 'One column has no cells beginning in it',
				raw: '<col>',
			},
		]);
	});

	test('[no-empty-table-track-007] Row without cells', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`
<table>
  <tr><td>Cell</td></tr>
  <tr></tr>
</table>
`,
		);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 4,
				col: 3,
				message: 'One row has no cells beginning in it',
				raw: '<tr>',
			},
		]);
	});

	test('[no-empty-table-track-008] Single row with colspan', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`
<table>
  <tr>
    <td colspan="5">Wide cell</td>
  </tr>
</table>
`,
		);
		// HTML LS §4.9.12.1 Step 20 forbids a column that only holds slots without a cell anchored
		// to them, and the four columns to the right of the anchor never get one. nu-validator
		// reports the same table.
		// https://html.spec.whatwg.org/multipage/tables.html#forming-a-table
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 4,
				col: 9,
				message: 'Four columns have no cells beginning in them',
				raw: 'colspan="5"',
			},
		]);
	});
});

describe('Valid', () => {
	test('[no-empty-table-track-009] Empty table', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`
<table>
</table>
`,
		);
		expect(violations).toStrictEqual([]);
	});

	test('[no-empty-table-track-010] Table with thead/tbody/tfoot sections', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`
<table>
  <thead>
    <tr>
      <th>Header 1</th>
      <th>Header 2</th>
      <th>Header 3</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>Data 1</td>
      <td>Data 2</td>
      <td>Data 3</td>
    </tr>
  </tbody>
  <tfoot>
    <tr>
      <td>Footer 1</td>
      <td>Footer 2</td>
      <td>Footer 3</td>
    </tr>
  </tfoot>
</table>
`,
		);
		expect(violations).toStrictEqual([]);
	});

	test('[no-empty-table-track-011] Complex nested rowspan/colspan without overlap', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`
<table>
  <tr>
    <td rowspan="2">A</td>
    <td colspan="2">B</td>
    <td rowspan="3">C</td>
  </tr>
  <tr>
    <td>D</td>
    <td>E</td>
  </tr>
  <tr>
    <td colspan="3">F</td>
  </tr>
</table>
`,
		);
		expect(violations).toStrictEqual([]);
	});

	test('[no-empty-table-track-012] Colspan only table', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`
<table>
  <tr>
    <td colspan="3">Header</td>
  </tr>
  <tr>
    <td>A</td>
    <td>B</td>
    <td>C</td>
  </tr>
</table>
`,
		);
		expect(violations).toStrictEqual([]);
	});

	test('[no-empty-table-track-013] Table with tbody rowspan/colspan combinations', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`
<table>
  <thead>
    <tr>
      <th>Header 1</th>
      <th>Header 2</th>
      <th>Header 3</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td rowspan="2">Data A</td>
      <td colspan="2">Data B</td>
    </tr>
    <tr>
      <td>Data C</td>
      <td>Data D</td>
    </tr>
  </tbody>
</table>
`,
		);
		expect(violations).toStrictEqual([]);
	});

	test('[no-empty-table-track-014] Row wider than the column markup', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`
<table>
  <colgroup>
    <col><col>
  </colgroup>
  <tr><td>Cell 1</td><td>Cell 2</td><td>Cell 3</td></tr>
</table>
`,
		);
		// HTML LS §4.9.12.1 Step 7 grows xwidth to fit the row, so every column ends up anchored.
		expect(violations).toStrictEqual([]);
	});

	test('[no-empty-table-track-015] Overlap suppresses the other checks of the same table', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`
<table>
<tr>
  <td></td>
  <td rowspan="3"></td>
  <td rowspan="3">cell1</td>
</tr>
<tr>
  <td colspan="2"></td>
  <td rowspan="2">cell0</td>
</tr>
</table>
`,
		);
		expect(violations).toStrictEqual([]);
	});
});

describe('a span that the markup does not tell', () => {
	const jsx = { parser: { '.*': '@markuplint/jsx-parser' } };

	test('[no-empty-table-track-016] a colspan that a component whose `as` attribute names the element may take for itself is not judged', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<table><tbody><tr><C as="td" colSpan="2">a</C></tr></tbody></table>',
			jsx,
		);
		expect(violations).toStrictEqual([]);
	});

	test('[no-empty-table-track-017] a colspan that a spread after it may override is not judged', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<table><tbody><tr><td colSpan="2" {...p}>a</td></tr></tbody></table>',
			jsx,
		);
		expect(violations).toStrictEqual([]);
	});

	test('[no-empty-table-track-018] a colspan that a spread may set is not read as absent', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<table><tbody><tr><td>a</td><td colSpan="2">b</td></tr><tr><td {...p}>c</td><td>d</td></tr></tbody></table>',
			jsx,
		);
		expect(violations).toStrictEqual([]);
	});

	test('[no-empty-table-track-019] a span of a col that a component whose `as` attribute names the element may take for itself is not judged', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<table><colgroup><C as="col" span="2" /></colgroup><tbody><tr><td>a</td></tr></tbody></table>',
			jsx,
		);
		expect(violations).toStrictEqual([]);
	});
});

test.each([
	[
		'<table><tr><td>a</td></tr><tr class="x"></tr><tr></tr></table>',
		{ rule: true, nodeRule: [{ selector: '.x', rule: false }] },
		[{ severity: 'error', message: 'One row has no cells beginning in it', line: 1, col: 46, raw: '<tr>' }],
	],
	[
		'<table><colgroup><col><col class="x"><col></colgroup><tr><td>a</td></tr></table>',
		{ rule: true, nodeRule: [{ selector: '.x', rule: false }] },
		[{ severity: 'error', message: 'One column has no cells beginning in it', line: 1, col: 38, raw: '<col>' }],
	],
	['<table><tr><td>a</td></tr><tr></tr></table>', { rule: true, nodeRule: [{ selector: 'table', rule: false }] }, []],
	[
		'<table><tr><td>a</td></tr><tr></tr></table>',
		{ rule: false, nodeRule: [{ selector: 'table', rule: { severity: 'info' as const } }] },
		[{ severity: 'info', message: 'One row has no cells beginning in it', line: 1, col: 27, raw: '<tr>' }],
	],
])(
	'[no-empty-table-track-020] nodeRules turn the rule off for a row or a column: %s %j',
	async (code, config, expected) => {
		const { violations } = await mlRuleTest(rule, code, config);
		expect(violations).toStrictEqual(expected);
	},
);

describe('cells, rows and columns that the markup does not tell', () => {
	const jsx = '@markuplint/jsx-parser';
	const svelte = '@markuplint/svelte-parser';
	const vue = '@markuplint/vue-parser';
	const ejs = '@markuplint/ejs-parser';

	test.each([
		[jsx, '<table><tbody><tr>{cells}</tr></tbody></table>'],
		[jsx, '<table><tbody><tr><Cells /></tr></tbody></table>'],
		[svelte, '<table><tbody><tr>{#if a}<td>a</td>{:else}<td>b</td>{/if}</tr></tbody></table>'],
		[svelte, '<table><tbody><tr>{@render cells()}</tr></tbody></table>'],
		[svelte, '<table><tbody><tr>{#if a}{@render cells()}{/if}</tr></tbody></table>'],
		[vue, '<template><table><tbody><tr><slot /></tr></tbody></table></template>'],
		[vue, '<template><table><tbody><tr><template v-if="a"><td>a</td></template></tr></tbody></table></template>'],
		[ejs, '<table><tr><%- cells %></tr></table>'],
		[ejs, '<table><tr><td>a</td></tr><tr><<%= cell %>>a</<%= cell %>></tr></table>'],
		[ejs, '<table><tr><td>a</td></tr><tr><t<%= h %>>a</t<%= h %>></tr></table>'],
	])('[no-empty-table-track-021] a row may have a cell: %s %s', async (parser, code) => {
		const { violations } = await mlRuleTest(rule, code, { parser: { '.*': parser } });
		expect(violations).toStrictEqual([]);
	});

	test.each([
		// Cells
		[jsx, '<table><tbody><tr><th colSpan="2">a</th></tr><tr>{xs.map(x => <td>{x}</td>)}</tr></tbody></table>'],
		[
			svelte,
			'<table><tbody><tr><th colspan="2">a</th></tr><tr>{#each a as b}<td>a</td>{/each}</tr></tbody></table>',
		],
		[
			vue,
			'<template><table><tbody><tr><th colspan="2">a</th></tr><tr><td v-for="a in b">a</td></tr></tbody></table></template>',
		],
		[
			svelte,
			'<table><tbody><tr><th colspan="2">a</th></tr><tr><td>a</td>{#if a}<td>a</td>{/if}</tr></tbody></table>',
		],
		// Rows
		[jsx, '<table><tbody><tr><th colSpan="2">a</th></tr>{rows}</tbody></table>'],
		[jsx, '<table><tbody><tr><th colSpan="2">a</th></tr><Row /></tbody></table>'],
		[
			svelte,
			'<table><tbody><tr><th colspan="2">a</th></tr>{#if a}<tr><td>a</td><td>b</td></tr>{/if}</tbody></table>',
		],
		[svelte, '<table><thead><tr><th colspan="2">a</th></tr></thead>{@render body()}</table>'],
		[svelte, '<table><thead><tr><th colspan="2">a</th></tr></thead>{#if a}{@render body()}{/if}</table>'],
		[ejs, '<table><tr><th colspan="2">a</th></tr><%- rows %></table>'],
		// Columns
		[
			vue,
			'<template><table><colgroup><col v-for="a in b"><col></colgroup><tbody><tr><td>a</td></tr></tbody></table></template>',
		],
		[
			svelte,
			'<table><colgroup><col>{#if a}<col>{/if}<col></colgroup><tbody><tr><td>a</td><td>b</td></tr></tbody></table>',
		],
		[
			vue,
			'<template><table><colgroup><col><col v-if="a"></colgroup><tbody><tr><td>a</td></tr></tbody></table></template>',
		],
	])('[no-empty-table-track-022] a cell may begin in a column: %s %s', async (parser, code) => {
		const { violations } = await mlRuleTest(rule, code, { parser: { '.*': parser } });
		expect(violations).toStrictEqual([]);
	});

	test.each([
		[jsx, '<table><tbody><tr>{/* a */}</tr></tbody></table>', 'One row has no cells beginning in it', 15, '<tr>'],
		[
			svelte,
			'<table><tbody><tr>{#if a}{/if}</tr></tbody></table>',
			'One row has no cells beginning in it',
			15,
			'<tr>',
		],
		[
			svelte,
			'<table><tbody>{#each a as b}<tr><td colspan="2">a</td></tr>{/each}</tbody></table>',
			'One column has no cells beginning in it',
			37,
			'colspan="2"',
		],
		[
			vue,
			'<template><table><tbody><tr><td colspan="2">a</td></tr><tr><td v-if="a">a</td></tr></tbody></table></template>',
			'One column has no cells beginning in it',
			33,
			'colspan="2"',
		],
	])('[no-empty-table-track-023] no render has a cell in it: %s %s', async (parser, code, message, col, raw) => {
		const { violations } = await mlRuleTest(rule, code, { parser: { '.*': parser } });
		expect(violations).toStrictEqual([{ severity: 'error', message, line: 1, col, raw }]);
	});
});

test.each([
	// A cell of the row that is rendered begins in the column
	[
		'@markuplint/pug-parser',
		'table\n  tbody\n    tr\n      case a\n        when 1\n          td b\n        default\n          td c',
		[],
	],
	[
		'@markuplint/vue-parser',
		'<template><table><tbody><tr v-if="a"><td colspan="2">1</td></tr><tr v-else><td>1</td><td>2</td></tr></tbody></table></template>',
		[
			{
				severity: 'error',
				message: 'One column has no cells beginning in it',
				line: 1,
				col: 42,
				raw: 'colspan="2"',
			},
		],
	],
	[
		'@markuplint/svelte-parser',
		'<table><tbody><tr><td colspan="2">1</td></tr><tr>{#key a}<td>1</td><td>2</td>{/key}</tr></tbody></table>',
		[],
	],
	[
		'@markuplint/svelte-parser',
		'<table><tbody><tr>{#key a}<td colspan="2">1</td>{/key}</tr></tbody></table>',
		[
			{
				severity: 'error',
				message: 'One column has no cells beginning in it',
				line: 1,
				col: 31,
				raw: 'colspan="2"',
			},
		],
	],
])('[no-empty-table-track-024] each render has cells of its own: %s %j', async (parser, code, expected) => {
	const { violations } = await mlRuleTest(rule, code, { parser: { '.*': parser } });
	expect(violations).toStrictEqual(expected);
});

test.each([
	'<tr><td colspan="2">1</td></tr><tr><% if (a) { %><td>1</td><td>2</td><% } %></tr>',
	'<% if (a) { %><tr><td>1</td><td>2</td></tr><% } %><tr><td colspan="2">1</td></tr>',
])('[no-empty-table-track-025] cells in a branch of a template language begin the column: %s', async rows => {
	const { violations } = await mlRuleTest(rule, `<table><tbody>${rows}</tbody></table>`, {
		parser: { '.*': '@markuplint/ejs-parser' },
	});
	expect(violations).toStrictEqual([]);
});

test.each([
	// A row with nothing to list
	[
		'@markuplint/ejs-parser',
		'<table><thead><tr><th>1</th><th>2</th></tr></thead><tbody><tr><% if (a) { %><td>x</td><td>y</td><% } else { %><td colspan="2">none</td><% } %></tr></tbody></table>',
	],
	[
		'@markuplint/ejs-parser',
		'<table><tr><% if (a) { %><th>1</th><th>2</th><% } else { %><th colspan="2">1</th><% } %></tr><tr><td>x</td><td>y</td></tr></table>',
	],
	[
		'@markuplint/vue-parser',
		'<template><table><tr><th>1</th><th>2</th></tr><tr><template v-if="a"><td>x</td><td>y</td></template><td v-else colspan="2">none</td></tr></table></template>',
	],
	[
		'@markuplint/vue-parser',
		'<template><table><tr><th>1</th></tr><tr><td v-if="a">x</td><td v-else>y</td></tr></table></template>',
	],
	// More rows of this kind than the ways that are read
	[
		'@markuplint/ejs-parser',
		`<table><tr><th>1</th><th>2</th></tr>${'<tr><% if (a) { %><td>x</td><td>y</td><% } else { %><td colspan="2">none</td><% } %></tr>'.repeat(7)}</table>`,
	],
])('[no-empty-table-track-026] each branch has cells for all the columns: %s %s', async (parser, code) => {
	const { violations } = await mlRuleTest(rule, code, { parser: { '.*': parser } });
	expect(violations).toStrictEqual([]);
});

test.each([
	[
		'@markuplint/ejs-parser',
		'<table><tr><% if (a) { %><td colspan="2">x</td><% } else { %><td colspan="2">y</td><% } %></tr><tr><td colspan="2">z</td></tr></table>',
		[30, 66],
	],
	[
		'@markuplint/vue-parser',
		'<template><table><tbody><tr><td v-if="a" colspan="2">x</td><td v-else colspan="2">y</td></tr></tbody></table></template>',
		[42, 71],
	],
])(
	'[no-empty-table-track-027] no cell begins in the column whichever branch is rendered: %s %s',
	async (parser, code, [first, second]) => {
		const { violations } = await mlRuleTest(rule, code, { parser: { '.*': parser } });
		const violation = {
			severity: 'error',
			message: 'One column has no cells beginning in it',
			line: 1,
			raw: 'colspan="2"',
		};
		expect(violations).toStrictEqual([
			{ ...violation, col: first },
			{ ...violation, col: second },
		]);
	},
);

test.each([
	['@markuplint/vue-parser', '<template><table><tr><td colspan="2">x</td></tr></table></template>', 26],
	['@markuplint/jsx-parser', '<table><tr><td colspan="2">x</td></tr></table>', 16],
])('[no-empty-table-track-028] rows that are children of the table: %s', async (parser, code, col) => {
	const { violations } = await mlRuleTest(rule, code, { parser: { '.*': parser } });
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			message: 'One column has no cells beginning in it',
			line: 1,
			col,
			raw: 'colspan="2"',
		},
	]);
});
