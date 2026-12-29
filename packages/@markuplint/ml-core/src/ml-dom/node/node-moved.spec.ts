import type { MLElement } from './element.js';

import { JSDOM } from 'jsdom';
import { describe, expect, test } from 'vitest';

import { createTestDocument, createTestElement } from '../../test/index.js';
import { getPrecedingElementsOfId } from '../helper/id-reference.js';

type AnyNode = {
	readonly nodeName: string;
	readonly nodeType: number;
	readonly textContent: string | null;
	readonly childNodes: Iterable<unknown>;
};

/** The names of the elements and the texts, in the order of the tree; the texts beside each other are one */
function read(node: AnyNode): readonly unknown[] {
	const tree: unknown[] = [];
	for (const child of node.childNodes as Iterable<AnyNode>) {
		if (child.nodeType === 3) {
			const last = tree.at(-1);
			if (typeof last === 'string') {
				tree[tree.length - 1] = last + child.textContent;
			} else {
				tree.push(child.textContent);
			}
		} else {
			tree.push([child.nodeName.toLowerCase(), ...read(child)]);
		}
	}
	return tree;
}

/** The parser of jsdom is parse5 as well, but the tree and what reads it are those of the DOM Standard */
const domOf = (code: string) => new JSDOM(`<!doctype html><body>${code}</body>`).window.document;

const TABLE = '<table><div class="a">x</div>y<tr><td>z</td></tr></table>';

const MOVED = [
	TABLE,
	`<section>${TABLE}<p>after</p></section>`,
	'<div><table><b><i><p>x</b>y</i>z</table>w</div>',
	'<div><b><i><p>x</b>y</i>z</div>',
	'<table><tr><td><table><p>a</p><tr></tr></table></td></tr><p>b</p></table>',
	'<p>a</p><table>b<i>c</i></table>d',
	'<table><colgroup> x</table>',
	'<p>a</br></br>b',
];

describe('a node that the HTML parser moves', () => {
	test.each(MOVED)('is in its place in a document: %s', code => {
		const { body } = domOf(code);
		const document = createTestDocument(`<!doctype html><body>${code}</body>`);
		const bodyOfDocument = document.querySelector('body')!;
		expect(read(bodyOfDocument)).toStrictEqual(read(body));
		expect(bodyOfDocument.textContent).toBe(body.textContent);
	});

	test.each(MOVED)('is in its place at the top of a fragment: %s', code => {
		expect(read(createTestDocument(code))).toStrictEqual(read(domOf(code).body));
	});

	test('its siblings are those of the DOM', () => {
		const div = createTestElement(`<section>${TABLE}</section>`).querySelector('div')!;
		const table = div.ownerDocument.querySelector('table')!;
		expect(div.previousSibling).toBeNull();
		expect(div.nextSibling?.nodeName).toBe('#text');
		expect(div.nextElementSibling).toBe(table);
		expect(table.previousElementSibling).toBe(div);
		expect(table.nextSibling).toBeNull();
		expect(table.parentElement!.firstElementChild).toBe(div);
		expect(table.parentElement!.lastElementChild).toBe(table);
	});

	test.each([
		'div:first-child',
		'table:first-child',
		'div + table',
		'div ~ table',
		'table + div',
		'table ~ div',
		'div, table, td',
		'section:has(> div + table)',
	])('a selector meets what it meets in the DOM: %s', selector => {
		const code = `<section>${TABLE}</section>`;
		const names = (elements: Iterable<{ readonly localName: string }>) => [...elements].map(el => el.localName);
		expect(names(createTestDocument(code).querySelectorAll(selector))).toStrictEqual(
			names(domOf(code).querySelectorAll(selector)),
		);
	});

	test('`nodeList` is in the order of the source, and `nodesInTreeOrder` in that of the tree', () => {
		const document = createTestDocument(TABLE);
		const raws = (nodes: readonly { readonly raw: string }[]) => nodes.map(node => node.raw).filter(Boolean);
		expect(raws(document.nodeList)).toStrictEqual(['<table>', '<div class="a">', 'x', 'y', '<tr>', '<td>', 'z']);
		expect(raws(document.nodesInTreeOrder)).toStrictEqual([
			'<div class="a">',
			'x',
			'y',
			'<table>',
			'<tr>',
			'<td>',
			'z',
		]);
	});

	test('`nodesInTreeOrder` has the bogus nodes too', () => {
		const document = createTestDocument('<div><table><p>a</p></td><tr><td>b</td></tr></table></p></q></div>');
		const uuids = (nodes: readonly { readonly uuid: string }[]) => nodes.map(node => node.uuid).toSorted();
		expect(uuids(document.nodesInTreeOrder)).toStrictEqual(uuids(document.nodeList));
		expect(document.nodesInTreeOrder.slice(0, 2).map(node => node.raw)).toStrictEqual(['<div>', '<p>']);
	});

	test('`nodesInTreeOrder` has an element where it is rendered, when it is written before that', async () => {
		const document = createTestDocument('const a = <b><u/></b>; const c = <p><i/>{a}</p>;', {
			parser: await import('@markuplint/jsx-parser'),
		});
		const names = (nodes: typeof document.nodeList) =>
			nodes.filter(node => node.is(node.ELEMENT_NODE)).map(node => node.nodeName.toLowerCase());
		expect(names(document.nodeList)).toStrictEqual(['b', 'u', 'p', 'i']);
		expect(names(document.nodesInTreeOrder)).toStrictEqual(['p', 'i', 'b', 'u']);
	});

	test('`nodesInTreeOrder` is `nodeList` when nothing is moved', () => {
		const document = createTestDocument('<table><tr><td>z</td></tr></table>');
		expect(document.nodesInTreeOrder).toBe(document.nodeList);
	});

	test('what is subsequent to a node is after it in the tree', () => {
		const document = createTestDocument(TABLE);
		const after = (selector: string) =>
			document
				.querySelector(selector)!
				.findSubsequentNodes()
				.map(node => node.raw)
				.filter(Boolean);
		expect(after('div')).toStrictEqual(['y', '<table>', '<tr>', '<td>', 'z']);
		expect(after('table')).toStrictEqual([]);
	});

	test('an id that is after the element in the tree is not before it, though it is in the source', () => {
		const document = createTestDocument('<table><tr><td id="a">x</td></tr><p>y</p></table><i>z</i>');
		const td = document.querySelector('td')!;
		expect(getPrecedingElementsOfId(document.querySelector('p')!, 'a')).toStrictEqual([]);
		expect(getPrecedingElementsOfId(document.querySelector('i')!, 'a').map(el => el.uuid)).toStrictEqual([td.uuid]);
	});
});

/** The tree of a source in a language, without the white space around the texts */
async function treeOf(language: string, code: string) {
	const parser = await import(`@markuplint/${language}-parser`);
	const trim = (tree: readonly unknown[]): readonly unknown[] =>
		tree
			.map(node => (typeof node === 'string' ? node.trim() : trim(node as readonly unknown[])))
			.filter(node => node !== '');
	return trim(read(createTestDocument(code, { parser })));
}

describe('a node that is moved in a language', () => {
	const ROW = ['tr', ['td', 'z']];
	const BEFORE_TABLE = [['p', 'a'], 'c', ['table', ['tbody', ROW]]];
	const BLOCK = '#ml-block';

	test.each([
		// What the block renders is not known, so it is where it is written
		[
			'ejs',
			'<table><%= x %><tr><td>z</td></tr><p>a</p>c</table>',
			[['p', 'a'], 'c', ['table', [BLOCK], ['tbody', ROW]]],
		],
		['alpine', '<template x-for="a in b"><table><tr><td>z</td></tr><p>a</p>c</table></template>', BEFORE_TABLE],
		['markdown', '<table><tr><td>z</td></tr><p>a</p>c</table>\n', BEFORE_TABLE],
		['astro', '<div is:raw><table><tr><td>z</td></tr><p>a</p>c</table></div>', [['div', ...BEFORE_TABLE]]],
		// The table is not in what the content is read in, so that there is nothing to be before
		['astro', '<table is:raw><tr><td>z</td></tr><p>a</p></table>', [['table', ['tbody', ROW], ['p', 'a']]]],
		// The second `a` is after its content in the source
		[
			'astro',
			'<div is:raw><table><a><table><b>q</b></table><tr>x</tr></a></table></div>',
			[['div', ['a'], ['table'], ['a', ['b', 'q']], ['table'], ['tr'], ['a', 'x']]],
		],
		// The text and the tag of Pug are made anew after the HTML is read
		['pug', 'div\n  | <table><tr><td>z</td></tr>\n  p a\n  | c</table>', [['div', ...BEFORE_TABLE]]],
		['pug', 'div\n  <table>\n  if x\n    p a\n  | c\n  </table>', [['div', 'c', ['table', [BLOCK, ['p', 'a']]]]]],
		// The table is in a block, and what is after the block is not
		['pug', 'div\n  if x\n    <table><p>a</p></table>\n  | c', [['div', [BLOCK, ['p', 'a'], ['table']], 'c']]],
	])('%s: %s', async (language, code, expected) => {
		expect(await treeOf(language, code)).toStrictEqual(expected);
	});

	test('a block of a template language that the text has is moved with it when it is read as characters', async () => {
		expect(await treeOf('mustache', '<table>a{{ x }}b<tr><td>z</td></tr></table>')).toStrictEqual([
			'ab',
			['table', [BLOCK], ['tbody', ROW]],
		]);
	});
});

describe('the order of the tree is that of', () => {
	test.each([
		// The label that is directly in the table is before the table
		'<div><table><tr><td><label for="a">A</label><input id="a"></td></tr><label for="a">B</label></table></div>',
		// Of two elements that have the id, the second one of the source is the first
		'<label for="a">L</label><table><tr><td><input id="a"></td></tr><input id="a"></table>',
	])('the labels of a control: %s', code => {
		const ofDOM = [...domOf(code).querySelectorAll('input')].map(input =>
			[...input.labels!].map(label => label.textContent),
		);
		const ofDocument = [...createTestDocument(code).querySelectorAll('input')].map(input =>
			(input as MLElement<any, any>).getLabels().map(({ label }) => label.textContent),
		);
		expect(ofDocument).toStrictEqual(ofDOM);
		expect(ofDocument.flat().length).toBeGreaterThan(0);
	});
});

describe('the `image` element', () => {
	const image = (code: string, options?: Parameters<typeof createTestDocument>[1]) => {
		const { nodeList } = createTestDocument(code, options);
		return nodeList.flatMap(node => (node.is(node.ELEMENT_NODE) && /^<image/i.test(node.raw) ? [node] : []))[0]!;
	};

	test.each(['<image src="a">', '<IMAGE src="a">'])('is an `img`, and keeps the name that is written: %s', code => {
		const el = image(code);
		expect(el.localName).toBe('img');
		expect(el.nodeName).toBe(domOf(code).body.firstElementChild!.nodeName);
		expect(el.writtenTag.localName).toBe('img');
		expect(el.rawName).toBe(code.slice(1, 6));
		expect(el.renamedFrom).toBe(code.slice(1, 6));
		expect(el.isNamedByValue).toBe(false);
		expect(el.matches('img[src]')).toBe(true);
		expect(el.matches('image')).toBe(false);
	});

	test('in a component that renders an `svg` is one of SVG', () => {
		const el = image('<my:icon><image href="a"></my:icon>', {
			pretenders: [{ selector: 'my\\:icon', as: 'svg' }],
		});
		expect(el.localName).toBe('image');
		expect(el.renamedFrom).toBeUndefined();
	});

	test('of SVG is no `img`', () => {
		const el = image('<svg><image></image></svg>');
		expect(el.localName).toBe('image');
		expect(el.renamedFrom).toBeUndefined();
	});

	test.each([
		// The browser reads what these write
		['ejs', '<image <%= x %> src=a>', 'img', 'image'],
		['ejs', '<image<%= x %> src=a>', 'img', 'image'],
		['astro', '<div is:raw><image src="a"></div>', 'img', 'image'],
		['astro', '<div><image src="a" /></div>', 'img', 'image'],
		['astro', '<image src="a" />', 'img', 'image'],
		['astro', '<a href="x"><image src="a" /></a>', 'img', 'image'],
		['astro', '<image href="a" />', 'image', 'image'],
		['pug', 'image(src="a")', 'img', 'image'],
		['pug', '#{"image"}(src="a")', 'img', '#{"image"}'],
		// It can be rendered in an `svg`, and the attributes are those of SVG
		['pug', 'mixin a\n  image(href="a")', 'image', 'image'],
		['pug', 'block a\n  image(href="a")', 'image', 'image'],
		['ejs', '<% if (a) { %><image href="<%= x %>"/><% } %>', 'image', 'image'],
		['pug', 'mixin a\n  image(src="a")', 'img', 'image'],
		['pug', 'mixin a\n  div\n    image(href="a")', 'img', 'image'],
		['pug', 'div\n  if a\n    image(href="a")', 'img', 'image'],
		// An `img` has no content, and the element has it in the tree of the language
		['pug', 'image text', 'image', 'image'],
		// The name is not known
		['ejs', '<image-<%= x %> src=a>', 'image-<%= x %>', 'image-<%= x %>'],
		// The element is of SVG
		['astro', '<svg><image href="a" /></svg>', 'image', 'image'],
		['pug', 'svg\n  image(href="a")', 'image', 'image'],
		// The code of the client makes the element, not the parser
		['jsx', '<image src="a" />', 'image', 'image'],
	])('in %s: %s', async (language, code, localName, rawName) => {
		const parser = await import(`@markuplint/${language}-parser`);
		const el = createTestDocument(code, { parser }).nodeList.flatMap(node =>
			node.is(node.ELEMENT_NODE) ? [node] : [],
		);
		expect(el.at(-1)!.localName).toBe(localName);
		expect(el.at(-1)!.rawName).toBe(rawName);
	});
});

test.each([
	// What is rendered in a paragraph is written before it, or after it
	['const A = () => { const b = <b />; return <p><i />{b}<s /></p>; };', ['p', 'i', 'b', 's']],
	['const A = () => <p><i />{b()}<s /></p>; function b() { return <b><u /></b>; }', ['p', 'i', 'b', 'u', 's']],
	['const A = () => <p><i />{b()}</p>; const c = <s />; function b() { return <b />; }', ['p', 'i', 'b', 's']],
])('the elements of JSX are in the order that they are rendered in: %s', async (code, expected) => {
	const { parser } = await import('@markuplint/jsx-parser');
	const { nodesInTreeOrder } = createTestDocument(code, { parser });
	const elements = nodesInTreeOrder.filter(node => node.is(node.ELEMENT_NODE));
	expect(elements.map(({ rawName }) => rawName)).toStrictEqual(expected);
});

test.each([
	['written in the component', 'const g = () => <Box>{<Item />}</Box>'],
	['of a variable before the component', 'const g = () => { const w = <Item />; return <Box>{w}</Box> }'],
])('a component is selected by what the one around it stands for: %s', async (_, code) => {
	const document = createTestDocument(code, {
		parser: await import('@markuplint/jsx-parser'),
		pretenders: [
			{ selector: 'Box', as: 'ul' },
			{ selector: 'ul > Item', as: 'li' },
		],
	});
	expect(document.querySelectorAll('li')).toHaveLength(1);
});
