import type { MLASTElement } from '@markuplint/ml-ast';

import { describe, expect, test } from 'vitest';

import { parser } from './index.js';

function elements(code: string): readonly MLASTElement[] {
	return parser.parse(code).nodeList.filter(node => node.type === 'starttag');
}

/**
 * @see https://pugjs.org/language/interpolation.html#tag-interpolation
 * @see https://pugjs.org/language/mixins.html
 */
describe('An element that is written without its name', () => {
	test.each([
		// The element may be a heading, as one whose name another template language gives; a mixin is not one
		['a name that code gives', '#{tag}', '', []],
		['a name that code gives, with attributes', '#{tag}.a(id="b")', '', ['.a', 'id="b"']],
		['a call of a mixin', '+item', undefined, []],
	])('%s is an element of a name that is not known', (_, code, partialName, attributes) => {
		const [element, child, ...rest] = elements(`${code}\n  p a`);
		expect(element!.raw).toBe(code);
		expect(element!.nodeName).toBe(/^(?:#\{tag\}|\+item)/.exec(code)![0]);
		expect(element!.elementType).toBe('authored');
		expect(element!.partialName).toBe(partialName);
		expect(element!.attributes.map(attr => attr.raw)).toStrictEqual(attributes);
		expect(element!.childNodes).toStrictEqual([child]);
		expect(child!.nodeName).toBe('p');
		expect(rest).toStrictEqual([]);
	});

	test('the arguments of a mixin are in its source', () => {
		const [element] = elements("+item('a', b)(class='c')");
		expect([element!.nodeName, element!.raw]).toStrictEqual(['+item', "+item('a', b)(class='c')"]);
	});

	test('the definition of a mixin is a block', () => {
		expect(parser.parse('mixin item\n  li\n    block').nodeList.map(node => node.nodeName)).toStrictEqual([
			'#ps:Mixin',
			'#unknown',
			'li',
			'#ps:MixinBlock',
		]);
	});

	test('it is in the namespace of what it is in', () => {
		expect(elements('svg\n  #{tag}\n  +item').map(({ namespace }) => namespace)).toStrictEqual([
			'http://www.w3.org/2000/svg',
			'http://www.w3.org/2000/svg',
			'http://www.w3.org/2000/svg',
		]);
	});
});
