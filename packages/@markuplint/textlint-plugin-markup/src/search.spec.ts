import { expect, test } from 'vitest';

import { findFirstIndex } from './search.js';

test.each([0, 1, 2, 3, 4, 5, 8, 100])('finds each index of a list of %d, and its length when there is none', length => {
	const indexes = Array.from({ length: length + 1 }, (_, index) => index);
	expect(indexes.map(first => findFirstIndex(length, index => index >= first))).toStrictEqual(indexes);
});

test('reads a few elements of a long list', () => {
	const read: number[] = [];
	const found = findFirstIndex(1_000_000, index => {
		read.push(index);
		return index >= 123_456;
	});
	expect(found).toBe(123_456);
	expect(read.length).toBeLessThanOrEqual(20);
});
