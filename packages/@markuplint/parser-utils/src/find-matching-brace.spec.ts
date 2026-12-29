import { describe, expect, test } from 'vitest';

import { findMatchingBrace } from './find-matching-brace.js';

describe('findMatchingBrace', () => {
	test.each([
		'{a}',
		'{a{b}c}',
		"{'}'}",
		'{"\\"}"}',
		'{`}`}',
		'{`a${"}"}b`}',
		'{`${ {a: 1} }`}',
		'{a // }\n}',
		'{a /* } */}',
		'{...a}',
		'{...{ a: 1 }}',
		'{{ a: "\\\\" }}',
	])('%j: the brace at its end closes the first one', code => {
		expect(findMatchingBrace(`${code} }`, 0)).toBe(code.length - 1);
	});

	test.each(['{a', '{"}', '{a /* }'])('%j: nothing closes the brace', code => {
		expect(findMatchingBrace(code, 0)).toBe(-1);
	});

	test('tells nothing of a place that has no opening brace', () => {
		expect(findMatchingBrace('a}', 0)).toBe(-1);
	});

	test('starts at the index', () => {
		expect(findMatchingBrace('a {...b}>{c}</d>', 2)).toBe(7);
	});

	test('counts the brace of a regular expression, which it does not tell from a division', () => {
		expect(findMatchingBrace('{/}/}', 0)).toBe(2);
	});
});
