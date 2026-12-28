import type { MLElement } from '../node/element.js';
import type { MLNode } from '../node/node.js';

import * as ejsParser from '@markuplint/ejs-parser';
import * as pugParser from '@markuplint/pug-parser';
import { describe, expect, test } from 'vitest';

import { createTestDocument } from '../../test/index.js';

import { mayBeAbsentWith, mayBeRenderedTogether } from './conditional-block.js';
import {
	areWrittenInOtherFlatBranches,
	endsInAnotherFlatBranch,
	FlatBranchIndex,
	rendersOneOf,
} from './flat-branches.js';
import { getPossiblePrecedingElements } from './preceding-elements.js';

/**
 * A short form of the tags of EJS: `{if a}`, `{else if b}`, `{else}`, `{for}`, `{switch}`, `{case 1}`, `{default}` and
 * `{/}` for the end of each of them
 */
function ejs(code: string) {
	return code.replaceAll(/\{([^}]*)\}/g, (_, tag: string) => {
		const [name, ...rest] = tag.split(' ');
		const expression = rest.join(' ');
		switch (tag) {
			case '/': {
				return '<% } %>';
			}
			case 'else': {
				return '<% } else { %>';
			}
			case 'for': {
				return '<% for (const x of xs) { %>';
			}
			case 'switch': {
				return '<% switch (x) { %>';
			}
			case 'default': {
				return '<% break; default: %>';
			}
		}
		return name === 'if'
			? `<% if (${expression}) { %>`
			: name === 'case'
				? `<% break; case ${expression}: %>`
				: `<% } else if (${expression.replace(/^if /, '')}) { %>`;
	});
}

function parse(code: string) {
	return createTestDocument(ejs(code), { parser: ejsParser });
}

function get(doc: ReturnType<typeof parse>, selector: string) {
	const el = doc.querySelector(selector);
	expect(el, selector).not.toBeNull();
	return el as MLElement<any, any>;
}

/** The nodes of each pattern: the name of an element and its `id`, and the text of a text */
function short(patterns: readonly Iterable<MLNode<any, any>>[]) {
	return patterns.map(nodes =>
		[...nodes]
			.map(node => (node.is(node.ELEMENT_NODE) ? `${node.localName}${node.id && `#${node.id}`}` : node.raw))
			.join(' '),
	);
}

describe('FlatBranchIndex', () => {
	const branch = (type: 'if' | 'if:else' | 'each', startOffset: number, endOffset: number) => ({
		type,
		expression: '',
		startOffset,
		endOffset,
	});

	test('the branches that a place is in', () => {
		const index = new FlatBranchIndex([
			{ branches: [branch('if', 10, 50), branch('if:else', 60, 90)] },
			{ branches: [branch('each', 20, 30)] },
			{ branches: [branch('if', 24, 27)] },
			{ branches: [branch('each', 40, 45)] },
			{ branches: [branch('each', 45, 48)] },
			{ branches: [branch('if', 60, 70)] },
			{ branches: [branch('if', 100, 100)] },
		]);
		const rangesAt = (offset: number) => index.at(offset).map(found => [found.startOffset, found.endOffset]);
		const outer = [10, 50];
		expect(
			[0, 9, 10, 19, 20, 25, 29, 30, 39, 40, 44, 45, 47, 48, 49, 50, 59, 60, 69, 70, 89, 90, 100].map(rangesAt),
		).toStrictEqual([
			[],
			[],
			[outer],
			[outer],
			[outer, [20, 30]],
			[outer, [20, 30], [24, 27]],
			[outer, [20, 30]],
			[outer],
			[outer],
			[outer, [40, 45]],
			[outer, [40, 45]],
			[outer, [45, 48]],
			[outer, [45, 48]],
			[outer],
			[outer],
			[],
			[],
			// Both start in one block
			[
				[60, 90],
				[60, 70],
			],
			[
				[60, 90],
				[60, 70],
			],
			[[60, 90]],
			[[60, 90]],
			[],
			[],
		]);
	});
});

describe('whether two elements may be rendered together', () => {
	test.each([
		// Together, and `b` may be absent with `a`
		['{if x}<i id="a"></i>{else}<i id="b"></i>{/}', false, true],
		['{if x}<i id="a"></i>{else if y}<i id="b"></i>{/}', false, true],
		['{if x}<i id="a"></i>{else if y}{else}<i id="b"></i>{/}', false, true],
		['{switch}{case 1}<i id="a"></i>{default}<i id="b"></i>{/}', false, true],
		['{if x}<i id="a"></i><i id="b"></i>{else}{/}', true, false],
		['{if x}<i id="a"></i>{/}{if x}<i id="b"></i>{/}', true, true],
		['{if x}<i id="a"></i>{/}<i id="b"></i>', true, false],
		['<i id="a"></i>{if x}<i id="b"></i>{/}', true, true],
		['{for}<i id="a"></i><i id="b"></i>{/}', true, false],
		['<i id="a"></i>{for}<i id="b"></i>{/}', true, true],
		// In another statement in the branch
		['{if x}{if y}<i id="a"></i>{/}{else}<p><i id="b"></i></p>{/}', false, true],
		['{if x}{if y}<i id="a"></i>{/}<i id="b"></i>{else}{/}', true, false],
		['{if x}<i id="a"></i>{if y}<i id="b"></i>{/}{else}{/}', true, true],
		// An element with a start tag in each branch
		['{if x}<p id="a">{else}<p id="b">{/}<i></i></p>', false, true],
		// The tags of an element are in branches, and what it has in it is not
		['{if x}<p id="a">{/}<i id="b"></i>{if x}</p>{/}', true, false],
		['{if x}<p id="b">{/}<i id="a"></i>{if x}</p>{/}', true, true],
		// The statement is not read
		['{if x}<i id="a"></i>{else}<i id="b"></i>', true, false],
	])('%s', (code, isTogether, mayBeAbsent) => {
		const doc = parse(code);
		const [a, b] = [get(doc, '#a'), get(doc, '#b')];
		expect(mayBeRenderedTogether(a, b)).toBe(isTogether);
		expect(mayBeRenderedTogether(b, a)).toBe(isTogether);
		expect(mayBeAbsentWith(b, a)).toBe(mayBeAbsent);
	});

	test('two attributes', () => {
		const [a, b, c] = get(parse('<p {if x} id="a" {else} id="b" {/} class="c"></p>'), 'p')
			.getAttributeTokens()
			.filter(attr => ['id', 'class'].includes(attr.name));
		expect(mayBeRenderedTogether(a!, b!)).toBe(false);
		expect(mayBeRenderedTogether(a!, c!)).toBe(true);
	});

	test('an element whose start tag is omitted is in the branches that all of its content is in', () => {
		const shared = parse('<table>{if x}<tr id="a"></tr>{else}<tr id="b"></tr>{/}</table>');
		expect(mayBeAbsentWith(get(shared, 'tbody'), get(shared, 'tr#b'))).toBe(false);
		const own = parse('<table>{if x}<tr id="a"></tr>{else}<caption></caption>{/}</table>');
		expect(mayBeRenderedTogether(get(own, 'tbody'), get(own, 'caption'))).toBe(false);
		expect(mayBeAbsentWith(get(own, 'tbody'), get(own, '#a'))).toBe(false);
		const nested = parse(
			'<table>{if x}{if y}<tr id="a"></tr>{/}<tr id="b"></tr>{else}<caption></caption>{/}</table>',
		);
		expect(mayBeRenderedTogether(get(nested, 'tbody'), get(nested, 'caption'))).toBe(false);
		expect(mayBeAbsentWith(get(nested, 'tbody'), get(nested, '#a'))).toBe(false);
		expect(mayBeAbsentWith(get(nested, '#a'), get(nested, 'tbody'))).toBe(true);
	});

	test('an element that a document has one of is in no branch', () => {
		const page = parse('<html>{if x}<body class="a"><p id="a">1</p>{else}<body><p id="b">2</p>{/}</body></html>');
		expect(mayBeRenderedTogether(get(page, 'body'), get(page, '#b'))).toBe(true);
		expect(mayBeRenderedTogether(get(page, '#a'), get(page, '#b'))).toBe(false);
		const whole = parse(
			'{if x}<html class="a"><head><title id="a">1</title></head>{else}<html><head><title id="b">2</title></head>{/}<body></body></html>',
		);
		expect(mayBeRenderedTogether(get(whole, 'html'), get(whole, '#b'))).toBe(true);
		expect(mayBeRenderedTogether(get(whole, 'head'), get(whole, '#b'))).toBe(true);
		expect(mayBeRenderedTogether(get(whole, '#a'), get(whole, '#b'))).toBe(false);
	});

	test('an element of another namespace with such a name is in a branch', () => {
		const doc = parse('{if x}<svg><html id="a"></html></svg>{else}<i id="b"></i>{/}');
		expect(mayBeRenderedTogether(get(doc, '#a'), get(doc, '#b'))).toBe(false);
	});

	test.each(['h1', 'html', 'head', 'body'])('a component is where it is written, though it stands for a `%s`', as => {
		const doc = createTestDocument(ejs('{if x}<x-a></x-a>{else}<x-b></x-b>{/}'), {
			parser: ejsParser,
			config: { pretenders: { data: [{ selector: 'x-a, x-b', as }] } },
		});
		expect(mayBeRenderedTogether(get(doc, 'x-a'), get(doc, 'x-b'))).toBe(false);
	});
});

test('whether two tags are written in two branches, also when the document has the element for both', () => {
	const doc = parse(
		'<html>{if x}<body class="a"><p id="a">1</p>{else}<p id="b">2</p>{/}<p id="c">3</p></body></html>',
	);
	const body = get(doc, 'body');
	expect(areWrittenInOtherFlatBranches(body, get(doc, '#b'))).toBe(true);
	expect(areWrittenInOtherFlatBranches(body, get(doc, '#a'))).toBe(false);
	expect(areWrittenInOtherFlatBranches(body, get(doc, '#c'))).toBe(false);
});

test('a document with a statement has a node that may be left out', () => {
	expect(parse('<p>a</p>').hasConditionalNode).toBe(false);
	expect(parse('{if x}<p>a</p>{/}').hasConditionalNode).toBe(true);
});

describe('the children in each way that they are rendered', () => {
	test.each([
		// Code, `alternativeChildNodes`, `conditionalChildNodes`
		['a', ['a'], ['a']],
		['{if x}<i></i>{else}<b></b>{/}', ['i', 'b'], ['i', 'b']],
		['{if x}<i></i>{/}', ['i'], ['i', '']],
		['{if x}<i></i>{else if y}<b></b>{/}', ['i', 'b'], ['i', 'b', '']],
		['{if x}<i></i>{else}{/}', ['i', ''], ['i', '']],
		['{if x} {else}<i></i>{/}', [' ', 'i'], ['', 'i']],
		['{if x} {/}<i></i> ', ['  i  '], ['i']],
		['1{if x}2<i></i>3{else}4{/}5', ['1 2 i 3 5', '1 4 5'], ['1 2 i 3 5', '1 4 5']],
		['{switch}{case 1}<i></i>{default}<b></b>{/}', ['i', 'b'], ['i', 'b']],
		['{switch}{case 1}<i></i>{/}', ['i'], ['i', '']],
		// Two statements
		['{if x}1{else}2{/}{if y}3{else}4{/}', ['1 3', '1 4', '2 3', '2 4'], ['1 3', '1 4', '2 3', '2 4']],
		// In each other
		['{if x}{if y}1{else}2{/}{else}3{/}', ['1', '2', '3'], ['1', '2', '3']],
		['{if x}{if y}1{/}{/}', ['1'], ['1', '']],
		// A loop is read as if it was rendered once
		['{for}1{/}', ['1'], ['1']],
		['{for}{if x}1{else}2{/}{/}', ['1', '2'], ['1', '2']],
		// An element that has a start tag in each branch is one of a branch as well
		['{if x}<i id="a">{else}<i id="b">{/}c</i>', ['i#a', 'i#b'], ['i#a', 'i#b']],
	])('%s', (code, alternative, conditional) => {
		const p = get(parse(`<div>${code}</div>`), 'div');
		expect(short(p.alternativeChildNodes())).toStrictEqual(alternative);
		expect(short(p.conditionalChildNodes())).toStrictEqual(conditional);
	});

	test('the branches that the element itself is in are not chosen again', () => {
		const div = get(parse('{if x}<div>1{if y}2{else}3{/}</div>{else}4{/}'), 'div');
		expect(short(div.alternativeChildNodes())).toStrictEqual(['1 2', '1 3']);
	});

	test('the children of the element that what is after the statement is in', () => {
		const doc = parse('{if x}<p id="a">1{else}<p id="b">2{/}3{if y}4{else}5{/}</p>');
		expect(short(get(doc, '#a').alternativeChildNodes())).toStrictEqual(['1 <% } else { %>']);
		expect(short(get(doc, '#b').alternativeChildNodes())).toStrictEqual(['2 3 4', '2 3 5']);
	});

	test('an element whose start tag is omitted is in each of them', () => {
		const table = get(parse('<table>{if x}<tr id="a"></tr>{else}<tr id="b"></tr>{/}</table>'), 'table');
		expect(short(table.alternativeChildNodes())).toStrictEqual(['tbody']);
		expect(short(table.querySelector('tbody')!.alternativeChildNodes())).toStrictEqual(['tr#a', 'tr#b']);
	});

	test('past the limit every branch is in one of them', () => {
		const code = Array.from({ length: 7 }, (_, i) => `{if x}<i id="a${i}"></i>{else}<i id="b${i}"></i>{/}`).join(
			'',
		);
		const div = get(parse(`<div>${code}</div>`), 'div');
		const all = (name: string) => Array.from({ length: 7 }, (_, i) => `i#${name}${i}`).join(' ');
		expect(short(div.alternativeChildNodes())).toStrictEqual([all('a'), all('b')]);
	});
});

describe('the elements that may be the last one before an element', () => {
	test.each([
		['<h1 id="a"></h1>{if x}<h2 id="b"></h2>{else}<h3 id="c"></h3>{/}<h4></h4>', ['c', 'b']],
		['<h1 id="a"></h1>{if x}<h2 id="b"></h2>{/}<h4></h4>', ['b', 'a']],
		['<h1 id="a"></h1>{if x}<h2 id="b"></h2>{else}<h4></h4>{/}', ['a']],
		['<h1 id="a"></h1>{for}<h2 id="b"></h2>{/}<h4></h4>', ['b', 'a']],
		['<h1 id="a"></h1>{if x}<h2 id="b"></h2>{else}{if y}<h3 id="c"></h3>{/}{/}<h4></h4>', ['c', 'b', 'a']],
		['<h1 id="a"></h1>{if x}<h2 id="b"></h2><h3 id="c"></h3>{else}<h2 id="d"></h2>{/}<p></p><h4></h4>', ['d', 'c']],
		['{if x}<h1 id="a"></h1><h2 id="b"></h2><h4></h4>{else}<h1 id="c"></h1>{/}', ['b']],
		['{if x}<h1 id="a"></h1>{else}{if y}<h2 id="b"></h2>{/}<h4></h4>{/}', ['b']],
		// The `tbody` that is not written has a row of each branch
		[
			'<table>{if x}<caption><h1 id="a"></h1></caption><tr><td><h2 id="b"></h2></td></tr>{else}<tr><td><h2 id="c"></h2></td></tr><tfoot><tr><td><h3 id="d"></h3></td></tr></tfoot>{/}</table><h4></h4>',
			['d', 'b'],
		],
		// The start tag of what the element is in is in a branch
		['<h1 id="a"></h1>{if x}<div class="a">{else}<div><h2 id="b"></h2>{/}<h4></h4></div>', ['b', 'a']],
	])('%s', (code, expected) => {
		const h4 = get(parse(code), 'h4');
		expect(getPossiblePrecedingElements(h4, 'h1, h2, h3').map(({ id }) => id)).toStrictEqual(expected);
	});
});

test('the elements before one that are in a block that is not read', () => {
	const code = `block a
  h1#a
  if x
    | <div class="b">
    h2#c
  else
    | <div>
    h3#d
  | </div>
h4 e`;
	const h4 = get(createTestDocument(code, { parser: pugParser }), 'h4');
	expect(getPossiblePrecedingElements(h4, 'h1, h2, h3').map(({ id }) => id)).toStrictEqual(['d', 'c']);
});

test.each([
	[['if', 'if:else'], true],
	[['if', 'if:elseif'], false],
	[['switch:case', 'switch:default'], true],
	[['switch:case'], false],
	[['each', 'each:empty'], true],
	[['each'], false],
	[['await', 'await:then', 'await:catch'], true],
	[['await', 'await:then'], false],
	[['await', 'await:catch'], false],
	[['await:then', 'await:catch'], false],
] as const)('whether a conditional with the branches %j always renders one of them', (types, expected) => {
	expect(rendersOneOf(types)).toBe(expected);
});

test.each([
	['<p id=a{if x} b {/}>c</p>', 'id', true],
	['<p {if x} id=a{/}b>c</p>', 'id', true],
	['<p {if x} id="a"{/}>b</p>', 'id', false],
	['<p id=a{if x}b{/} c>d</p>', 'id', false],
	['<p {if x} id="a" {/}>b</p>', 'id', false],
	['<p id="a {if x}b{/}">c</p>', 'id', false],
	['<p id="a">b</p>', 'id', false],
])('an attribute that a branch starts or ends in: %s', (code, name, expected) => {
	const attr = get(parse(code), 'p')
		.getAttributeTokens()
		.find(token => token.name === name);
	expect(endsInAnotherFlatBranch(attr!)).toBe(expected);
});

test('an element at the start of a branch is in it', () => {
	expect(endsInAnotherFlatBranch(get(parse('{if x}<i id="a">b</i> {/}'), 'i'))).toBe(false);
});
