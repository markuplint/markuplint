import * as htmlParser from '@markuplint/html-parser';
import { afterEach, describe, expect, test, vi } from 'vitest';

import { createTestDocument } from '../../test/index.js';
import { MLNode } from '../node/node.js';
import { getPossiblePrecedingElements } from './preceding-elements.js';

const parsers = {
	html: () => import('@markuplint/html-parser'),
	svelte: () => import('@markuplint/svelte-parser'),
	vue: () => import('@markuplint/vue-parser'),
	jsx: () => import('@markuplint/jsx-parser'),
	erb: () => import('@markuplint/erb-parser'),
	pug: () => import('@markuplint/pug-parser'),
};

/**
 * The names of the elements found for the first `u`.
 */
async function precedingOfU(name: keyof typeof parsers, code: string) {
	const doc = createTestDocument(name === 'vue' ? `<template>${code}</template>` : code, {
		parser: await parsers[name](),
	});
	const u = doc.deepQuerySelectorAll('u')[0];
	return u ? getPossiblePrecedingElements(u, 'b, i, s').map(el => el.localName) : null;
}

describe('getPossiblePrecedingElements', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	test.each<[keyof typeof parsers, string, readonly string[]]>([
		['html', '<u></u><b></b>', []],
		['html', '<b></b><i></i><u></u>', ['i']],
		['html', '<b></b><p>a</p><u></u>', ['b']],
		['html', '<b></b><div><p><u></u></p></div>', ['b']],
		['html', '<div><b></b><i></i></div><u></u>', ['i']],
		// The one that holds it is before it, and the one in another is after the one that holds that
		['html', '<b></b><i><u></u></i>', ['i']],
		['html', '<b><i></i></b><u></u>', ['i']],
		// Another tree
		['html', '<b></b><template><i></i></template><u></u>', ['b']],
		['html', '<b></b><template><u></u></template>', []],
		['html', '<template><b></b><u></u></template>', ['b']],
		// Branches
		['svelte', '<b></b>{#if a}<i></i>{/if}<u></u>', ['i', 'b']],
		['svelte', '<b></b>{#if a}<i></i>{:else}<s></s>{/if}<u></u>', ['s', 'i']],
		['svelte', '<b></b>{#if a}<i></i>{:else if c}<s></s>{/if}<u></u>', ['s', 'i', 'b']],
		['svelte', '<b></b>{#if a}<i></i>{:else if c}<p></p>{:else}<s></s>{/if}<u></u>', ['s', 'i', 'b']],
		['svelte', '<b></b>{#if a}{#if c}<i></i>{/if}{:else}<s></s>{/if}<u></u>', ['s', 'i', 'b']],
		['svelte', '<b></b>{#if a}<i></i>{:else}<u></u>{/if}', ['b']],
		['svelte', '<b></b>{#if a}<i></i><u></u>{/if}', ['i']],
		['svelte', '<b></b>{#if a}<i></i>{/if}{#if c}<s></s>{/if}<u></u>', ['s', 'i', 'b']],
		['svelte', '<b></b>{#each xs as x}<i></i>{/each}<u></u>', ['i', 'b']],
		['svelte', '<b></b>{#each xs as x}<i></i>{:else}<s></s>{/each}<u></u>', ['s', 'i']],
		['svelte', '<b></b>{#await p}<i></i>{:then v}<s></s>{/await}<u></u>', ['s', 'i', 'b']],
		['svelte', '<b></b>{#await p}<i></i>{:then v}<s></s>{:catch e}<i></i>{/await}<u></u>', ['i', 's', 'i']],
		['svelte', '<b></b>{#if a}<i></i><s></s>{:else}<b></b>{/if}<u></u>', ['b', 's']],
		['svelte', '<b></b>{#if a}<p>{#if c}<i></i>{:else}<s></s>{/if}</p>{:else}<b></b>{/if}<u></u>', ['b', 's', 'i']],
		['svelte', '<b></b>{#if a}<b></b><p>{#if c}<i></i>{:else}<s></s>{/if}</p>{/if}<u></u>', ['s', 'i', 'b']],
		['vue', '<b></b><i v-if="a"></i> <s v-else></s><u></u>', ['s', 'i']],
		['vue', '<b></b><i v-if="a"></i><u v-else></u>', ['b']],
		['vue', '<b></b><i v-if="a"></i><s v-if="c"></s><u></u>', ['s', 'i', 'b']],
		['vue', '<b></b><template v-if="a"><i></i></template><template v-else><s></s></template><u></u>', ['s', 'i']],
		['jsx', '<p><b />{a ? <i /> : <s />}<u /></p>', ['s', 'i', 'b']],
		['jsx', '<p><b />{a ? <i /> : <u />}</p>', ['b']],
		['jsx', '<p><b />{a && <><i /><s /></>}<u /></p>', ['s', 'b']],
		['jsx', '<p><b />{[<i />, <s />]}<u /></p>', ['s']],
		['jsx', '<p><b /><><i /></><u /></p>', ['i']],
		// Values of one expression, each by what is between it and another one
		['jsx', '<p><b />{[<i />, <><s /></>]}<u /></p>', ['s']],
		['jsx', '<p><b />{a ? <><i /><s /></> : <b />}<u /></p>', ['b', 's', 'b']],
		// Branches none of which is one that the others follow
		['pug', 'b\ncase a\n  when 1\n    i\n  default\n    s\nu', ['s', 'i']],
		['pug', 'b\ncase a\n  when 1\n    i\n  when 2\n    s\nu', ['s', 'i', 'b']],
		['pug', 'b\ncase a\n  when 1\n    i\n  default\n    p\nu', ['i', 'b']],
		[
			'pug',
			'b\ncase a\n  when 1\n    i\n  default\n    s\ncase c\n  when 1\n    i\n  default\n    p\nu',
			['i', 's', 'i'],
		],
		// Code between which a condition may be
		['erb', '<b></b><% if a %><i></i><% end %><u></u>', ['i', 'b']],
		['erb', '<b></b><% if a %><i></i><s></s><% end %><u></u>', ['s', 'b']],
		['erb', '<b></b><% if a %><i></i><% end %><% if c %><s></s><% end %><u></u>', ['s', 'i', 'b']],
		['erb', '<b></b><% if a %><i></i><u></u><% end %>', ['i']],
	])('%s: %s', async (name, code, expected) => {
		expect(await precedingOfU(name, code)).toStrictEqual(expected);
	});

	test('a function tells which elements to look for', () => {
		const doc = createTestDocument('<b></b><i></i><u></u>', { parser: htmlParser });
		const found = getPossiblePrecedingElements(doc.querySelector('u')!, el => el.localName === 'b');
		expect(found.map(el => el.localName)).toStrictEqual(['b']);
	});

	test('what a component renders by itself is among them, where the component renders it', () => {
		const doc = createTestDocument('<b></b><x-a><u></u></x-a><s></s>', {
			pretenders: [
				{
					selector: 'x-a',
					as: { element: 'div', contents: [{ element: 'i' }, { slot: true }, { element: 'b' }] },
				},
			],
		});
		const precedingOf = (name: string) =>
			getPossiblePrecedingElements(doc.querySelector(name)!, 'b, i').map(el => el.localName);
		expect(precedingOf('u')).toStrictEqual(['i']);
		expect(precedingOf('s')).toStrictEqual(['b']);
	});

	test('one that a component renders on a condition does not hide those before it', () => {
		const doc = createTestDocument('<b></b><x-a></x-a><u></u>', {
			pretenders: [{ selector: 'x-a', as: { element: 'div', contents: [{ element: 'i', optional: true }] } }],
		});
		const found = getPossiblePrecedingElements(doc.querySelector('u')!, 'b, i');
		expect(found.map(el => el.localName)).toStrictEqual(['i', 'b']);
	});

	test('one that a component may render before one that it always renders is not', () => {
		const doc = createTestDocument('<b></b><x-a></x-a><u></u>', {
			pretenders: [
				{
					selector: 'x-a',
					as: {
						element: 'div',
						contents: [
							{
								element: 'p',
								optional: true,
								contents: [{ element: 'i', optional: true }, { element: 's' }],
							},
						],
					},
				},
			],
		});
		const found = getPossiblePrecedingElements(doc.querySelector('u')!, 'b, i, s');
		expect(found.map(el => el.localName)).toStrictEqual(['s', 'b']);
	});

	test('the work for elements in conditions grows with their pairs', async () => {
		const parser = await parsers.svelte();
		const countSteps = (length: number) => {
			const items = Array.from({ length }, (_, i) => `{#if a${i}}<div><b></b></div>{/if}`);
			const doc = createTestDocument(`<main>${items.join('')}</main>`, { parser });
			const steps = vi.spyOn(MLNode.prototype, 'syntacticalParentNode', 'get');
			for (const el of doc.querySelectorAll('b')) {
				getPossiblePrecedingElements(el, 'b');
			}
			const count = steps.mock.calls.length;
			steps.mockRestore();
			return count;
		};
		// Twice the elements make four times the pairs
		expect(countSteps(40) / countSteps(20)).toBeLessThan(5);
	});

	test('the elements of another component of the file are not', async () => {
		const doc = createTestDocument(
			'const A = () => <b />; const B = () => <><i /><u /></>; const C = () => <s />;',
			{
				parser: await import('@markuplint/jsx-parser'),
			},
		);
		expect(getPossiblePrecedingElements(doc.querySelector('u')!, 'b, i').map(el => el.localName)).toStrictEqual([
			'i',
		]);
		expect(getPossiblePrecedingElements(doc.querySelector('s')!, 'b, i')).toStrictEqual([]);
	});
});
