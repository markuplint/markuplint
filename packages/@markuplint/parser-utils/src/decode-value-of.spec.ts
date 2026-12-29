import { describe, expect, test } from 'vitest';

import { decodeValueOf } from './decode-value-of.js';

describe('decodeValueOf', () => {
	const parser = { attrValueDecoding: 'html', componentAttrValueDecoding: 'none' } as const;

	test('decodes the value of an element as the language does', () => {
		expect(decodeValueOf('a &amp; b', { elementType: 'html' }, parser)).toBe('a & b');
	});

	test('decodes the value of a component as the language does that of one', () => {
		expect(decodeValueOf('a &amp; b', { elementType: 'authored' }, parser)).toBe('a &amp; b');
	});
});
