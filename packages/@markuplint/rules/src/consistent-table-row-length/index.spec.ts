import { mlRuleTest } from 'markuplint';
import { test, expect, describe } from 'vitest';

import rule from './index.js';

describe('Basic', () => {
	test('[consistent-table-row-length-001] a table in the content of a template is checked', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<template><table><tr><th></th></tr><tr><td></td><td class="extra"></td></tr></table></template>',
		);
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 49,
				message: 'One extra column in a row',
				raw: '<td class="extra">',
			},
		]);
	});

	test('[consistent-table-row-length-002] the rows in a template that is a child of the table are not rows of the table', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<table><template><tr><td></td></tr></template><tr><td></td><td></td></tr></table>',
		);
		expect(violations).toStrictEqual([]);
	});

	test('[consistent-table-row-length-003] An extra column', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`
<table>
  <tr>
    <th></th>
  </tr>
  <tr>
    <td></td>
    <td class="extra"></td>
  </tr>
</table>
`,
		);
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 8,
				col: 5,
				message: 'One extra column in a row',
				raw: '<td class="extra">',
			},
		]);
	});

	test('[consistent-table-row-length-004] Extra columns', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`
<table>
  <tr>
    <th></th>
  </tr>
  <tr>
    <td></td>
    <td class="extra1"></td>
    <td class="extra2"></td>
  </tr>
</table>
`,
		);
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 8,
				col: 5,
				message: 'Two extra columns in a row',
				raw: '<td class="extra1">',
			},
		]);
	});

	test('[consistent-table-row-length-005] A missing column', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`
<table>
  <tr>
    <th></th>
    <th></th>
    <th></th>
  </tr>
  <tr class="missing">
    <td></td>
    <td></td>
  </tr>
  <tr>
    <td></td>
    <td></td>
    <td></td>
  </tr>
</table>
`,
		);
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 8,
				col: 3,
				message: 'One missing column in a row',
				raw: '<tr class="missing">',
			},
		]);
	});

	test('[consistent-table-row-length-006] Missing columns', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`
<table>
  <tr>
    <th></th>
    <th></th>
    <th></th>
    <th></th>
    <th></th>
    <th></th>
    <th></th>
    <th></th>
    <th></th>
    <th></th>
  </tr>
  <tr class="missing">
    <td></td>
  </tr>
</table>
`,
		);
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 15,
				col: 3,
				message: '9 missing columns in a row',
				raw: '<tr class="missing">',
			},
		]);
	});

	test('[consistent-table-row-length-007] Missing columns (with colspan)', async () => {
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
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 8,
				col: 3,
				message: 'Four missing columns in a row',
				raw: '<tr class="missing">',
			},
		]);
	});
});

describe('Complex', () => {
	test('[consistent-table-row-length-008] [rowspan]', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`
<table>
  <tr class="missing1">
    <th></th>
    <th rowspan="3"></th>
    <!-- missing -->
  </tr>
  <tr>
    <td></td>
    <td></td>
  </tr>
  <tr>
    <td></td>
    <td></td>
  </tr>
  <tr class="missing2">
    <td></td>
    <td></td>
    <!-- missing -->
  </tr>
</table>
`,
		);
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 3,
				col: 3,
				message: 'One missing column in a row',
				raw: '<tr class="missing1">',
			},
			{
				col: 3,
				line: 16,
				message: 'One missing column in a row',
				raw: '<tr class="missing2">',
				severity: 'warning',
			},
		]);
	});

	test('[consistent-table-row-length-009] [colspan][rowspan]', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`
<table>
  <tr class="missing">
    <th></th>
    <th colspan="3" rowspan="3"></th>
    <!-- missing -->
  </tr>
  <tr>
    <td></td>
    <td></td>
  </tr>
  <tr>
    <td></td>
    <td></td>
  </tr>
  <tr>
    <td></td>
    <td></td>
    <td></td>
    <td></td>
    <td></td>
  </tr>
</table>
`,
		);
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 3,
				col: 3,
				message: 'One missing column in a row',
				raw: '<tr class="missing">',
			},
		]);
	});

	test('[consistent-table-row-length-010] Overflow', async () => {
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
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 12,
				col: 9,
				message: 'Exceeds the number of available columns',
				raw: 'colspan="8"',
			},
			{
				severity: 'warning',
				line: 14,
				col: 3,
				message: 'One missing column in a row',
				raw: '<tr class="missing1">',
			},
			{
				severity: 'warning',
				line: 22,
				col: 5,
				message: 'Two extra columns in a row',
				raw: '<td class="extra1">',
			},
		]);
	});
});

describe('Edge Cases', () => {
	test('[consistent-table-row-length-011] Empty table', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`
<table>
</table>
`,
		);
		expect(violations).toStrictEqual([]);
	});

	test('[consistent-table-row-length-012] Table with thead/tbody/tfoot sections', async () => {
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

	test('[consistent-table-row-length-013] Table sections with mismatched columns', async () => {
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
    <tr class="missing">
      <td>Data 1</td>
      <td>Data 2</td>
    </tr>
  </tbody>
</table>
`,
		);
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 11,
				col: 5,
				message: 'One missing column in a row',
				raw: '<tr class="missing">',
			},
		]);
	});

	test('[consistent-table-row-length-014] Complex nested rowspan/colspan without overlap', async () => {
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

	test('[consistent-table-row-length-015] Colspan only table', async () => {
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

	test('[consistent-table-row-length-016] Rowspan only table - valid structure', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`
<table>
  <tr>
    <td rowspan="2">A</td>
    <td>B</td>
    <td>C</td>
  </tr>
  <tr>
    <td>D</td>
    <td>E</td>
  </tr>
</table>
`,
		);
		expect(violations).toStrictEqual([]);
	});

	test('[consistent-table-row-length-017] Rowspan only table - invalid structure', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`
<table>
  <tr>
    <td rowspan="3">A</td>
    <td>B</td>
    <td>C</td>
  </tr>
  <tr>
    <td>D</td>
    <td>E</td>
  </tr>
  <tr>
    <td>F</td>
    <td>G</td>
  </tr>
</table>
`,
		);
		// The table is conforming. HTML LS §4.9.12.1 Step 6 anchors each cell of the second and
		// third rows past the slot the `rowspan` still occupies, so every row is three slots wide
		// and every column has a cell anchored to it.
		// https://html.spec.whatwg.org/multipage/tables.html#forming-a-table
		expect(violations).toStrictEqual([]);
	});

	test('[consistent-table-row-length-018] Explicit default values (rowspan=1, colspan=1)', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`
<table>
  <tr>
    <td rowspan="1" colspan="1">A</td>
    <td>B</td>
  </tr>
  <tr>
    <td>C</td>
    <td>D</td>
  </tr>
</table>
`,
		);
		expect(violations).toStrictEqual([]);
	});

	test('[consistent-table-row-length-019] Large table with consistent structure', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`
<table>
  <tr>
    <td>1</td>
    <td>2</td>
    <td>3</td>
    <td>4</td>
  </tr>
  <tr>
    <td>5</td>
    <td>6</td>
    <td>7</td>
    <td>8</td>
  </tr>
  <tr>
    <td>9</td>
    <td>10</td>
    <td>11</td>
    <td>12</td>
  </tr>
  <tr>
    <td>13</td>
    <td>14</td>
    <td>15</td>
    <td>16</td>
  </tr>
  <tr>
    <td>17</td>
    <td>18</td>
    <td>19</td>
    <td>20</td>
  </tr>
</table>
`,
		);
		expect(violations).toStrictEqual([]);
	});

	test('[consistent-table-row-length-020] Table with tbody rowspan/colspan combinations', async () => {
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

	test('[consistent-table-row-length-021] Mixed valid and invalid rows', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`
<table>
  <tr>
    <td>A</td>
    <td>B</td>
    <td>C</td>
  </tr>
  <tr>
    <td rowspan="2">D</td>
    <td colspan="2">E</td>
  </tr>
  <tr>
    <td>F</td>
    <td>G</td>
  </tr>
  <tr class="extra">
    <td>H</td>
    <td>I</td>
    <td>J</td>
    <td>K</td>
  </tr>
</table>
`,
		);
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 20,
				col: 5,
				message: 'One extra column in a row',
				raw: '<td>',
			},
		]);
	});

	test('[consistent-table-row-length-022] Single cell table', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`
<table>
  <tr>
    <td>Single cell</td>
  </tr>
</table>
`,
		);
		expect(violations).toStrictEqual([]);
	});

	test('[consistent-table-row-length-023] Single row with colspan', async () => {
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
		// A single-row table always compares a row against its own width, so a `colspan` can
		// never disagree with the (self-derived) base column count. `no-empty-table-track`
		// reports the real table model error here (Step 20 — the four columns to the right of
		// the anchor have no cell anchored to them).
		expect(violations).toStrictEqual([]);
	});
});

describe('Table model errors', () => {
	test('[consistent-table-row-length-024] Colspan anchored past a rowspan continuation', async () => {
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
				severity: 'warning',
				line: 8,
				col: 9,
				message: 'Exceeds the number of available columns',
				raw: 'colspan="2"',
			},
		]);
	});

	test('[consistent-table-row-length-025] Rowspan reaching past the end of its row group', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`
<table>
  <tbody>
    <tr><td rowspan="3">Spanning cell</td></tr>
    <tr><td>Cell</td></tr>
  </tbody>
</table>
`,
		);
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 5,
				col: 9,
				message: 'One extra column in a row',
				raw: '<td>',
			},
		]);
	});

	test('[consistent-table-row-length-026] Overlap suppresses the other checks of the same table', async () => {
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

	test('[consistent-table-row-length-027] Row wider than the column markup', async () => {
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
		// HTML LS §4.9.12.1 Step 7 grows xwidth to fit the row, so exceeding the column markup is
		// not a table model error. nu-validator disagrees; that report is recorded as an
		// over-detection in `tests/external/snapshots/excluded-ids.json`. A
		// single-row table also always compares a row against its own width (see [consistent-table-row-length-023]),
		// so this could never fire here regardless.
		expect(violations).toStrictEqual([]);
	});
});

test('[consistent-table-row-length-028] a colspan with a plus sign spans as many columns', async () => {
	expect(
		(await mlRuleTest(rule, '<table><tr><td>1</td><td>2</td></tr><tr><td colspan="+2">a</td></tr></table>'))
			.violations,
	).toStrictEqual([]);
});

test('[consistent-table-row-length-029] a colspan that a component whose `as` attribute names the element may take for itself is not judged', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<table><tbody><tr><td /><td /></tr><tr><td /><C as="td" colSpan={3} /></tr></tbody></table>',
		{ parser: { '.*': '@markuplint/jsx-parser' } },
	);
	expect(violations).toStrictEqual([]);
});

test('[consistent-table-row-length-030] a colspan that a spread may override is not judged', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<table><tbody><tr><td /><td /></tr><tr><td /><td colSpan={3} {...props} /></tr></tbody></table>',
		{ parser: { '.*': '@markuplint/jsx-parser' } },
	);
	expect(violations).toStrictEqual([]);
});

test('[consistent-table-row-length-031] a colspan that is not written on the element a component stands for by its `as` attribute is not read as absent', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<table><tbody><tr><td /><td /><td /></tr><tr><td /><C as="td" /></tr></tbody></table>',
		{ parser: { '.*': '@markuplint/jsx-parser' } },
	);
	expect(violations).toStrictEqual([]);
});

test('[consistent-table-row-length-032] a colspan that a spread may set is not read as absent', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<table><tbody><tr><td /><td /><td /></tr><tr><td /><td {...props} /></tr></tbody></table>',
		{ parser: { '.*': '@markuplint/jsx-parser' } },
	);
	expect(violations).toStrictEqual([]);
});

test('[consistent-table-row-length-033] a colspan that is known only when it is rendered is not judged', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<table><tbody><tr><td /><td /></tr><tr><td colSpan={span} /></tr></tbody></table>',
		{ parser: { '.*': '@markuplint/jsx-parser' } },
	);
	expect(violations).toStrictEqual([]);
});

test.each([
	[
		'<table><tr><td>a</td><td>b</td></tr><tr><td>a</td><td>b</td></tr><tr><td>a</td><td>b</td></tr><tr class="x"><td>a</td></tr><tr><td>a</td></tr></table>',
		{ rule: true, nodeRule: [{ selector: '.x', rule: false }] },
		[{ severity: 'warning', message: 'One missing column in a row', line: 1, col: 124, raw: '<tr>' }],
	],
	[
		'<table><tr><td>a</td><td>b</td></tr><tr><td>a</td><td>b</td></tr><tr><td>a</td><td>b</td></tr><tr class="x"><td>a</td></tr><tr><td>a</td></tr></table>',
		{ rule: true, nodeRule: [{ selector: 'table', rule: false }] },
		[],
	],
	[
		'<table><tr><td>a</td></tr><tr><td>a</td></tr><tr><td>a</td></tr><tr><td>a</td><td class="x">b</td></tr><tr><td>a</td><td>b</td></tr></table>',
		{ rule: true, nodeRule: [{ selector: '.x', rule: false }] },
		[{ severity: 'warning', message: 'One extra column in a row', line: 1, col: 118, raw: '<td>' }],
	],
])(
	'[consistent-table-row-length-034] nodeRules turn the rule off for a row, a cell, or the table: %s %j',
	async (code, config, expected) => {
		const { violations } = await mlRuleTest(rule, code, config);
		expect(violations).toStrictEqual(expected);
	},
);

test.each([
	[
		'<table><tr><td>a</td><td>b</td></tr><tr><td>a</td><td>b</td></tr><tr><td>a</td><td>b</td></tr><tr class="x"><td>a</td></tr><tr><td>a</td></tr></table>',
		{ rule: false, nodeRule: [{ selector: 'table', rule: { severity: 'error' as const, reason: 'the reason' } }] },
		[
			{
				severity: 'error',
				message: 'One missing column in a row',
				reason: 'the reason',
				line: 1,
				col: 95,
				raw: '<tr class="x">',
			},
			{
				severity: 'error',
				message: 'One missing column in a row',
				reason: 'the reason',
				line: 1,
				col: 124,
				raw: '<tr>',
			},
		],
	],
	[
		'<table><tr><td>a</td><td>b</td></tr><tr><td>a</td><td>b</td></tr><tr><td>a</td><td>b</td></tr><tr class="x"><td>a</td></tr><tr><td>a</td></tr></table>',
		{
			rule: true,
			nodeRule: [
				{ selector: 'table', rule: { severity: 'error' as const } },
				{ selector: '.x', rule: { severity: 'info' as const } },
			],
		},
		[
			{ severity: 'info', message: 'One missing column in a row', line: 1, col: 95, raw: '<tr class="x">' },
			{ severity: 'error', message: 'One missing column in a row', line: 1, col: 124, raw: '<tr>' },
		],
	],
])(
	'[consistent-table-row-length-035] nodeRules for the table alone apply to its rows, with their severity and reason: %s %j',
	async (code, config, expected) => {
		const { violations } = await mlRuleTest(rule, code, config);
		expect(violations).toStrictEqual(expected);
	},
);

describe('a row whose cells the markup does not tell', () => {
	const jsx = '@markuplint/jsx-parser';
	const svelte = '@markuplint/svelte-parser';
	const vue = '@markuplint/vue-parser';
	const ejs = '@markuplint/ejs-parser';
	const TWO = '<tr><td>x</td><td>y</td></tr>';

	test.each([
		// What the code renders is not known
		[jsx, `<table><tbody><tr>{cells}</tr>${TWO}</tbody></table>`],
		[jsx, `<table><tbody><tr><Cells /></tr>${TWO}</tbody></table>`],
		[jsx, `<table><tbody><tr><td>a</td><>{cells}</></tr>${TWO}</tbody></table>`],
		[jsx, `<table><tbody><tr><td>a</td>{b && <td>b</td>}</tr>${TWO}</tbody></table>`],
		[jsx, `<table><tbody><tr>{a ? <td>a</td> : <td>b</td>}<td>c</td></tr>${TWO}</tbody></table>`],
		[jsx, `<table><tbody><tr>{xs.map(x => <td>{x}</td>)}</tr>${TWO}</tbody></table>`],
		[svelte, `<table><tbody><tr><td>a</td>{@render cells()}</tr>${TWO}</tbody></table>`],
		[svelte, `<table><tbody><tr><td>a</td>{#if a}{@render cells()}{/if}</tr>${TWO}</tbody></table>`],
		[ejs, `<table><tbody><tr><%- cells %></tr>${TWO}</tbody></table>`],
		[
			ejs,
			`<table><tbody><tr><td>a</td><% if (b) { %><td>b</td><% } else { %><td>c</td><% } %></tr>${TWO}</tbody></table>`,
		],
		// What the element is is not known
		[ejs, `<table><tbody>${TWO}<tr><td>a</td><td>b</td><t<%= c %>>c</t<%= c %>></tr></tbody></table>`],
		[vue, `<template><table><tbody><tr><td>a</td><slot /></tr>${TWO}</tbody></table></template>`],
		// How many times a loop repeats is not known
		[svelte, `<table><tbody><tr>{#each a as b}<td>a</td>{/each}</tr>${TWO}</tbody></table>`],
		[vue, `<template><table><tbody><tr><td v-for="a in b">a</td></tr>${TWO}</tbody></table></template>`],
		[
			vue,
			`<template><table><tbody><tr><template v-for="a in b"><td>a</td></template></tr>${TWO}</tbody></table></template>`,
		],
		// One of the branches has as many as the other row
		[svelte, `<table><tbody><tr><td>a</td>{#if a}<td>a</td>{:else}<td>b</td>{/if}</tr>${TWO}</tbody></table>`],
		[svelte, `<table><tbody><tr><td>a</td>{#if a}<td>a</td>{/if}</tr>${TWO}</tbody></table>`],
		[svelte, `<table><tbody><tr>{#if a}<td colspan="2">a</td>{:else}<td>b</td>{/if}</tr>${TWO}</tbody></table>`],
		[
			vue,
			`<template><table><tbody><tr><td v-if="a">a</td><td v-else>b</td><td>c</td></tr>${TWO}</tbody></table></template>`,
		],
		[
			vue,
			`<template><table><tbody><tr><td v-if="a">a</td><td>b</td><td>c</td></tr>${TWO}</tbody></table></template>`,
		],
		// The cell above may not be there, and the row below it is as wide as the cells above it make it
		[
			vue,
			`<template><table><tbody>${TWO}<tr><td v-if="a" rowspan="2">a</td><td>b</td><td>c</td></tr><tr><td>d</td></tr></tbody></table></template>`,
		],
		[
			ejs,
			`<table><tbody>${TWO}<tr><% if (a) { %><td rowspan="2">a</td><% } %><td>b</td></tr>${TWO}</tbody></table>`,
		],
		// How many columns the cell takes is not known
		[
			svelte,
			'<table><tbody><tr><td>x</td><td>y</td><td>z</td></tr><tr>{#if a}<td colspan={n}>a</td>{/if}<td>b</td></tr></tbody></table>',
		],
	])('[consistent-table-row-length-036] it is not judged when it may have as many: %s %s', async (parser, code) => {
		const { violations } = await mlRuleTest(rule, code, { parser: { '.*': parser } });
		expect(violations).toStrictEqual([]);
	});

	const THREE = '<tr><td>x</td><td>y</td><td>z</td></tr>';
	test.each([
		// No branch has enough
		[
			svelte,
			`<table><tbody>${THREE}<tr><td>a</td>{#if a}<td>a</td>{:else}<td>b</td>{/if}</tr></tbody></table>`,
			'One missing column in a row',
			54,
			'<tr>',
		],
		[
			svelte,
			`<table><tbody>${THREE}<tr>{#if a}<td>a</td>{/if}</tr></tbody></table>`,
			'Two missing columns in a row',
			54,
			'<tr>',
		],
		// What is certain is more than the other rows have
		[
			jsx,
			'<table><tbody><tr><td>x</td></tr><tr><td>a</td><td>b</td>{cells}</tr></tbody></table>',
			'One extra column in a row',
			48,
			'<td>',
		],
		[
			svelte,
			'<table><tbody><tr><td>x</td></tr><tr>{#if a}<td>a</td><td>b</td>{:else}<td>c</td><td>d</td>{/if}</tr></tbody></table>',
			'One extra column in a row',
			34,
			'<tr>',
		],
		// A row whose cells are not known does not tell how many the others need
		[
			svelte,
			`<table><thead><tr>{#each a as b}<th>a</th>{/each}</tr></thead><tbody>${TWO}<tr><td>a</td></tr></tbody></table>`,
			'One missing column in a row',
			99,
			'<tr>',
		],
		// A comment and a conditional comment are no cells
		[
			jsx,
			`<table><tbody>${TWO}<tr><td>a</td>{/* b */}</tr></tbody></table>`,
			'One missing column in a row',
			44,
			'<tr>',
		],
	])(
		'[consistent-table-row-length-037] it is judged when it cannot have as many: %s %s',
		async (parser, code, message, col, raw) => {
			const { violations } = await mlRuleTest(rule, code, { parser: { '.*': parser } });
			expect(violations).toStrictEqual([{ severity: 'warning', message, line: 1, col, raw }]);
		},
	);
});

describe('rows and blocks of a template language', () => {
	const jsx = '@markuplint/jsx-parser';
	const pug = '@markuplint/pug-parser';
	const svelte = '@markuplint/svelte-parser';
	const vue = '@markuplint/vue-parser';

	test.each([
		[
			vue,
			'<template><table><tbody><tr v-if="a"><td>1</td></tr><tr v-else><td>1</td><td>2</td></tr></tbody></table></template>',
		],
		[
			vue,
			'<template><table><tbody v-if="a"><tr><td>1</td></tr></tbody><tbody v-else><tr><td>1</td><td>2</td></tr></tbody></table></template>',
		],
		// The span reaches one of the two rows
		[
			vue,
			'<template><table><tbody><tr><td rowspan="2">1</td><td>2</td></tr><tr v-if="a"><td>3</td></tr><tr v-else><td>4</td></tr></tbody></table></template>',
		],
		[
			jsx,
			'<table><tbody><tr><td rowSpan="2">1</td><td>2</td></tr>{a ? <tr><td>3</td></tr> : <tr><td>4</td></tr>}</tbody></table>',
		],
		// The condition is the same one, which the markup does not tell
		[
			vue,
			'<template><table><tbody><tr v-if="a"><td rowspan="2">1</td><td>2</td></tr><tr v-else><td>1</td><td>2</td></tr><tr v-if="a"><td>3</td></tr><tr v-else><td>3</td><td>4</td></tr></tbody></table></template>',
		],
		[
			pug,
			'table\n  tbody\n    tr\n      th a\n    tr\n      case b\n        when 1\n          td c\n        default\n          td d',
		],
	])('[consistent-table-row-length-038] rows that are not rendered together: %s %j', async (parser, code) => {
		const { violations } = await mlRuleTest(rule, code, { parser: { '.*': parser } });
		expect(violations).toStrictEqual([]);
	});

	test.each([
		// Whatever is rendered beside it
		[
			vue,
			'<template><table><tbody><tr><td>1</td><td>2</td></tr><tr v-if="a"><td>3</td></tr><tr v-else><td>4</td><td>5</td></tr></tbody></table></template>',
			{ message: 'One missing column in a row', line: 1, col: 54, raw: '<tr v-if="a">' },
		],
		[
			jsx,
			'<table><tbody><tr><td>1</td><td>2</td></tr>{a ? <tr><td>3</td></tr> : <tr><td>4</td><td>5</td></tr>}</tbody></table>',
			{ message: 'One missing column in a row', line: 1, col: 49, raw: '<tr>' },
		],
		// The block renders what is written in it, once
		[
			svelte,
			'<table><tbody><tr><td>1</td></tr><tr>{#key a}<td>2</td><td>3</td>{/key}</tr></tbody></table>',
			{ message: 'One extra column in a row', line: 1, col: 56, raw: '<td>' },
		],
		[
			svelte,
			'<table><tbody><tr><td>1</td><td>2</td></tr><tr>{#key a}<td>3</td>{/key}</tr></tbody></table>',
			{ message: 'One missing column in a row', line: 1, col: 44, raw: '<tr>' },
		],
		[
			pug,
			'table\n  tbody\n    tr\n      th a\n    tr\n      case b\n        when 1\n          td c\n          td d\n        default\n          td e\n          td f',
			{ message: 'One extra column in a row', line: 5, col: 5, raw: 'tr' },
		],
	])(
		'[consistent-table-row-length-039] a row that differs in every render: %s %j',
		async (parser, code, violation) => {
			const { violations } = await mlRuleTest(rule, code, { parser: { '.*': parser } });
			expect(violations).toStrictEqual([{ severity: 'warning', ...violation }]);
		},
	);

	test('[consistent-table-row-length-040] a table with many ways to render its rows is judged', async () => {
		const pairs = (count: number) => '<tr v-if="a"><td>1</td></tr><tr v-else><td>1</td></tr>'.repeat(count);
		const code = (count: number) =>
			`<template><table><tbody><tr><td>1</td></tr><tr><td>1</td><td>2</td></tr>${pairs(count)}</tbody></table></template>`;
		const config = { parser: { '.*': vue } };
		expect((await mlRuleTest(rule, code(6), config)).violations).toStrictEqual([
			{ severity: 'warning', message: 'One extra column in a row', line: 1, col: 58, raw: '<td>' },
		]);
		const tbody = (count: number) => `<tbody>${pairs(count)}</tbody>`;
		const { violations } = await mlRuleTest(
			rule,
			`<template><table>${tbody(4)}${tbody(4)}<tbody><tr><td>1</td><td>2</td></tr></tbody></table></template>`,
			config,
		);
		expect(violations).toStrictEqual([
			{ severity: 'warning', message: 'One extra column in a row', line: 1, col: 501, raw: '<td>' },
		]);
	});
});

describe('Rows and cells of a template', () => {
	const svelte = { parser: { '.*': '@markuplint/svelte-parser' } };
	const vue = { parser: { '.*': '@markuplint/vue-parser' }, specs: { '.*': '@markuplint/vue-spec' } };
	const jsx = {
		parser: { '.*': '@markuplint/jsx-parser' },
		pretenders: [
			{
				selector: 'Row',
				as: { element: 'tr', contents: [{ element: 'th', contents: [] }, { slot: true as const }] },
			},
			{
				selector: 'Table',
				as: {
					element: 'div',
					contents: [
						{ element: 'table', contents: [{ element: 'tbody', contents: [{ slot: true as const }] }] },
					],
				},
			},
		],
	};

	test.each([
		// A cell that is not told, or that a condition or a loop may leave out or repeat
		['<table><tbody><tr><td /><td /></tr><tr><td />{cells}</tr></tbody></table>', jsx],
		['<table><tbody><tr><td /><td /></tr><tr><td /><Cell /></tr></tbody></table>', jsx],
		['<table><tbody><tr><td /><td /></tr><tr>{cells.map(cell => <td />)}</tr></tbody></table>', jsx],
		['<table><tbody><tr><td /><td /></tr><tr>{a ? <td /> : <td colSpan="2" />}<td /></tr></tbody></table>', jsx],
		[
			'<table><tbody><tr><td></td><td></td></tr><tr>{#if a}<td></td>{:else}<td></td>{/if}<td></td></tr></tbody></table>',
			svelte,
		],
		// A cell that such a row may have spans the next one
		['<table><tbody><tr><td /><td /></tr><tr><td />{cells}</tr><tr><td /></tr></tbody></table>', jsx],
		// A cell of the component
		['<table><tbody><tr><td /><td /></tr><Row><td /></Row></tbody></table>', jsx],
		// Rows of different branches
		['<table><tbody>{a ? <tr><td /></tr> : <tr><td /><td /></tr>}</tbody></table>', jsx],
		['<table>{a ? <tbody><tr><td /></tr></tbody> : <tbody><tr><td /><td /></tr></tbody>}</table>', jsx],
		['<table><tbody>{#if a}<tr><td></td></tr>{:else}<tr><td></td><td></td></tr>{/if}</tbody></table>', svelte],
		[
			'<table><tbody>{#if a}<tr><td></td><td rowspan="2"></td></tr>{:else}<tr><td rowspan="2"></td><td></td></tr>{/if}<tr><td></td></tr></tbody></table>',
			svelte,
		],
		[
			'<template><table><tbody><tr v-if="a"><td rowspan="2"></td><td></td></tr><tr v-else><td></td><td></td></tr></tbody></table></template>',
			vue,
		],
		['<table><tbody>{a ? <tr><td rowSpan="2" /><td /></tr> : <tr><td /></tr>}<tr><td /></tr></tbody></table>', jsx],
		[
			'<table><tbody>{#if a}<tr><td rowspan="2"></td><td></td><td></td></tr>{:else}<tr><td></td><td></td></tr>{/if}<tr><td></td><td></td></tr></tbody></table>',
			svelte,
		],
		// The number of rows between a cell and the last row is not told
		[
			'<table><tbody><tr><td rowspan="3"></td><td></td></tr>{#each a as b}<tr><td></td></tr>{/each}<tr><td></td><td></td></tr></tbody></table>',
			svelte,
		],
		// The rows of one item
		[
			'<table><tbody>{#each a as b}<tr><td rowspan="2"></td><td></td></tr><tr><td></td></tr>{/each}</tbody></table>',
			svelte,
		],
	])(
		'[consistent-table-row-length-044] the row has the columns of the rows that are rendered with it, or may have them: %s',
		async (source, options) => {
			const { violations } = await mlRuleTest(rule, source, options);
			expect(violations).toStrictEqual([]);
		},
	);

	test.each([
		[
			'<table><tbody><tr><td></td><td></td></tr>{#if a}<tr><td></td></tr>{/if}</tbody></table>',
			svelte,
			49,
			'One missing column in a row',
			'<tr>',
		],
		[
			'<table><tbody>{#if a}<tr><td></td></tr>{:else}<tr><td></td><td></td></tr>{/if}<tr><td></td><td></td></tr></tbody></table>',
			svelte,
			22,
			'One missing column in a row',
			'<tr>',
		],
		[
			'<table>{#if a}<thead><tr><td></td></tr></thead>{:else}<thead><tr><td></td><td></td></tr></thead>{/if}<tbody><tr><td></td><td class="b"></td></tr></tbody></table>',
			svelte,
			122,
			'One extra column in a row',
			'<td class="b">',
		],
		[
			'<table>{#if a}<tbody><tr><td></td></tr></tbody>{:else}<tbody><tr><td></td><td></td></tr><tr><td></td></tr></tbody>{/if}</table>',
			svelte,
			89,
			'One missing column in a row',
			'<tr>',
		],
		[
			'<table><tbody>{#each a as b}<tr><td rowspan="2"></td><td></td></tr><tr><td></td><td class="b"></td></tr>{/each}</tbody></table>',
			svelte,
			81,
			'One extra column in a row',
			'<td class="b">',
		],
		[
			'<table><tbody><tr><td rowspan="0"></td><td></td></tr>{#each a as b}<tr><td></td></tr>{/each}<tr><td></td><td class="b"></td></tr></tbody></table>',
			svelte,
			106,
			'One extra column in a row',
			'<td class="b">',
		],
		[
			'<table><tbody><tr><td /></tr><Row><td /></Row></tbody></table>',
			jsx,
			35,
			'One extra column in a row',
			'<td />',
		],
		['<Table><tr><td /><td /></tr><tr><td /></tr></Table>', jsx, 29, 'One missing column in a row', '<tr>'],
	])(
		'[consistent-table-row-length-045] the row has more or fewer columns than one that is rendered with it: %s',
		async (source, options, col, message, raw) => {
			const { violations } = await mlRuleTest(rule, source, options);
			expect(violations).toStrictEqual([{ severity: 'warning', line: 1, col, message, raw }]);
		},
	);

	test.each([
		[
			'<table><tbody><tr><td></td><td></td></tr><tr>{#if a}<td></td>{:else}<td class="b"></td>{/if}</tr></tbody></table>',
			42,
			'One missing column in a row',
			'<tr>',
		],
		[
			'<table><tbody><tr><td></td><td></td><td></td></tr><tr><td></td>{#if a}<td></td>{/if}</tr></tbody></table>',
			51,
			'One missing column in a row',
			'<tr>',
		],
		[
			'<table><tbody><tr><td></td></tr><tr>{#if a}<td></td><td class="a"></td>{:else}<td></td><td></td>{/if}</tr></tbody></table>',
			33,
			'One extra column in a row',
			'<tr>',
		],
		[
			'<table><tbody><tr><td></td></tr><tr>{#if a}<td colspan="2"></td>{:else}<td></td><td></td>{/if}</tr></tbody></table>',
			33,
			'One extra column in a row',
			'<tr>',
		],
		[
			'<table><tbody><tr><td></td></tr><tr><td></td><td class="b"></td>{#if a}<td></td>{/if}</tr></tbody></table>',
			46,
			'One extra column in a row',
			'<td class="b">',
		],
	])(
		'[consistent-table-row-length-046] the row has more or fewer columns in every branch: %s',
		async (source, col, message, raw) => {
			const { violations } = await mlRuleTest(rule, source, svelte);
			expect(violations).toStrictEqual([{ severity: 'warning', line: 1, col, message, raw }]);
		},
	);

	test.each([
		['<table><tr><td /></tr><tr><td /><td /></tr></table>', jsx, 33, 'One extra column in a row', '<td />'],
		['<table><tr><td /><td /></tr><Rows /><tr><td /></tr></table>', jsx, 37, 'One missing column in a row', '<tr>'],
		[
			'<table><tr><td /></tr><tbody><tr><td /><td /></tr></tbody></table>',
			jsx,
			40,
			'One extra column in a row',
			'<td />',
		],
		[
			'<table><thead><tr><td /></tr></thead><tr><td /><td /></tr></table>',
			jsx,
			48,
			'One extra column in a row',
			'<td />',
		],
		[
			'<table><tr><td></td></tr>{#if a}<tr><td></td><td class="b"></td></tr>{/if}</table>',
			svelte,
			46,
			'One extra column in a row',
			'<td class="b">',
		],
		[
			'<table>{#if a}<tr><td rowspan="2"></td><td></td></tr><tbody><tr><td></td><td></td></tr></tbody><tr><td></td></tr>{/if}</table>',
			svelte,
			96,
			'One missing column in a row',
			'<tr>',
		],
	])(
		'[consistent-table-row-length-047] a row that is written in the table itself is one of its rows: %s',
		async (source, options, col, message, raw) => {
			const { violations } = await mlRuleTest(rule, source, options);
			expect(violations).toStrictEqual([{ severity: 'warning', line: 1, col, message, raw }]);
		},
	);

	test.each([
		['<table><tr><td rowSpan="2" /><td /></tr><tr><td /></tr></table>', jsx],
		['<table>{a ? <tr><td /></tr> : <tr><td /><td /></tr>}</table>', jsx],
		['<table><tr><td /><td /></tr>{rows}<tr><td />{cells}</tr></table>', jsx],
		[
			'<table>{#if a}<tr><td rowspan="2"></td><td></td></tr>{:else}<tbody><tr><td></td><td></td></tr></tbody>{/if}{#if a}<tr><td></td></tr>{/if}</table>',
			svelte,
		],
		[
			'<table><tr><td rowspan="2"></td><td></td></tr>{#if a}<tbody><tr><td></td><td></td></tr></tbody>{/if}<tr><td></td></tr></table>',
			svelte,
		],
	])(
		'[consistent-table-row-length-048] the rows that are written in the table itself have the same number of columns, or may have: %s',
		async (source, options) => {
			const { violations } = await mlRuleTest(rule, source, options);
			expect(violations).toStrictEqual([]);
		},
	);

	test('[consistent-table-row-length-049] the rows before a tbody and those after it are of two groups, as in HTML', async () => {
		const source =
			'<table><tr><td></td></tr><tbody><tr><td></td></tr></tbody><tr><td></td><td></td></tr><tr><td></td><td></td></tr></table>';
		const violations = [72, 99].map(col => ({
			severity: 'warning',
			line: 1,
			col,
			message: 'One extra column in a row',
			raw: '<td>',
		}));
		expect((await mlRuleTest(rule, source)).violations).toStrictEqual(violations);
		expect((await mlRuleTest(rule, source, jsx)).violations).toStrictEqual(violations);
	});
});

test('[consistent-table-row-length-050] a row without a cell does not decide how many columns the others have', async () => {
	const svelte = { parser: { '.*': '@markuplint/svelte-parser' } };
	const source = '<table><tbody>{#if a}<tr><td></td></tr><tr></tr>{:else}<tr></tr>{/if}</tbody></table>';
	expect((await mlRuleTest(rule, source, svelte)).violations).toStrictEqual([]);
	const html = '<table><tr></tr><tr></tr><tr></tr><tr><td></td><td></td></tr><tr><td></td></tr></table>';
	expect((await mlRuleTest(rule, html)).violations).toStrictEqual([
		{ severity: 'warning', line: 1, col: 62, message: 'One missing column in a row', raw: '<tr>' },
	]);
});

describe('a cell in a condition that spans the rows below it', () => {
	const svelte = { parser: { '.*': '@markuplint/svelte-parser' } };

	test('[consistent-table-row-length-051] a row that is too narrow below each branch is reported', async () => {
		const source =
			'<table><tbody><tr><td></td><td></td><td></td></tr><tr><td></td>{#if a}<td rowspan="2"></td>{:else}<td></td>{/if}<td></td></tr><tr><td></td></tr></tbody></table>';
		expect((await mlRuleTest(rule, source, svelte)).violations).toStrictEqual([
			{ severity: 'warning', line: 1, col: 127, message: 'One missing column in a row', raw: '<tr>' },
		]);
	});

	test.each([
		'<table><tbody><tr><td></td><td></td></tr><tr>{#if a}<td rowspan="2"></td>{:else}<td></td>{/if}<td></td></tr><tr><td></td></tr></tbody></table>',
		'<table><tbody><tr><td></td><td></td></tr><tr>{#if a}<td rowspan="2"></td>{:else}<td></td>{/if}<td></td></tr><tr><td></td><td></td></tr></tbody></table>',
	])(
		'[consistent-table-row-length-052] a row that has the right number of columns below one of the branches is not: %s',
		async source => {
			const { violations } = await mlRuleTest(rule, source, svelte);
			expect(violations).toStrictEqual([]);
		},
	);

	test('[consistent-table-row-length-053] a row is not judged below more renders than are told apart, which are 64', async () => {
		const cells = (count: number) =>
			Array.from({ length: count }, (_, i) => `{#if a}<td rowspan="2" colspan="${2 ** i}"></td>{/if}`).join('');
		const lines = async (count: number) => {
			const source = `<table>\n<thead><tr><th colspan="99"></th></tr></thead>\n<tr>${cells(count)}</tr>\n<tr><td></td>{#if b}<td></td>{/if}</tr>\n</table>`;
			const { violations } = await mlRuleTest(rule, source, svelte);
			return violations.map(({ line, message }) => [line, message]);
		};
		expect(await lines(5)).toStrictEqual([
			[3, '68 missing columns in a row'],
			[4, '66 missing columns in a row'],
		]);
		expect(await lines(6)).toStrictEqual([[3, '36 missing columns in a row']]);
	});
});

describe('the branches of a template language', () => {
	const lint = async (rows: string) =>
		(
			await mlRuleTest(rule, `<table><tbody>${rows}</tbody></table>`, {
				parser: { '.*': '@markuplint/ejs-parser' },
			})
		).violations;
	const two = '<tr><td>1</td><td>2</td></tr>';

	test.each([
		`<% if (a) { %>${two}<% } else { %><tr><td colspan="2">b</td></tr><% } %>${two}`,
		`<tr><% if (a) { %><td>b</td><% } else { %><td>c</td><% } %><td>d</td></tr>${two}`,
		`<tr><% if (a) { %><td class="b"><% } else { %><td><% } %>c</td><td>d</td></tr>${two}`,
		`<tr><td>a</td><% if (a) { %><td>b</td><% } %></tr>${two}`,
		`<tr><% for (const a of b) { %><td>c</td><% } %></tr>${two}`,
	])('[consistent-table-row-length-041] each render may have rows of one length: %s', async rows => {
		expect(await lint(rows)).toStrictEqual([]);
	});

	test('[consistent-table-row-length-042] a row that is shorter whichever branch is rendered', async () => {
		expect(await lint(`${two}<tr><% if (a) { %><td>b</td><% } else { %><td>c</td><% } %></tr>`)).toStrictEqual([
			{ severity: 'warning', message: 'One missing column in a row', line: 1, col: 44, raw: '<tr>' },
		]);
	});
});

test('[consistent-table-row-length-043] rows that are children of the table, and those of a `tbody` after them', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<table><tr><td>1</td><td>2</td></tr><tr><td>3</td></tr><tbody><tr><td>4</td></tr></tbody></table>',
		{ parser: { '.*': '@markuplint/jsx-parser' } },
	);
	expect(violations).toStrictEqual([
		{ severity: 'warning', message: 'One missing column in a row', line: 1, col: 37, raw: '<tr>' },
		{ severity: 'warning', message: 'One missing column in a row', line: 1, col: 63, raw: '<tr>' },
	]);
});

describe('an expression that renders the cells in it or nothing', () => {
	const three = '<tr><td>1</td><td>2</td><td>3</td></tr>';
	const lint = async (language: string, row: string) =>
		(
			await mlRuleTest(rule, `<table><tbody>${three}${row}</tbody></table>`, {
				parser: { '.*': `@markuplint/${language}-parser` },
			})
		).violations;

	test.each([
		['jsx', '<tr>{a && <td>4</td>}<td>5</td></tr>'],
		['jsx', '<tr>{a && b && <td>4</td>}<td>5</td></tr>'],
		['jsx', '<tr>{a ? <td>4</td> : null}<td>5</td></tr>'],
		['astro', '<tr>{a && <td>4</td>}<td>5</td></tr>'],
		['svelte', '<tr>{#if a}<td>4</td>{/if}<td>5</td></tr>'],
	])('[consistent-table-row-length-054] the row is too short with the cells: %s: %s', async (language, row) => {
		expect(await lint(language, row)).toStrictEqual([
			{ severity: 'warning', message: 'One missing column in a row', line: 1, col: 54, raw: '<tr>' },
		]);
	});

	test.each([
		['jsx', '<tr>{a && <><td>4</td><td>5</td></>}<td>6</td></tr>'],
		['jsx', '<tr>{a && [<td>4</td>, <td>5</td>]}<td>6</td></tr>'],
		['jsx', '<tr>{a && xs.map(x => <td>4</td>)}<td>5</td></tr>'],
		['jsx', '<tr>{a && [<td>4</td>, cells]}<td>5</td></tr>'],
		['astro', '<tr>{a && <><td>4</td><td>5</td></>}<td>6</td></tr>'],
		['astro', '<tr>{a && [<td>4</td>, cells]}<td>5</td></tr>'],
	])(
		'[consistent-table-row-length-055] the row may have the right length with them: %s: %s',
		async (language, row) => {
			expect(await lint(language, row)).toStrictEqual([]);
		},
	);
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
		['vue', '<template><table><tr v-html="a"></tr><tr><td></td></tr></table></template>'],
		['jsx', '<table><tr>{a ? <td colSpan="2">a</td> : <><td/><td/></>}</tr><tr><td>c</td><td>d</td></tr></table>'],
	])(
		'[consistent-table-row-length-056] nothing is reported of what the markup does not tell (%s: %s)',
		async (language, code) => {
			expect(await lint(language, code)).toStrictEqual([]);
		},
	);

	test.each([
		[
			'jsx',
			'<table><tr>{a ? <td>a</td> : <td>b</td>}</tr><tr><td>c</td><td>d</td></tr></table>',
			[{ severity: 'warning', line: 1, col: 60, message: 'One extra column in a row', raw: '<td>' }],
		],
		[
			'jsx',
			'<table><tr>{a ? <td colSpan="3">a</td> : <><td/><td/><td/></>}</tr><tr><td>c</td><td>d</td></tr></table>',
			[{ severity: 'warning', line: 1, col: 68, message: 'One missing column in a row', raw: '<tr>' }],
		],
		[
			'astro',
			'<table><tr>{a ? <td>a</td> : <td>b</td>}</tr><tr><td>c</td><td>d</td></tr></table>',
			[{ severity: 'warning', line: 1, col: 60, message: 'One extra column in a row', raw: '<td>' }],
		],
	])(
		'[consistent-table-row-length-057] what the markup tells is reported, whatever is in code beside it (%s: %s)',
		async (language, code, expected) => {
			expect(await lint(language, code)).toStrictEqual(expected);
		},
	);
});
