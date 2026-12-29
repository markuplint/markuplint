import type { MLParser } from '@markuplint/ml-ast';

import { describe, expect, test } from 'vitest';

import { createTestDocument } from '../../test/index.js';

const parsers = {
	astro: () => import('@markuplint/astro-parser'),
	html: () => import('@markuplint/html-parser'),
	jsx: () => import('@markuplint/jsx-parser'),
	vue: () => import('@markuplint/vue-parser'),
} satisfies Record<string, () => Promise<{ readonly parser: Readonly<MLParser> }>>;

async function load(language: keyof typeof parsers, code: string) {
	return createTestDocument(language === 'vue' ? `<template>${code}</template>` : code, {
		parser: await parsers[language](),
		pretenders: [{ selector: 'Pass', as: { element: '#fragment', contents: [{ slot: true }] } }],
	});
}

describe('a query for what the output has no element for', () => {
	test.each([
		['vue', '<div><slot name="a"><b></b></slot></div>', 'slot', ['slot']],
		['vue', '<div><slot name="a"><b></b></slot></div>', '[name]', ['slot']],
		['vue', '<div><slot name="a"><b></b></slot></div>', 'div > slot', ['slot']],
		['vue', '<div><slot name="a"><b></b></slot></div>', 'slot > b', ['b']],
		['vue', '<div><slot name="a"><b></b></slot></div>', '*', ['div', 'b']],
		['vue', '<div><slot name="a"><b></b></slot></div>', ':not(div)', ['b']],
		['vue', '<div><template v-for="a in b"><b></b></template></div>', 'template', ['template']],
		['vue', '<div><template v-if="a"><b></b></template></div>', 'template', ['template']],
		['jsx', '<div><Fragment><b /></Fragment></div>', 'Fragment', ['Fragment']],
		['jsx', '<div><Fragment><b /></Fragment></div>', 'b, Fragment', ['Fragment', 'b']],
		['jsx', '<div><Fragment><b /></Fragment></div>', '*, Fragment', ['div', 'Fragment', 'b']],
		['jsx', '<div><><b /></></div>', '*', ['div', 'b']],
		['jsx', '<Fragment><Fragment key="a"><b /></Fragment></Fragment>', 'Fragment', ['Fragment', 'Fragment']],
		['jsx', '<ul>{a.map(b => <Fragment key={b}><li /></Fragment>)}</ul>', 'ul > Fragment', ['Fragment']],
		['jsx', '<div><Pass><b /></Pass></div>', 'Pass', ['Pass']],
		['astro', '<X><Fragment slot="a"><b /></Fragment><slot /></X>', '[slot], slot', ['Fragment', 'slot']],
		['html', '<div><slot name="a"><b></b></slot></div>', '*', ['div', 'slot', 'b']],
		// What code may render around what it is given is no element that is written
		['jsx', '<div>{wrap(<b />)}</div>', '*', ['div', 'b']],
		['jsx', '<div>{wrap(<b />)}</div>', 'div *', ['b']],
		['jsx', '<div>{wrap(<b />)}<i /></div>', 'div > *', ['i']],
	] as const)('finds it when the selector names it: %s: %s: %s', async (language, code, selector, names) => {
		const document = await load(language, code);
		expect([...document.querySelectorAll(selector)].map(el => el.rawName)).toStrictEqual(names);
		expect(document.deepQuerySelectorAll(selector).map(el => el.rawName)).toStrictEqual(names);
		expect(document.querySelector(selector)?.rawName).toBe(names[0]);
	});

	test('is relative to an element as any other is', async () => {
		const document = await load('vue', '<div><slot></slot><p><slot></slot></p></div>');
		const div = document.querySelector('div')!;
		expect(div.querySelectorAll(':scope > slot')).toHaveLength(1);
		expect(div.querySelectorAll('slot')).toHaveLength(2);
	});

	test('goes into the content of a template only when every tree is asked for', async () => {
		const document = await load('jsx', '<template><Fragment><b /></Fragment></template>');
		expect(document.querySelectorAll('Fragment')).toHaveLength(0);
		expect(document.deepQuerySelectorAll('Fragment')).toHaveLength(1);
	});
});
