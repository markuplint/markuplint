import type { MLParser } from '@markuplint/ml-ast';

import { createTestDocument } from '@markuplint/ml-core';
import { describe, expect, test } from 'vitest';

import { countCommonItems, readRowItems } from './row-items.js';

const parsers = {
	astro: () => import('@markuplint/astro-parser'),
	jsx: () => import('@markuplint/jsx-parser'),
	svelte: () => import('@markuplint/svelte-parser'),
	vue: () => import('@markuplint/vue-parser'),
} satisfies Record<string, () => Promise<{ readonly parser: Readonly<MLParser> }>>;

/** Reads the cells of the first row as `<colspan>x<rowspan>`, with `*` for a place where any number of them may be. */
async function read(language: keyof typeof parsers, cells: string) {
	const table = `<table><tbody><tr>${cells}</tr></tbody></table>`;
	const document = createTestDocument<boolean, any>(language === 'vue' ? `<template>${table}</template>` : table, {
		parser: await parsers[language](),
	});
	const renders = readRowItems(document.querySelector('tr')!);
	return {
		renders: renders.map(items =>
			items.map(({ cell, colspan, rowspan }) => `${cell ? colspan : '*'}x${rowspan}`).join(' '),
		),
		common: countCommonItems(renders),
	};
}

describe('the cells of a row', () => {
	test.each([
		['jsx', '', [''], 0],
		['jsx', '<td /><th colSpan="2" rowSpan="0" />', ['1x1 2xInfinity'], 2],
		['jsx', '<td />{cells}<td />', ['1x1 *xInfinity 1x1'], 1],
		['jsx', '<td />{a && <td rowSpan="2" />}<td />', ['1x1 1x2 1x1', '1x1 1x1'], 1],
		['jsx', '<td />{a && xs.map(x => <td rowSpan="2" />)}<td />', ['1x1 *x2 1x1'], 1],
		['astro', '<td />{a && <><td /><td /></>}', ['1x1 1x1 1x1', '1x1'], 1],
		['astro', '<td />{a && [<td />, b]}', ['1x1 1x1 *xInfinity', '1x1 *xInfinity'], 1],
		['svelte', '<td></td>{#each a as b}<td rowspan="3"></td>{/each}', ['1x1 *x3'], 1],
		['svelte', '<td></td>{#if a}<td></td>{/if}', ['1x1 1x1', '1x1'], 1],
		[
			'svelte',
			'<td></td>{#if a}<td></td>{:else}<td colspan="2"></td>{/if}<td></td>',
			['1x1 1x1 1x1', '1x1 2x1 1x1'],
			1,
		],
		['svelte', '{#if a}<td></td>{#if b}<td></td>{/if}{:else}<th></th>{/if}', ['1x1 1x1', '1x1'], 1],
		['svelte', '{#if a}<td></td>{:else}<th></th>{/if}<td></td>', ['1x1 1x1'], 2],
		['vue', '<td v-if="a" /><td v-else-if="b" colspan="2" /><td v-else /><td />', ['1x1 1x1', '2x1 1x1'], 0],
		['vue', '<template v-if="a"><td /><td /></template><td v-else colspan="2" />', ['1x1 1x1', '2x1'], 0],
	] as const)('are those of each branch: %s: %s', async (language, cells, renders, common) => {
		expect(await read(language, cells)).toStrictEqual({ renders, common });
	});

	test('are the same in any order of conditions that render cells with the same spans', async () => {
		const { renders } = await read('svelte', '{#if a}<td></td>{/if}'.repeat(20));
		expect(renders).toHaveLength(21);
	});

	test('are not told after more conditions than a limit', async () => {
		const conditions = Array.from({ length: 8 }, (_, i) => `{#if a}<td colspan="${2 ** i}"></td>{/if}`);
		const { renders, common } = await read('svelte', ['<td></td>', ...conditions].join(''));
		expect(renders).toHaveLength(64);
		expect(renders.every(cells => cells.endsWith('*x1 *x1'))).toBe(true);
		expect(common).toBe(1);
	});
});
