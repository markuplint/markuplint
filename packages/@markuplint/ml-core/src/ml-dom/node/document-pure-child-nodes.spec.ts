import { describe, expect, test } from 'vitest';

import { createTestDocument } from '../../test/index.js';

const parsers = {
	html: () => import('@markuplint/html-parser'),
	jsx: () => import('@markuplint/jsx-parser'),
	svelte: () => import('@markuplint/svelte-parser'),
	vue: () => import('@markuplint/vue-parser'),
};

describe('MLDocument#getPureChildNodes', () => {
	test.each([
		['html', '<p>a</p>b<!-- c -->', ['<p>', 'b', '<!-- c -->']],
		['html', '<!doctype html><html><head></head><body><p>a</p></body></html>', ['<!doctype html>', '<html>']],
		['svelte', '{#if a}<h1>a</h1>{/if}<p>b</p>', ['{#if a}', '{/if}', '<p>']],
		['svelte', '{#each a as b}<p>c</p>{/each}', ['{#each a as b}', '{/each}']],
		['jsx', '<><p>a</p></>', ['<>']],
		['vue', '<template><template v-if="a"><p>a</p></template><p>b</p></template>', ['<template v-if="a">', '<p>']],
	] as const)(
		'has what is directly in the document, not what is in a block of it: %s %s',
		async (parser, code, children) => {
			const document = createTestDocument(code, { parser: await parsers[parser]() });
			expect([...document.getPureChildNodes()].map(node => node.raw)).toStrictEqual(children);
		},
	);
});
