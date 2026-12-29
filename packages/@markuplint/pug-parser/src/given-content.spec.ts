import type { MLASTNodeTreeItem } from '@markuplint/ml-ast';

import { describe, expect, test } from 'vitest';

import { parser } from './parser.js';

/** The nodes, indented by their depth. What each one is in is checked on both sides */
function read(source: string) {
	const { nodeList } = parser.parse(source);
	const nodes = new Map<string, MLASTNodeTreeItem>(nodeList.map(node => [node.uuid, node]));
	return nodeList.map(node => {
		const parent = node.parentNodeUuid === null ? null : nodes.get(node.parentNodeUuid);
		expect(node.depth).toBe(parent ? parent.depth + 1 : 0);
		if (parent) {
			expect('childNodes' in parent && parent.childNodes).toContain(node);
		}
		return `${'  '.repeat(node.depth)}${node.nodeName}`;
	});
}

describe('what is rendered in another place is in an element that is not known', () => {
	test.each([
		['the definition of a mixin', 'mixin item', '#ps:Mixin'],
		['the declaration of a function', '- function item()', '#ps:Code'],
		['a function that is kept', '- const item = () =>', '#ps:Code'],
		['what is given to a file that is included', 'include a.pug', '#ps:Include'],
	])('%s', (_, code, nodeName) => {
		expect(read(`ul\n  ${code}\n    if a\n      p: b\n    | c`)).toStrictEqual([
			'ul',
			`  ${nodeName}`,
			'    #unknown',
			'      #ps:Conditional',
			'        p',
			'          b',
			'      #text',
		]);
	});

	test('the HTML of a text in it', () => {
		expect(read('mixin item\n  | <ul>\n  li a\n  | </ul>')).toStrictEqual([
			'#ps:Mixin',
			'  #unknown',
			'    ul',
			'      li',
			'        #text',
			'    ul',
		]);
	});

	test('the namespace is the one of the place', () => {
		const { nodeList } = parser.parse('svg\n  mixin item\n    path');
		expect(nodeList.flatMap(node => (node.type === 'starttag' ? [node.namespace] : []))).toStrictEqual([
			'http://www.w3.org/2000/svg',
			'http://www.w3.org/2000/svg',
			'http://www.w3.org/2000/svg',
		]);
	});
});

test.each([
	'if a\n  p b',
	'each a in b\n  p c',
	'- for (const a of b)\n  p c',
	'- if (a)\n  p c',
	'block a\n  p b',
	'+item\n  p a',
	'mixin page\n  html\n    body\n      p a',
	'include a.pug',
])('nothing is around it: %s', source => {
	expect(read(source).filter(name => name.includes('#unknown'))).toStrictEqual([]);
});
