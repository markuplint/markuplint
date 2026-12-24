import type { MLNode } from '../node/node.js';
import type { MLParser } from '@markuplint/ml-ast';

import { describe, expect, test } from 'vitest';

import { createTestDocument } from '../../test/index.js';

import { getChildNodesWithUnknownOutput } from './child-nodes.js';

const parsers = {
	html: async () => (await import('@markuplint/html-parser')).parser,
	jsx: async () => (await import('@markuplint/jsx-parser')).parser,
	vue: async () => (await import('@markuplint/vue-parser')).parser,
	svelte: async () => (await import('@markuplint/svelte-parser')).parser,
	astro: async () => (await import('@markuplint/astro-parser')).parser,
	erb: async () => (await import('@markuplint/erb-parser')).parser,
} satisfies Record<string, () => Promise<MLParser>>;

type Language = keyof typeof parsers;

/** The raw source of each node, and that of what `childNodes` lists */
async function read(language: Language, code: string) {
	const doc = createTestDocument(language === 'vue' ? `<template>${code}</template>` : code, {
		parser: await parsers[language](),
	});
	const el = doc.querySelector('ul');
	expect(el).not.toBeNull();
	const rawOf = (nodes: Iterable<MLNode<any, any>>) => [...nodes].map(node => node.raw);
	return { all: rawOf(getChildNodesWithUnknownOutput(el!)), childNodes: rawOf(el!.childNodes) };
}

describe('getChildNodesWithUnknownOutput', () => {
	test.each<[Language, string, readonly string[]]>([
		// An expression that holds no element
		['jsx', '<ul>{items}<li /></ul>', ['{items}', '<li />']],
		['jsx', "<ul>{' '}<li /></ul>", ["{' '}", '<li />']],
		['jsx', '<ul><>{items}</></ul>', ['{items}']],
		['svelte', '<ul>{@render items()}<li /></ul>', ['{@render items()}', '<li />']],
		['astro', '<ul>{items}<li /></ul>', ['{items}', '<li />']],
		// One that may render more than the elements that it holds
		['jsx', '<ul>{a ? <li /> : rest}</ul>', ['{a ? <li /> : rest}', '<li />']],
		['jsx', "<ul>{a ? <li /> : 'b'}</ul>", ["{a ? <li /> : 'b'}", '<li />']],
		['jsx', '<ul>{a.map(b => b.c ? <li /> : b.d)}</ul>', ['{a.map(b => b.c ? <li /> : b.d)}', '<li />']],
		// The slot of a framework, before what it renders when it is given nothing
		['vue', '<ul><slot><li /></slot></ul>', ['<slot>', '<li />']],
	])('has what `childNodes` leaves out though it may render something: %s: %s', async (language, code, expected) => {
		const { all, childNodes } = await read(language, code);
		expect(all).toStrictEqual(expected);
		expect(childNodes).toStrictEqual(expected.filter(raw => raw.startsWith('<li')));
	});

	test.each<[Language, string, readonly string[]]>([
		['html', '<ul>\n<li></li></ul>', ['\n', '<li>']],
		['jsx', '<ul><><li /></></ul>', ['<li />']],
		['jsx', '<ul>{/* c */}</ul>', []],
		['svelte', '<ul>{#key a}<li />{/key}</ul>', ['<li />']],
		[
			'jsx',
			'<ul>{a && <li />}{a ? <li id="b" /> : <li id="c" />}</ul>',
			['<li />', '<li id="b" />', '<li id="c" />'],
		],
		['jsx', '<ul>{a.map(b => <li />)}</ul>', ['<li />']],
		['svelte', '<ul>{#each a as b}<li />{/each}</ul>', ['<li />']],
		['svelte', '<ul>{#if a}<li />{/if}</ul>', ['{#if a}']],
		['vue', '<ul><template v-for="a in b"><li /></template></ul>', ['<li />']],
		['vue', '<ul><template v-if="a"><li /></template></ul>', ['<template v-if="a">']],
		['erb', '<ul><%= a %><li></li></ul>', ['<%= a %>', '<li>']],
	])('is `childNodes` where that lists all that is rendered: %s: %s', async (language, code, expected) => {
		expect(await read(language, code)).toStrictEqual({ all: expected, childNodes: expected });
	});
});
