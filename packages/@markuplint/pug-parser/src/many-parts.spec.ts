import { HtmlParser } from '@markuplint/html-parser';
import { countTokenizedCharacters } from '@markuplint/test-tools';
import { describe, test, expect } from 'vitest';

import { parser } from './parser.js';

describe('a code of many parts in HTML', () => {
	test('the tokenizer does not read the code before each part', () => {
		const code = (count: number) => `div\n${'  | a <b>c</b>\n  p d\n'.repeat(count)}`;
		const readsOf = (count: number) =>
			countTokenizedCharacters(HtmlParser.prototype, () => parser.parse(code(count)));
		const characters = readsOf(50);
		expect(characters).toBeGreaterThan(0);
		// Twice the code: about 2 times the characters, and 4 times when each part is read from the start of the code
		expect(readsOf(100) / characters).toBeLessThan(2.5);
	});
});
