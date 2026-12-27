import { describe, expect, test } from 'vitest';

import { mergeArray } from './merge-array.js';

type Item = string | { readonly name: string; readonly x?: number; readonly y?: number };

describe('mergeArray', () => {
	test.each<[string, Item[], Item[], Item[]]>([
		['adds an item that is new', ['a'], ['b'], ['a', 'b']],
		['keeps a string that both have in its place', ['a', 'b'], ['a'], ['a', 'b']],
		['keeps an object as it is for a string', [{ name: 'a', x: 1 }, 'b'], ['a'], [{ name: 'a', x: 1 }, 'b']],
		['adds a string that the second array repeats once', [], ['a', 'a'], ['a']],
		['replaces a string by an object, at the end', ['a', 'b'], [{ name: 'a', x: 1 }], ['b', { name: 'a', x: 1 }]],
		[
			'merges two objects, at the end',
			[{ name: 'a', x: 1, y: 1 }, 'b'],
			[{ name: 'a', y: 2 }],
			['b', { name: 'a', x: 1, y: 2 }],
		],
		['reads the names without their case and the white space around them', ['a'], [' A '], ['a']],
	])('%s', (_, a, b, expected) => {
		expect(mergeArray(a, b)).toStrictEqual(expected);
	});

	test('does not change the arrays that it merges', () => {
		const a: Item[] = [{ name: 'a', x: 1 }];
		const b: Item[] = [{ name: 'a', y: 2 }];
		mergeArray(a, b);
		expect(a).toStrictEqual([{ name: 'a', x: 1 }]);
		expect(b).toStrictEqual([{ name: 'a', y: 2 }]);
	});
});
