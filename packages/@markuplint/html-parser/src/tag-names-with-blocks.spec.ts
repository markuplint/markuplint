import type { MLASTElement } from '@markuplint/ml-ast';

import { describe, expect, test } from 'vitest';

import { HtmlParser } from './parser.js';

const parse = (code: string) =>
	new HtmlParser({
		ignoreTags: [
			{ type: 'block', start: '<%', end: '%>' },
			{ type: 'block-comment', start: '{#', end: '#}' },
		],
	}).parse(code).nodeList;

/** The nodes, each with the name of its parent */
const treeOf = (code: string) => {
	const nodes = parse(code);
	const names = new Map(nodes.map(node => [node.uuid, node.nodeName]));
	return nodes
		.filter(node => node.raw !== '')
		.map(node => {
			const kind = node.type === 'invalid' ? `${node.type}:${node.kind}` : node.type;
			return `${kind} ${node.raw} < ${('parentNodeUuid' in node && names.get(node.parentNodeUuid ?? '')) || null}`;
		});
};

const attributesOf = (code: string) =>
	(parse(code).find(node => node.type === 'starttag') as MLASTElement).attributes.map(attr => [
		attr.type,
		attr.raw,
		attr.offset,
		attr.line,
		attr.col,
	]);

describe('an element whose name has a block in it', () => {
	test('has its end tag, and is one that nothing is known of', () => {
		const [element, , endTag] = parse('<h<% n %> id="a">b</h<%n%>>') as MLASTElement[];
		expect(element).toMatchObject({
			nodeName: 'h<% n %>',
			elementType: 'authored',
			partialName: 'h',
			raw: '<h<% n %> id="a">',
		});
		expect(endTag).toMatchObject({ type: 'endtag', nodeName: 'h<%n%>', raw: '</h<%n%>>' });
		expect(element!.pairNodeUuid).toBe(endTag!.uuid);
	});

	test('tells what its name starts with, and one with the whole name tells none', () => {
		const partialNames = (parse('<<% a %>></<% a %>><T<% b %>><li<% c %>>') as MLASTElement[])
			.filter(node => node.type === 'starttag')
			.map(node => [node.nodeName, node.elementType, node.partialName]);
		expect(partialNames).toStrictEqual([
			['<% a %>', 'authored', ''],
			['T<% b %>', 'authored', 't'],
			['li', 'html', undefined],
		]);
	});

	test('is told from another one whose block has the same length', () => {
		expect(treeOf('<<% a %>><<% b %>>c</<% b %>></<% a %>>')).toStrictEqual([
			'starttag <<% a %>> < null',
			'starttag <<% b %>> < <% a %>',
			'text c < <% b %>',
			'endtag </<% b %>> < <% a %>',
			'endtag </<% a %>> < null',
		]);
	});

	test('has the attributes after the name, also when the block has a line break', () => {
		expect(attributesOf('<h<% a\n b %> id="c" <% d %>>e</h<% a\n b %>>')).toStrictEqual([
			['attr', 'id="c"', 13, 2, 7],
			['spread', '<% d %>', 20, 2, 14],
		]);
	});

	test('is in the table that it is written in, as the element that is valid there', () => {
		expect(treeOf('<table><tr>\n<t<% h %>>a</t<% h %>></tr></table>')).toStrictEqual([
			'starttag <table> < null',
			'starttag <tr> < tbody',
			'text \n < tr',
			'starttag <t<% h %>> < tr',
			'text a < t<% h %>',
			'endtag </t<% h %>> < tr',
			'endtag </tr> < tbody',
			'endtag </table> < null',
		]);
		expect(treeOf('<table><tbody><<% t %>><td>a</<% t %>></table>')).toStrictEqual([
			'starttag <table> < null',
			'starttag <tbody> < table',
			'starttag <<% t %>> < tbody',
			'starttag <td> < <% t %>',
			'text a < td',
			'endtag </<% t %>> < tbody',
			'endtag </table> < null',
		]);
		expect(treeOf('<table><t<% t %>><tr></t<% t %>></table>')).toStrictEqual([
			'starttag <table> < null',
			'starttag <t<% t %>> < table',
			'starttag <tr> < t<% t %>',
			'endtag </t<% t %>> < table',
			'endtag </table> < null',
		]);
	});

	test('is moved out of a table when no element that is valid there starts so', () => {
		expect(treeOf('<table><tr><h<% h %>>a</h<% h %>></tr></table>')).toStrictEqual([
			'starttag <table> < null',
			'starttag <tr> < tbody',
			'starttag <h<% h %>> < null',
			'text a < h<% h %>',
			'endtag </h<% h %>> < null',
			'endtag </tr> < tbody',
			'endtag </table> < null',
		]);
	});

	test('is an option of a `select`', () => {
		expect(treeOf('<select><<% t %>>a</<% t %>></select>')).toStrictEqual([
			'starttag <select> < null',
			'starttag <<% t %>> < select',
			'text a < <% t %>',
			'endtag </<% t %>> < select',
			'endtag </select> < null',
		]);
	});

	test('that is unknown closes no heading when it is that of an end tag', () => {
		expect(treeOf('<h2>a</h<% b %>>c</h2>')).toStrictEqual([
			'starttag <h2> < null',
			'text a < h2',
			'invalid:text </h<% b %>> < h2',
			'text c < h2',
			'endtag </h2> < null',
		]);
	});

	test('is not closed by an end tag with another block', () => {
		expect(treeOf('<h<% a %>>b</h<% c %>>')).toStrictEqual([
			'starttag <h<% a %>> < null',
			'text b < h<% a %>',
			'invalid:text </h<% c %>> < h<% a %>',
		]);
	});

	test('has an end tag that closes nothing as far as the source tells: what it closes is not known', () => {
		expect(treeOf('<div>a</h<% n %>></div>')).toStrictEqual([
			'starttag <div> < null',
			'text a < div',
			'invalid:text </h<% n %>> < div',
			'endtag </div> < null',
		]);
	});
});

describe('a tag that the tree construction ignores', () => {
	test('has the source of a block in it', () => {
		expect(treeOf('<div><td class="<% a %>" <% b %>></b<% c %>></div>')).toStrictEqual([
			'starttag <div> < null',
			'invalid:starttag <td class="<% a %>" <% b %>> < div',
			'invalid:endtag </b<% c %>> < div',
			'endtag </div> < null',
		]);
	});
});

describe('an element with a block directly after its name', () => {
	test.each([
		['<li<% if (a) { %> class="b"<% } %>>c</li>', 'li', ['<% if (a) { %>', 'class="b"', '<% } %>']],
		['<input<% a %>>', 'input', ['<% a %>']],
		['<LI<% a %>>', 'LI', ['<% a %>']],
		['<li<% a\nb %> id=c>', 'li', ['<% a\nb %>', 'id=c']],
		['<<% t %><% a %>>b</<% t %>>', '<% t %>', ['<% a %>']],
		['<li{# a #} id=b>', 'li', ['id=b']],
		['<li{# a #}>', 'li', []],
	])('has it in the place of an attribute: %j', (code, name, attributes) => {
		const [element] = parse(code) as MLASTElement[];
		expect(element!.nodeName).toBe(name);
		expect(element!.attributes.map(attr => attr.raw)).toStrictEqual(attributes);
		expect(element!.raw).toBe(code.slice(0, element!.raw.length));
	});

	test('has it where it is written', () => {
		expect(attributesOf('<p>\n<li<% a %>\n<% b %>>').slice(0, 2)).toStrictEqual([]);
		expect(attributesOf('\n<li<% a %>\n<% b %>>')).toStrictEqual([
			['spread', '<% a %>', 4, 2, 4],
			['spread', '<% b %>', 12, 3, 1],
		]);
	});

	test('ends where the block does when the source does not close the tag', () => {
		expect(treeOf('<p>a<b<% c %></p>')).toStrictEqual([
			'starttag <p> < null',
			'text a < p',
			'starttag <b<% c %> < p',
			'endtag </p> < null',
		]);
		expect(attributesOf('<b<% c %></b>')).toStrictEqual([['spread', '<% c %>', 2, 1, 3]]);
	});
});
