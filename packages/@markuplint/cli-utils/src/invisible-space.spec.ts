import { expect, test } from 'vitest';

import { invisibleSpace } from './invisible-space.js';

test.each([
	['', ''],
	['a b', '   '],
	['\ta', '     '],
	['日本', '    '],
	['é', ' '],
	['😀', '  '],
	['日\na', '  \n '],
	['a\r\nb', ' \r\n '],
])('%j becomes %j', (text, expected) => {
	expect(invisibleSpace(text)).toBe(expected);
});
