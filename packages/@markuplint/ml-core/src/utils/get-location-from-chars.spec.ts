import { expect, test } from 'vitest';

import { getLocationFromChars } from './get-location-from-chars.js';

test.each([
	['a<b', 1, 1, [{ line: 1, col: 2, raw: '<' }]],
	['a\nb<', 3, 5, [{ line: 4, col: 2, raw: '<' }]],
	// A character that is two code units moves the column by two, as every other column does
	['\u{1F600}<', 1, 1, [{ line: 1, col: 3, raw: '<' }]],
	[
		'\u{1F600}\u{1F600}<a<',
		2,
		4,
		[
			{ line: 2, col: 8, raw: '<' },
			{ line: 2, col: 10, raw: '<' },
		],
	],
	['\u{20BB7}\n\u{20BB7}<', 1, 1, [{ line: 2, col: 3, raw: '<' }]],
	['abc', 1, 1, []],
])('the locations of `<` in %j', (text, line, col, expected) => {
	expect(getLocationFromChars(['<'], text, line, col)).toStrictEqual(expected);
});
