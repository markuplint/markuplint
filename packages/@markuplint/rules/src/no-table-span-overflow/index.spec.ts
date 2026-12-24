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

test.each([
	[
		'<table><tr><td class="x" rowspan="2">a</td><td rowspan="2">b</td></tr></table>',
		{ rule: true, nodeRule: [{ selector: '.x', rule: false }] },
		[{ severity: 'error', message: 'Exceeds the number of available rows', line: 1, col: 48, raw: 'rowspan="2"' }],
	],
	[
		'<table><tr><td rowspan="2">a</td></tr></table>',
		{ rule: true, nodeRule: [{ selector: 'table', rule: false }] },
		[],
	],
	[
		'<table><tr><td rowspan="2">a</td></tr></table>',
		{ rule: false, nodeRule: [{ selector: 'table', rule: { severity: 'info' as const } }] },
		[{ severity: 'info', message: 'Exceeds the number of available rows', line: 1, col: 16, raw: 'rowspan="2"' }],
	],
])(
	'[no-table-span-overflow-011] nodeRules turn the rule off for a cell or the table: %s %j',
	async (code, config, expected) => {
		const { violations } = await mlRuleTest(rule, code, config);
		expect(violations).toStrictEqual(expected);
	},
);

describe('rows that the markup does not tell', () => {
	const jsx = '@markuplint/jsx-parser';
	const svelte = '@markuplint/svelte-parser';
	const vue = '@markuplint/vue-parser';
	const ejs = '@markuplint/ejs-parser';

	test.each([
		[jsx, '<table><tbody><tr><td rowSpan="2">a</td></tr>{rows}</tbody></table>'],
		[jsx, '<table><tbody><tr><td rowSpan="2">a</td></tr><Row /></tbody></table>'],
		[jsx, '<table><tbody><tr><td rowSpan="3">a</td></tr>{xs.map(x => <tr><td>{x}</td></tr>)}</tbody></table>'],
		[svelte, '<table><tbody><tr><td rowspan="2">a</td></tr>{#if a}<tr><td>a</td></tr>{/if}</tbody></table>'],
		[
			svelte,
			'<table><tbody><tr><td rowspan="3">a</td></tr>{#each a as b}<tr><td>a</td></tr>{/each}</tbody></table>',
		],
		[
			vue,
			'<template><table><tbody><tr v-for="(a, i) in b"><td v-if="i === 0" rowspan="3">a</td><td>b</td></tr></tbody></table></template>',
		],
		[ejs, '<table><tr><td rowspan="2">a</td></tr><%- rows %></table>'],
	])('[no-table-span-overflow-012] a row that follows may take the span: %s %s', async (parser, code) => {
		const { violations } = await mlRuleTest(rule, code, { parser: { '.*': parser } });
		expect(violations).toStrictEqual([]);
	});

	test.each([
		// The last time that the loop repeats, no row follows
		[
			svelte,
			'<table><tbody>{#each a as b}<tr><td rowspan="2">a</td></tr>{/each}</tbody></table>',
			37,
			'rowspan="2"',
		],
		[jsx, '<table><tbody>{rows}<tr><td rowSpan="2">a</td></tr></tbody></table>', 29, 'rowSpan="2"'],
		[jsx, '<table><tbody><tr><td rowSpan="2">a</td></tr>{/* b */}</tbody></table>', 23, 'rowSpan="2"'],
		// The rows of another row group are none that it can cover
		[jsx, '<table><tbody><tr><td rowSpan="2">a</td></tr></tbody>{rows}</table>', 23, 'rowSpan="2"'],
	])('[no-table-span-overflow-013] no row follows: %s %s', async (parser, code, col, raw) => {
		const { violations } = await mlRuleTest(rule, code, { parser: { '.*': parser } });
		expect(violations).toStrictEqual([
			{ severity: 'error', message: 'Exceeds the number of available rows', line: 1, col, raw },
		]);
	});

	test.each([
		// Of the branches of one conditional, one is rendered
		[
			svelte,
			'<tr><td rowspan="3">a</td></tr>{#if a}<tr><td>b</td></tr>{:else}<tr><td>c</td></tr>{/if}',
			'rowspan="3"',
		],
		[svelte, '<tr><td rowspan="9">a</td></tr>{#if a}<tr><td>b</td></tr>{/if}', 'rowspan="9"'],
		[svelte, '<tr><td rowspan="2">a</td></tr>{#if a}<script></script>{/if}', 'rowspan="2"'],
		[
			svelte,
			'<tr><td rowspan="3">a</td></tr>{#await a}<tr><td>b</td></tr>{:then b}<tr><td>c</td></tr>{/await}',
			'rowspan="3"',
		],
		[svelte, '<tr><td rowspan="3">a</td></tr>{#key a}<tr><td>b</td></tr>{/key}', 'rowspan="3"'],
		[svelte, '<tr><td rowspan="2">a</td></tr>{#each a as b}<script></script>{/each}', 'rowspan="2"'],
		[jsx, '<tr><td rowSpan="2">a</td></tr>{" "}', 'rowSpan="2"'],
	])(
		'[no-table-span-overflow-014] the branches after it have fewer rows than it spans: %s %s',
		async (parser, rows, raw) => {
			const { violations } = await mlRuleTest(rule, `<table><tbody>${rows}</tbody></table>`, {
				parser: { '.*': parser },
			});
			expect(violations).toStrictEqual([
				{ severity: 'error', message: 'Exceeds the number of available rows', line: 1, col: 23, raw },
			]);
		},
	);

	test.each([
		[
			svelte,
			'<tr><td rowspan="3">a</td></tr>{#if a}<tr><td>b</td></tr>{:else}<tr><td>c</td></tr><tr><td>d</td></tr>{/if}',
		],
		[svelte, '<tr><td rowspan="3">a</td></tr>{#if a}<tr><td>b</td></tr>{/if}{#if c}<tr><td>d</td></tr>{/if}'],
		[svelte, '<tr><td rowspan="3">a</td></tr><tr><td>b</td></tr>{#if a}<tr><td>c</td></tr>{/if}'],
		[svelte, '<tr><td rowspan="2">a</td></tr>{#key a}<tr><td>b</td></tr>{/key}'],
		[ejs, '<tr><td rowspan="2">a</td></tr><t<%= r %>><td>b</td></t<%= r %>>'],
	])(
		'[no-table-span-overflow-015] the branches after it may have as many rows as it spans: %s %s',
		async (parser, rows) => {
			const { violations } = await mlRuleTest(rule, `<table><tbody>${rows}</tbody></table>`, {
				parser: { '.*': parser },
			});
			expect(violations).toStrictEqual([]);
		},
	);

	test.each([
		['<tr><td rowspan="3">a</td></tr><tr v-if="a"><td>b</td></tr><tr v-else><td>c</td></tr>', 33, 'rowspan="3"'],
		['<tr v-if="a"><td rowspan="2">b</td></tr><tr v-else><td>c</td></tr>', 42, 'rowspan="2"'],
	])(
		'[no-table-span-overflow-016] the rows of `v-if` and `v-else` are not rendered together: %s',
		async (rows, col, raw) => {
			const { violations } = await mlRuleTest(
				rule,
				`<template><table><tbody>${rows}</tbody></table></template>`,
				{
					parser: { '.*': vue },
				},
			);
			expect(violations).toStrictEqual([
				{ severity: 'error', message: 'Exceeds the number of available rows', line: 1, col, raw },
			]);
		},
	);
});

test.each([
	['<tr><td rowspan="2">1</td></tr><% if (a) { %><tr></tr><% } %>', []],
	['<tr><td rowspan="2">1</td></tr><% for (const a of b) { %><tr></tr><% } %>', []],
	[
		'<tr><td rowspan="3">1</td></tr><% if (a) { %><tr></tr><% } else { %><tr></tr><% } %>',
		[
			{
				severity: 'error',
				message: 'Exceeds the number of available rows',
				line: 1,
				col: 23,
				raw: 'rowspan="3"',
			},
		],
	],
	[
		'<% if (a) { %><tr><td rowspan="2">1</td></tr><% } else { %><tr></tr><% } %>',
		[
			{
				severity: 'error',
				message: 'Exceeds the number of available rows',
				line: 1,
				col: 37,
				raw: 'rowspan="2"',
			},
		],
	],
])('[no-table-span-overflow-017] rows in the branches of a template language: %s', async (rows, expected) => {
	const { violations } = await mlRuleTest(rule, `<table><tbody>${rows}</tbody></table>`, {
		parser: { '.*': '@markuplint/ejs-parser' },
	});
	expect(violations).toStrictEqual(expected);
});

test('[no-table-span-overflow-018] rows that are children of the table end at a row group', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<table><tr><td rowspan="2">1</td></tr><tr></tr><tr><td rowspan="2">2</td></tr><tbody><tr><td>3</td></tr></tbody></table>',
		{ parser: { '.*': '@markuplint/jsx-parser' } },
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			message: 'Exceeds the number of available rows',
			line: 1,
			col: 56,
			raw: 'rowspan="2"',
		},
	]);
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
	])('[no-table-span-overflow-019] there may be a row for the cell to span: %s', async (source, options) => {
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
	])('[no-table-span-overflow-020] there are too few rows for the cell in any case: %s', async (source, col, raw) => {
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
		'[no-table-span-overflow-021] a cell that may be left out or repeated, or whose column is not told, has too few rows: %s',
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
		'[no-table-span-overflow-022] a cell of a row that is written in the table itself reaches past the rows before the next row group: %s',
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
		'[no-table-span-overflow-023] a cell of a row that is written in the table itself has enough rows, or may have: %s',
		async (source, options) => {
			const { violations } = await mlRuleTest(rule, source, options);
			expect(violations).toStrictEqual([]);
		},
	);
});
