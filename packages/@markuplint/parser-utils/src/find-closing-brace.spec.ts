import { describe, expect, test } from 'vitest';

import { findClosingBrace } from './find-closing-brace.js';

describe('findClosingBrace', () => {
	test.each([
		'{a}',
		'{(n: number) => n}',
		'{(l: string) => /}/.test(l)}',
		'{(l: string) => /{/.test(l)}',
		"{(s: string) => <b>it's {s}</b>}",
		'{(u: URL) => <a>http://example.com/{u}</a>}',
		'{(a: { b: string }) => `${a.b}}`}',
		'{(x: T) => x! / 2}',
	])('%j: the brace at its end closes the first one', code => {
		expect(findClosingBrace(`${code} c={d} it's }`)).toBe(code.length - 1);
	});

	test.each(['{a', '{(x: T) => { x }', 'a'])('%j: nothing closes a brace', code => {
		expect(findClosingBrace(code)).toBe(-1);
	});
});
