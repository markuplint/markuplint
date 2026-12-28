import { expect, test } from 'vitest';

import { showControlCharacters } from './show-control-characters.js';

test.each([
	['a\u001B[31mb', 'a␛[31mb'],
	['\u0000\u0008\u000B\u000C\u000E\u001F', '␀␈␋␌␎␟'],
	['a\rb', 'a␍b'],
	['\u007F', '␡'],
	['\u0080\u009B31m\u009F', '\uFFFD\uFFFD31m\uFFFD'],
	['a\tb\nc\r\nd', 'a\tb\nc\r\nd'],
	['~\u00A0é日😀', '~\u00A0é日😀'],
])('%j becomes %j', (text, expected) => {
	expect(showControlCharacters(text)).toBe(expected);
	expect(expected).toHaveLength(text.length);
});
