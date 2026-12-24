import { test, expect } from 'vitest';

import { parser } from './parser.js';

test('a file is code that holds its markup in pieces, each of which is a tree of its own', () => {
	expect(parser.markupInCode).toBe(true);
});
