import type { MLASTNodeTreeItem } from '@markuplint/ml-ast';

import { describe, expect, test } from 'vitest';

import { parser } from './index.js';

/** The nodes as `raw < parent (depth)` */
const nodesOf = (code: string) => {
	const { nodeList } = parser.parse(code);
	const parentOf = (node: MLASTNodeTreeItem) => nodeList.find(other => other.uuid === node.parentNodeUuid);
	return nodeList.map(node => `${node.raw} < ${parentOf(node)?.nodeName ?? null} (${node.depth})`);
};

const template = (code: string) => `<template>${code}</template>`;

describe('the comments of a template', () => {
	test('are all in the node list, in the order of the source', () => {
		expect(nodesOf(template('<div><!--a--><!--b--><p>x</p></div>'))).toStrictEqual([
			'<div> < null (0)',
			'<!--a--> < div (1)',
			'<!--b--> < div (1)',
			'<p> < div (1)',
			'x < p (2)',
			'</p> < div (1)',
			'</div> < null (0)',
		]);
	});

	test('are in the node list after the last node, and when there is no other node', () => {
		expect(nodesOf(template('<p>x</p><!--a--><!--b-->'))).toStrictEqual([
			'<p> < null (0)',
			'x < p (1)',
			'</p> < null (0)',
			'<!--a--> < null (0)',
			'<!--b--> < null (0)',
		]);
		expect(nodesOf(template('<!--a-->'))).toStrictEqual(['<!--a--> < null (0)']);
	});

	test('are in the element that contains them', () => {
		expect(nodesOf(template('<div><p>x</p><!--a--></div>'))).toStrictEqual([
			'<div> < null (0)',
			'<p> < div (1)',
			'x < p (2)',
			'</p> < div (1)',
			'<!--a--> < div (1)',
			'</div> < null (0)',
		]);
		expect(nodesOf(template('<p><!--a--></p>'))).toStrictEqual([
			'<p> < null (0)',
			'<!--a--> < p (1)',
			'</p> < null (0)',
		]);
	});

	test('are in an element without an end tag, which the next one closes', () => {
		expect(nodesOf(template('<ul><li>a<!--c--><li>b</ul>'))).toStrictEqual([
			'<ul> < null (0)',
			'<li> < ul (1)',
			'a < li (2)',
			'<!--c--> < li (2)',
			'<li> < ul (1)',
			'b < li (2)',
			'</ul> < null (0)',
		]);
	});

	test('are not in an element that has no content', () => {
		expect(nodesOf(template('<br><!--a--><Foo /><!--b-->'))).toStrictEqual([
			'<br> < null (0)',
			'<!--a--> < null (0)',
			'<Foo /> < null (0)',
			'<!--b--> < null (0)',
		]);
	});

	test('are children of their parent, in the order of the source', () => {
		const [div] = parser.parse(template('<div><!--a--><p></p><!--b--></div>')).nodeList;
		expect((div as { childNodes: readonly MLASTNodeTreeItem[] }).childNodes.map(node => node.raw)).toStrictEqual([
			'<!--a-->',
			'<p>',
			'</p>',
			'<!--b-->',
		]);
	});

	test('are not in the node list in an element that the compiler removes', () => {
		expect(nodesOf(template('<svg><style><!--a--></style><!--b--></svg>'))).toStrictEqual([
			'<svg> < null (0)',
			'<style><!--a--></style> < svg (1)',
			'<!--b--> < svg (1)',
			'</svg> < null (0)',
		]);
	});
});

describe('the comments out of the template', () => {
	test('are at the top, and in no element of the template', () => {
		expect(nodesOf(`<!--a-->\n${template('<p>x')}<!--b--><script>"<!--c-->"</script><!--d-->`)).toStrictEqual([
			'<!--a--> < null (0)',
			'<p> < null (0)',
			'x < p (1)',
			'<!--b--> < null (0)',
			'<!--d--> < null (0)',
		]);
	});
});

// https://github.com/vuejs/core/blob/main/packages/compiler-sfc/src/parse.ts
describe('a text before the first block', () => {
	test.each(['// a\n', 'a', '/* a */ ', '\uFEFF', '"'])('is not a part of the template: %j', before => {
		const { nodeList } = parser.parse(before + template('<p>x</p>'));
		expect(nodeList.map(node => [node.raw, node.offset])).toStrictEqual([
			['<p>', before.length + 10],
			['x', before.length + 13],
			['</p>', before.length + 14],
		]);
	});
});
