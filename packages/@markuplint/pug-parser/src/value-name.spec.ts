import { expect, test } from 'vitest';

import { parser } from './parser.js';

function read(code: string) {
	return parser.parse(code).nodeList.find(node => node.type === 'starttag');
}

test.each(['#{"p"}', "#{'p'}", '#{ "p" }', '#{`p`}'])('the string of %s is the name of the element', tag => {
	expect(read(`${tag} a`)).toMatchObject({ nodeName: 'p', writtenName: tag, elementType: 'html', raw: tag });
});

test('a custom element', () => {
	expect(read('#{"my-el"} a')).toMatchObject({ nodeName: 'my-el', elementType: 'web-component' });
});

test.each(['#{p}', '#{"a" + b}'])('the name is not known from %s', tag => {
	expect(read(`${tag} a`)).toMatchObject({ nodeName: tag, elementType: 'authored' });
	expect(read(`${tag} a`)).not.toHaveProperty('writtenName');
});

test('the attributes are those of the element', () => {
	const el = read('#{"p"}.a#b(c="d") x');
	expect(el).toMatchObject({ nodeName: 'p' });
	expect(el?.attributes.map(attr => attr.raw)).toStrictEqual(['.a', '#b', 'c="d"']);
});

test('an svg', () => {
	const { nodeList } = parser.parse('#{"svg"}\n  g');
	expect(nodeList).toMatchObject([
		{ nodeName: 'svg', namespace: 'http://www.w3.org/2000/svg' },
		{ nodeName: 'g', namespace: 'http://www.w3.org/2000/svg' },
	]);
});

test('in a tag interpolation', () => {
	expect(parser.parse('p #[#{"b"} x]').nodeList[1]).toMatchObject({ nodeName: 'b', writtenName: '#{"b"}' });
});
