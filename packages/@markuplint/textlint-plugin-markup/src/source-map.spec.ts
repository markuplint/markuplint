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
