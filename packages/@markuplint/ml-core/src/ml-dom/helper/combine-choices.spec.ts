import { expect, test } from 'vitest';

import { combineChoices } from './combine-choices.js';

test('each choice of a part is taken with each one of the others', () => {
	expect(combineChoices([[['a']], [['b', 'c'], []], [['d'], ['e']]], 4)).toStrictEqual([
		['a', 'b', 'c', 'd'],
		['a', 'b', 'c', 'e'],
		['a', 'd'],
		['a', 'e'],
	]);
});

test('there is one way, with nothing, when there is no part', () => {
	expect(combineChoices([], 4)).toStrictEqual([[]]);
});

test('past the limit each choice is in one of the ways', () => {
	expect(combineChoices([[['a'], ['b']], [['c']], [['d'], ['e'], ['f']]], 5)).toStrictEqual([
		['a', 'c', 'd'],
		['b', 'c', 'e'],
		['a', 'c', 'f'],
	]);
});

test('the ways are not counted beyond the limit', () => {
	const parts = Array.from({ length: 2000 }, () => [['a'], ['b']]);
	expect(combineChoices(parts, 64).map(way => new Set(way))).toStrictEqual([new Set(['a']), new Set(['b'])]);
});
