import type { MLElement } from '../node/element.js';
import type { MLNode } from '../node/node.js';
import type { MLText } from '../node/text.js';
import type { MLParser } from '@markuplint/ml-ast';
import type { OriginalNode, Pretender, PretenderContent } from '@markuplint/ml-config';
import type { MLMLSpec } from '@markuplint/ml-spec';

import htmlSpec from '@markuplint/html-spec';
import { getComposedParentElement, getComputedRole, getTreeParentElement } from '@markuplint/ml-spec';
import { describe, expect, test } from 'vitest';

import { createTestDocument } from '../../test/index.js';

import { getPretenderDeclaredElements, isPretenderDeclaredElement } from './declared-elements.js';
import { hasUnknownContent } from './unknown-content.js';

type Language = 'html' | 'jsx' | 'vue';

const parsers: Record<Language, () => Promise<{ readonly parser: Readonly<MLParser> }>> = {
	html: () => import('@markuplint/html-parser'),
	jsx: () => import('@markuplint/jsx-parser'),
	vue: () => import('@markuplint/vue-parser'),
};

/** The names of the attributes as React has them (`htmlFor`) */
const jsxSpec = { ...htmlSpec, acceptedAttrNames: 'idl' } as unknown as MLMLSpec;

async function load(code: string, pretenders: readonly Pretender[], language: Language = 'jsx') {
	return createTestDocument(code, {
		parser: await parsers[language](),
		specs: language === 'jsx' ? jsxSpec : undefined,
		pretenders,
	});
}

/** The component `X`, which stands for `as` */
const x = (as: OriginalNode): readonly Pretender[] => [{ selector: 'X', as }];

const slot = { slot: true } as const;
const dynamic = { dynamic: true } as const;

function must<T>(value: T | null | undefined): T {
	expect(value).not.toBeNull();
	expect(value).not.toBeUndefined();
	return value as T;
}

function contextOf(el: MLElement<any, any>) {
	const context = el.pretenderContext;
	expect(context?.type).toBe('pretender');
	return context as Extract<typeof context, { readonly type: 'pretender' }>;
}

function slotContentOf(el: MLElement<any, any>) {
	return must(contextOf(el).slotContent);
}

/** The nodes as markup, with `+` before the name of an element that a pretender declares */
function show(nodes: Iterable<MLNode<any, any>>): string {
	return [...nodes]
		.map(node => {
			if (node.is(node.ELEMENT_NODE)) {
				const mark = isPretenderDeclaredElement(node) ? '+' : '';
				return `<${mark}${node.localName}>${show(node.childNodes)}</${mark}${node.localName}>`;
			}
			return node.is(node.TEXT_NODE) ? node.data : `[${node.nodeName}]`;
		})
		.join('');
}

function nameOf(el: MLElement<any, any>) {
	return el.getAccessibleName('1.3');
}

function roleOf(el: MLElement<any, any>) {
	return getComputedRole(el.ownerMLDocument.specs, el, '1.3').role?.name ?? null;
}

describe('what a component renders', () => {
	const field: OriginalNode = {
		element: 'div',
		slots: [{ element: 'span', contents: [{ element: 'i', contents: [] }, slot] }],
		contents: [
			{ element: 'b', contents: [{ text: 'Name' }] },
			{ text: ' ' },
			{ element: 'span', contents: [{ element: 'i', contents: [] }, slot, { element: 'u' }] },
			{ element: 'p', contents: [{ element: 'em', contents: [{ text: 'required' }] }] },
		],
	};

	test('is a tree of the nodes that its pretender declares, with the children given to it in the element that holds the slot', async () => {
		const doc = await load('<X><input />!</X>', x(field));
		const component = must(doc.querySelector('X'));
		const { wrapper, childNodes, fill } = slotContentOf(component);
		expect(show(childNodes)).toBe(
			'<+b>Name</+b> <+span><+i></+i><input></input>!<+u></+u></+span><+p><+em>required</+em></+p>',
		);
		expect(must(wrapper).localName).toBe('span');
		expect(must(wrapper) === [...childNodes][2]).toBe(true);
		expect(show(fill([...component.childNodes]))).toBe('<+i></+i><input></input>!<+u></+u>');
		expect(show(component.childNodes)).toBe('<input></input>!');
	});

	test('has the elements that it declares at any depth, split at the children given to it', async () => {
		const doc = await load('<X><input /></X>', x(field));
		const declared = must(getPretenderDeclaredElements(must(doc.querySelector('X'))));
		expect(declared.before.map(el => el.localName)).toStrictEqual(['b', 'span', 'i']);
		expect(declared.after.map(el => el.localName)).toStrictEqual(['u', 'p', 'em']);
	});

	test('has each node in its parent, and the outermost ones in the component', async () => {
		const doc = await load('<X><input /></X>', x(field));
		const component = must(doc.querySelector('X'));
		const [b, space, , p] = slotContentOf(component).childNodes as unknown as MLElement<any, any>[];
		const [em] = p!.children;
		expect(must(b).parentElement === component).toBe(true);
		expect(must(space).parentElement === component).toBe(true);
		expect(must(em).parentElement === p).toBe(true);
		expect(must(em).getRootNode() === doc).toBe(true);
	});

	test('has a text as the pretender gives it: it is what is rendered, and not a source to read', async () => {
		const doc = await load('<X />', x({ element: 'p', contents: [{ text: ' a\n b &amp; ' }] }));
		const component = must(doc.querySelector('X'));
		const [text] = slotContentOf(component).childNodes as unknown as MLText<any, any>[];
		expect(must(text).data).toBe(' a\n b &amp; ');
		expect(must(text).renderedText).toStrictEqual([{ text: ' a\n b &amp; ', start: 0, end: 12 }]);
		expect(must(text).pretenderContext?.origin === component).toBe(true);
	});

	test('has no `pretenderContext` for a text of the markup', async () => {
		const doc = await load('<X>a</X>', x({ element: 'p', contents: [slot] }));
		const text = must(doc.querySelector('X')).childNodes[0] as unknown as MLText<any, any>;
		expect(text.pretenderContext).toBeNull();
	});

	test('has the children given to it at the first of the places in one element', async () => {
		const doc = await load('<X>a</X>', x({ element: 'p', contents: [slot, { text: '-' }, slot] }));
		expect(show(slotContentOf(must(doc.querySelector('X'))).childNodes)).toBe('a-');
	});

	test('has none of the children given to it when it does not render them', async () => {
		const as = { element: 'p', slots: null, contents: [{ element: 'b', contents: [{ text: 'a' }] }] } as const;
		const doc = await load('<X>x</X>', x(as));
		expect(show(slotContentOf(must(doc.querySelector('X'))).childNodes)).toBe('<+b>a</+b>');
	});

	test('has the children given to it in an element that is not told when more than one element holds the slot', async () => {
		const contents = [
			{ element: 'b', contents: [slot] },
			{ element: 'p', contents: [{ element: 'i', contents: [{ text: 'a' }, slot] }] },
			{ element: 'u' },
		];
		const doc = await load('<X>x</X>', x({ element: 'div', contents }));
		const component = must(doc.querySelector('X'));
		const { wrapper, childNodes, declared, fill } = slotContentOf(component);
		expect(wrapper).toBeNull();
		expect(show(childNodes)).toBe('<+b></+b><+p><+i>a</+i></+p><+u></+u><+#unknown>x</+#unknown>');
		expect(declared.before.map(el => el.localName)).toStrictEqual(['b', 'p', 'i', 'u']);
		expect(declared.after).toStrictEqual([]);
		expect(show(fill([...component.childNodes]))).toBe('x');
	});

	test('has nothing in place of white space when more than one element holds the slot', async () => {
		const contents = [
			{ element: 'b', contents: [slot] },
			{ element: 'i', contents: [slot] },
		];
		const doc = await load('<X> {/* a */} </X>', x({ element: 'div', contents }));
		expect(show(slotContentOf(must(doc.querySelector('X'))).childNodes)).toBe('<+b></+b><+i></+i>');
	});

	test('reads the wrappers of `slots` when `contents` does not say where the slot is', async () => {
		const as: OriginalNode = {
			element: 'div',
			slots: [{ element: 'p', contents: [{ element: 'i' }, slot] }],
			contents: [{ element: 'b' }],
		};
		const doc = await load('<X>x</X>', x(as));
		const { wrapper, childNodes } = slotContentOf(must(doc.querySelector('X')));
		expect(must(wrapper).localName).toBe('p');
		expect(show(childNodes)).toBe('<+p><+i></+i>x</+p>');
	});

	test('gives each element the namespace of where it is', async () => {
		const contents = [
			{ element: 'svg', contents: [{ element: 'g', contents: [{ element: 'title', contents: [] }] }] },
			{ element: 'svg', contents: [{ element: 'foreignObject', contents: [{ element: 'p' }, slot] }] },
		];
		const doc = await load('<X><b /></X>', x({ element: 'div', contents }));
		const { before } = must(getPretenderDeclaredElements(must(doc.querySelector('X'))));
		const svg = 'http://www.w3.org/2000/svg';
		const html = 'http://www.w3.org/1999/xhtml';
		expect(before.map(el => [el.localName, el.namespaceURI])).toStrictEqual([
			['svg', svg],
			['g', svg],
			['title', svg],
			['svg', svg],
			['foreignObject', svg],
			['p', html],
		]);
		expect(must(doc.querySelector('b')).namespaceURI).toBe(html);
	});

	test('does not take what a directive says of the component for a word on an element in it', async () => {
		const doc = await load(
			'<template><X v-if="a" v-slot="b">c</X></template>',
			x({ element: 'div', contents: [{ element: 'p', contents: [slot] }] }),
			'vue',
		);
		const component = must(doc.querySelector('X'));
		expect(component.blockBehavior?.type).toBe('if');
		expect(must(slotContentOf(component).wrapper).blockBehavior).toBeNull();
	});
});

describe('the attributes of an element that a component declares', () => {
	const inner = (definition: Extract<PretenderContent, { readonly element: string }>, code: string) =>
		load(code, x({ element: 'div', contents: [definition] })).then(doc => {
			const [el] = must(getPretenderDeclaredElements(must(doc.querySelector('X')))).before;
			return must(el);
		});

	test('are those of the usage site when the component passes them on, without the ones it takes', async () => {
		const el = await inner(
			{ element: 'a', inheritAttrs: true, omitInheritedAttrs: ['Title'], attrs: [{ name: 'href', value: '/' }] },
			'<X title="a" lang="b" />',
		);
		expect([...el.attributes].map(attr => [attr.localName, attr.value])).toStrictEqual([
			['lang', 'b'],
			['href', '/'],
		]);
		expect(el.mayHaveUnknownAttribute('id')).toBe(false);
	});

	test('are not all known when the usage site spreads an object that the component passes on', async () => {
		const el = await inner({ element: 'a', inheritAttrs: true }, '<X {...props} />');
		expect(el.mayHaveUnknownAttribute('id')).toBe(true);
	});

	test('are not all known when the component spreads an object on it (`dynamicAttrs`)', async () => {
		const el = await inner(
			{ element: 'a', dynamicAttrs: true, attrs: [{ name: 'lang', value: 'b' }] },
			'<X title="a" />',
		);
		expect(el.getAttribute('lang')).toBe('b');
		expect(el.getAttribute('title')).toBeNull();
		expect(el.hasSpreadAttr).toBe(true);
		expect(el.mayHaveUnknownAttribute('id')).toBe(true);
		expect(el.mayHaveUnknownAttribute('lang')).toBe(true);
	});
});

describe('how much is told of what a component renders', () => {
	const knownChildrenOf = (el: MLElement<any, any>) =>
		el.pretenderContext?.type === 'origin' ? el.pretenderContext.knownChildren : undefined;

	test.each<[string, PretenderContent, 'all' | 'some' | undefined]>([
		['no `contents`', { element: 'p' }, undefined],
		['no `contents` of an element that holds nothing', { element: 'img' }, 'all'],
		['no node', { element: 'p', contents: [] }, 'all'],
		['a text', { element: 'p', contents: [{ text: 'a' }] }, 'all'],
		['the slot', { element: 'p', contents: [slot] }, 'all'],
		['something that is not known', { element: 'p', contents: [{ text: 'a' }, dynamic] }, 'some'],
		['something in an element in it', { element: 'p', contents: [{ element: 'b', contents: [dynamic] }] }, 'all'],
	])('%s', async (_, definition, knownChildren) => {
		const doc = await load('<X />', x({ element: 'div', contents: [definition] }));
		const component = must(doc.querySelector('X'));
		const [el] = must(getPretenderDeclaredElements(component)).before;
		expect(knownChildrenOf(must(el))).toBe(knownChildren);
		expect(slotContentOf(component).knownChildren).toBe('all');
	});

	test.each<[string, OriginalNode, 'all' | 'some' | undefined]>([
		['something that is not known', { element: 'div', contents: [dynamic, slot] }, 'some'],
		['nothing beside the slot wrappers', { element: 'div', slots: [{ element: 'p' }] }, undefined],
	])('of the outermost element: %s', async (_, as, knownChildren) => {
		const doc = await load('<X />', x(as));
		expect(slotContentOf(must(doc.querySelector('X'))).knownChildren).toBe(knownChildren);
	});

	test('a definition whose `slots` is no list, which the schema of the configuration refuses, says nothing of a wrapper', async () => {
		const as = { element: 'div', slots: { element: 'p' } } as unknown as OriginalNode;
		const doc = await load('<X>a</X>', x(as));
		expect(contextOf(must(doc.querySelector('X'))).slotContent).toBeUndefined();
	});

	test('of the elements of a component that has several for the children', async () => {
		const as = {
			element: 'div',
			contents: [
				{ element: 'p', contents: [slot] },
				{ element: 'b', contents: [slot] },
				{ element: 'i', contents: [] },
			],
		};
		const knownChildrenIn = async (code: string) => {
			const { before, after } = must(
				getPretenderDeclaredElements(must((await load(code, x(as))).querySelector('X'))),
			);
			return [...before, ...after].map(el => knownChildrenOf(el));
		};
		expect(await knownChildrenIn('<X />')).toStrictEqual(['all', 'all', 'all']);
		// It is in one of the two
		expect(await knownChildrenIn('<X>a</X>')).toStrictEqual([undefined, undefined, 'all']);
	});

	test.each<[string, readonly PretenderContent[], boolean]>([
		['a text', [{ element: 'b', contents: [{ text: 'a' }] }], false],
		['an element that does not tell what it holds', [{ element: 'b' }], false],
		['something that is not known', [dynamic], true],
		['something in an element', [{ element: 'b', contents: [{ element: 'i', contents: [dynamic] }] }], true],
		[
			'something in a hidden element',
			[{ element: 'b', attrs: [{ name: 'aria-hidden', value: 'true' }], contents: [dynamic] }],
			false,
		],
	])('hasUnknownContent: %s', async (_, contents, unknown) => {
		const doc = await load('<X />', x({ element: 'button', contents }));
		expect(hasUnknownContent(must(doc.querySelector('X')))).toBe(unknown);
	});
});

describe('the element that a component renders a child in', () => {
	const wrapped = (...path: readonly string[]): OriginalNode => {
		const [element = 'div', ...rest] = path;
		let content: PretenderContent = slot;
		for (const name of rest.toReversed()) {
			content = { element: name, contents: [content] };
		}
		return { element, contents: [content] };
	};

	const parentsOf = (el: MLElement<any, any>) => {
		const names: string[] = [];
		for (let parent = el.treeParentElement; parent; parent = parent.treeParentElement) {
			names.push(parent.localName);
		}
		return names;
	};

	test('is the parent of the child, with the elements that it is in above it', async () => {
		const doc = await load('<main><X><tr /></X></main>', x(wrapped('div', 'table', 'tbody')));
		const tr = must(doc.querySelector('tr'));
		expect(parentsOf(tr)).toStrictEqual(['tbody', 'table', 'div', 'main']);
		expect(getTreeParentElement(tr) === tr.treeParentElement).toBe(true);
		expect(getComposedParentElement(tr) === tr.treeParentElement).toBe(true);
		expect(must(tr.parentElement) === must(doc.querySelector('X'))).toBe(true);
	});

	test('is the component when the element that it stands for holds the slot', async () => {
		const doc = await load('<X><p /></X>', x({ element: 'div', contents: [{ element: 'b' }, slot] }));
		expect(must(must(doc.querySelector('p')).treeParentElement) === must(doc.querySelector('X'))).toBe(true);
	});

	test('is found from a fragment and from an expression, and for a text', async () => {
		const doc = await load('<X><><p /></>{a && <s />}a</X>', x(wrapped('div', 'section')));
		expect(parentsOf(must(doc.querySelector('p')))).toStrictEqual(['section', 'div']);
		expect(parentsOf(must(doc.querySelector('s')))).toStrictEqual(['section', 'div']);
		const text = must(must(doc.querySelector('X')).childNodes[2]);
		expect(text.is(text.TEXT_NODE)).toBe(true);
		expect(must(text.treeParentElement).localName).toBe('section');
	});

	test('is one that is not told when more than one element holds the slot, in the element that holds them all', async () => {
		const contents = [
			{ element: 'b' },
			{
				element: 'main',
				contents: [
					{ element: 'p', contents: [slot] },
					{ element: 'nav', contents: [{ element: 'ul', contents: [slot] }] },
				],
			},
		];
		const doc = await load('<X><li /></X>', x({ element: 'div', contents }));
		const li = must(doc.querySelector('li'));
		expect(parentsOf(li)).toStrictEqual(['#unknown', 'main', 'div']);
		expect(must(li.treeParentElement).isUnresolvedComponent()).toBe(true);
	});

	test('is not known for what is given to another slot than the default one', async () => {
		const doc = await load(
			'<template><X><template #default><p /></template><template #header><s /></template></X></template>',
			x(wrapped('div', 'section')),
			'vue',
		);
		expect(parentsOf(must(doc.querySelector('p')))).toStrictEqual(['section', 'div']);
		expect(parentsOf(must(doc.querySelector('s')))).toStrictEqual(['#unknown', 'div']);
	});

	test('is none in the tree of a custom element, whose children are in its light DOM, but is where the flat tree has them', async () => {
		const pretenders = [{ selector: 'x-tabs', as: wrapped('div', 'section') }];
		const doc = await load('<x-tabs><p></p></x-tabs>', pretenders, 'html');
		const p = must(doc.querySelector('p'));
		expect(parentsOf(p)).toStrictEqual(['div']);
		expect(must(getComposedParentElement(p)).localName).toBe('section');
	});

	test('is found for a component of Vue that is written as a custom element is', async () => {
		const doc = await load(
			'<template><my-tabs><p /></my-tabs></template>',
			[{ selector: 'MyTabs', as: wrapped('div', 'section') }],
			'vue',
		);
		expect(parentsOf(must(doc.querySelector('p')))).toStrictEqual(['section', 'div']);
	});

	test('is the parent that a selector reads', async () => {
		const doc = await load('<X><li /></X>', x(wrapped('nav', 'ul')));
		const li = must(doc.querySelector('li'));
		expect(['ul > li', 'nav > ul > li', 'nav li', ':closest(ul)'].map(s => li.matches(s))).toStrictEqual([
			true,
			true,
			true,
			true,
		]);
		expect(li.matches('nav > li')).toBe(false);
		expect(must(li.closest('ul')).localName).toBe('ul');
	});

	test('decides the role of the child', async () => {
		const doc = await load('<X><tr><td>a</td></tr></X>', x(wrapped('div', 'table', 'tbody')));
		expect(['tr', 'td'].map(name => roleOf(must(doc.querySelector(name))))).toStrictEqual(['row', 'cell']);
	});
});

describe('what is given to a slot that the pretender does not tell the place of', () => {
	/** `X` with a `p` in its `header` slot */
	const loadHeader = (as: OriginalNode | string, inDefaultSlot = '') =>
		load(
			`<template><X>${inDefaultSlot}<template #header><p>a</p></template></X></template>`,
			[{ selector: 'X', as }],
			'vue',
		);
	const chainOf = (el: MLElement<any, any>) => {
		const names: string[] = [];
		for (let parent = must(el.treeParentElement).treeParentElement; parent; parent = parent.treeParentElement) {
			names.push(parent.localName);
		}
		return names;
	};

	const ul: PretenderContent = { element: 'ul', contents: [slot] };
	const footer: PretenderContent = { element: 'footer', contents: [dynamic] };

	test.each<[string, OriginalNode | string, readonly string[]]>([
		[
			'the element that has something that is not known',
			{ element: 'div', contents: [ul, footer] },
			['footer', 'div'],
		],
		[
			'the element that has all of what is not known',
			{
				element: 'div',
				contents: [{ element: 'main', contents: [ul, footer, { element: 'b', contents: [dynamic] }] }],
			},
			['main', 'div'],
		],
		[
			'the element of the slot',
			{ element: 'div', contents: [{ element: 'ul', contents: [slot, dynamic] }] },
			['ul', 'div'],
		],
		['the outermost element', { element: 'div', contents: [ul, dynamic] }, ['div']],
		// An element that does not tell what it holds may hold it, or what is around that element does
		[
			'the element around one that does not tell what it holds',
			{ element: 'div', contents: [{ element: 'main', contents: [{ element: 'h2' }, ul] }] },
			['main', 'div'],
		],
		[
			'an element around one that holds nothing',
			{ element: 'div', contents: [{ element: 'main', contents: [{ element: 'hr' }] }, footer] },
			['footer', 'div'],
		],
		[
			'the outermost element when the pretender tells all of the content',
			{ element: 'div', contents: [ul] },
			['div'],
		],
		[
			'the outermost element when it tells only what wraps the slot',
			{ element: 'div', slots: [{ element: 'ul' }] },
			['div'],
		],
		['the element that the component is a name of', 'div', ['div']],
	])('is in %s', async (_, as, expected) => {
		const doc = await loadHeader(as);
		expect(chainOf(must(doc.querySelector('p')))).toStrictEqual(expected);
	});

	test('is not among the children of the element that wraps those of the default slot', async () => {
		const doc = await loadHeader({ element: 'div', contents: [ul, footer] }, '<li />');
		const { wrapper, childNodes, declared } = slotContentOf(must(doc.querySelector('X')));
		expect(show(must(wrapper).childNodes)).toBe('<li></li>');
		expect(show(childNodes)).toBe(
			'<+ul><li></li></+ul><+footer><+#unknown><template><p>a</p></template></+#unknown></+footer>',
		);
		// It is no element that the pretender declares
		expect([...declared.before, ...declared.after].map(el => el.localName)).toStrictEqual(['ul', 'footer']);
	});

	test.each<[string, OriginalNode | string, boolean, 'all' | 'some' | undefined]>([
		['somewhere else', { element: 'div', contents: [ul, footer] }, false, 'all'],
		[
			'in the element of the slot',
			{ element: 'div', contents: [{ element: 'ul', contents: [slot, dynamic] }] },
			true,
			'all',
		],
		['somewhere in the outermost element', { element: 'div', contents: [ul, dynamic] }, false, 'some'],
		// It may be the child that an element lacks
		['nowhere', { element: 'div', contents: [ul] }, true, undefined],
		['in the element of a name', 'ul', true, 'all'],
	])('may be a child that is missed when its place is %s', async (_, as, mutable, knownChildren) => {
		const content = slotContentOf(must((await loadHeader(as)).querySelector('X')));
		expect(content.mutable).toBe(mutable);
		expect(content.knownChildren).toBe(knownChildren);
	});

	test('may be in any element of a component that tells all of its content', async () => {
		const doc = await loadHeader({ element: 'div', contents: [ul, { element: 'b', contents: [{ text: 'a' }] }] });
		const component = must(doc.querySelector('X'));
		const { before, after } = must(getPretenderDeclaredElements(component));
		const known = [...before, ...after].map(
			el => el.pretenderContext?.type === 'origin' && el.pretenderContext.knownChildren,
		);
		expect(known).toStrictEqual([undefined, undefined]);
		expect(hasUnknownContent(component)).toBe(false);
	});

	test('is found beside white space', async () => {
		const as = { element: 'div', contents: [ul, footer] };
		const doc = await load(
			'<template><X><template #header> <p>a</p> </template></X></template>',
			[{ selector: 'X', as }],
			'vue',
		);
		expect(chainOf(must(doc.querySelector('p')))).toStrictEqual(['footer', 'div']);
	});

	test('gives the component a name', async () => {
		expect(nameOf(must((await loadHeader('button')).querySelector('X')))).toBe('a');
		const as = { element: 'button', contents: [{ element: 'b', contents: [slot] }, dynamic] };
		expect(nameOf(must((await loadHeader(as, 'b')).querySelector('X')))).toBe('b a');
	});

	test('is in an element that a report is put on the component for', async () => {
		const doc = await loadHeader({ element: 'div', contents: [ul, footer] });
		const context = must(must(must(doc.querySelector('p')).treeParentElement).pretenderContext);
		expect(context.type === 'origin' && context.origin === doc.querySelector('X')).toBe(true);
	});

	test('is an HTML element, or one of SVG where every place for it gives that', async () => {
		const svg = 'http://www.w3.org/2000/svg';
		const namespaceOf = async (as: OriginalNode | string) => {
			const doc = await load(
				'<template><X><template #icon><a /></template></X></template>',
				[{ selector: 'X', as }],
				'vue',
			);
			return must(doc.querySelector('a')).namespaceURI;
		};
		const inSvg = { element: 'svg', contents: [{ element: 'g', contents: [dynamic] }] };
		expect(await namespaceOf({ element: 'div', contents: [ul, inSvg] })).toBe(svg);
		expect(await namespaceOf('svg')).toBe(svg);
		expect(await namespaceOf({ element: 'div', contents: [ul, footer] })).toBe('http://www.w3.org/1999/xhtml');
		// Not known: as it is parsed
		expect(await namespaceOf({ element: 'div', contents: [inSvg, footer] })).toBe('http://www.w3.org/1999/xhtml');
	});

	test('is where the component that a name makes a component is found by its name', async () => {
		const doc = await loadHeader({ element: 'div', contents: [ul, footer] });
		const p = must(doc.querySelector('p'));
		expect(['X p', 'X > p', 'div p', 'footer p', ':closest(footer)'].map(s => p.matchState(s))).toStrictEqual([
			'matched',
			'matched',
			'matched',
			'matched',
			'matched',
		]);
		// Which element is around it in the footer is not told
		expect(['footer > p', 'dl > p', ':not(ul) > p'].map(s => p.matchState(s))).toStrictEqual([
			'unknown',
			'unknown',
			'unknown',
		]);
		expect(p.matchState('ul p')).toBe('unmatched');
	});
});

describe('the children that a component does not say that it renders', () => {
	const mapped = { element: 'nav', slots: null, contents: [{ element: 'ul', contents: [dynamic] }] } as const;

	test('may be in what is not known of it, and are none of its content', async () => {
		const doc = await load('<X>a<b /></X>', x(mapped));
		const component = must(doc.querySelector('X'));
		const { childNodes, wrapper, declared } = slotContentOf(component);
		expect(show(childNodes)).toBe('<+ul></+ul>');
		expect(must(wrapper).localName).toBe('nav');
		expect(show(declared.before)).toBe('<+ul></+ul>');
		const holder = must(must(doc.querySelector('b')).treeParentElement);
		expect(show([holder])).toBe('<+#unknown>a<b></b></+#unknown>');
		expect(must(holder.treeParentElement) === declared.before[0]).toBe(true);
		expect(nameOf(component)).toBe('');
	});

	test('are nowhere when all of its content is known', async () => {
		const doc = await load('<X>a<b /></X>', x({ ...mapped, contents: [{ element: 'ul', contents: [] }] }));
		const component = must(doc.querySelector('X'));
		expect(must(must(doc.querySelector('b')).treeParentElement) === component).toBe(true);
		expect(show(slotContentOf(component).childNodes)).toBe('<+ul></+ul>');
	});
});

describe('what a component renders next to a node', () => {
	const item = (id: string): PretenderContent => ({
		element: 'li',
		attrs: [{ name: 'id', value: id }],
		contents: [{ element: 'b' }],
	});

	/** `<ul>`, or a `div` with a `ul` in it, that has an `li` before and an `li` after the children given to it */
	const list = (inDiv: boolean): OriginalNode => {
		const contents: readonly PretenderContent[] = [item('first'), { text: '-' }, slot, item('last')];
		return inDiv ? { element: 'div', contents: [{ element: 'ul', contents }] } : { element: 'ul', contents };
	};

	test.each([
		['the element that it stands for', false],
		['an element in it', true],
	])('is what a sibling combinator finds for a child given to it, in %s', async (_, inDiv) => {
		const doc = await load('<X><li /><li /></X>', x(list(inDiv)));
		const [first, second] = must(doc.querySelector('X')).children;
		const selectors = ['#first + li', '#first ~ li', 'li:first-child', 'li:has(+ #last)', 'li:has(~ #last)'];
		expect(selectors.map(s => must(first).matches(s))).toStrictEqual([true, true, false, false, true]);
		expect(selectors.map(s => must(second).matches(s))).toStrictEqual([false, true, false, true, true]);
		expect(must(first).previousElementSibling).toBeNull();
	});

	test('is what a sibling combinator finds for an element that it renders itself', async () => {
		const doc = await load('<X><li class="given" /></X>', x(list(false)));
		const component = must(doc.querySelector('X'));
		const [first, last] = [...component.treeChildren].filter(el => isPretenderDeclaredElement(el));
		expect(must(first).matches('li:first-child:has(+ .given + #last)')).toBe(true);
		expect(must(last).matches('#first + .given + li')).toBe(true);
		expect(must(last).previousElementSibling === component.children[0]).toBe(true);
		expect(must(first).previousSibling).toBeNull();
		expect(must(must(first).nextSibling).nodeName).toBe('#text');
	});

	test('is not known when more than one element holds the slot, or for a child given to another slot', async () => {
		const contents = [{ element: 'p' }, { element: 'p', contents: [slot] }, { element: 'div', contents: [slot] }];
		const doc = await load('<X><b /><i /></X>', x({ element: 'div', contents }));
		expect(must(doc.querySelector('b')).matches(':first-child')).toBe(true);
		expect(must(doc.querySelector('i')).matches('b + i')).toBe(true);

		const vue = await load('<template><X><template #header><s /></template></X></template>', x(list(false)), 'vue');
		expect(must(must(vue.querySelector('X')).children[0]).matches(':first-child')).toBe(true);
	});

	test('is not next to a child of a custom element, which is in its light DOM', async () => {
		const doc = await load('<x-list><li></li></x-list>', [{ selector: 'x-list', as: list(false) }], 'html');
		expect(must(doc.querySelector('li')).matches(':first-child')).toBe(true);
	});
});

describe('what a selector finds in a component', () => {
	const card: OriginalNode = {
		element: 'div',
		contents: [
			{ element: 'header', contents: [{ element: 'h2' }] },
			{ element: 'section', contents: [slot] },
		],
	};

	test.each([
		['div:has(h2)', true],
		['div:has(> header)', true],
		['div:has(> section > p)', true],
		['div:has(p)', true],
		['div:has(> p)', false],
		['div:has(footer)', false],
	])(
		'are the elements that it renders itself, with the children given to it in their place: %s',
		async (selector, expected) => {
			const doc = await load('<X><p /></X>', x(card));
			expect(must(doc.querySelector('X')).matches(selector)).toBe(expected);
		},
	);

	test('are found through a component in a component', async () => {
		const doc = await load('<Y><X><p /></X></Y>', [
			...x(card),
			{ selector: 'Y', as: { element: 'main', contents: [{ element: 'article', contents: [slot] }] } },
		]);
		const main = must(doc.querySelector('Y'));
		expect(main.matches('main:has(> article > div > section > p)')).toBe(true);
	});

	test('are only the children in its light DOM for a custom element', async () => {
		const doc = await load('<x-card><p></p></x-card>', [{ selector: 'x-card', as: card }], 'html');
		const component = must(doc.querySelector('x-card'));
		expect(['div:has(> p)', 'div:has(h2)'].map(s => component.matches(s))).toStrictEqual([true, false]);
	});
});

describe('the name of a component', () => {
	const alt = (value: string) => ({ element: 'img', attrs: [{ name: 'alt', value }] });
	const hidden = { attrs: [{ name: 'aria-hidden', value: 'true' }] };

	test.each<[string, readonly PretenderContent[], string, string]>([
		['a text', [{ text: 'a' }], '<X />', 'a'],
		[
			'a text in elements',
			[{ element: 'b', contents: [{ element: 'i', contents: [{ text: 'a' }] }] }],
			'<X />',
			'a',
		],
		['an image', [{ element: 'span', contents: [alt('a')] }], '<X />', 'a'],
		['nothing', [], '<X />', ''],
		['a text beside the slot', [{ text: 'a ' }, slot], '<X>b</X>', 'a b'],
		[
			'a text beside the element that holds the slot',
			[
				{ element: 'b', contents: [{ text: 'a ' }] },
				{ element: 'i', contents: [slot, { text: ' c' }] },
			],
			'<X>b</X>',
			'a b c',
		],
		['a hidden element', [{ element: 'b', ...hidden, contents: [{ text: 'a' }] }, { text: 'b' }], '<X />', 'b'],
		['a hidden element that holds the slot', [{ element: 'b', ...hidden, contents: [slot] }], '<X>a</X>', ''],
	])('from its content: %s', async (_, contents, code, name) => {
		const doc = await load(code, x({ element: 'button', contents }));
		expect(nameOf(must(doc.querySelector('X')))).toBe(name);
	});

	test('from an element that it declares, by a reference', async () => {
		const contents = [
			{
				element: 'p',
				contents: [{ element: 'b', attrs: [{ name: 'id', value: 't' }], contents: [{ text: 'a' }] }],
			},
		];
		const doc = await load('<section aria-labelledby="t"><X /></section>', x({ element: 'div', contents }));
		const section = must(doc.querySelector('section'));
		expect(nameOf(section)).toBe('a');
		expect(must(doc.getElementById('t')).referencedTextMayBeUnknown()).toBe(false);
	});

	test.each<[string, Partial<Extract<PretenderContent, { readonly element: string }>>, boolean]>([
		['is told', { contents: [{ text: 'a' }] }, false],
		['is told to be nothing', { contents: [] }, false],
		['is not told', {}, true],
		['is not known', { contents: [dynamic] }, true],
	])('what an element that it declares holds %s, for a reference to it', async (_, definition, unknown) => {
		const heading = { element: 'h2', attrs: [{ name: 'id', value: 't' }], ...definition };
		const doc = await load('<X />', x({ element: 'div', contents: [heading] }));
		expect(must(doc.getElementById('t')).referencedTextMayBeUnknown()).toBe(unknown);
	});
});

test('an element that a component renders on a condition may leave the name to the one after it', async () => {
	const legend = (text: string, optional: boolean): PretenderContent => ({
		element: 'legend',
		optional,
		contents: text ? [{ text }] : [],
	});
	const mayBeNamed = async (contents: readonly PretenderContent[]) => {
		const doc = await load('<X />', x({ element: 'fieldset', contents }));
		return must(doc.querySelector('X')).mayHaveAccessibleName('1.3');
	};
	expect(await mayBeNamed([legend('', true), legend('a', false)])).toBe(true);
	expect(await mayBeNamed([legend('', false), legend('a', false)])).toBe(false);
	expect(await mayBeNamed([legend('', true), legend('', false)])).toBe(false);
});

describe('an id in what a component renders', () => {
	const mayHoldUnknownId = async (contents: readonly PretenderContent[], code = '<><X /><p /></>') => {
		const doc = await load(code, x({ element: 'div', contents }));
		return must(doc.querySelector('p')).treeMayHoldUnknownId();
	};

	test.each<[string, PretenderContent, boolean]>([
		['a known element', { element: 'b', contents: [{ element: 'i', contents: [{ text: 'a' }] }] }, false],
		['a spread', { element: 'b', contents: [{ element: 'i', dynamicAttrs: true }] }, true],
		[
			'an id that is not known',
			{ element: 'b', contents: [{ element: 'i', attrs: [{ name: 'id', value: dynamic }] }] },
			true,
		],
		['something that is not known', { element: 'b', contents: [{ element: 'i', contents: [dynamic] }] }, true],
	])('may be one that is not told, at any depth: %s', async (_, content, unknown) => {
		await expect(mayHoldUnknownId([content])).resolves.toBe(unknown);
	});
});

describe('a label that a component renders', () => {
	const labelsOf = (el: MLElement<any, any>) => el.getLabels().map(({ label, isKnown }) => [show([label]), isKnown]);

	test('names a control given to it, which it renders in the label', async () => {
		const doc = await load(
			'<X><input /></X>',
			x({ element: 'div', contents: [{ element: 'label', contents: [{ text: 'a' }, slot] }] }),
		);
		const input = must(doc.querySelector('input'));
		expect(labelsOf(input)).toStrictEqual([['<+label>a<input></input></+label>', true]]);
		expect(nameOf(input)).toBe('a');
	});

	test('names a control by its id', async () => {
		const label = { element: 'label', attrs: [{ name: 'htmlFor', value: 'i' }], contents: [{ text: 'a' }] };
		const doc = await load(
			'<X><input id="i" /></X>',
			x({ element: 'div', contents: [{ element: 'p', contents: [label] }, slot] }),
		);
		const input = must(doc.querySelector('input'));
		expect(labelsOf(input)).toStrictEqual([['<+label>a</+label>', true]]);
		expect(nameOf(input)).toBe('a');
	});

	test('names the control that it declares before the one given to it', async () => {
		const contents = [
			{ element: 'span', contents: [{ element: 'input' }] },
			{ element: 'span', contents: [slot] },
		];
		const doc = await load('<X><input /></X>', x({ element: 'label', contents }));
		expect(labelsOf(must(doc.querySelector('input')))).toStrictEqual([]);
	});
});

describe('the elements in an element, in the order of the tree', () => {
	test('have those that the element declares itself, around the ones given to it', async () => {
		const contents = [{ element: 'p', contents: [{ element: 'b' }, slot, { element: 'i' }] }, { element: 'u' }];
		const doc = await load('<X><s><a /></s></X>', x({ element: 'div', contents }));
		const component = must(doc.querySelector('X'));
		const names = (el: MLElement<any, any>) => el.elementsInTreeOrder().map(({ localName }) => localName);
		expect(names(component)).toStrictEqual(['p', 'b', 's', 'a', 'i', 'u']);
		expect(names(must(slotContentOf(component).wrapper))).toStrictEqual(['b', 's', 'a', 'i']);
	});
});
