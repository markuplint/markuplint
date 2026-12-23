import { describe, test, expect } from 'vitest';

import { Parser } from './parser.js';

class TestParser extends Parser<never> {}

describe('Parser#createToken', () => {
	test('gives every token a uuid of its own', () => {
		const parser = new TestParser();
		// As many as a large document has. With the first 32 bits of a uuid only, some of them are the same
		const count = 400_000;
		const uuids = new Set(Array.from({ length: count }, () => parser.createToken('', 0, 1, 1).uuid));
		expect(uuids.size).toBe(count);
	});
});
