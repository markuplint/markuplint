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
