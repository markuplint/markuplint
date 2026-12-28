import type { MLDocument } from '../node/document.js';
import type { MLElement } from '../node/element.js';
import type { MLNode } from '../node/node.js';
import type { MLParser } from '@markuplint/ml-ast';
import type { OriginalNode, Pretender } from '@markuplint/ml-config';

import { getComposedParentElement } from '@markuplint/ml-spec';
import { describe, expect, test } from 'vitest';

import { createTestDocument } from '../../test/index.js';

import { getRenderedChildrenOfEveryBranch, getRenderedParts } from './rendered-children.js';

const parsers = {
	astro: () => import('@markuplint/astro-parser'),
	erb: () => import('@markuplint/erb-parser'),
	html: () => import('@markuplint/html-parser'),
	jsx: () => import('@markuplint/jsx-parser'),
	pug: () => import('@markuplint/pug-parser'),
	svelte: () => import('@markuplint/svelte-parser'),
	ttl: () => import('@markuplint/tagged-template-literal-parser'),
	vue: () => import('@markuplint/vue-parser'),
} satisfies Record<string, () => Promise<{ readonly parser: Readonly<MLParser> }>>;

type Language = keyof typeof parsers;

const slot = { slot: true } as const;
const dynamic = { dynamic: true } as const;

const card: OriginalNode = {
	element: 'section',
	contents: [
		{ element: 'ul', contents: [slot] },
		{ element: 'footer', contents: [dynamic] },
	],
};

const pretenders: readonly Pretender[] = [
	{ selector: 'Pass', as: { element: '#fragment', contents: [slot] } },
	{ selector: 'Plain', as: '#fragment' },
	{ selector: 'Lead', as: { element: '#fragment', contents: [{ element: 'i' }, slot, { element: 'b' }] } },
	{ selector: 'List', as: { element: '#fragment', contents: [{ element: 'ul', contents: [slot] }] } },
	{ selector: 'Nav', as: { element: 'nav', contents: [{ element: 'h2' }, { element: 'ul', contents: [slot] }] } },
	{
		selector: 'Inner',
		as: { element: 'div', contents: [{ element: '#fragment', contents: [{ element: 'i' }, slot] }] },
	},
	{
		selector: 'Outer',
		as: {
			element: '#fragment',
			contents: [{ element: 's' }, { element: '#fragment', contents: [{ element: 'i' }, slot] }],
		},
	},
	{ selector: 'Drop', as: { element: 'div', slots: null } },
	{ selector: 'FragDrop', as: { element: '#fragment', slots: null } },
	{ selector: 'x-list', as: { element: 'div', contents: [{ element: 'ul', contents: [slot] }] } },
	{ selector: 'x-pass', as: { element: '#fragment', contents: [{ element: 'i' }, slot] } },
	// Where the slots other than the default one are is in what the scanners do not know
	{ selector: 'Card', as: card },
	{ selector: 'x-card', as: card },
	{ selector: 'Btn', as: { element: 'div', contents: [{ element: 'button', contents: [slot] }, dynamic] } },
	{ selector: 'Items', as: 'ul' },
	{
		selector: 'Two',
		as: {
			element: 'div',
			contents: [
				{ element: 'p', contents: [slot] },
				{ element: 'ul', contents: [slot] },
			],
		},
	},
	{ selector: 'Mapped', as: { element: 'nav', slots: null, contents: [{ element: 'ul', contents: [dynamic] }] } },
	{ selector: 'Mix', as: { element: '#fragment', contents: [{ element: 'ul', contents: [slot] }, dynamic] } },
];

async function load(language: Language, code: string) {
	const parser = await parsers[language]();
	return createTestDocument(language === 'vue' ? `<template>${code}</template>` : code, { parser, pretenders });
}

function must<T>(value: T | null | undefined): T {
	expect(value).not.toBeNull();
	expect(value).not.toBeUndefined();
	return value as T;
}

/** What tells an element from the others: its name, and its `id` when it has one */
function nameOf(node: MLNode<any, any>) {
	return node.is(node.ELEMENT_NODE) ? `${node.localName}${node.id && `#${node.id}`}` : node.nodeName;
}

function namesOf(nodes: Iterable<MLNode<any, any>>) {
	return [...nodes].map(node => nameOf(node));
}

function elementsOf(nodes: Iterable<MLNode<any, any>>): readonly MLElement<any, any>[] {
	return [...nodes].filter(node => node.is(node.ELEMENT_NODE));
}

/** The siblings that the output has: not a `slot` that is among them for what it may render */
function siblingElementsOf(el: MLElement<any, any>) {
	return elementsOf(el.treeSiblings ?? []).filter(sibling => !sibling.isRenderedAway);
}

function parentsOf(node: MLNode<any, any>) {
	const names: string[] = [];
	for (let parent = node.treeParentElement; parent; parent = parent.treeParentElement) {
		names.push(nameOf(parent));
	}
	return names;
}

/** The element whose `id` is `x`, in whichever tree it is */
function target(doc: MLDocument<any, any>) {
	return must(elementsOf(doc.nodeList).find(el => el.getAttributePretended('id') === 'x'));
}

describe('the parent of an element as it is rendered', () => {
	test.each<readonly [Language, string, readonly string[]]>([
		// What the language renders away
		['jsx', '<ul><><li id="x" /></></ul>', ['ul']],
		['jsx', '<ul><Fragment><li id="x" /></Fragment></ul>', ['ul']],
		['jsx', '<ul>{a.map(b => <Fragment key={b}><li id="x" /></Fragment>)}</ul>', ['ul']],
		['jsx', '<ul>{a && <><><li id="x" /></></>}</ul>', ['ul']],
		['astro', '<ul><><li id="x" /></></ul>', ['ul']],
		['astro', '<ul><Fragment><li id="x" /></Fragment></ul>', ['ul']],
		['astro', '<ul><slot><li id="x" /></slot></ul>', ['ul']],
		['vue', '<ul><template v-if="a"><li id="x" /></template></ul>', ['ul']],
		['vue', '<ul><template v-for="a in b"><li id="x" /></template></ul>', ['ul']],
		['vue', '<ul><slot><li id="x" /></slot></ul>', ['ul']],
		['vue', '<Foo><template #bar><li id="x" /></template></Foo>', ['Foo']],
		['svelte', '<ul>{#if a}<li id="x"></li>{/if}</ul>', ['ul']],
		['svelte', '<ul><svelte:fragment><li id="x"></li></svelte:fragment></ul>', ['ul']],
		// What is an element of the output
		['vue', '<ul><template v-show="a"><li id="x" /></template></ul>', ['template', 'ul']],
		['html', '<ul><slot><li id="x"></li></slot></ul>', ['slot', 'ul']],
		// A tree of its own
		['html', '<ul><template><li id="x"></li></template></ul>', []],
		['astro', '<ul><template><><li id="x" /></></template></ul>', []],
		// A component that stands for a fragment
		['jsx', '<ul><Pass><li id="x" /></Pass></ul>', ['ul']],
		['jsx', '<ul><Plain><li id="x" /></Plain></ul>', ['ul']],
		['jsx', '<ul><Pass><Pass><><li id="x" /></></Pass></Pass></ul>', ['ul']],
		['jsx', '<main><List><li id="x" /></List></main>', ['ul', 'main']],
		['jsx', '<main><List><><li id="x" /></></List></main>', ['ul', 'main']],
		['jsx', '<Nav><Pass><li id="x" /></Pass></Nav>', ['ul', 'nav']],
		['jsx', '<main><Inner><p id="x" /></Inner></main>', ['div', 'main']],
		['jsx', '<Pass><li id="x" /></Pass>', []],
		// What is given to a slot whose place its pretender does not tell
		['vue', '<Card><template #footer><p id="x" /></template></Card>', ['#unknown', 'footer', 'section']],
		['vue', '<Card><template #[a]><p id="x" /></template></Card>', ['#unknown', 'footer', 'section']],
		['vue', '<Card #footer><p id="x" /></Card>', ['#unknown', 'footer', 'section']],
		['vue', '<Card><template #default><li id="x" /></template></Card>', ['ul', 'section']],
		['vue', '<Card #default><li id="x" /></Card>', ['ul', 'section']],
		['svelte', '<Card><p slot="footer" id="x"></p></Card>', ['#unknown', 'footer', 'section']],
		[
			'svelte',
			'<Card><svelte:fragment slot="footer"><p id="x"></p></svelte:fragment></Card>',
			['#unknown', 'footer', 'section'],
		],
		['svelte', '<Card>{#snippet footer()}<p id="x"></p>{/snippet}</Card>', ['#unknown', 'footer', 'section']],
		['svelte', '<Card>{#snippet children()}<li id="x"></li>{/snippet}</Card>', ['ul', 'section']],
		['astro', '<Card><p slot="footer" id="x" /></Card>', ['#unknown', 'footer', 'section']],
		['astro', '<Card>{a && <p slot="footer" id="x" />}</Card>', ['#unknown', 'footer', 'section']],
		['astro', '<Card><Fragment slot="footer"><p id="x" /></Fragment></Card>', ['#unknown', 'footer', 'section']],
		['jsx', '<Card><p slot="footer" id="x" /></Card>', ['ul', 'section']],
		['vue', '<main><Btn><template #a><p id="x" /></template></Btn></main>', ['#unknown', 'div', 'main']],
		// The children of a pretender that is a name are all that the element holds
		['vue', '<Items><template #a><p id="x" /></template></Items>', ['#unknown', 'ul']],
		['vue', '<main><Mix><template #a><p id="x" /></template></Mix></main>', ['#unknown', 'main']],
		// Which of several elements renders the children is not told, nor is where code renders them
		['jsx', '<Two><li id="x" /></Two>', ['#unknown', 'div']],
		['jsx', '<Mapped><li id="x" /></Mapped>', ['#unknown', 'ul', 'nav']],
		// The light children of a custom element are its own
		['html', '<x-card><p slot="footer" id="x"></p></x-card>', ['section']],
	])('%s: %s', async (language, code, expected) => {
		expect(parentsOf(target(await load(language, code)))).toStrictEqual(expected);
	});

	test('is found in the flat tree for what is given to a slot of a custom element', async () => {
		const doc = await load('html', '<x-card><li></li><p slot="footer" id="x"></p></x-card>');
		const names: string[] = [];
		for (
			let parent = getComposedParentElement<MLElement<any, any>>(target(doc));
			parent;
			parent = getComposedParentElement<MLElement<any, any>>(parent)
		) {
			names.push(parent.localName);
		}
		expect(names).toStrictEqual(['#unknown', 'footer', 'section']);
		expect(must(getComposedParentElement<MLElement<any, any>>(must(doc.querySelector('li')))).localName).toBe('ul');
	});

	test('is one element for all that is given to one slot, and another for each other slot', async () => {
		const code = '<Card><p slot="a" id="p"></p><b slot="b" id="b"></b><i slot="a" id="i"></i></Card>';
		const doc = await load('svelte', code);
		const [p, b, i] = ['p', 'b', 'i'].map(id => must(doc.getElementById(id)).treeParentElement);
		expect(p === i).toBe(true);
		expect(p === b).toBe(false);
		expect(namesOf(must(must(p).treeParentElement).treeChildren)).toStrictEqual(['#unknown', '#unknown']);
	});

	test('is the one of the fragment for what a component that stands for a fragment renders itself', async () => {
		const doc = await load('jsx', '<main><Lead /><List /><Inner /></main>');
		const parents = doc.elementsInTreeOrder().map(el => [nameOf(el), parentsOf(el)[0] ?? null]);
		expect(parents).toStrictEqual([
			['main', null],
			['#fragment', 'main'],
			['i', 'main'],
			['b', 'main'],
			['#fragment', 'main'],
			['ul', 'main'],
			['div', 'main'],
			['#fragment', 'div'],
			['i', 'div'],
		]);
	});

	test('is found from a text', async () => {
		const doc = await load('jsx', '<ul><Pass><>a</></Pass></ul>');
		const text = must(doc.nodeList.find(node => node.is(node.TEXT_NODE)));
		expect(parentsOf(text)).toStrictEqual(['ul']);
	});
});

describe('a component that stands for a fragment', () => {
	test('is rendered away, as it is written it is not', async () => {
		const doc = await load('jsx', '<><Pass /><Plain /><Nav /><Foo /></>');
		const elements = doc.nodeList.filter(node => node.is(node.ELEMENT_NODE));
		expect(elements.map(el => [el.rawName, el.isRenderedAway])).toStrictEqual([
			['#jsx-fragment', true],
			['Pass', true],
			['Plain', true],
			['Nav', false],
			['Foo', false],
		]);
		const pass = must(elements[1]);
		expect(pass.readAsWritten(() => pass.isRenderedAway)).toBe(false);
	});

	test('stays a node of its parent', async () => {
		const doc = await load(
			'vue',
			'<ul><Pass v-for="a in b"><li /></Pass><Pass v-if="a"><li /></Pass><li v-else /></ul>',
		);
		const ul = must(doc.querySelector('ul'));
		expect([...ul.children].map(el => el.rawName)).toStrictEqual(['Pass', 'Pass', 'li']);
		const branches = ul.alternativeChildNodes().map(nodes => elementsOf(nodes).map(el => el.rawName));
		expect(branches).toStrictEqual([
			['Pass', 'Pass'],
			['Pass', 'li'],
		]);
	});
});

describe('the children and the siblings of an element as it is rendered', () => {
	test.each<readonly [Language, string, readonly string[]]>([
		['html', '<ul><li id="a"></li><li id="x"></li></ul>', ['li#a', 'li#x']],
		// What the language renders away, and every branch of a condition
		['jsx', '<ul><li id="a" /><><li id="x" /></>{b && <li id="b" />}</ul>', ['li#a', 'li#x', 'li#b']],
		['jsx', '<ul>{a ? <li id="a" /> : <li id="x" />}</ul>', ['li#a', 'li#x']],
		['astro', '<ul><slot><li id="a" /></slot><Fragment><li id="x" /></Fragment></ul>', ['li#a', 'li#x']],
		[
			'vue',
			'<ul><template v-if="a"><li id="a" /></template><li v-else id="b" /><template v-for="c in d"><li id="x" /></template></ul>',
			['li#a', 'li#b', 'li#x'],
		],
		[
			'svelte',
			'<ul>{#if a}{#if b}<li id="a"></li>{/if}{:else}<li id="b"></li>{/if}<li id="x"></li></ul>',
			['li#a', 'li#b', 'li#x'],
		],
		['erb', '<ul><% if a %><li id="a"></li><% end %><li id="x"></li></ul>', ['li#a', 'li#x']],
		// What a component renders
		['jsx', '<p><s /><Lead><u id="x" /></Lead></p>', ['s', 'i', 'u#x', 'b']],
		['jsx', '<p><Pass><s /></Pass><Pass><Lead><u id="x" /></Lead></Pass></p>', ['s', 'i', 'u#x', 'b']],
		['jsx', '<main><p id="x" /><List><li /></List></main>', ['p#x', 'ul']],
		['jsx', '<main><p /><List><li id="x" /></List></main>', ['li#x']],
		['jsx', '<Inner><u id="x" /></Inner>', ['i', 'u#x']],
		['jsx', '<Nav><><li /></><li id="x" /></Nav>', ['li', 'li#x']],
		// A fragment that a component renders in an element has what is beside the slot
		['jsx', '<ul><Outer><u id="x" /></Outer></ul>', ['s', 'i', 'u#x']],
		// So does a component that names the default slot, which the one around it renders it in
		['svelte', '<Nav><Lead slot="default"><u id="x"></u></Lead></Nav>', ['i', 'u#x', 'b']],
		['astro', '<Nav><Lead slot="default"><u id="x" /></Lead></Nav>', ['i', 'u#x', 'b']],
		// What is given to one slot
		[
			'vue',
			'<Card><li /><template #a><s /><p id="x" /></template><template #b><b /></template></Card>',
			['s', 'p#x'],
		],
		['vue', '<Card><li id="x" /><template #a><s /></template></Card>', ['li#x']],
		['svelte', '<Card><li></li><s slot="a"></s><b slot="b"></b><p slot="a" id="x"></p></Card>', ['s', 'p#x']],
		['svelte', '<Card><li></li>{#snippet a()}<s></s>{#if c}<p id="x"></p>{/if}{/snippet}</Card>', ['s', 'p#x']],
		['astro', '<Card><li /><s slot="a" />{b && <p slot="a" id="x" />}</Card>', ['s', 'p#x']],
		['jsx', '<Two><s /><p id="x" /></Two>', ['s', 'p#x']],
	])('%s: %s', async (language, code, expected) => {
		const x = target(await load(language, code));
		expect(namesOf(must(x.treeParentElement).treeChildren)).toStrictEqual(expected);
		expect(namesOf(siblingElementsOf(x))).toStrictEqual(expected);
	});

	test('have a text and an expression among the siblings', async () => {
		const doc = await load('jsx', '<p>a<>b<b id="x" /></>{c}</p>');
		expect(namesOf(must(target(doc).treeSiblings))).toStrictEqual(['#text', '#text', 'b#x', '#ml-block']);
	});

	test.each<readonly [Language, string, readonly string[]]>([
		['vue', '<p><b id="x" /><slot>c</slot></p>', ['b#x', 'slot', '#text']],
		['astro', '<p><b id="x" /><slot /></p>', ['b#x', 'slot']],
		['svelte', '<p><b id="x"></b><slot></slot></p>', ['b#x', '#ml-block']],
	])(
		'have the slot of a framework among the siblings, for what it may render, %s: %s',
		async (language, code, expected) => {
			const x = target(await load(language, code));
			expect(namesOf(must(x.treeSiblings))).toStrictEqual(expected);
			expect(namesOf(must(x.treeParentElement).treeChildren)).toStrictEqual(['b#x']);
		},
	);

	test.each<readonly [Language, string, readonly string[] | undefined]>([
		['html', '<p></p><p id="x"></p>', ['p', 'p#x']],
		['jsx', '<><p /><p id="x" /></>', ['p', 'p#x']],
		['svelte', '{#if a}<p></p>{/if}<p id="x"></p>', ['p', 'p#x']],
		['vue', '<p v-if="a" /><p v-else id="x" />', ['p', 'p#x']],
		['jsx', '<Lead><p id="x" /></Lead>', ['i', 'p#x', 'b']],
		// Another piece of markup is another tree
		['jsx', 'const a = <p />; const b = <><p id="x" /></>;', ['p#x']],
		['ttl', 'const a = html`<p></p>`, b = html`<i></i><p id="x"></p>`;', ['i', 'p#x']],
		// The content of a `template` element
		['html', '<p></p><template><i></i><p id="x"></p></template>', ['i', 'p#x']],
		['html', '<div><template shadowrootmode="open"><i></i><p id="x"></p></template><p></p></div>', ['i', 'p#x']],
		// What is given to a slot other than the default one is rendered where the markup does not tell
		['vue', '<Nav><li /><template #a><s /><p id="x" /></template></Nav>', ['s', 'p#x']],
		// So it is of a component that no pretender resolves
		['vue', '<Foo><li /><template #a><s /><p id="x" /></template></Foo>', ['s', 'p#x']],
		['vue', '<Foo><li id="x" /><template #a><s /></template></Foo>', ['li#x']],
		['svelte', '<Foo><li></li><s slot="a"></s><p slot="b"></p><p slot="a" id="x"></p></Foo>', ['s', 'p#x']],
		['svelte', '<Foo><li></li>{#snippet a()}<s></s><p id="x"></p>{/snippet}</Foo>', ['s', 'p#x']],
		['astro', '<Foo><li /><s slot="a" /><p id="x" /></Foo>', ['li', 'p#x']],
	])('at the top of a tree, %s: %s', async (language, code, expected) => {
		const x = target(await load(language, code));
		expect(namesOf(siblingElementsOf(x))).toStrictEqual(expected);
	});

	test.each<readonly [Language, string]>([
		// Rendered away itself
		['vue', '<ul><li /><template v-if="a" id="x" /></ul>'],
		['jsx', '<ul><li /><Pass id="x" /></ul>'],
		// The component does not render it
		['jsx', '<Drop><li /><li id="x" /></Drop>'],
		['jsx', '<ul><FragDrop><li id="x" /></FragDrop></ul>'],
		// Nor is it told that it does, though it renders something that is not
		['jsx', '<Mapped><li /><li id="x" /></Mapped>'],
		// The `template` that a declarative shadow root is made of is in no tree
		['html', '<div><p></p><template shadowrootmode="open" id="x"></template></div>'],
	])('are not told for what the output does not have, %s: %s', async (language, code) => {
		const doc = await load(language, code);
		expect(target(doc).treeSiblings).toBeUndefined();
	});

	test('do not have the template that a declarative shadow root is made of', async () => {
		const doc = await load('html', '<div><template shadowrootmode="open"></template><p id="x"></p></div>');
		expect(namesOf(must(doc.querySelector('div')).treeChildren)).toStrictEqual(['p#x']);
		expect(namesOf(must(target(doc).treeSiblings))).toStrictEqual(['p#x']);
	});

	test('are the light children in a custom element, and those of the flat tree for what its component renders', async () => {
		const doc = await load('html', '<x-list><li></li><li id="x"></li></x-list>');
		const list = must(doc.querySelector('x-list'));
		expect(namesOf(list.treeChildren)).toStrictEqual(['li', 'li#x']);
		expect(namesOf(must(target(doc).treeSiblings))).toStrictEqual(['li', 'li#x']);
		const ul = must(doc.elementsInTreeOrder().find(el => el.localName === 'ul'));
		expect(namesOf(must(ul.treeSiblings))).toStrictEqual(['ul']);
	});

	test('are those of the element around for what is written in a custom element that stands for a fragment', async () => {
		const doc = await load('html', '<p><s></s><x-pass><u id="x"></u></x-pass></p>');
		expect(namesOf(must(target(doc).treeSiblings))).toStrictEqual(['s', 'i', 'u#x']);
		expect(namesOf(must(doc.querySelector('p')).treeChildren)).toStrictEqual(['s', 'i', 'u#x']);
	});

	test('are those of a component while it is shown as written', async () => {
		const doc = await load('jsx', '<ul><li /><Pass><li /></Pass></ul>');
		const li = must(doc.querySelector('li'));
		const pass = must(doc.nodeList.filter(node => node.is(node.ELEMENT_NODE)).find(el => el.rawName === 'Pass'));
		expect(namesOf(must(li.treeSiblings))).toStrictEqual(['li', 'li']);
		expect(pass.readAsWritten(() => namesOf(must(pass.treeSiblings)))).toStrictEqual(['li', 'Pass']);
		// What was read meanwhile is not kept
		expect(namesOf(must(li.treeSiblings))).toStrictEqual(['li', 'li']);
	});
});

describe('the three properties tell one tree', () => {
	test.each<readonly [Language, string]>([
		['html', '<!doctype html><html><head><title>a</title></head><body><ul><li></li></ul><p></p></body></html>'],
		['html', '<div><template shadowrootmode="open"><slot></slot></template><p></p></div>'],
		['jsx', '<main><Lead><p /></Lead><List><li /><><li /></></List><Nav><Pass><li /></Pass></Nav></main>'],
		['jsx', 'const a = <p><i /></p>; const b = <><Inner><i /></Inner>{c && <b />}</>;'],
		[
			'vue',
			'<Nav><template #default><li /></template></Nav><ul><template v-if="a"><li /></template><li v-else /></ul>',
		],
		[
			'svelte',
			'<ul>{#each a as b}<li><slot><i></i></slot></li>{:else}<li></li>{/each}</ul>{#await a}<p></p>{/await}',
		],
		['astro', '<List><li /></List><ul>{a.map(b => <><li /></>)}</ul>'],
		['pug', 'ul\n  if a\n    li\n  else\n    li\n  each a in b\n    li'],
		['vue', '<main><Card><li /><template #a><i /><b /></template><template #[b]><u /></template></Card></main>'],
		['svelte', '<main><Mix><li></li><i slot="a"></i>{#snippet b()}<u></u>{/snippet}</Mix></main>'],
		['astro', '<Items><li />{a && <i slot="a" />}<b slot="a" /></Items>'],
		['jsx', '<Two><i /><>{a && <b />}</></Two>'],
	])('%s: %s', async (language, code) => {
		const doc = await load(language, code);
		const elements = doc.elementsInTreeOrder().filter(el => !el.isRenderedAway);
		expect(elements.length).toBeGreaterThan(1);
		for (const el of elements) {
			const parent = el.treeParentElement;
			const siblings = siblingElementsOf(el);
			expect(siblings).toContain(el);
			expect(
				parent ? [...parent.treeChildren] : siblings.filter(sibling => !sibling.treeParentElement),
			).toStrictEqual(siblings);
			for (const sibling of siblings) {
				expect(sibling.treeParentElement === parent).toBe(true);
			}
			for (const child of el.treeChildren) {
				expect(child.treeParentElement === el).toBe(true);
			}
		}
	});
});

describe('MLNode#isRenderedWith', () => {
	test('is asked of a text as well as of an element', async () => {
		const doc = await load('jsx', '<p>a{b ? "c" : <i />}<b /></p>');
		const text = must(doc.nodeList.find(node => node.is(node.TEXT_NODE)));
		const [i, b] = ['i', 'b'].map(name => must(doc.querySelector(name)));
		expect(text.isRenderedWith(must(b))).toBe('always');
		expect(must(i).isRenderedWith(text)).toBe('maybe');
	});
});

describe('the parts that an element renders', () => {
	/** The name of a node, with a question mark for one that may be left out, or a choice */
	type Part = string | { readonly oneOf: readonly (readonly Part[])[]; readonly orNone: boolean };

	function describeParts(parts: ReturnType<typeof getRenderedParts>): readonly Part[] {
		return parts.map(part =>
			'branches' in part
				? { oneOf: part.branches.map(branch => describeParts(branch)), orNone: !part.isExhaustive }
				: 'text' in part
					? JSON.stringify(part.text)
					: `${nameOf(part.node)}${part.isAlwaysRendered ? '' : '?'}`,
		);
	}

	function nodesOf(parts: ReturnType<typeof getRenderedParts>): readonly MLNode<any, any>[] {
		return parts.flatMap(part =>
			'branches' in part ? part.branches.flatMap(branch => nodesOf(branch)) : 'node' in part ? [part.node] : [],
		);
	}

	test.each<readonly [Language, string, readonly Part[]]>([
		['svelte', '<p>{#if a}<i />{:else}<b />{/if}<u /></p>', [{ oneOf: [['i'], ['b']], orNone: false }, 'u']],
		['svelte', '<p>{#if a}<i />{:else if c}<b />{/if}</p>', [{ oneOf: [['i'], ['b']], orNone: true }]],
		['svelte', '<p>{#if a}<i /><b />{/if}</p>', [{ oneOf: [['i', 'b']], orNone: true }]],
		[
			'svelte',
			'<p>{#if a}<i />{/if}{#if a}<b />{/if}</p>',
			[
				{ oneOf: [['i']], orNone: true },
				{ oneOf: [['b']], orNone: true },
			],
		],
		[
			'svelte',
			'<p>{#if a}<u />{#if c}<i />{/if}{:else}<b />{/if}</p>',
			[{ oneOf: [['u', { oneOf: [['i']], orNone: true }], ['b']], orNone: false }],
		],
		['svelte', '<p>{#if a}{:else}<b />{/if}</p>', [{ oneOf: [[], ['b']], orNone: false }]],
		['svelte', '<p>{#each a as b}<i />{:else}<b />{/each}</p>', ['i?', { oneOf: [['b']], orNone: true }]],
		[
			'svelte',
			'<p>{#await a}<i />{:then}<b />{:catch}<u />{/await}</p>',
			[{ oneOf: [['i'], ['b'], ['u']], orNone: false }],
		],
		['vue', '<p><i v-if="a" /><b v-else /><u /></p>', [{ oneOf: [['i'], ['b']], orNone: false }, 'u']],
		['vue', '<p><i v-if="a" /> <!-- c --> <b v-else />d</p>', [{ oneOf: [['i'], ['b']], orNone: false }, '#text']],
		['vue', '<p><i v-if="a" /><!-- c --><b /></p>', [{ oneOf: [['i']], orNone: true }, '#comment', 'b']],
		[
			'vue',
			'<p><template v-if="a"><i /><i v-if="c" /></template><b v-else-if="d" /></p>',
			[{ oneOf: [['i', { oneOf: [['i']], orNone: true }], ['b']], orNone: true }],
		],
		['vue', '<p><i v-for="b in a" /><template v-for="b in a"><b /></template></p>', ['i?', 'b?']],
		// One of the values that the code of an expression tells
		['jsx', '<p>{a ? <i /> : <b />}</p>', [{ oneOf: [['i'], ['b']], orNone: false }]],
		['astro', '<p>{a ? <i /> : <b />}</p>', [{ oneOf: [['i'], ['b']], orNone: false }, '#ml-block']],
		['jsx', '<p>{a ? <i /> : null}</p>', [{ oneOf: [['i']], orNone: true }]],
		['jsx', '<p>{a ? <><i /><b /></> : "c"}</p>', [{ oneOf: [['i', 'b'], ['"c"']], orNone: false }]],
		['jsx', '<p>{a ? <i /> : b ? <b /> : <u />}</p>', [{ oneOf: [['i'], ['b'], ['u']], orNone: false }]],
		['jsx', '<p>{a && (b ? <i /> : <b />)}</p>', [{ oneOf: [['i'], ['b']], orNone: true }]],
		// It is not told when one of them is a name
		['jsx', '<p>{a ? <i /> : c}</p>', ['#ml-block', 'i?']],
		['jsx', '<p>{a}<b /></p>', ['#ml-block', 'b']],
		// All that is written in the expression, or nothing
		['jsx', '<p>{a && <i />}<b /></p>', [{ oneOf: [['i']], orNone: true }, 'b']],
		['jsx', '<p>{a && [<i />, <u />]}</p>', [{ oneOf: [['i', 'u']], orNone: true }]],
		[
			'jsx',
			'<p>{a && <>{b && <i />}<u /></>}</p>',
			[{ oneOf: [[{ oneOf: [['i']], orNone: true }, 'u']], orNone: true }],
		],
		['jsx', '<p>{a && <>{xs.map(x => <i />)}<u /></>}</p>', [{ oneOf: [['i?', 'u']], orNone: true }]],
		['jsx', '<p>{a && <i>{b && <u />}</i>}</p>', [{ oneOf: [['i']], orNone: true }]],
		[
			'jsx',
			'<p>{a && <i />}{b && <i />}</p>',
			[
				{ oneOf: [['i']], orNone: true },
				{ oneOf: [['i']], orNone: true },
			],
		],
		['astro', '<p>{a && <><i /><u /></>}<b /></p>', [{ oneOf: [['i', 'u']], orNone: true }, '#ml-block', 'b']],
		['jsx', '<p>{a && xs.map(x => <i />)}</p>', ['i?']],
		['astro', '<p>{a && xs.map(x => <i />)}</p>', ['i?']],
		['jsx', '<p>{a || <i />}</p>', ['#ml-block', 'i?']],
		['jsx', '<Nav><i /></Nav>', ['h2', 'ul']],
		[
			'svelte',
			'<p>{#if a}<Lead><u /></Lead>{:else}<b />{/if}</p>',
			[{ oneOf: [['i', 'u', 'b'], ['b']], orNone: false }],
		],
		['svelte', '<p><Lead>{#if a}<u />{/if}</Lead></p>', ['i', { oneOf: [['u']], orNone: true }, 'b']],
		// The tags of the conditional are beside its content
		[
			'erb',
			'<p><s></s><% if a %><i></i>\n<% else %><b></b><% end %><u></u></p>',
			['s', { oneOf: [['i', '#text'], ['b']], orNone: false }, 'u'],
		],
		[
			'erb',
			'<p><% if a %><% if b %><i></i><% end %><% elsif c %><b></b><% end %></p>',
			[{ oneOf: [[{ oneOf: [['i']], orNone: true }], ['b']], orNone: true }],
		],
		[
			'erb',
			'<p><% a.each do |b| %><u></u><% if b %><i></i><% end %><% end %></p>',
			['u?', { oneOf: [['i?']], orNone: true }],
		],
		// The element is in a branch itself
		['erb', '<% if a %><p><i></i></p><% end %>', ['i']],
		// It is not told where the condition ends
		['erb', '<p><% if a %><i></i><% b %></p>', ['#ml-block', 'i', '#ml-block']],
	])('group the branches of a chain: %s: %s', async (language, code, parts) => {
		const document = await load(language, code);
		const el = must([...document.querySelectorAll('*')].find(node => node.localName !== 'template'));
		expect(describeParts(getRenderedParts(el))).toStrictEqual(parts);
		expect(nodesOf(getRenderedParts(el)).filter(node => node.is(node.ELEMENT_NODE))).toStrictEqual(
			getRenderedChildrenOfEveryBranch(el).filter(node => node.is(node.ELEMENT_NODE)),
		);
	});
});
