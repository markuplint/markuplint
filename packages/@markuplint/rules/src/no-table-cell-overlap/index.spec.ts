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

describe('Rows of a template', () => {
	const svelte = { parser: { '.*': '@markuplint/svelte-parser' } };
	const vue = { parser: { '.*': '@markuplint/vue-parser' }, specs: { '.*': '@markuplint/vue-spec' } };
	const jsx = {
		parser: { '.*': '@markuplint/jsx-parser' },
		pretenders: [
			{ selector: 'Table', as: { element: 'div', slots: [{ element: 'tbody' }] } },
			{
				selector: 'Rows',
				as: {
					element: '#fragment',
					contents: [{ element: 'tr', contents: [{ element: 'td', contents: [] }] }],
				},
			},
		],
	};
	const message = '"rowspan" and "colspan" are causing cell overlap';

	test.each([
		[
			'<table><tbody>{#if a}<tr><td></td><td rowspan="2"></td></tr>{:else}<tr><td colspan="2"></td></tr>{/if}</tbody></table>',
			svelte,
		],
		[
			'<template><table><tbody><tr v-if="a"><td></td><td rowspan="2"></td></tr><tr v-else><td colspan="2"></td></tr></tbody></table></template>',
			vue,
		],
		['<table><tbody>{a ? <tr><td /><td rowSpan="2" /></tr> : <tr><td colSpan="2" /></tr>}</tbody></table>', jsx],
	])('[no-table-cell-overlap-016] a cell does not span a row of another branch: %s', async (source, options) => {
		const { violations } = await mlRuleTest(rule, source, options);
		expect(violations).toStrictEqual([]);
	});

	test.each([
		'<table><tbody>{#if a}<tr><td></td><td rowspan="2"></td></tr><tr><td colspan="2"></td></tr>{/if}</tbody></table>',
		'<table><tbody>{#if a}<tr><td></td><td rowspan="2"></td></tr>{/if}<tr><td colspan="2"></td></tr></tbody></table>',
		'<table><tbody>{#each a as b}<tr><td></td><td rowspan="2"></td></tr><tr><td colspan="2"></td></tr>{/each}</tbody></table>',
		'<table><tbody><tr><td></td><td rowspan="2"></td></tr>{#if a}<tr><td colspan="2"></td></tr>{:else}<tr><td></td></tr>{/if}</tbody></table>',
		'<table><tbody><tr><td></td><td rowspan="0"></td></tr>{#each a as b}<tr><td></td></tr>{/each}<tr><td colspan="2"></td></tr></tbody></table>',
	])('[no-table-cell-overlap-017] a cell spans a row that is rendered with it: %s', async source => {
		const { violations } = await mlRuleTest(rule, source, svelte);
		expect(violations).toStrictEqual([{ severity: 'error', line: 1, col: 1, message, raw: '<table>' }]);
	});

	test.each([
		'<table><tbody><tr><td></td><td rowspan="3"></td></tr>{#each a as b}<tr><td></td></tr>{/each}<tr><td colspan="2"></td></tr></tbody></table>',
		'<table><tbody><tr><td></td><td rowspan="2"></td></tr>{#if a}{#if b}<tr><td></td></tr>{/if}{/if}{#if c}<tr><td colspan="2"></td></tr>{/if}</tbody></table>',
		'<table><tbody><tr>{#if a}<td></td>{/if}<td rowspan="2"></td></tr><tr><td colspan="2"></td></tr></tbody></table>',
	])('[no-table-cell-overlap-018] what a cell spans is not told: %s', async source => {
		const { violations } = await mlRuleTest(rule, source, svelte);
		expect(violations).toStrictEqual([]);
	});

	test('[no-table-cell-overlap-019] the rows that a component renders are rows of the table', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<table><tbody><tr><td /><td rowSpan="3" /></tr><Rows /><tr><td colSpan="2" /></tr></tbody></table>',
			jsx,
		);
		expect(violations).toStrictEqual([{ severity: 'error', line: 1, col: 1, message, raw: '<table>' }]);
		expect(
			(
				await mlRuleTest(
					rule,
					'<table><tbody><tr><td /><td rowSpan="2" /></tr><Rows /><tr><td colSpan="2" /></tr></tbody></table>',
					jsx,
				)
			).violations,
		).toStrictEqual([]);
	});

	test.each([
		[
			'<table><tbody><tr><td></td><td rowspan="2"></td>{#if a}<td></td>{/if}</tr><tr><td colspan="2"></td></tr></tbody></table>',
			svelte,
		],
		[
			'<table><tbody><tr><td></td><td rowspan="2"></td></tr><tr><td colspan="2"></td>{#each a as b}<td></td>{/each}</tr></tbody></table>',
			svelte,
		],
		[
			'<table><tbody><tr>{#if a}<td class="a"></td>{:else}<td></td>{/if}<td rowspan="2"></td></tr><tr><td colspan="2"></td></tr></tbody></table>',
			svelte,
		],
		['<table><tbody><tr><td /><td rowSpan="2" />{cells}</tr><tr><td colSpan="2" /></tr></tbody></table>', jsx],
	])('[no-table-cell-overlap-020] the overlap does not depend on what is not told: %s', async (source, options) => {
		const { violations } = await mlRuleTest(rule, source, options);
		expect(violations).toStrictEqual([{ severity: 'error', line: 1, col: 1, message, raw: '<table>' }]);
	});

	test('[no-table-cell-overlap-021] the rows that are written in the table itself are in one row group, which ends at a tbody', async () => {
		const source = '<table><tr><td /><td rowSpan="2" /></tr><tr><td colSpan="2" /></tr></table>';
		expect((await mlRuleTest(rule, source, jsx)).violations).toStrictEqual([
			{ severity: 'error', line: 1, col: 1, message, raw: '<table>' },
		]);
		const ended =
			'<table><tr><td /><td rowSpan="2" /></tr><tbody><tr><td /></tr></tbody><tr><td colSpan="2" /></tr></table>';
		expect((await mlRuleTest(rule, ended, jsx)).violations).toStrictEqual([]);
	});

	test('[no-table-cell-overlap-022] a cell that overlaps one of each branch above it overlaps in every render', async () => {
		const below = (branch: string) =>
			`<table><tbody><tr><td></td>{#if a}<td rowspan="2"></td>{:else}${branch}{/if}</tr><tr><td colspan="2"></td></tr></tbody></table>`;
		expect((await mlRuleTest(rule, below('<td colspan="2" rowspan="2"></td>'), svelte)).violations).toStrictEqual([
			{ severity: 'error', line: 1, col: 1, message, raw: '<table>' },
		]);
		expect((await mlRuleTest(rule, below('<td colspan="2"></td>'), svelte)).violations).toStrictEqual([]);
	});
});
