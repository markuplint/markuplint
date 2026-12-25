import type { TextRange } from './source-map.js';

import { describe, expect, test } from 'vitest';

import { IgnoredRanges } from './ignored-ranges.js';

/** Every range from 0 to 4. */
const RANGES = [0, 1, 2, 3, 4].flatMap(start =>
	[0, 1, 2, 3, 4].filter(end => start <= end).map((end): TextRange => [start, end]),
);

test('a diagnostic is ignored when the whole of it is in one of the ranges', () => {
	const isIn = ([start, end]: TextRange, [from, to]: TextRange) => from <= start && end <= to;
	const differences = RANGES.flatMap(a =>
		RANGES.flatMap(b => {
			const ignored = new IgnoredRanges([a, b].map(range => ({ range, ignoringRuleId: 'rule' })));
			return RANGES.filter(range => ignored.has('rule', range) !== (isIn(range, a) || isIn(range, b))).map(
				range => ({ a, b, range }),
			);
		}),
	);
	expect(differences).toStrictEqual([]);
});

describe('the rule', () => {
	const ignored = new IgnoredRanges([
		{ range: [0, 2], ignoringRuleId: 'a' },
		{ range: [4, 6], ignoringRuleId: '*' },
	]);

	test('a range for one is not for another one', () => {
		expect(ignored.has('a', [0, 1])).toBe(true);
		expect(ignored.has('b', [0, 1])).toBe(false);
	});

	test('a range can be for every one', () => {
		expect(ignored.has('a', [4, 5])).toBe(true);
		expect(ignored.has('b', [4, 5])).toBe(true);
	});

	test('the ranges for one and those for every one are not put together', () => {
		expect(ignored.has('a', [0, 6])).toBe(false);
	});
});

test('without a range, nothing is ignored', () => {
	expect(new IgnoredRanges([]).has('a', [0, 0])).toBe(false);
});
