import { mlRuleTest } from 'markuplint';
import { test, expect, describe } from 'vitest';

import rule from './index.js';

describe('Basic', () => {
	test('[no-table-cell-overlap-001] Overlap', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`
<table>
  <tr>
    <td></td>
    <td></td>
    <td rowspan="5"></td>
    <td></td>
    <td></td>
  </tr>
  <tr>
    <td></td>
    <td></td>
    <td></td>
    <td></td>
  </tr>
  <tr>
    <td colspan="5"></td>
  </tr>
  <tr>
    <td></td>
    <td></td>
    <td></td>
    <td></td>
  </tr>
  <tr>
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
				severity: 'error',
				line: 2,
				col: 1,
				message: '"rowspan" and "colspan" are causing cell overlap',
				raw: '<table>',
			},
		]);
	});

	test('[no-table-cell-overlap-002] a table in the content of a template is checked', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<template><table><tr><td></td><td rowspan="2"></td></tr><tr><td colspan="2"></td></tr></table></template>',
		);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 11,
				message: '"rowspan" and "colspan" are causing cell overlap',
				raw: '<table>',
			},
		]);
	});

	test('[no-table-cell-overlap-003] Overlap suppresses the other checks of the same table', async () => {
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
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 2,
				col: 1,
				message: '"rowspan" and "colspan" are causing cell overlap',
				raw: '<table>',
			},
		]);
	});
});

describe('Valid', () => {
	test('[no-table-cell-overlap-004] User reported case - table with rowspan and colspan', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`
<table aria-label="テーブルのテストです">
  <tr>
      <th rowspan="2">縦2行分</th>
      <th colspan="2">横2列分</th>
  </tr>
  <tr>
      <th>1</th>
      <th>2</th>
  </tr>
</table>
`,
		);
		expect(violations).toStrictEqual([]);
	});

	test('[no-table-cell-overlap-005] Empty table', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`
<table>
</table>
`,
		);
		expect(violations).toStrictEqual([]);
	});

	test('[no-table-cell-overlap-006] Complex nested rowspan/colspan without overlap', async () => {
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

	test('[no-table-cell-overlap-007] Rowspan only table - valid structure', async () => {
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

	test('[no-table-cell-overlap-008] Table with tbody rowspan/colspan combinations', async () => {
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
});

test('[no-table-cell-overlap-009] the names of the attributes are shown as written with locale ja', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<template><table><tr><td></td><td rowspan="2"></td></tr><tr><td colspan="2"></td></tr></table></template>',
		undefined,
		false,
		'ja',
	);

	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 11,
			message: '「rowspan」「colspan」がセルの交差を引き起こしています',
			raw: '<table>',
		},
	]);
});

test('[no-table-cell-overlap-010] a table with a span that a spread may override is not judged', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<table><tbody><tr><td>a</td><td rowSpan="2" {...p}>b</td></tr><tr><td colSpan="2">c</td></tr></tbody></table>',
		{ parser: { '.*': '@markuplint/jsx-parser' } },
	);
	expect(violations).toStrictEqual([]);
});

test('[no-table-cell-overlap-011] a table with a cell whose span is not written but a spread may set is not judged', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<table><tbody><tr><td {...p}>a</td><td rowSpan="2">b</td></tr><tr><td colSpan="2">c</td></tr></tbody></table>',
		{ parser: { '.*': '@markuplint/jsx-parser' } },
	);
	expect(violations).toStrictEqual([]);
});

test('[no-table-cell-overlap-012] nodeRules turn the rule off for a table', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<table class="x"><tr><td></td><td rowspan="2"></td></tr><tr><td colspan="2"></td></tr></table><table><tr><td></td><td rowspan="2"></td></tr><tr><td colspan="2"></td></tr></table>',
		{ rule: true, nodeRule: [{ selector: '.x', rule: false }] },
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			message: '"rowspan" and "colspan" are causing cell overlap',
			line: 1,
			col: 95,
			raw: '<table>',
		},
	]);
});

test.each([
	// The cells that would overlap are in rows that are not rendered together
	[
		'<tr v-if="a"><td>1</td><td rowspan="2">2</td></tr><tr v-else><td>1</td><td>2</td></tr><tr v-if="b"><td colspan="2">3</td></tr><tr v-else><td>3</td></tr>',
		[],
	],
	[
		'<tr><td>1</td><td rowspan="2">2</td></tr><tr v-if="a"><td>3</td></tr><tr v-else><td colspan="2">3</td></tr>',
		[
			{
				severity: 'error',
				message: '"rowspan" and "colspan" are causing cell overlap',
				line: 1,
				col: 11,
				raw: '<table>',
			},
		],
	],
])('[no-table-cell-overlap-013] each render has rows of its own: %s', async (rows, expected) => {
	const { violations } = await mlRuleTest(rule, `<template><table><tbody>${rows}</tbody></table></template>`, {
		parser: { '.*': '@markuplint/vue-parser' },
	});
	expect(violations).toStrictEqual(expected);
});

describe('the branches of a template language have cells of their own', () => {
	const above = '<tr><td>1</td><td rowspan="2">2</td></tr>';
	const lint = async (row: string) =>
		(
			await mlRuleTest(rule, `<table><tbody>${above}${row}</tbody></table>`, {
				parser: { '.*': '@markuplint/ejs-parser' },
			})
		).violations;

	test.each([
		'<tr><% if (a) { %><td>3</td><% } else { %><td>4</td><% } %></tr>',
		// Too many ways for the cells to be told apart
		'<tr><% if (a) { %><td>3</td><% } else { %><td>4</td><% } %><td colspan="2">5</td></tr>'.repeat(7),
	])('[no-table-cell-overlap-014] none overlaps: %s', async row => {
		expect(await lint(row)).toStrictEqual([]);
	});

	test('[no-table-cell-overlap-015] one overlaps whichever branch is rendered', async () => {
		expect(
			await lint('<tr><% if (a) { %><td colspan="2">3</td><% } else { %><td colspan="3">4</td><% } %></tr>'),
		).toStrictEqual([
			{
				severity: 'error',
				message: '"rowspan" and "colspan" are causing cell overlap',
				line: 1,
				col: 1,
				raw: '<table>',
			},
		]);
	});
});
