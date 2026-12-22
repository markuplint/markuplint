import type { MLASTNodeTreeItem } from '@markuplint/ml-ast';

import { describe, test, expect } from 'vitest';

import { parser } from './parser.js';

/** Each node with the raw of its children */
function childrenOf(code: string) {
	const { nodeList } = parser.parse(code);
	return Object.fromEntries(
		nodeList
			.filter((node): node is Extract<MLASTNodeTreeItem, { childNodes: unknown }> => 'childNodes' in node)
			.map(node => [node.raw, node.childNodes.map(child => child.raw)]),
	);
}

describe('the elements in the expressions of one element', () => {
	test('are children of the expression that they are written in', () => {
		expect(childrenOf('<p>{a && <b/>}text{c && <i/>}</p>')).toStrictEqual({
			'<p>': ['{a && <b/>}', 'text', '{c && <i/>}'],
			'{a && <b/>}': ['<b/>'],
			'<b/>': [],
			'{c && <i/>}': ['<i/>'],
			'<i/>': [],
		});
	});

	test('are not children of an expression before them that has no element', () => {
		const children = childrenOf('<p>{a}{c ? <b>x</b> : <i/>}</p>');
		expect(children['{a}']).toStrictEqual([]);
		expect(children['{c ? <b>x</b> : <i/>}']).toStrictEqual(['<b>', '</b>', '<i/>']);
	});

	test('are not children of a loop before them', () => {
		const children = childrenOf('<ul>{a.map(b => <li/>)}{c && <hr/>}</ul>');
		expect(children['{a.map(b => <li/>)}']).toStrictEqual(['<li/>']);
		expect(children['{c && <hr/>}']).toStrictEqual(['<hr/>']);
	});

	test('are children of the expression at every level', () => {
		const children = childrenOf('<p>{a && <b>{d}{e && <u/>}</b>}{c && <i/>}</p>');
		expect(children['{a && <b>{d}{e && <u/>}</b>}']).toStrictEqual(['<b>', '</b>']);
		expect(children['{d}']).toStrictEqual([]);
		expect(children['{e && <u/>}']).toStrictEqual(['<u/>']);
		expect(children['{c && <i/>}']).toStrictEqual(['<i/>']);
	});

	test.each([
		['<p>{x && <b><i>t</i></b>}</p>', ['0 <p>', '1 {', '2 <b>', '3 <i>', '4 t', '3 </i>', '2 </b>', '0 </p>']],
		[
			'<p>{x && <b>{y && <i><u/></i>}</b>}</p>',
			['0 <p>', '1 {', '2 <b>', '3 {', '4 <i>', '5 <u/>', '4 </i>', '2 </b>', '0 </p>'],
		],
	])('are one level deeper than the expression, and what is in them than they are: %s', (code, depths) => {
		const { nodeList } = parser.parse(code);
		expect(nodeList.map(node => `${node.depth} ${node.raw.replace(/^\{.*\}$/, '{')}`)).toStrictEqual(depths);
	});
});
