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
