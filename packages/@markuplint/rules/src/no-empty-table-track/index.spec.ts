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
			// None does with `a`: there is a second column in this render only, and it has no cell
			[
				{
					severity: 'error',
					message: 'One column has no cells beginning in it',
					line: 1,
					col: 33,
					raw: '<col v-if="a">',
				},
			],
		],
	])(
		'[no-empty-table-track-022] a cell may begin in a column, unless no render that has the column has one: %s %s',
		async (parser, code, expected = []) => {
			const { violations } = await mlRuleTest(rule, code, { parser: { '.*': parser } });
			expect(violations).toStrictEqual(expected);
		},
	);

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
	[
		'@markuplint/svelte-parser',
		'<table><tbody><tr>{#if a}<td colspan="2">x</td>{:else}<td colspan="2">y</td>{/if}</tr></tbody></table>',
		[30, 59],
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

describe('Cells of a template', () => {
	const svelte = { parser: { '.*': '@markuplint/svelte-parser' } };
	const vue = { parser: { '.*': '@markuplint/vue-parser' }, specs: { '.*': '@markuplint/vue-spec' } };
	const jsx = {
		parser: { '.*': '@markuplint/jsx-parser' },
		pretenders: [
			{ selector: 'Row', as: { element: 'tr', contents: [{ element: 'td', contents: [] }] } },
			{ selector: 'EmptyRow', as: { element: 'tr', contents: [] } },
			{ selector: 'AnyRow', as: { element: 'tr', contents: [{ dynamic: true as const }] } },
		],
	};

	test.each([
		['<table><tbody><tr>{cells}</tr></tbody></table>', jsx],
		['<table><tbody><tr><Cell /></tr></tbody></table>', jsx],
		['<table><tbody><Row /></tbody></table>', jsx],
		['<table><tbody><AnyRow /></tbody></table>', jsx],
		['<table><tbody><tr>{a ? <td /> : cells}</tr></tbody></table>', jsx],
		['<table><tbody><tr>{cells.map(cell => { return <td />; })}</tr></tbody></table>', jsx],
		['<table><tbody><tr>{#if a}<td></td>{/if}</tr></tbody></table>', svelte],
		['<table><tbody><tr>{@render cells()}</tr></tbody></table>', svelte],
		['<template><table><tbody><tr><slot></slot></tr></tbody></table></template>', vue],
		['<template><table><tbody><tr><template v-if="a"><td></td></template></tr></tbody></table></template>', vue],
	])('[no-empty-table-track-029] the row has a cell, or may have one: %s', async (source, options) => {
		const { violations } = await mlRuleTest(rule, source, options);
		expect(violations).toStrictEqual([]);
	});

	test.each([
		['<table><tbody><tr>{/* cells */}</tr></tbody></table>', jsx, 15, '<tr>'],
		['<table><tbody><EmptyRow /></tbody></table>', jsx, 15, '<EmptyRow />'],
		['<table><tbody><tr><td></td></tr>{#if a}<tr></tr>{/if}</tbody></table>', svelte, 40, '<tr>'],
		['<table><tbody><tr><td></td></tr>{#each a as b}<tr></tr>{/each}</tbody></table>', svelte, 47, '<tr>'],
	])('[no-empty-table-track-030] the row has no cell: %s', async (source, options, col, raw) => {
		const { violations } = await mlRuleTest(rule, source, options);
		expect(violations).toStrictEqual([
			{ severity: 'error', line: 1, col, message: 'One row has no cells beginning in it', raw },
		]);
	});

	test.each([
		// The columns are those of one branch
		'<table>{#if a}<colgroup><col><col></colgroup>{:else}<colgroup><col><col class="b"></colgroup>{/if}<tbody><tr><td></td><td></td></tr></tbody></table>',
		// A column in a loop stands for any number of them
		'<table><colgroup>{#each a as b}<col span="2">{/each}</colgroup><tbody><tr><td></td></tr></tbody></table>',
		// A cell may begin in the second column
		'<table><tbody><tr><td colspan="2"></td></tr><tr><td></td>{#if a}<td></td>{/if}</tr></tbody></table>',
		'<table><tbody><tr><td colspan="2"></td></tr>{@render rows()}</tbody></table>',
		'<table><tbody>{#if a}<tr><td rowspan="2"></td><td></td></tr>{:else}<tr><td></td><td></td></tr>{/if}<tr><td></td></tr></tbody></table>',
		'<table><tbody>{#if a}<tr><td rowspan="2"></td><td></td><td colspan="2"></td></tr>{:else}<tr><td></td></tr>{/if}<tr><td></td><td></td><td></td></tr></tbody></table>',
	])('[no-empty-table-track-031] the columns, or the cells that begin in them, are not told: %s', async source => {
		const { violations } = await mlRuleTest(rule, source, svelte);
		expect(violations).toStrictEqual([]);
	});

	test.each([
		[
			'<table>{#if a}<colgroup><col><col class="b"></colgroup>{/if}<tbody><tr><td></td></tr></tbody></table>',
			30,
			'<col class="b">',
		],
		[
			'<table><tbody>{#if a}<tr><td colspan="2"></td></tr>{/if}<tr><td></td></tr></tbody></table>',
			30,
			'colspan="2"',
		],
		[
			'<table><tbody>{#if a}<tr><td rowspan="4"></td></tr>{:else}{#if b}<tr><td colspan="2"></td></tr>{:else}<tr><td></td></tr>{/if}<tr><td></td></tr>{/if}</tbody></table>',
			74,
			'colspan="2"',
		],
	])('[no-empty-table-track-032] a column that a condition gives has no cell: %s', async (source, col, raw) => {
		const { violations } = await mlRuleTest(rule, source, svelte);
		expect(violations).toStrictEqual([
			{ severity: 'error', line: 1, col, message: 'One column has no cells beginning in it', raw },
		]);
	});

	test.each([
		[
			'<table><tbody><tr><td colspan="2"></td>{#if a}<td></td>{/if}</tr></tbody></table>',
			svelte,
			23,
			'colspan="2"',
		],
		['<table><tbody><tr><td colSpan="2" />{cells}</tr></tbody></table>', jsx, 23, 'colSpan="2"'],
	])(
		'[no-empty-table-track-033] the column has no cell, whatever is on the right of it: %s',
		async (source, options, col, raw) => {
			const { violations } = await mlRuleTest(rule, source, options);
			expect(violations).toStrictEqual([
				{ severity: 'error', line: 1, col, message: 'One column has no cells beginning in it', raw },
			]);
		},
	);

	test.each([
		['<table><tr><td /></tr><tr></tr></table>', 23, 'One row has no cells beginning in it', '<tr>'],
		[
			'<table><tr><td /><td colSpan="2" /></tr></table>',
			22,
			'One column has no cells beginning in it',
			'colSpan="2"',
		],
	])(
		'[no-empty-table-track-034] a row that is written in the table itself is one of its rows: %s',
		async (source, col, message, raw) => {
			const { violations } = await mlRuleTest(rule, source, jsx);
			expect(violations).toStrictEqual([{ severity: 'error', line: 1, col, message, raw }]);
		},
	);

	test.each([
		[
			'<table><tbody><tr>{#if a}<td></td><td></td>{:else}<td colspan="2"></td>{/if}</tr></tbody></table>',
			55,
			'colspan="2"',
		],
		[
			'<table><tbody><tr>{#if a}<td colspan="2"></td>{:else}<td></td><td></td>{/if}</tr></tbody></table>',
			30,
			'colspan="2"',
		],
		[
			'<table><tbody><tr>{#if a}<td colspan="2"></td>{:else}{@render cells()}{/if}</tr></tbody></table>',
			30,
			'colspan="2"',
		],
	])(
		'[no-empty-table-track-035] a cell of another branch does not begin in the column of the one that spans it: %s',
		async (source, col, raw) => {
			const { violations } = await mlRuleTest(rule, source, svelte);
			expect(violations).toStrictEqual([
				{ severity: 'error', line: 1, col, message: 'One column has no cells beginning in it', raw },
			]);
		},
	);

	test('[no-empty-table-track-036] a column that several cells of one render span is reported on the first of them', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<table><tbody><tr><td colspan="2"></td></tr><tr><td colspan="2" class="b"></td></tr></tbody></table>',
		);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 23,
				message: 'One column has no cells beginning in it',
				raw: 'colspan="2"',
			},
		]);
	});

	test.each([
		[
			'<template><table><tbody><tr><td v-if="a" rowspan="2"></td><td colspan="2"></td></tr><tr><td></td></tr></tbody></table></template>',
			vue,
			63,
		],
		[
			'<table><tbody><tr>{#if a}<td rowspan="3"></td>{/if}<td colspan="2"></td></tr><tr><td></td></tr><tr><td></td></tr></tbody></table>',
			svelte,
			56,
		],
		[
			'<table><tbody><tr>{#if a}<td rowspan="2"></td>{:else}<td></td>{/if}<td colspan="2"></td></tr><tr><td></td></tr></tbody></table>',
			svelte,
			72,
		],
	])(
		'[no-empty-table-track-037] a row is read below a cell that a condition may leave out, and without it: %s',
		async (source, options, col) => {
			const { violations } = await mlRuleTest(rule, source, options);
			expect(violations).toStrictEqual([
				{
					severity: 'error',
					line: 1,
					col,
					message: 'One column has no cells beginning in it',
					raw: 'colspan="2"',
				},
			]);
		},
	);

	test.each([
		'<table><tbody><tr>{#if a}<td rowspan="2"></td>{/if}<td colspan="2"></td></tr><tr><td></td><td></td></tr></tbody></table>',
		'<table><tbody><tr>{#if a}<td rowspan="3"></td>{/if}<td colspan="2"></td></tr><tr><td></td></tr><tr><td></td><td></td></tr></tbody></table>',
		'<table><tbody><tr>{#each a as b}<td rowspan="2"></td>{/each}<td colspan="2"></td></tr><tr><td></td></tr></tbody></table>',
	])(
		'[no-empty-table-track-038] a cell of a row below begins in the column in every render, or may begin in it: %s',
		async source => {
			const { violations } = await mlRuleTest(rule, source, svelte);
			expect(violations).toStrictEqual([]);
		},
	);

	test.each([
		[
			'<template><table><tbody><tr><td v-if="a" colspan="2"></td><td rowspan="2"></td></tr><tr><td></td></tr></tbody></table></template>',
			vue,
			42,
		],
		[
			'<table><tbody><tr>{#if a}<td rowspan="2"></td>{:else}<td colspan="2"></td>{/if}<td></td></tr><tr><td></td></tr></tbody></table>',
			svelte,
			58,
		],
		[
			'<table><tbody><tr>{#if a}<td colspan="2"></td>{/if}{#if b}<td rowspan="2"></td>{/if}</tr><tr><td></td></tr></tbody></table>',
			svelte,
			30,
		],
	])(
		'[no-empty-table-track-039] a cell that a condition may leave out is judged by where the cells below begin in a render that has it: %s',
		async (source, options, col) => {
			const { violations } = await mlRuleTest(rule, source, options);
			expect(violations).toStrictEqual([
				{
					severity: 'error',
					line: 1,
					col,
					message: 'One column has no cells beginning in it',
					raw: 'colspan="2"',
				},
			]);
		},
	);

	test.each([
		[
			'<template><table><tbody><tr v-if="a"><td colspan="2"></td></tr><tr v-else><td rowspan="2"></td><td></td></tr><tr><td></td></tr></tbody></table></template>',
			vue,
			42,
		],
		[
			'<table><tbody>{#if a}<tr><td rowspan="2"></td><td></td></tr>{:else}<tr><td colspan="2"></td></tr>{/if}<tr><td></td></tr></tbody></table>',
			svelte,
			76,
		],
	])(
		'[no-empty-table-track-040] a row below the rows of two branches is read below the one that has the cell: %s',
		async (source, options, col) => {
			const { violations } = await mlRuleTest(rule, source, options);
			expect(violations).toStrictEqual([
				{
					severity: 'error',
					line: 1,
					col,
					message: 'One column has no cells beginning in it',
					raw: 'colspan="2"',
				},
			]);
		},
	);

	test.each([
		'<table><tbody>{#if a}<tr><td colspan="2"></td></tr>{:else}<tr><td></td><td></td></tr>{/if}<tr><td></td><td></td></tr></tbody></table>',
		'<table><tbody>{#if a}<tr><td rowspan="2"></td><td colspan="2"></td></tr>{:else}<tr><td colspan="3"></td></tr>{/if}<tr><td></td><td></td><td></td></tr></tbody></table>',
	])('[no-empty-table-track-041] the row below begins a cell in the column with either branch: %s', async source => {
		const { violations } = await mlRuleTest(rule, source, svelte);
		expect(violations).toStrictEqual([]);
	});
});

describe('the column markup in branches', () => {
	const astro = { parser: { '.*': '@markuplint/astro-parser' } };
	const jsx = { parser: { '.*': '@markuplint/jsx-parser' } };
	const svelte = { parser: { '.*': '@markuplint/svelte-parser' } };
	const vue = { parser: { '.*': '@markuplint/vue-parser' } };
	const one = 'One column has no cells beginning in it';
	const two = 'Two columns have no cells beginning in them';
	const body = '<tbody><tr><td>a</td></tr></tbody>';

	test.each([
		[
			svelte,
			'<table>{#if a}<colgroup><col></colgroup>{/if}<colgroup><col></colgroup></table>',
			[
				[25, one, '<col>'],
				[56, one, '<col>'],
			],
		],
		[
			svelte,
			`<table>{#if a}<colgroup><col></colgroup>{/if}<colgroup><col><col></colgroup>${body}</table>`,
			[[61, one, '<col>']],
		],
		[
			svelte,
			`<table>{#if a}<colgroup><col><col></colgroup>{:else}<colgroup><col><col></colgroup>{/if}${body}</table>`,
			[
				[30, one, '<col>'],
				[68, one, '<col>'],
			],
		],
		[
			svelte,
			`<table>{#if a}<colgroup span="2"></colgroup>{/if}<colgroup span="3"></colgroup>${body}</table>`,
			[
				[15, one, '<colgroup span="2">'],
				[50, two, '<colgroup span="3">'],
			],
		],
		[
			vue,
			'<template><table><col v-if="a"><col v-else><col><tbody><tr><td>a</td></tr></tbody></table></template>',
			[[44, one, '<col>']],
		],
		[jsx, `<table><colgroup><col />{a && <col />}</colgroup>${body}</table>`, [[31, one, '<col />']]],
		[astro, `<table><colgroup><col />{a && <col />}</colgroup>${body}</table>`, [[31, one, '<col />']]],
	] as const)(
		'[no-empty-table-track-042] a column has no cell in any render that has it: %j %s',
		async (options, code, expected) => {
			const { violations } = await mlRuleTest(rule, code, options);
			expect(violations).toStrictEqual(
				expected.map(([col, message, raw]) => ({ severity: 'error', message, line: 1, col, raw })),
			);
		},
	);

	test.each([
		// It is the first column, which has a cell, when `a` is false
		[svelte, `<table>{#if a}<colgroup><col></colgroup>{/if}<colgroup><col></colgroup>${body}</table>`],
		// The second column and its cell may be on the same condition
		[
			svelte,
			'<table><colgroup><col>{#if a}<col>{/if}</colgroup><tbody><tr><td>a</td>{#if a}<td>b</td>{/if}</tr></tbody></table>',
		],
		// How many columns there are is not told
		[jsx, `<table><colgroup>{xs.map(x => <col />)}<col /></colgroup>${body}</table>`],
		[jsx, `<table><colgroup>{a && xs.map(x => <col />)}<col /></colgroup>${body}</table>`],
		[jsx, `<table><colgroup><Cols /><col /></colgroup>${body}</table>`],
	])('[no-empty-table-track-043] a render may have a cell in the column: %j %s', async (options, code) => {
		const { violations } = await mlRuleTest(rule, code, options);
		expect(violations).toStrictEqual([]);
	});

	test('[no-empty-table-track-044] the columns are not told after more conditions than a limit, which gives 16 ways', async () => {
		const lint = async (count: number) => {
			const cols = '{#if a}<col>{/if}'.repeat(count);
			const code = `<table>\n<colgroup>${cols}\n<col><col>\n</colgroup>${body}</table>`;
			const { violations } = await mlRuleTest(rule, code, svelte);
			return violations.filter(({ line }) => line === 3).map(({ col }) => col);
		};
		expect(await lint(4)).toStrictEqual([6]);
		expect(await lint(5)).toStrictEqual([]);
	});
});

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
		['vue', '<template><table><tr v-html="a"></tr></table></template>'],
		['vue', '<template><table><colgroup><col><col></colgroup><tbody v-html="a"></tbody></table></template>'],
	])(
		'[no-empty-table-track-045] nothing is reported of what the markup does not tell (%s: %s)',
		async (language, code) => {
			expect(await lint(language, code)).toStrictEqual([]);
		},
	);
});

test.each<[string, string[]]>([
	['<table><tr>{a.map(({ b = <i /> }) => <p>{b}</p>)}</tr></table>', ['<tr>']],
	['<table><tr>{a.map(({ b = <i /> }) => <td>{b}</td>)}</tr></table>', []],
	['<table><tr>{b(<i />)}</tr></table>', []],
])(
	'[no-empty-table-track-046] Astro: an element that another part of the expression renders is none of the element around it: %s',
	async (code, raws) => {
		const { violations } = await mlRuleTest(rule, code, { parser: { '.*': '@markuplint/astro-parser' } });
		expect(violations.map(({ raw }) => raw)).toStrictEqual(raws);
	},
);
