import { expect, test } from 'vitest';

import { getWidth } from './get-width.js';

test.each([
	['', 0],
	['a b', 3],
	['~\u007F', 2],
	['日本', 4],
	['Ａ！', 4],
	['ｱﾞ', 2],
	['é→•“', 4],
	['e\u0301', 1],
	['カ\u3099', 2],
	['한', 2],
	['\u1112\u1161\u11AB', 2],
	['हिन्दी', 5],
	['a\u00ADb', 3],
	['\uFEFFa\u200B', 1],
	['㋿', 2],
	['䷀', 2],
	['\u{1B002}', 2],
	['😀', 2],
	['👨\u200D👩\u200D👧', 2],
	['🇯🇵', 2],
	['⚠', 1],
	['⚠\uFE0F', 2],
	['日😀a', 5],
])('%j is %i columns wide', (text, width) => {
	expect(getWidth(text)).toBe(width);
});
