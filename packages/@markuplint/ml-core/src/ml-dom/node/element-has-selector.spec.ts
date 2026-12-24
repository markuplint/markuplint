import type { MLElement } from './element.js';

import { describe, expect, test } from 'vitest';

import { createTestDocument } from '../../test/index.js';

const parsers = {
	html: () => import('@markuplint/html-parser'),
	jsx: () => import('@markuplint/jsx-parser'),
	svelte: () => import('@markuplint/svelte-parser'),
	vue: () => import('@markuplint/vue-parser'),
};

async function elements(parser: keyof typeof parsers, code: string) {
	const document = createTestDocument(code, { parser: await parsers[parser]() });
	return document.nodeList.filter((node): node is MLElement<any, any> => node.is(node.ELEMENT_NODE));
}

describe('`:has()` looks where the combinators do', () => {
	test.each([
		// Every branch of a conditional block
		['svelte', '<section>{#if a}<b></b>{/if}</section>', 'section:has(b)', ['section']],
		['svelte', '<section>{#if a}<b></b>{/if}</section>', 'section:has(> b)', ['section']],
		['svelte', '<section>{#if a}{:else}<p><b></b></p>{/if}</section>', 'section:has(p > b)', ['section']],
		['svelte', '<section>{#if a}{#if b}<b></b>{/if}{/if}</section>', ':has(b)', ['section']],
		['svelte', '<section>{#each a as b}<b></b>{/each}</section>', ':has(b)', ['section']],
		['svelte', '<section>{#if a}<i></i><b></b>{/if}</section>', 'i:has(+ b)', ['i']],
		['svelte', '<section>{#if a}<i></i>{:else}<b></b>{/if}</section>', 'i:has(~ b)', []],
		['jsx', '<section>{a && <b />}</section>', 'section:has(b)', ['section']],
		['jsx', '<section><><b /></></section>', 'section:has(b)', ['section']],
		[
			'vue',
			'<template><section><template v-if="a"><b></b></template></section></template>',
			'section:has(b)',
			['section'],
		],
		// The top of a fragment of a document
		['html', '<h2>a</h2><p>b</p>', 'h2:has(+ p)', ['h2']],
		['html', '<h2>a</h2><p>b</p>', 'p:has(+ h2)', []],
		['svelte', '{#if a}<h2>a</h2><p>b</p>{/if}', 'h2:has(+ p)', ['h2']],
		// The content of a `template` is a tree of its own
		['html', '<section><template><b></b></template></section>', 'section:has(b)', []],
	] as const)('%s %s %s', async (parser, code, selector, expected) => {
		const matched = (await elements(parser, code)).filter(el => el.matches(selector));
		expect(matched.map(el => el.localName)).toStrictEqual(expected);
	});
});

describe('`childElementsOfEveryBranch` is the inverse of `parentElement`', () => {
	test.each([
		['html', '<section><i></i>a<b><u></u></b></section>'],
		[
			'svelte',
			'<section><i></i>{#if a}<b></b>{:else if b}<u></u>{:else}{#each a as b}<s></s>{/each}{/if}<p></p></section>',
		],
		['svelte', '<section>{#await a}<i></i>{:then b}<b></b>{:catch c}<u></u>{/await}</section>'],
		['vue', '<template><section><i v-if="a"></i><b v-else></b><u v-for="a in b"></u></section></template>'],
	] as const)('%s %s', async (parser, code) => {
		const list = await elements(parser, code);
		for (const el of list) {
			expect(el.childElementsOfEveryBranch.map(child => child.raw)).toStrictEqual(
				list.filter(child => child.parentElement === el).map(child => child.raw),
			);
		}
	});
});

describe('attribute selectors', () => {
	test.each([
		// The values that HTML compares without regard to case, on an element of HTML
		['html', '<input type="TEXT">', '[type=text]', true],
		['jsx', '<input type="TEXT" />', '[type=text]', true],
		['html', '<x-a type="TEXT"></x-a>', '[type=text]', true],
		['jsx', '<Button type="TEXT" />', '[type=text]', false],
		['html', '<svg type="TEXT"></svg>', '[type=text]', false],
		// Written after the spread attribute, so the markup tells it
		['jsx', '<svg {...p} viewBox="0 0 1 1" />', '[viewBox="0 0 1 1"]', true],
		['jsx', '<svg {...p} width="1" />', '[width="1"]', true],
		['jsx', '<svg viewBox="0 0 1 1" {...p} />', '[viewBox="0 0 1 1"]', false],
	] as const)('%s %s %s', async (parser, code, selector, expected) => {
		const [el] = await elements(parser, code);
		expect(el!.matches(selector)).toBe(expected);
	});
});
