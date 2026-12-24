import type { MLASTNodeTreeItem } from '@markuplint/ml-ast';

import { describe, expect, test } from 'vitest';

import { parser } from './index.js';

/** The nodes as `type(kind) raw < parent`, an element that the source does not have in brackets */
const nodesOf = (code: string) => {
	const { nodeList } = parser.parse(code);
	const name = (node: MLASTNodeTreeItem | undefined) =>
		node ? (node.raw === '' ? `[${node.nodeName}]` : node.nodeName) : 'null';
	return nodeList.map(node => {
		const type = node.type === 'invalid' ? `invalid(${node.kind})` : node.type;
		const parent = nodeList.find(other => other.uuid === node.parentNodeUuid);
		return `${node.line}:${node.col} ${type} ${node.raw || name(node)} < ${name(parent)}`;
	});
};

describe('a start tag that the tree construction ignores', () => {
	test.each([
		'<td>',
		'<tr class="x">',
		'<caption>',
		'<col>',
		'<colgroup>',
		'<frame>',
		'<frameset>',
		'<head>',
		'<html lang="en">',
		'<body class="a">',
		'<tbody>',
		'<tfoot>',
		'<th>',
		'<thead>',
	])('is a node of its own, between the texts around it: %s', tag => {
		expect(nodesOf(`<div>a${tag}b</div>`)).toStrictEqual([
			'1:1 starttag <div> < null',
			'1:6 text a < div',
			`1:7 invalid(starttag) ${tag} < div`,
			`1:${7 + tag.length} text b < div`,
			`1:${8 + tag.length} endtag </div> < null`,
		]);
	});

	test('is a node when there is no text around it', () => {
		expect(nodesOf('<div><td></div>')).toStrictEqual([
			'1:1 starttag <div> < null',
			'1:6 invalid(starttag) <td> < div',
			'1:10 endtag </div> < null',
		]);
		expect(nodesOf('<div><p>a</p><td><p>b</p></div>')).toStrictEqual([
			'1:1 starttag <div> < null',
			'1:6 starttag <p> < div',
			'1:9 text a < p',
			'1:10 endtag </p> < div',
			'1:14 invalid(starttag) <td> < div',
			'1:18 starttag <p> < div',
			'1:21 text b < p',
			'1:22 endtag </p> < div',
			'1:26 endtag </div> < null',
		]);
	});

	test('and its end tag are two nodes', () => {
		expect(nodesOf('<div><td>a</td></div>')).toStrictEqual([
			'1:1 starttag <div> < null',
			'1:6 invalid(starttag) <td> < div',
			'1:10 text a < div',
			'1:11 invalid(endtag) </td> < div',
			'1:16 endtag </div> < null',
		]);
	});

	test('is a `form` in a `form`, whose first end tag closes the outer one', () => {
		expect(nodesOf('<form>a<form>b</form></form>')).toStrictEqual([
			'1:1 starttag <form> < null',
			'1:7 text a < form',
			'1:8 invalid(starttag) <form> < form',
			'1:14 text b < form',
			'1:15 endtag </form> < null',
			'1:22 invalid(endtag) </form> < null',
		]);
	});

	test('is a `form` in a `select` that is in a `form`', () => {
		expect(nodesOf('<form><select><form></select></form>')).toStrictEqual([
			'1:1 starttag <form> < null',
			'1:7 starttag <select> < form',
			'1:15 invalid(starttag) <form> < select',
			'1:21 endtag </select> < form',
			'1:30 endtag </form> < null',
		]);
	});

	test('is in a list between two items', () => {
		expect(nodesOf('<ul><li>a</li><frame><li>b</li></ul>')).toStrictEqual([
			'1:1 starttag <ul> < null',
			'1:5 starttag <li> < ul',
			'1:9 text a < li',
			'1:10 endtag </li> < ul',
			'1:15 invalid(starttag) <frame> < ul',
			'1:22 starttag <li> < ul',
			'1:26 text b < li',
			'1:27 endtag </li> < ul',
			'1:32 endtag </ul> < null',
		]);
	});

	test('is in a document, too', () => {
		expect(
			nodesOf('<!doctype html><html><head></head><body><p>a<td>b</p><html></body></html>').slice(5),
		).toStrictEqual([
			'1:41 starttag <p> < body',
			'1:44 text a < p',
			'1:45 invalid(starttag) <td> < p',
			'1:49 text b < p',
			'1:50 endtag </p> < body',
			'1:54 invalid(starttag) <html> < body',
			'1:60 endtag </body> < html',
			'1:67 endtag </html> < null',
		]);
	});

	test('has the line and the column of the source', () => {
		expect(nodesOf('<div>\n  a\n  <td\n  class="x">\n  b\n</div>')).toStrictEqual([
			'1:1 starttag <div> < null',
			'1:6 text \n  a\n   < div',
			'3:3 invalid(starttag) <td\n  class="x"> < div',
			'4:13 text \n  b\n < div',
			'6:1 endtag </div> < null',
		]);
	});

	// https://html.spec.whatwg.org/multipage/parsing.html#parsing-main-inbody: the elements are in the tree, but parse5
	// follows the "in select" insertion mode, which the Standard does not have
	test('is not one in a `select` that only parse5 ignores, nor is its end tag', () => {
		expect(nodesOf('<select><option><span>a</span></option></select>')).toStrictEqual([
			'1:1 starttag <select> < null',
			'1:9 starttag <option> < select',
			'1:17 invalid(text) <span> < option',
			'1:23 text a < option',
			'1:24 invalid(text) </span> < option',
			'1:31 endtag </option> < select',
			'1:40 endtag </select> < null',
		]);
		expect(nodesOf('<select><option>a<td>b</i></option></select>')).toStrictEqual([
			'1:1 starttag <select> < null',
			'1:9 starttag <option> < select',
			'1:17 text a < option',
			'1:18 invalid(starttag) <td> < option',
			'1:22 text b < option',
			'1:23 invalid(endtag) </i> < option',
			'1:27 endtag </option> < select',
			'1:36 endtag </select> < null',
		]);
	});
});

// What the fragment is a part of is not known, and each of these is an element in a `table`
describe('a part of a table at the top of a fragment', () => {
	test.each([
		[
			'<col>\n<tr><td>a</td></tr>',
			['1:1 starttag <col> < null', '2:1 starttag <tr> < null', '2:5 starttag <td> < tr'],
		],
		['<td>a</td>\n<tr></tr>', ['1:1 starttag <td> < null', '2:1 starttag <tr> < null']],
		[
			'<p>a</p><td>b</td><p>c</p>',
			['1:1 starttag <p> < null', '1:9 starttag <td> < null', '1:19 starttag <p> < null'],
		],
		['a <tr></tr>', ['1:3 starttag <tr> < null']],
		['<tr></tr> <caption>a</caption>', ['1:1 starttag <tr> < null', '1:11 starttag <caption> < null']],
	])('is an element after any other one: %j', (code, elements) => {
		const nodes = nodesOf(code);
		expect(nodes.filter(node => node.includes('starttag'))).toStrictEqual(elements);
		expect(nodes.filter(node => node.includes('invalid'))).toStrictEqual([]);
	});

	test('is none in an element', () => {
		expect(nodesOf('<p>a</p><div><td></div>')).toStrictEqual([
			'1:1 starttag <p> < null',
			'1:4 text a < p',
			'1:5 endtag </p> < null',
			'1:9 starttag <div> < null',
			'1:14 invalid(starttag) <td> < div',
			'1:18 endtag </div> < null',
		]);
	});
});

describe('a doctype that is not at the start', () => {
	test('is a node of its own', () => {
		expect(nodesOf('<p>a<!doctype html>b</p>')).toStrictEqual([
			'1:1 starttag <p> < null',
			'1:4 text a < p',
			'1:5 invalid(doctype) <!doctype html> < p',
			'1:20 text b < p',
			'1:21 endtag </p> < null',
		]);
		expect(nodesOf('<p><b>a</b><!doctype html><b>c</b></p>')[4]).toBe('1:12 invalid(doctype) <!doctype html> < p');
	});
});

describe('a tag that the source ends in', () => {
	test('is a node of its own', () => {
		expect(nodesOf('<p>a<b class="c')).toStrictEqual([
			'1:1 starttag <p> < null',
			'1:4 text a < p',
			'1:5 invalid(starttag) <b class="c < p',
		]);
		expect(nodesOf('<p>a<b')).toStrictEqual([
			'1:1 starttag <p> < null',
			'1:4 text a < p',
			'1:5 invalid(starttag) <b < p',
		]);
		expect(nodesOf('<p>a</b')).toStrictEqual([
			'1:1 starttag <p> < null',
			'1:4 text a < p',
			'1:5 invalid(endtag) </b < p',
		]);
	});

	test('is one node that tells that it is not closed, as deep as what it is written in', () => {
		const lastOf = (code: string, depth?: number) => {
			const node = parser.parse(code, { depth }).nodeList.at(-1)!;
			return [node.type, node.raw, 'depth' in node && node.depth, node.type === 'invalid' && node.isUnclosed];
		};
		expect(lastOf('<h')).toStrictEqual(['invalid', '<h', 0, true]);
		expect(lastOf('<p><h')).toStrictEqual(['invalid', '<h', 1, true]);
		// The code is embedded in another document
		expect(lastOf('<h', 3)).toStrictEqual(['invalid', '<h', 3, true]);
		expect(lastOf('<p><h', 3)).toStrictEqual(['invalid', '<h', 4, true]);
	});

	test('is not closed, but the end tag in it is', () => {
		const { nodeList } = parser.parse('<div><b class="c</div>');
		expect(nodeList.map(node => [node.type, node.raw, node.type === 'invalid' && node.isUnclosed])).toStrictEqual([
			['starttag', '<div>', false],
			['invalid', '<b class="c', true],
			['invalid', '</div>', undefined],
		]);
	});

	test('is a text when no name follows the less-than sign', () => {
		expect(nodesOf('<p>a <')).toStrictEqual(['1:1 starttag <p> < null', '1:4 text a < < p']);
		expect(nodesOf('<p>a </')).toStrictEqual(['1:1 starttag <p> < null', '1:4 text a </ < p']);
	});
});

describe('an end tag that closes nothing', () => {
	test('is in the element that is open there', () => {
		expect(nodesOf('<div><p></p></b></div>')[3]).toBe('1:13 invalid(endtag) </b> < div');
		expect(nodesOf('<ul><li>a</i><li>b</ul>')).toStrictEqual([
			'1:1 starttag <ul> < null',
			'1:5 starttag <li> < ul',
			'1:9 text a < li',
			'1:10 invalid(endtag) </i> < li',
			'1:14 starttag <li> < ul',
			'1:18 text b < li',
			'1:19 endtag </ul> < null',
		]);
		expect(nodesOf('<div><i></i></b>\n</div>')[3]).toBe('1:13 invalid(endtag) </b> < div');
	});

	test('is a node before a `style`', () => {
		expect(nodesOf('<p></p></b><style></style>')[2]).toBe('1:8 invalid(endtag) </b> < null');
	});

	test.each([
		['<p>a</> </p>', ['1:4 text a < p', '1:5 invalid(endtag) </> < p', '1:8 text   < p']],
		['<p> </>b</p>', ['1:4 text   < p', '1:5 invalid(endtag) </> < p', '1:8 text b < p']],
		['<p></></p>', ['1:4 invalid(endtag) </> < p']],
	])('has the texts beside it, and no empty one, when it is `</>`: %s', (code, nodes) => {
		expect(nodesOf(code).slice(1, -1)).toStrictEqual(nodes);
	});

	test('has no name in `</>`, which is one tag', () => {
		expect(nodesOf('a</>b')).toStrictEqual([
			'1:1 text a < null',
			'1:2 invalid(endtag) </> < null',
			'1:5 text b < null',
		]);
	});

	test('is not looked for in what is not markup', () => {
		expect(nodesOf('<svg><text><![CDATA[a</b><td>]]></text></svg>')).toStrictEqual([
			'1:1 starttag <svg> < null',
			'1:6 starttag <text> < svg',
			'1:12 text <![CDATA[a</b><td>]]> < text',
			'1:33 endtag </text> < svg',
			'1:40 endtag </svg> < null',
		]);
		expect(nodesOf('<textarea>a</b><td></textarea>')[1]).toBe('1:11 text a</b><td> < textarea');
	});
});

describe('a text that is moved out of a table', () => {
	test('is in the parent of the table, and the tags around it are nodes', () => {
		expect(nodesOf('<div>a</b><table>b</table></div>')).toStrictEqual([
			'1:1 starttag <div> < null',
			'1:6 text a < div',
			'1:7 invalid(endtag) </b> < div',
			'1:11 starttag <table> < div',
			'1:18 text b < div',
			'1:19 endtag </table> < div',
			'1:27 endtag </div> < null',
		]);
		expect(nodesOf('<div>x<table>a<!--c-->b<tr></tr></table></div>')).toStrictEqual([
			'1:1 starttag <div> < null',
			'1:6 text x < div',
			'1:7 starttag <table> < div',
			'1:14 text a < div',
			'1:15 comment <!--c--> < table',
			'1:23 starttag [tbody] < table',
			'1:23 text b < div',
			'1:24 starttag <tr> < [tbody]',
			'1:28 endtag </tr> < [tbody]',
			'1:33 endtag </table> < div',
			'1:41 endtag </div> < null',
		]);
	});

	test('does not have what an element of the table contains', () => {
		expect(nodesOf('<div>a<table><style>x</style>b<caption>c</caption>d</table></div>')).toStrictEqual([
			'1:1 starttag <div> < null',
			'1:6 text a < div',
			'1:7 starttag <table> < div',
			'1:14 starttag <style> < table',
			'1:22 endtag </style> < table',
			'1:30 text b < div',
			'1:31 starttag <caption> < table',
			'1:40 text c < caption',
			'1:41 endtag </caption> < table',
			'1:51 text d < div',
			'1:52 endtag </table> < div',
			'1:60 endtag </div> < null',
		]);
	});
});

describe('the content of a raw-text element without an end tag', () => {
	test.each(['style', 'script'])('is a text of the element: %s', name => {
		expect(nodesOf(`<p>a</p><${name}><b>`)).toStrictEqual([
			'1:1 starttag <p> < null',
			'1:4 text a < p',
			'1:5 endtag </p> < null',
			`1:9 starttag <${name}> < null`,
			`1:${11 + name.length} text <b> < ${name}`,
		]);
	});
});

describe('the text of an `xmp`', () => {
	test('is a node, with the characters as they are written', () => {
		expect(nodesOf('<h1><xmp>a &amp; <b>c</i></xmp></h1>')).toStrictEqual([
			'1:1 starttag <h1> < null',
			'1:5 starttag <xmp> < h1',
			'1:10 text a &amp; <b>c</i> < xmp',
			'1:26 endtag </xmp> < h1',
			'1:32 endtag </h1> < null',
		]);
	});
});
