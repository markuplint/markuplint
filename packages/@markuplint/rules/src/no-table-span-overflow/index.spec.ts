import { mlRuleTest } from 'markuplint';
import { test, expect, describe } from 'vitest';

import rule from './index.js';

describe('Basic', () => {
	test('[no-table-span-overflow-001] Overflow', async () => {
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
				severity: 'error',
				line: 5,
				col: 11,
				message: 'Exceeds the number of available rows',
				raw: 'rowspan="3"',
			},
		]);
	});

	test('[no-table-span-overflow-002] Rowspan reaching past the end of its row group', async () => {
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
				severity: 'error',
				line: 4,
				col: 13,
				message: 'Exceeds the number of available rows',
				raw: 'rowspan="3"',
			},
		]);
	});
});

describe('Trees', () => {
	test('[no-table-span-overflow-003] a table in the content of a template is checked', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`
<template>
<table>
  <tbody>
    <tr><td rowspan="3">Spanning cell</td></tr>
    <tr><td>Cell</td></tr>
  </tbody>
</table>
</template>
`,
		);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 5,
				col: 13,
				message: 'Exceeds the number of available rows',
				raw: 'rowspan="3"',
			},
		]);
	});
});

describe('Valid', () => {
	test('[no-table-span-overflow-004] Empty table', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`
<table>
</table>
`,
		);
		expect(violations).toStrictEqual([]);
	});

	test('[no-table-span-overflow-005] Table with thead/tbody/tfoot sections', async () => {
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

	test('[no-table-span-overflow-006] Rowspan only table - valid structure', async () => {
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

	test('[no-table-span-overflow-007] Table with tbody rowspan/colspan combinations', async () => {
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

	test('[no-table-span-overflow-008] Overlap suppresses the other checks of the same table', async () => {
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

test('[no-table-span-overflow-009] a rowspan prop that a component whose `as` attribute names the cell may take for itself is not judged', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<table><tbody><tr><A as="td" rowSpan="3">a</A></tr></tbody></table>',
		{ parser: { '.*': '@markuplint/jsx-parser' } },
	);
	expect(violations).toStrictEqual([]);
});

test('[no-table-span-overflow-010] a rowspan that a spread after it may override is not judged', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<table><tbody><tr><td rowSpan="3" {...props}>a</td></tr></tbody></table>',
		{ parser: { '.*': '@markuplint/jsx-parser' } },
	);
	expect(violations).toStrictEqual([]);
});

describe('Rows of a template', () => {
	const svelte = { parser: { '.*': '@markuplint/svelte-parser' } };
	const jsx = { parser: { '.*': '@markuplint/jsx-parser' } };

	test.each([
		['<table><tbody><tr><td rowSpan="2" /></tr>{rows}</tbody></table>', jsx],
		['<table><tbody><tr><td rowSpan="2" /></tr><Rows /></tbody></table>', jsx],
		['<table><tbody><tr><td rowSpan="3" /></tr>{rows.map(row => <tr><td /></tr>)}</tbody></table>', jsx],
		['<table><tbody><tr><td rowspan="2"></td></tr>{#if a}<tr><td></td></tr>{/if}</tbody></table>', svelte],
		['<table><tbody><tr><td rowspan="3"></td></tr>{#each a as b}<tr><td></td></tr>{/each}</tbody></table>', svelte],
		['<table><tbody>{#each a as b}<tr><td rowspan="2"></td></tr><tr><td></td></tr>{/each}</tbody></table>', svelte],
	])('[no-table-span-overflow-011] there may be a row for the cell to span: %s', async (source, options) => {
		const { violations } = await mlRuleTest(rule, source, options);
		expect(violations).toStrictEqual([]);
	});

	test.each([
		['<table><tbody>{#each a as b}<tr><td rowspan="2"></td></tr>{/each}</tbody></table>', 37, 'rowspan="2"'],
		[
			'<table><tbody>{#each a as b}<tr><td rowspan="2"></td></tr>{/each}</tbody><tbody><tr><td></td></tr></tbody></table>',
			37,
			'rowspan="2"',
		],
		[
			'<table><tbody>{#if a}<tr><td rowspan="2"></td></tr>{:else}<tr><td></td></tr>{/if}</tbody></table>',
			30,
			'rowspan="2"',
		],
		[
			'<table><tbody><tr><td rowspan="3"></td></tr>{#if a}<tr><td></td></tr>{/if}</tbody></table>',
			23,
			'rowspan="3"',
		],
	])('[no-table-span-overflow-012] there are too few rows for the cell in any case: %s', async (source, col, raw) => {
		const { violations } = await mlRuleTest(rule, source, svelte);
		expect(violations).toStrictEqual([
			{ severity: 'error', line: 1, col, message: 'Exceeds the number of available rows', raw },
		]);
	});

	test.each([
		[
			'<table><tbody><tr>{#each a as b}<td rowspan="3"></td>{/each}</tr></tbody></table>',
			svelte,
			37,
			'rowspan="3"',
		],
		[
			'<table><tbody><tr><td></td>{#if a}<td rowspan="2"></td>{/if}</tr></tbody></table>',
			svelte,
			39,
			'rowspan="2"',
		],
		['<table><tbody><tr>{cells}<td rowSpan="2" /></tr></tbody></table>', jsx, 30, 'rowSpan="2"'],
	])(
		'[no-table-span-overflow-013] a cell that may be left out or repeated, or whose column is not told, has too few rows: %s',
		async (source, options, col, raw) => {
			const { violations } = await mlRuleTest(rule, source, options);
			expect(violations).toStrictEqual([
				{ severity: 'error', line: 1, col, message: 'Exceeds the number of available rows', raw },
			]);
		},
	);

	test.each([
		['<table><tr><td rowSpan="3" /></tr><tr><td /></tr></table>', jsx, 16, 'rowSpan="3"'],
		['<table><tr><td rowSpan="2" /></tr><tbody><tr><td /></tr></tbody></table>', jsx, 16, 'rowSpan="2"'],
		[
			'<table><tr><td rowSpan="2" /></tr><tbody><tr><td /></tr></tbody><tr><td /></tr></table>',
			jsx,
			16,
			'rowSpan="2"',
		],
		[
			'<table>{#if a}<tr><td rowspan="2"></td></tr><tbody><tr><td></td></tr></tbody><tr><td></td></tr>{/if}</table>',
			svelte,
			23,
			'rowspan="2"',
		],
	])(
		'[no-table-span-overflow-014] a cell of a row that is written in the table itself reaches past the rows before the next row group: %s',
		async (source, options, col, raw) => {
			const { violations } = await mlRuleTest(rule, source, options);
			expect(violations).toStrictEqual([
				{ severity: 'error', line: 1, col, message: 'Exceeds the number of available rows', raw },
			]);
		},
	);

	test.each([
		['<table><tr><td rowSpan="2" /></tr><tr><td /></tr></table>', jsx],
		['<table><tr><td rowSpan="3" /></tr>{rows}</table>', jsx],
		[
			'<table><tr><td rowspan="2"></td></tr>{#if a}<tbody><tr><td></td></tr></tbody>{/if}<tr><td></td></tr></table>',
			svelte,
		],
		[
			'<table>{#if a}<tr><td rowspan="2"></td></tr>{:else}<tbody><tr><td></td></tr></tbody>{/if}<tr><td></td></tr></table>',
			svelte,
		],
	])(
		'[no-table-span-overflow-015] a cell of a row that is written in the table itself has enough rows, or may have: %s',
		async (source, options) => {
			const { violations } = await mlRuleTest(rule, source, options);
			expect(violations).toStrictEqual([]);
		},
	);
});
