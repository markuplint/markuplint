import { expect, test } from 'vitest';

import { LineIndex } from './line-index.js';

test.each([
	['', 0, { line: 1, column: 0 }],
	['ab', 0, { line: 1, column: 0 }],
	['ab', 2, { line: 1, column: 2 }],
	['a\nb', 1, { line: 1, column: 1 }],
	['a\nb', 2, { line: 2, column: 0 }],
	['a\rb', 2, { line: 2, column: 0 }],
	['a\r\nb', 2, { line: 1, column: 2 }],
	['a\r\nb', 3, { line: 2, column: 0 }],
	['a\n', 2, { line: 2, column: 0 }],
	['a\n\nb', 2, { line: 2, column: 0 }],
	['a\r\rb', 3, { line: 3, column: 0 }],
	['a\n\rb', 3, { line: 3, column: 0 }],
	['1\n2\n3\n4\n567', 10, { line: 5, column: 2 }],
	['𠮷a\nb', 3, { line: 1, column: 3 }],
])('%j: the offset %i is at %j', (text, offset, position) => {
	expect(new LineIndex(text).at(offset)).toStrictEqual(position);
});
