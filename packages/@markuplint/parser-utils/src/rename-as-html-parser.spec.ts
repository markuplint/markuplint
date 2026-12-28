import type { MLASTElement } from '@markuplint/ml-ast';

import { describe, expect, test } from 'vitest';

import { renameAsHTMLParser } from './rename-as-html-parser.js';

const HTML = 'http://www.w3.org/1999/xhtml';

const attrs = (...names: string[]) =>
	names.map(nodeName => ({ type: 'attr', nodeName })) as unknown as MLASTElement['attributes'];
const DIV = { type: 'starttag', nodeName: 'div' } as MLASTElement;

function rename(props: Partial<MLASTElement>) {
	const element = {
		nodeName: 'image',
		elementType: 'html',
		namespace: HTML,
		childNodes: [],
		attributes: [],
		...props,
	};
	renameAsHTMLParser(element as unknown as MLASTElement);
	const { nodeName, renamedFrom } = element as unknown as MLASTElement;
	return [nodeName, renamedFrom];
}

describe('renameAsHTMLParser', () => {
	test.each(['image', 'IMAGE', 'Image'])('%s is an `img`', nodeName => {
		expect(rename({ nodeName })).toStrictEqual(['img', nodeName]);
	});

	test.each([
		['another name', { nodeName: 'img' }, 'img'],
		['an element of SVG', { namespace: 'http://www.w3.org/2000/svg' }, 'image'],
		['a component', { nodeName: 'Image', elementType: 'authored' }, 'Image'],
		['an element with content', { childNodes: [{}] as unknown as MLASTElement['childNodes'] }, 'image'],
	] as const)('%s keeps its name', (_, props, expected) => {
		expect(rename(props)).toStrictEqual([expected, undefined]);
	});

	test.each([
		['at the root', null, 'image'],
		[
			'in a block that can be rendered elsewhere',
			{ type: 'psblock', blockBehavior: null, parentNode: DIV },
			'image',
		],
		['in a condition at the root', { type: 'psblock', blockBehavior: { type: 'if' }, parentNode: null }, 'image'],
		['in a condition in an element', { type: 'psblock', blockBehavior: { type: 'if' }, parentNode: DIV }, 'img'],
		['in an element', DIV, 'img'],
		['in a component', { type: 'starttag', nodeName: 'icon', elementType: 'authored', parentNode: DIV }, 'image'],
		[
			'in a tag of a library',
			{ type: 'starttag', nodeName: 'my:icon', elementType: 'html', parentNode: DIV },
			'image',
		],
		[
			'in a custom element',
			{ type: 'starttag', nodeName: 'x-icon', elementType: 'web-component', parentNode: DIV },
			'img',
		],
	])('with the attributes of SVG, %s', (_, parentNode, expected) => {
		const parent = { parentNode: parentNode as MLASTElement['parentNode'] };
		expect(rename({ ...parent, attributes: attrs('HREF') })[0]).toBe(expected);
		expect(rename({ ...parent, attributes: attrs('xlink:href') })[0]).toBe(expected);
		expect(rename({ ...parent, attributes: attrs('href', 'src') })[0]).toBe('img');
	});
});
