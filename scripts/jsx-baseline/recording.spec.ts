import type { Recording } from './recording.ts';
import type { MLASTDocument } from '@markuplint/ml-ast';

import { describe, expect, test } from 'vitest';

import { fromText, inOrder, isTokenRecord, recordDocument, recordError, toText } from './recording.ts';

const token = (uuid: string, raw: string, offset: number) => ({ uuid, raw, offset, line: 1, col: offset + 1 });

const tree = {
	raw: '<a>x</a>',
	isFragment: true,
	nodeList: [
		{
			...token('1', '<a>', 0),
			type: 'starttag',
			nodeName: 'a',
			parentNodeUuid: null,
			pairNodeUuid: '3',
			attributes: [{ ...token('4', 'b', 3), type: 'attr', nodeName: 'b', name: token('5', 'b', 3) }],
		},
		{ ...token('2', 'x', 3), type: 'text', nodeName: '#text', parentNodeUuid: '1' },
		{ ...token('3', '</a>', 4), type: 'endtag', nodeName: 'a', parentNodeUuid: 'elsewhere', pairNodeUuid: '1' },
	],
};
// A node of the list holds its children themselves
(tree.nodeList[0] as unknown as { childNodes: unknown[] }).childNodes = [tree.nodeList[1]];

const record = (source: string, document: unknown) => recordDocument('x', source, document as MLASTDocument);

describe('recordDocument', () => {
	const { items } = record('<a>x</a>', tree);

	test('names a node by its place, whether it is referred to by its UUID or held', () => {
		expect(items.slice(0, -1).map(item => [item.parentNodeUuid, item.pairNodeUuid])).toStrictEqual([
			[null, '#2'],
			['#0', undefined],
			['not in the list', '#0'],
		]);
		expect(items[0]?.childNodes).toStrictEqual(['#1']);
	});

	test('writes a token as its text and its place, and an attribute with all of its fields', () => {
		expect(items[0]?.attributes).toStrictEqual([
			{ type: 'attr', nodeName: 'b', raw: 'b', offset: 3, line: 1, col: 4, name: ['b', 3, 1, 4] },
		]);
	});

	test('says of the document what its nodes do not', () => {
		expect(items.at(-1)).toStrictEqual({
			type: 'document',
			isFragment: true,
			rawIsSource: true,
			missingUuids: 0,
			repeatedUuids: 0,
		});
		expect(record('<b>', tree).items.at(-1)?.rawIsSource).toBe(false);
	});
});

describe('recordError', () => {
	test('has the fields of the error but for its stack', () => {
		const error = Object.assign(new TypeError('m'), { line: 2, col: 3, raw: '<', cause: new Error('n') });
		expect(recordError(error)).toStrictEqual({ line: 2, col: 3, raw: '<', name: 'TypeError', message: 'm' });
	});

	test('has the line of a parser error of JavaScriptCore, and not the one that every error has there', () => {
		const givenByItself = { line: { value: 2 }, column: { value: 3 }, sourceURL: { value: 'a.js' } };
		const error = Object.defineProperties(new TypeError('m'), givenByItself);
		expect(recordError(error)).toStrictEqual({ name: 'TypeError', message: 'm' });
		const parserError = Object.assign(Object.defineProperties(new TypeError('m'), givenByItself), { col: 4 });
		expect(recordError(parserError)).toStrictEqual({ line: 2, col: 4, name: 'TypeError', message: 'm' });
	});

	test('records what is thrown and is not an error', () => {
		expect(recordError('m')).toStrictEqual({ thrown: 'm' });
	});
});

describe('inOrder', () => {
	test('gives the same text for the same value, whatever the order of its fields', () => {
		expect(JSON.stringify(inOrder({ b: 1, a: { d: undefined, c: [{ y: 1, x: 2 }] }, name: 'n' }))).toBe(
			JSON.stringify(inOrder({ name: 'n', a: { c: [{ x: 2, y: 1 }] }, b: 1 })),
		);
	});
});

describe('isTokenRecord', () => {
	test('is not true for a list that only looks like one', () => {
		expect(isTokenRecord(['a', 0, 1, 1])).toBe(true);
		expect(isTokenRecord(['a', 0, 1])).toBe(false);
		expect(isTokenRecord(['a', '#1', '#2', '#3'])).toBe(false);
		expect(isTokenRecord(null)).toBe(false);
	});
});

describe('the text of recordings', () => {
	const recordings: Recording[] = [
		{ input: '<a>\r\n"\uD800"', of: 'mlast', items: [{ raw: '\u2028' }, { raw: null }] },
		{ input: 'b', of: 'mlast', items: [], error: { message: 'm' } },
		{ input: 'c', of: 'lint', items: [] },
	];

	test('is read back as it was, with a character that is a line break or half of one', () => {
		expect(fromText(toText(recordings))).toStrictEqual(recordings);
	});

	test('has one line for each recording and each item', () => {
		expect(toText(recordings).trimEnd().split('\n')).toHaveLength(5);
	});

	test('is refused when an item belongs to no recording', () => {
		expect(() => fromText('[{"raw":"a"}]\n')).toThrow('An item comes before');
	});
});
