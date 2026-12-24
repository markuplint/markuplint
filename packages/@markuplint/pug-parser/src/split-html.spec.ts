import type { ASTNode } from './types.js';

import { describe, expect, test } from 'vitest';

import { CompiledHtml, getHoleDelimiters, getMarkupChildren } from './compiled-html.js';
import { parsePug } from './pug-parser/index.js';
import { findSplitHtml } from './split-html.js';

const nameOf = (node: ASTNode) => (node.type === 'Tag' ? node.name : node.raw);

/** The nodes whose children are read as one, and the ones in them whose content is read with them */
function split(code: string) {
	const pug = parsePug(code);
	const { lists, expanded, hasHtmlTag } = findSplitHtml(pug.ast.nodes, code, pug);
	const owners: string[] = lists.has(pug.ast.nodes) ? ['(top)'] : [];
	const visit = (nodes: readonly ASTNode[]) => {
		for (const node of nodes) {
			const children = getMarkupChildren(node);
			if (children && lists.has(children)) {
				owners.push(nameOf(node));
			}
			visit(children ?? []);
		}
	};
	visit(pug.ast.nodes);
	return { lists: owners, expanded: [...expanded].map(nameOf), hasHtmlTag };
}

describe('findSplitHtml', () => {
	test.each([
		['a text without HTML', 'p a', [], []],
		['an element in one text', 'p <b>a</b>\n| <i>b</i>', [], []],
		['an element in one text of two lines', 'p\n  | <b>a\n  | b</b>', [], []],
		['an element without an end tag at the end of a list', 'p\n  b a\n  | <i>b\np c', [], []],
		['a void element', '<br>\np a', [], []],
		['an end tag of nothing', 'p a\n| </b>\np b', [], []],
		['a tag in a comment, a value and a script', '<!-- <b> -->\np <a b="<i>">c</a>\nscript a = "<b>"', [], []],
		['an element around a tag', '<div>\np a\n</div>', ['(top)'], []],
		['an element around a tag, in a tag', 'p\n  <b>\n  i a\n  </b>', ['p'], []],
		['an element that is not closed', '| <b>a\np b', ['(top)'], []],
		['an element that ends in a block', '<div>\nif a\n  | </div>', ['(top)'], ['if a']],
		['an element that starts in a tag and ends out of it', 'p\n  <div>\n</div>', [], []],
		['one that ends in a tag', '<div>\np\n  | </div>\nb a', ['(top)'], ['p']],
		[
			'an end tag of the tag of Pug that it is in, after that of an element around both',
			'<p>\n<div>\np\n  | </div>\n  b\n    | </p>',
			['(top)'],
			['p'],
		],
		['a comment around a tag', '<!--\np a\n| -->', ['(top)'], []],
		['a comment that is not closed', '| <!-- a\np b', [], []],
	])('%s', (_, code, lists, expanded) => {
		expect(split(code)).toStrictEqual({ lists, expanded, hasHtmlTag: false });
	});

	test('tells of the tag of a document', () => {
		expect(split('doctype html\n<html>\nbody\n  p a\n</html>')).toStrictEqual({
			lists: ['(top)'],
			expanded: [],
			hasHtmlTag: true,
		});
		expect(split('div\n  <html>').hasHtmlTag).toBe(false);
	});
});

describe('CompiledHtml', () => {
	const compile = (code: string, options: Partial<ConstructorParameters<typeof CompiledHtml>[3]> = {}) => {
		const pug = parsePug(code);
		return new CompiledHtml(pug.ast.nodes, code, pug, { expanded: 'all', delimiters: ['{', '}'], ...options });
	};

	test('is what Pug outputs, without the attributes, and with holes for what is not known', () => {
		expect(compile('p(a=b) c\n  | d\nbr\nif e\n  b f\n= g').html).toBe('<p>cd</p><br>{0}<b>f</b>{1}{2}');
		expect(compile('p <h#{n}>a</h#{n}>#{m}').html).toBe('<p><h{0}>a</h{0}>{1}</p>');
		// `<1a>` is no tag in HTML
		expect(compile('p\n  1a b').html).toBe('<p>{0}b{1}</p>');
	});

	test('has the content only of the nodes that are asked for', () => {
		expect(compile('p a\n| b', { expanded: new Set() }).html).toBe('<p></p>b');
	});

	test('has holes that the source does not have', () => {
		expect(getHoleDelimiters('= a')).toStrictEqual(['\uFDD0', '\uFDD1']);
		expect(getHoleDelimiters('p \uFDD0\n= a')).toStrictEqual(['\uFDD1', '\uFDD2']);
	});

	test('tells where a range of it is in the source', () => {
		const code = 'p\n  | ab\n  | cd\n  b e';
		const compiled = compile(code);
		expect(compiled.html).toBe('<p>ab\ncd<b>e</b></p>');
		const sourceOf = (html: string) => {
			const start = compiled.html.indexOf(html);
			const { offset, endOffset } = compiled.toSource(start, start + html.length);
			return code.slice(offset, endOffset);
		};
		expect(sourceOf('b\nc')).toBe('b\n  | c');
		expect(sourceOf('<b>')).toBe('b');
		expect(sourceOf('</b>')).toBe('');
		expect(compiled.toSource(4, 4)).toStrictEqual({ offset: 7, endOffset: 7 });
		expect(compiled.toSource(99, 99)).toStrictEqual({ offset: 21, endOffset: 21 });
	});

	test('has the white space between two nodes, which is no part of a range that it is at the edge of', () => {
		const compiled = compile('p #{a} #{b}');
		expect(compiled.html).toBe('<p>{0} {1}</p>');
		// What is before the first node is at the edge of the element
		expect(compile('p\n  |  \n  b a\n  |  \n  i c').html).toBe('<p><b>a</b> <i>c</i></p>');
		expect(compiled.trim(3, 7)).toStrictEqual({ start: 3, end: 6 });
		expect(compiled.trim(6, 10)).toStrictEqual({ start: 7, end: 10 });
		expect(compiled.trim(6, 7)).toStrictEqual({ start: 7, end: 7 });
		expect(compiled.trim(3, 10)).toStrictEqual({ start: 3, end: 10 });
	});

	test('puts the source in the place of the holes', () => {
		const compiled = compile('p <h#{n}>a</h#{n}>');
		expect(compiled.restoreHoles(compiled.html)).toBe('<p><h#{n}>a</h#{n}></p>');
	});
});
