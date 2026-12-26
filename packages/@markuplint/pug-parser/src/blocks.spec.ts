import { describe, expect, test } from 'vitest';

import { parser } from './index.js';

const blocksOf = (code: string) =>
	parser
		.parse(code)
		.nodeList.flatMap(node =>
			node.type === 'psblock'
				? [`${node.line}:${node.col} ${node.nodeName} ${node.raw} | ${node.blockBehavior?.type ?? '-'}`]
				: [],
		);

const contentsOf = (code: string) =>
	parser
		.parse(code)
		.nodeList.flatMap(node =>
			node.type === 'psblock'
				? node.childNodes.flatMap(child =>
						child.type === 'starttag' ? [`${node.raw} > ${child.raw} ${child.line}:${child.col}`] : [],
					)
				: [],
		);

describe('The branches of a condition', () => {
	test.each([
		[
			'if, else if, else',
			'if a\n  p\nelse if b\n  p\nelse\n  p',
			[
				'1:1 #ps:Conditional if a | if',
				'3:1 #ps:Conditional else if b | if:elseif',
				'5:1 #ps:Conditional else | if:else',
			],
		],
		[
			'unless',
			'unless a\n  p\nelse\n  p',
			['1:1 #ps:Conditional unless a | if', '3:1 #ps:Conditional else | if:else'],
		],
		[
			'a condition in a branch',
			'if a\n  p\nelse\n  if b\n    p\n  else\n    p',
			[
				'1:1 #ps:Conditional if a | if',
				'3:1 #ps:Conditional else | if:else',
				'4:3 #ps:Conditional if b | if',
				'6:3 #ps:Conditional else | if:else',
			],
		],
		[
			'case, when, default',
			'case a\n  when 1\n    p\n  when 2: p\n  default\n    p',
			[
				'1:1 #ps:Case case a | -',
				'2:3 #ps:When when 1 | switch:case',
				'4:3 #ps:When when 2 | switch:case',
				'5:3 #ps:When default | switch:default',
			],
		],
	])('%s', (_, code, expected) => {
		expect(blocksOf(code)).toStrictEqual(expected);
	});

	test.each([
		['blank lines after else', 'if a\n  p a\nelse\n\n\n  div b', ['if a > p 2:3', 'else > div 6:3']],
		['a comment after else', 'if a\n  p a\nelse\n  //- c\n  div b', ['if a > p 2:3', 'else > div 5:3']],
		['blank lines after else if', 'if a\n  p a\nelse if b\n\n  div b', ['if a > p 2:3', 'else if b > div 5:3']],
		['blank lines before else', 'if a\n  p a\n\nelse\n  div b', ['if a > p 2:3', 'else > div 5:3']],
	])('a branch has its content: %s', (_, code, expected) => {
		expect(contentsOf(code)).toStrictEqual(expected);
	});
});

describe('The loops', () => {
	test.each([
		['each', 'each a in b\n  p', ['1:1 #ps:Each each a in b | each']],
		['each of', 'each a of b\n  p', ['1:1 #ps:EachOf each a of b | each']],
		['while', 'while a\n  p', ['1:1 #ps:While while a | each']],
		[
			'each, else',
			'each a in b\n  p\nelse\n  div',
			['1:1 #ps:Each each a in b | each', '3:1 #ps:EachElse else | each:empty'],
		],
		[
			'each, else in a condition that has an else',
			'if a\n  each b in c\n    p\n  else\n    div\nelse\n  p',
			[
				'1:1 #ps:Conditional if a | if',
				'2:3 #ps:Each each b in c | each',
				'4:3 #ps:EachElse else | each:empty',
				'6:1 #ps:Conditional else | if:else',
			],
		],
		[
			'while in while',
			'while a\n  while b\n    p c',
			['1:1 #ps:While while a | each', '2:3 #ps:While while b | each'],
		],
	])('%s', (_, code, expected) => {
		expect(blocksOf(code)).toStrictEqual(expected);
	});

	test('a loop has its content', () => {
		expect(contentsOf('div\n  while a\n    font b')).toStrictEqual(['while a > font 3:5']);
		expect(contentsOf('each a in b\n  p a\nelse\n\n  font b')).toStrictEqual([
			'each a in b > p 2:3',
			'else > font 5:3',
		]);
	});
});

describe('A block in the first column', () => {
	test('has its source, whatever it is after', () => {
		expect(blocksOf('- a\nif b\n  p\n- c\nblock d\ninclude e\n+f')).toStrictEqual([
			'1:1 #ps:Code - a | -',
			'2:1 #ps:Conditional if b | if',
			'4:1 #ps:Code - c | -',
			'5:1 #ps:NamedBlock block d | -',
			'6:1 #ps:RawInclude include e | -',
		]);
	});
});

test.each([
	['p= a', false],
	['p #{a}', false],
	['div\n  - a.push(b)', false],
	['div\n  - a()', undefined],
	['p!= a', undefined],
	['p !{a}', undefined],
])('code renders an element that is not written only when it is not escaped: %j', (code, expected) => {
	const block = parser.parse(code).nodeList.find(node => node.type === 'psblock');
	expect(block?.type === 'psblock' && block.rendersUnknownElement).toBe(expected);
});

test.each([
	['div\n  - a.push(b)', []],
	['p= ""', []],
	['p= "a"', [{ text: 'a', start: 3, end: 4 }]],
	["p #{'a'}", [{ text: 'a', start: 3, end: 4 }]],
	['p!= "a"', [{ text: 'a', start: 4, end: 5 }]],
	['p!= "<b>"', undefined],
	['p= "a\\n"', undefined],
	['p= a', undefined],
	// The template may define the function, with a block
	['div\n  - a()', undefined],
	['div\n  - a.forEach(b)', undefined],
])('the text that code renders is known when the code tells it: %j', (code, expected) => {
	const block = parser.parse(code).nodeList.find(node => node.type === 'psblock');
	expect(block?.type === 'psblock' ? block.renderedText : null).toStrictEqual(expected);
});
