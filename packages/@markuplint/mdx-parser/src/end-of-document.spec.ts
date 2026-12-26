import { expect, test } from 'vitest';

import { parser } from './parser.js';

test.each([
	['<p>\n<>', 2, 1, 'Expected a closing tag for `<>` (2:1-2:3)'],
	['a\n\n<b>', 3, 1, 'Expected a closing tag for `<b>` (3:1-3:4)'],
])('%j has a tag that is still open at the end: the error is at %i:%i', (code, line, col, message) => {
	expect(() => parser.parse(code)).toThrow(expect.objectContaining({ line, col, message }));
});

test('an error of which the library tells the position', () => {
	expect(() => parser.parse('<b>\n\na\n\n</c>')).toThrow(expect.objectContaining({ line: 5, col: 1 }));
});
