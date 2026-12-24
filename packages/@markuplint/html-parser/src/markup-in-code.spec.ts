import { test, expect } from 'vitest';

import { parser } from './parser.js';

test('a file is the markup itself unless a parser says that it is code that holds its markup in pieces', () => {
	expect(parser.markupInCode).toBe(false);
});
