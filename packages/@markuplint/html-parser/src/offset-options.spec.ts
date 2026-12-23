import type { MLASTNodeTreeItem } from '@markuplint/ml-ast';

import { describe, test, expect } from 'vitest';

import { parser } from './index.js';

const offsets = { offsetOffset: 30, offsetLine: 3, offsetColumn: 9 } as const;

const placeOf = ({ raw, offset, line, col }: MLASTNodeTreeItem) => ({ raw, offset, line, col });

describe('a code that starts at an offset', () => {
	// `<html>` at the start of a line makes the code a document
	test.each([
		['a text', '</body>\n<html>'],
		['an element', '<script></script>\n<html>'],
		['a tag that has no place there', '<td>\n<html>'],
		['a tag that has no place there and an element', '<td><p>x</p>\n<html>'],
	])('has the elements that the source omits at its start, before %s', (_, code) => {
		const { nodeList } = parser.parse(code, offsets);
		const outOfPlace = nodeList.filter(node => node.offset < 30 || (node.line === 3 && node.col < 9));
		expect(outOfPlace).toStrictEqual([]);
		expect(nodeList.map(node => node.raw).join('')).toBe(code);
	});

	test('has the elements that the source omits at its start when it is empty', () => {
		const { nodeList } = parser.parse('', { ...offsets, documentMode: 'document' });
		expect(nodeList.map(node => [node.nodeName, placeOf(node)])).toStrictEqual(
			['html', 'head', 'body'].map(name => [name, { raw: '', offset: 30, line: 3, col: 9 }]),
		);
	});

	test.each([
		'x',
		'</b><p>x</p>',
		'<td>\n<html>',
		'<td>x</td>\n<html></head>',
		'<td><p>x</p>\n<html>',
		'</head>\n<html>',
		'<script></script>\n<html>',
	])('has no child that the node list does not have: %s', code => {
		const { nodeList } = parser.parse(code, offsets);
		const listed = new Map(nodeList.map(node => [node.uuid, placeOf(node)]));
		const children = nodeList.flatMap(node => ('childNodes' in node ? node.childNodes : []));
		expect(children.map(child => placeOf(child))).toStrictEqual(children.map(child => listed.get(child.uuid)));
	});
});
