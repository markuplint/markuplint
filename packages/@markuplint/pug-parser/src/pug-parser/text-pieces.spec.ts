import type { ASTNode } from '../types.js';

import { describe, expect, test } from 'vitest';

import { parsePug } from './index.js';

/** Each text of the code: what Pug outputs for its pieces, and their source */
function piecesOf(code: string) {
	const { ast, texts } = parsePug(code);
	const find = (nodes: readonly ASTNode[]): (readonly [string, string][])[] =>
		nodes.flatMap(node => {
			if (node.type === 'Text') {
				return [
					texts
						.get(node)!
						.map(({ text, offset, endOffset }): [string, string] => [text, code.slice(offset, endOffset)]),
				];
			}
			return 'block' in node && node.block ? find(node.block.nodes) : [];
		});
	return find(ast.nodes);
}

describe('The pieces of a text', () => {
	test.each([
		['the text of a tag', 'p a b', [[['a b', 'a b']]]],
		['lines with a pipe', 'p\n  | a\n  | b', [[['a', 'a'], ['\n', '\n  | '], ['b', 'b']]]], // prettier-ignore
		['the lines of a block of text', 'p.\n  a\n    b\np.\n  c', [[['a', 'a'], ['\n', '\n  '], ['  b', '  b']], [['c', 'c']]]], // prettier-ignore
		['lines of HTML', '<b>\n<i>', [[['<b>', '<b>'], ['\n', '\n'], ['<i>', '<i>']]]], // prettier-ignore
		['lines with a CRLF', 'p\r\n  | a\r\n  | b', [[['a', 'a'], ['\n', '\r\n  | '], ['b', 'b']]]], // prettier-ignore
		['an escaped interpolation', String.raw`p a \#{b} \#[c]`, [[['a ', 'a '], ['#{b} ', '#{b} '], ['#[c]', '#[c]']]]], // prettier-ignore
		['the texts around code', 'p a #{b} c', [[['a ', 'a ']], [[' c', ' c']]]],
		['the texts in and around a tag', 'p a #[b c] d', [[['a ', 'a ']], [['c', 'c']], [[' d', ' d']]]],
	])('%s', (_, code, expected) => {
		expect(piecesOf(code)).toStrictEqual(expected);
	});

	test('the last block of text has the line break before it when it has two lines or more, which Pug does not output', () => {
		expect(piecesOf('p.\n  a\n  b')).toStrictEqual([[['\n  ', '\n  '], ['a', 'a'], ['\n', '\n  '], ['b', 'b']]]); // prettier-ignore
		expect(piecesOf('p.\n  a')).toStrictEqual([[['a', 'a']]]);
	});
});

describe('The white space that is no text', () => {
	test('is told with the node after it', () => {
		const { ast, whiteSpaces } = parsePug('p #{a} #{b}#{c}');
		const [p] = ast.nodes;
		const nodes = p?.type === 'Tag' ? (p.block?.nodes ?? []) : [];
		expect(
			nodes.map(node => [
				node.raw,
				whiteSpaces
					.get(node)
					?.map(piece => piece.text)
					.join('') ?? '',
			]),
		).toStrictEqual([
			['#{a}', ''],
			['#{b}', ' '],
			['#{c}', ''],
		]);
	});
});
