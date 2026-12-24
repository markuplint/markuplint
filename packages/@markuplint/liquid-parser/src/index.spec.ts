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
	['{% assign a = 1 %}', [null]],
	['{% if a %}{% else %}{% endif %}', [], [], []],
	['{% form a %}{% endform %}', undefined, undefined],
	['{% raw %}{% if a %}{% endraw %}', undefined, undefined, undefined],
	['{% if a %}', undefined],
])('what the blocks render, as far as their code tells: %s', (code, ...renderedTexts) => {
	const blocks = parse(code).nodeList.map(node => (node.type === 'psblock' ? node.renderedText : node.raw));
	expect(blocks).toStrictEqual(renderedTexts);
});

test.each([
	['{%', [['psblock', 0, '{%']]],
	[
		'a{%',
		[
			['text', 0, 'a'],
			['psblock', 1, '{%'],
		],
	],
	[
		'<p>{%',
		[
			['starttag', 0, '<p>'],
			['psblock', 3, '{%'],
		],
	],
	[
		'<p>{{',
		[
			['starttag', 0, '<p>'],
			['psblock', 3, '{{'],
		],
	],
])('a block that the file ends in: %s', (code, expected) => {
	expect(parse(code).nodeList.map(({ type, offset, raw }) => [type, offset, raw])).toStrictEqual(expected);
});
