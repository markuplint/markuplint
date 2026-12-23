import { getPosition } from '@markuplint/shared';
import { describe, test, expect } from 'vitest';

import { getOffsetsFromCode } from './get-location.js';
import { PositionFinder } from './position-finder.js';

/** What `getPosition` gives, with the names of a token */
function placeOf(code: string, offset: number) {
	const { line, column } = getPosition(code, offset);
	return { line, col: column };
}

describe('PositionFinder', () => {
	test.each([
		['an empty text', ''],
		['one line', 'abc'],
		['lines', 'a\nbc\n\nd'],
		['a line break at the start and at the end', '\na\n'],
		['CRLF, where only LF ends a line', 'a\r\nb\rc\r\n'],
		['characters of two code units', '😀\n😀a'],
	])('gives what getPosition gives for every offset: %s', (_, code) => {
		const finder = new PositionFinder(code);
		// Out of the text on both sides, and what is no integer, as `String#slice` takes them
		const offsets = [
			...Array.from({ length: code.length * 2 + 5 }, (_, i) => i - code.length - 2),
			1.5,
			Number.NaN,
		];
		expect(offsets.map(offset => finder.at(offset))).toStrictEqual(offsets.map(offset => placeOf(code, offset)));
	});

	test.each([
		['an empty text', ''],
		['lines', 'a\nbc\n\nd'],
		['a line break at the end', 'a\nbc\n'],
	])(
		'gives the offsets that getOffsetsFromCode gives, for a line and a column out of the text too: %s',
		(_, code) => {
			const finder = new PositionFinder(code);
			const places = [0, 1, 2, 3, 4, 5, 9].flatMap(line => [0, 1, 2, 9].map(col => [line, col] as const));
			expect(places.map(([line, col]) => finder.offsetOf(line, col))).toStrictEqual(
				places.map(([line, col]) => getOffsetsFromCode(code, line, col, 1, 1).offset),
			);
		},
	);

	test('does not depend on the order of the offsets', () => {
		const code = 'a\nbc\n\nd';
		const finder = new PositionFinder(code);
		expect([7, 0, 3, 7].map(offset => finder.at(offset))).toStrictEqual(
			[7, 0, 3, 7].map(offset => placeOf(code, offset)),
		);
	});

	test('reads the text once, however many offsets are asked about', () => {
		const code = 'ab\n'.repeat(100);
		let searches = 0;
		const counted = {
			length: code.length,
			indexOf(search: string, from: number) {
				searches++;
				return code.indexOf(search, from);
			},
		};
		const finder = new PositionFinder(counted as unknown as string);
		for (let offset = 0; offset <= code.length; offset++) {
			finder.at(offset);
		}
		// One for each line break, and the one that finds no more
		expect(searches).toBe(101);
	});
});
