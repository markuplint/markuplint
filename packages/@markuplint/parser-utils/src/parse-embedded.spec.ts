import type { ChildToken, Tokenized } from './types.js';

import { describe, test, expect } from 'vitest';

import { parseEmbedded } from './parse-embedded.js';
import { ParserError } from './parser-error.js';
import { Parser } from './parser.js';

type Word = { readonly start: number; readonly end: number };

/** Each word, and the white space between two, is a text, and `!` is an error. A parse error is at the first word. */
class WordParser extends Parser<Word> {
	codes: string[] = [];

	tokenize(): Tokenized<Word> {
		this.codes.push(this.rawCode);
		const { offset, line, col } = this.sliceFragment(this.rawCode.search(/\S/));
		return {
			ast: [...this.rawCode.matchAll(/\S+|\s+/g)].map(word => ({
				start: word.index,
				end: word.index + word[0].length,
			})),
			isFragment: true,
			parseErrors: [
				{
					code: 'eof-in-tag',
					raw: '',
					startOffset: offset,
					startLine: line,
					startCol: col,
					endOffset: offset + 3,
					endLine: line + 1,
					endCol: 1,
				},
			],
		};
	}

	nodeize(word: Word, parentNode: ChildToken['parentNode'], depth: number) {
		const token = this.sliceFragment(word.start, word.end);
		if (token.raw === '!') {
			throw new ParserError('Error', token);
		}
		return this.visitText({ ...token, depth, parentNode });
	}

	afterFlattenNodes(nodeList: Parameters<Parser<Word>['afterFlattenNodes']>[0]) {
		return super.afterFlattenNodes(nodeList, {
			exposeWhiteSpace: false,
			exposeInvalidNode: false,
			concatText: false,
		});
	}
}

const place = { offset: 100, line: 5, col: 11 } as const;

function parseAt(code: string) {
	const parser = new WordParser();
	const document = parseEmbedded(code, place, (rawCode, offsets) => parser.parse(rawCode, offsets));
	return { parser, document };
}

const positions = (document: ReturnType<WordParser['parse']>) =>
	document.nodeList
		.filter(node => node.raw.trim() !== '')
		.map(node => `${node.raw}@${node.offset}:${node.line}:${node.col}`);

describe('parseEmbedded', () => {
	test('gives the positions in the source: the column of the place counts only on the first line', () => {
		expect(positions(parseAt('ab c\n d').document)).toStrictEqual(['ab@100:5:11', 'c@103:5:14', 'd@106:6:2']);
	});

	test('gives the positions of the parse errors in the source', () => {
		expect(parseAt('a').document.parseErrors).toStrictEqual([
			{
				code: 'eof-in-tag',
				raw: '',
				startOffset: 100,
				startLine: 5,
				startCol: 11,
				endOffset: 103,
				endLine: 6,
				endCol: 1,
			},
		]);
	});

	test.each([
		['on the first line', 'a !', 5, 13],
		['on another line', 'a\n !', 6, 2],
	])('gives the position of an error that is thrown in the source: %s', (_, code, line, col) => {
		expect(() => parseAt(code)).toThrow(expect.objectContaining({ line, col }));
	});

	test.each([
		['line', { line: 0, col: 1 }, { line: 0, col: 1 }],
		['column', { line: 2, col: 0 }, { line: 5, col: 0 }],
	])('leaves a position of an error that is not known as it is: the %s', (_, thrown, expected) => {
		const parse = () => {
			throw new ParserError('Error', { ...thrown, raw: '' });
		};
		expect(() => parseEmbedded('a', { offset: 30, line: 5, col: 8 }, parse)).toThrow(
			expect.objectContaining(expected),
		);
	});

	test.each([
		['on the first line', { offset: 5, line: 1, col: 0 }],
		['on another line', { offset: 5, line: 2, col: 0 }],
	])('takes a column of 0 for the start of the line: %s', (_, place) => {
		const { nodeList } = parseEmbedded('a', place, (rawCode, offsets) => new WordParser().parse(rawCode, offsets));
		expect(nodeList.map(node => [node.raw, node.offset, node.line, node.col])).toStrictEqual([
			['a', 5, place.line, 1],
		]);
	});

	test.each([
		['at the start of the source', { offset: 0, line: 1, col: 1 }, 'a b\n c'],
		['on the first line', { offset: 7, line: 1, col: 8 }, 'a b\n c'],
		['at the start of a line', { offset: 7, line: 3, col: 1 }, 'a b\n c'],
		['in a line', { offset: 7, line: 3, col: 4 }, 'a b\n c'],
	])('gives what the parser gives with the offsets of the place: %s', (_, place, code) => {
		const offsets = { offsetOffset: place.offset, offsetLine: place.line, offsetColumn: place.col };
		const { nodeList } = parseEmbedded(code, place, (rawCode, near) => new WordParser().parse(rawCode, near));
		const expected = new WordParser().parse(code, offsets).nodeList;
		const withoutUuid = (nodes: typeof nodeList) => nodes.map(({ uuid, ...node }) => node);
		expect(withoutUuid(nodeList)).toStrictEqual(withoutUuid(expected));
	});

	test.each([
		['at the start of the source', { offset: 0, line: 1, col: 1 }, 'a'],
		['on the first line', { offset: 100, line: 1, col: 101 }, ' a'],
		['at the start of a line', { offset: 100, line: 5, col: 1 }, '\na'],
		['in a line', { offset: 100, line: 5, col: 11 }, '\n a'],
	])('has the parser read the least white space that puts the code at such a place: %s', (_, place, read) => {
		const parser = new WordParser();
		parseEmbedded('a', place, (rawCode, offsets) => parser.parse(rawCode, offsets));
		expect(parser.codes).toStrictEqual([read]);
	});
});
