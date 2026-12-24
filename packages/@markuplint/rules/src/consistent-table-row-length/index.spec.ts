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
		'[consistent-table-row-length-034] the row has the columns of the rows that are rendered with it, or may have them: %s',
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
		'[consistent-table-row-length-035] the row has more or fewer columns than one that is rendered with it: %s',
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
			'<table><tbody><tr><td></td></tr><tr>{#if a}<td></td><td class="a"></td>{:else}<td></td><td></td>{/if}</tr></tbody></table>',
			53,
			'One extra column in a row',
			'<td class="a">',
		],
		[
			'<table><tbody><tr><td></td></tr><tr>{#if a}<td colspan="2"></td>{:else}<td></td><td></td>{/if}</tr></tbody></table>',
			48,
			'Exceeds the number of available columns',
			'colspan="2"',
		],
		[
			'<table><tbody><tr><td></td></tr><tr><td></td><td class="b"></td>{#if a}<td></td>{/if}</tr></tbody></table>',
			46,
			'One extra column in a row',
			'<td class="b">',
		],
	])(
		'[consistent-table-row-length-036] the row has more or fewer columns in every branch: %s',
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
		'[consistent-table-row-length-037] a row that is written in the table itself is one of its rows: %s',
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
		'[consistent-table-row-length-038] the rows that are written in the table itself have the same number of columns, or may have: %s',
		async (source, options) => {
			const { violations } = await mlRuleTest(rule, source, options);
			expect(violations).toStrictEqual([]);
		},
	);

	test('[consistent-table-row-length-039] the rows before a tbody and those after it are of two groups, as in HTML', async () => {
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
