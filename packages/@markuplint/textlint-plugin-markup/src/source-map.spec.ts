import type { TextRange } from './source-map.js';

import { describe, expect, test } from 'vitest';

import { SourceMap } from './source-map.js';

/**
 * ```
 * source:    <div>ウ<span>エブ</span>。</div><p>a&amp;b</p>
 * projected: ウエブ。⏎⏎a&b
 * ```
 */
const first = { isPartial: false };
const second = { isPartial: true };
const map = new SourceMap([
	{ range: [0, 1], source: [5, 6], isExact: true, block: first },
	{ range: [1, 3], source: [12, 14], isExact: true, block: first },
	{ range: [3, 4], source: [21, 22], isExact: true, block: first },
	{ range: [6, 9], source: [31, 38], isExact: false, block: second },
]);

describe('a range', () => {
	test.each<[string, TextRange, TextRange]>([
		['a character of a segment', [2, 3], [13, 14]],
		['a whole segment', [1, 3], [12, 14]],
		['parts of two segments', [0, 2], [5, 13]],
		['every segment of the block', [0, 4], [5, 22]],
	])('%s comes from the smallest range of the source that holds it', (_, range, source) => {
		expect(map.originOf(range)).toStrictEqual({ range: source, blocks: [first] });
	});

	test('a part of a text that the source writes with other characters comes from the whole of it', () => {
		expect(map.originOf([7, 8])).toStrictEqual({ range: [31, 38], blocks: [second] });
	});

	test('one that meets two blocks is about both', () => {
		expect(map.originOf([2, 7])).toStrictEqual({ range: [13, 38], blocks: [first, second] });
	});

	test('one that starts between two blocks is about the second alone', () => {
		expect(map.originOf([4, 9])).toStrictEqual({ range: [31, 38], blocks: [second] });
	});

	test('one that ends between two blocks is about the first alone', () => {
		expect(map.originOf([3, 6])).toStrictEqual({ range: [21, 22], blocks: [first] });
	});

	test.each<[string, TextRange]>([
		['between two blocks', [4, 6]],
		['after the last block', [9, 12]],
	])('one that is %s comes from nothing', (_, range) => {
		expect(map.originOf(range)).toBeNull();
	});

	test('the source can have the segments in another order', () => {
		const block = { isPartial: false };
		const moved = new SourceMap([
			{ range: [0, 2], source: [10, 12], isExact: true, block },
			{ range: [2, 4], source: [3, 5], isExact: true, block },
		]);
		expect(moved.originOf([1, 3])?.range).toStrictEqual([3, 12]);
	});
});

describe('a point', () => {
	test.each<[string, TextRange, TextRange]>([
		['a character, in a segment', [2, 3], [13, 14]],
		['no character, in a segment', [2, 2], [13, 13]],
		['no character, where one segment ends and the next one starts', [1, 1], [12, 12]],
		['a character, after the last one of the block', [4, 5], [22, 23]],
		['no character, after the last one of the block', [4, 4], [22, 22]],
	])('%s', (_, range, source) => {
		expect(map.originOf(range)).toStrictEqual({ range: source, blocks: [first] });
	});

	test('after the last character of the text', () => {
		expect(map.originOf([9, 10])).toStrictEqual({ range: [38, 39], blocks: [second] });
	});

	test.each<[string, TextRange]>([
		['between two blocks, away from the end of the first', [5, 6]],
		['away from the end of the text', [10, 11]],
	])('%s comes from nothing', (_, range) => {
		expect(map.originOf(range)).toBeNull();
	});

	test('a text that the source has nothing of', () => {
		expect(new SourceMap([]).originOf([0, 0])).toBeNull();
	});
});

/**
 * ```
 * source:    <p>彼は<q>はい</q>と<q>言う</q></p><p><Foo />。</p>
 * projected: 彼は「はい」と「言う」⏎⏎甲乙。
 * ```
 */
describe('a text that the source does not have', () => {
	const map = new SourceMap([
		{ range: [0, 2], source: [3, 5], isExact: true, block: first },
		{ range: [2, 3], source: null, isExact: false, block: first },
		{ range: [3, 5], source: [8, 10], isExact: true, block: first },
		{ range: [5, 6], source: null, isExact: false, block: first },
		{ range: [6, 7], source: [14, 15], isExact: true, block: first },
		{ range: [7, 8], source: null, isExact: false, block: first },
		{ range: [8, 10], source: [18, 20], isExact: true, block: first },
		{ range: [10, 11], source: null, isExact: false, block: first },
		{ range: [13, 15], source: null, isExact: false, block: second },
		{ range: [15, 16], source: [38, 39], isExact: true, block: second },
	]);

	test.each<[string, TextRange, TextRange]>([
		['before the text', [2, 5], [8, 10]],
		['after it', [3, 6], [8, 10]],
		['in the middle of it', [1, 4], [4, 9]],
	])('%s: the range is that of the text beside it', (_, range, source) => {
		expect(map.originOf(range)).toStrictEqual({ range: source, blocks: [first] });
	});

	test('the block that it is of counts', () => {
		expect(map.originOf([9, 14])).toStrictEqual({ range: [19, 20], blocks: [first, second] });
	});

	test.each<[string, TextRange]>([
		['one of its characters', [2, 3]],
		['a point before it', [2, 2]],
		['one of its characters, after a text', [5, 6]],
		['more than one', [13, 15]],
		['one of its characters, at the start of a block', [13, 14]],
	])('%s: nothing in the source is wrong', (_, range) => {
		expect(map.originOf(range)).toBeNull();
	});

	test.each<[string, TextRange, TextRange]>([
		['at its last character', [10, 11], [20, 21]],
		['at its last character, without a length', [10, 10], [20, 20]],
		['after its last character', [11, 12], [20, 21]],
		['after its last character, without a length', [11, 11], [20, 20]],
	])('the end of the block, %s: it is after the last character that the source has', (_, range, source) => {
		expect(map.originOf(range)).toStrictEqual({ range: source, blocks: [first] });
	});

	test('the end of a block, at the last of several characters', () => {
		const map = new SourceMap([
			{ range: [0, 2], source: [3, 5], isExact: true, block: first },
			{ range: [2, 4], source: null, isExact: false, block: first },
		]);
		expect(map.originOf([3, 4])).toStrictEqual({ range: [5, 6], blocks: [first] });
		expect(map.originOf([2, 3])).toBeNull();
		expect(map.originOf([2, 4])).toBeNull();
	});

	test('a block that has nothing of the source', () => {
		const block = { isPartial: false };
		const map = new SourceMap([
			{ range: [0, 1], source: [3, 4], isExact: true, block: first },
			{ range: [3, 4], source: null, isExact: false, block },
		]);
		expect(map.originOf([3, 4])).toBeNull();
		expect(map.originOf([4, 5])).toBeNull();
	});
});
