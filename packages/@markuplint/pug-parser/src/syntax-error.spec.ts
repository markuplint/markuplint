import { expect, test } from 'vitest';

import { parser } from './parser.js';

test.each([
	['p#', 1, 2, '"" is not a valid ID.'],
	['p#\n', 1, 2, '"" is not a valid ID.'],
	['p\n  a#', 2, 4, '"" is not a valid ID.'],
	['p#\na', 1, 2, '"a" is not a valid ID.'],
	['a: .', 1, 4, 'A text block is expected after ".".'],
	['ul\n  li: .', 2, 7, 'A text block is expected after ".".'],
	['a([=])', 1, 5, 'Mismatched Bracket: ]'],
	['p #[a([=])]', 1, 9, 'Mismatched Bracket: ]'],
	['p&attributes', 1, 13, 'The start character should be "(", "{" or "["'],
	// Those of which the libraries tell the position themselves
	['a(b=[)])', 1, 6, 'Mismatched Bracket: )'],
	['p #[a#]', 1, 6, '"]" is not a valid ID.'],
])('%j is an error at %i:%i', (code, line, col, message) => {
	expect(() => parser.parse(code)).toThrow(expect.objectContaining({ name: 'ParserError', line, col, message }));
});

test.each(['p\na(\nb', 'p\n  a#\nb', 'a: .\nb'])('the error of %j does not have the document as its text', code => {
	expect(() => parser.parse(code)).toThrow(expect.objectContaining({ name: 'ParserError', raw: '' }));
});
