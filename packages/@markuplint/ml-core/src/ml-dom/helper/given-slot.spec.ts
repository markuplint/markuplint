import type { MLElement } from '../node/element.js';
import type { MLNode } from '../node/node.js';
import type { MLParser } from '@markuplint/ml-ast';
import type { Pretender } from '@markuplint/ml-config';

import { describe, expect, test } from 'vitest';

import { createTestDocument } from '../../test/index.js';

import { getGivenNodes, getNodesOfSameSlot } from './given-slot.js';

const parsers = {
	astro: () => import('@markuplint/astro-parser'),
	html: () => import('@markuplint/html-parser'),
	jsx: () => import('@markuplint/jsx-parser'),
	svelte: () => import('@markuplint/svelte-parser'),
	vue: () => import('@markuplint/vue-parser'),
} satisfies Record<string, () => Promise<{ readonly parser: Readonly<MLParser> }>>;

type Language = keyof typeof parsers;

async function load(language: Language, code: string, pretenders: readonly Pretender[] = []) {
	const document = createTestDocument(language === 'vue' ? `<template>${code}</template>` : code, {
		parser: await parsers[language](),
		pretenders,
	});
	const host = document.nodeList.find(
		(node): node is MLElement<any, any> => node.is(node.ELEMENT_NODE) && node.elementType !== 'html',
	);
	expect(host).toBeDefined();
	return { document, host: host! };
}

/** The elements and the texts, without white space */
function namesOf(nodes: Iterable<MLNode<any, any>>) {
	return [...nodes].flatMap(node => {
		if (node.is(node.TEXT_NODE)) {
			return node.isWhitespace() ? [] : [node.data];
		}
		return [node.is(node.ELEMENT_NODE) ? node.localName : node.nodeName];
	});
}

describe('what is given to each slot', () => {
	test.each<readonly [Language, string, readonly string[], readonly (readonly string[])[]]>([
		['vue', '<Card>a<b /></Card>', ['a', 'b'], []],
		['vue', '<Card>a<template #x><b /></template></Card>', ['a'], [['template']]],
		['vue', '<Card><template #default>a</template></Card>', ['template'], []],
		['vue', '<Card #x>a<b /></Card>', [], [['a', 'b']]],
		['vue', '<Card #default>a</Card>', ['a'], []],
		['vue', '<Card #[x]>a<b /></Card>', [], [['a', 'b']]],
		[
			'vue',
			'<Card><template v-if="a" #x>a</template><template v-else #x>b</template></Card>',
			[],
			[['template', 'template']],
		],
		// Two names that are written as code may be two slots
		[
			'vue',
			'<Card><template #[a]>a</template><template #[b]>b</template></Card>',
			[],
			[['template'], ['template']],
		],
		['svelte', '<Card>a<p slot="x"></p><b></b><i slot="x"></i></Card>', ['a', 'b'], [['p', 'i']]],
		['svelte', '<Card>a<svelte:fragment slot="x"><b></b></svelte:fragment></Card>', ['a'], [['#ml-block']]],
		// A snippet renders nothing where it is written, and what is in it is what the slot renders
		['svelte', '<Card>a{#snippet x()}<b></b>c{/snippet}</Card>', ['a'], [['b', 'c']]],
		['svelte', '<Card>{#snippet children()}<b></b>c{/snippet}</Card>', ['b', 'c'], []],
		['astro', '<Card>a<p slot="x" /><slot slot="x" /><b /></Card>', ['a', 'b'], [['p', 'slot']]],
		// The code before the element and that after it
		['astro', '<Card>a{b && <p slot="x" />}</Card>', ['a'], [['#ml-block', '#ml-block']]],
		['astro', '<Card><p slot={x} /><b slot={y} /></Card>', [], [['p'], ['b']]],
		// An attribute as any other in React
		['jsx', '<Card>a<p slot="x" /></Card>', ['a', 'p'], []],
	])('of a component, %s: %s', async (language, code, toDefaultSlot, toOtherSlots) => {
		const given = getGivenNodes((await load(language, code)).host);
		expect(namesOf(given.toDefaultSlot)).toStrictEqual(toDefaultSlot);
		expect(given.toOtherSlots.map(nodes => namesOf(nodes))).toStrictEqual(toOtherSlots);
	});

	test.each<readonly [Language, string, readonly string[], readonly (readonly string[])[]]>([
		['html', '<x-card>a<p slot="x"></p><b></b><i slot="x"></i></x-card>', ['a', 'b'], [['p', 'i']]],
		['html', '<x-card><p slot=""></p></x-card>', ['p'], []],
		// The default slot has no name
		['html', '<x-card><p slot="default"></p></x-card>', [], [['p']]],
		['html', '<x-card><p slot="a&amp;b"></p><i slot="a&b"></i></x-card>', [], [['p', 'i']]],
		['jsx', '<x-card>a<p slot="x" /><i slot={y} /><u {...z} /></x-card>', ['a'], [['p'], ['i'], ['u']]],
		// A block and what is rendered away have the slot of what they hold
		[
			'jsx',
			'<x-card>{a && <p slot="x" />}<> <i slot="x" /></>{b}</x-card>',
			['#ml-block'],
			[['#ml-block', '#jsx-fragment']],
		],
		['jsx', '<x-card>{a ? <p slot="x" /> : <i />}</x-card>', [], [['#ml-block']]],
		['svelte', '<x-card>{#if a}<p slot="x"></p>{/if}</x-card>', ['#ml-block'], [['#ml-block']]],
	])('of a custom element, %s: %s', async (language, code, toDefaultSlot, toOtherSlots) => {
		const given = getGivenNodes((await load(language, code)).host);
		expect(namesOf(given.toDefaultSlot)).toStrictEqual(toDefaultSlot);
		expect(given.toOtherSlots.map(nodes => namesOf(nodes))).toStrictEqual(toOtherSlots);
	});

	test.each<readonly [Language, string, readonly string[], readonly (readonly string[])[]]>([
		['html', '<x-card><x-item slot="x"></x-item><p></p></x-card>', ['p'], [['x-item']]],
		['html', '<x-card><x-pass slot="x"><b></b></x-pass><p></p></x-card>', ['p'], [['x-pass']]],
		['html', '<x-card><x-named></x-named><p slot="x"></p></x-card>', ['x-named'], [['p']]],
		// The `{/if}` is a block as well
		[
			'svelte',
			'<x-card>{#if a}<x-item slot="x"></x-item>{/if}<p></p></x-card>',
			['#ml-block', 'p'],
			[['#ml-block']],
		],
	])(
		'of a custom element goes by what is written on another one in it, which a pretender is for, %s: %s',
		async (language, code, toDefaultSlot, toOtherSlots) => {
			const { document, host } = await load(language, code, [
				{ selector: 'x-item', as: 'li' },
				{ selector: 'x-pass', as: '#fragment' },
				{ selector: 'x-named', as: { element: 'li', attrs: [{ name: 'slot', value: 'x' }] } },
			]);
			const component = document.nodeList.find(
				node => node.is(node.ELEMENT_NODE) && node.pretenderContext?.type === 'pretender',
			) as MLElement<any, any>;
			const given = getGivenNodes(host);
			const rawNamesOf = (nodes: readonly MLNode<any, any>[]) =>
				nodes.map(node => (node.is(node.ELEMENT_NODE) ? node.rawName : node.nodeName));
			expect(component.localName).not.toBe(component.rawName);
			expect(rawNamesOf(given.toDefaultSlot)).toStrictEqual(toDefaultSlot);
			expect(given.toOtherSlots.map(nodes => rawNamesOf(nodes))).toStrictEqual(toOtherSlots);
		},
	);

	test('is found from a node at any depth', async () => {
		const { document, host } = await load(
			'svelte',
			'<Card>a{#snippet x()}{#if a}<b></b>{/if}<i></i>{/snippet}</Card>',
		);
		const { toOtherSlots } = getGivenNodes(host);
		for (const name of ['b', 'i']) {
			expect(getNodesOfSameSlot(document.querySelector(name)!, host)).toBe(toOtherSlots[0]);
		}
	});
});
