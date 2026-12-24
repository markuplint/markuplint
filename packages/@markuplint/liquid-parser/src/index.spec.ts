import { describe, test, expect } from 'vitest';

import { parser } from './parser.js';

const parse = parser.parse.bind(parser);

describe('Tags', () => {
	test('liquid-block', () => {
		expect(parse('{% any %}').nodeList[0]?.nodeName).toBe('#ps:liquid-block');
	});

	test('liquid-output', () => {
		expect(parse('{{ any }}').nodeList[0]?.nodeName).toBe('#ps:liquid-output');
	});
});

test.each([
	['{{ a }}', [null]],
	['{% if a %}', undefined],
])('what a block renders, as far as its tag tells: %s', (code, renderedText) => {
	const blocks = parse(code).nodeList.map(node => (node.type === 'psblock' ? node.renderedText : node.raw));
	expect(blocks).toStrictEqual([renderedText]);
});
