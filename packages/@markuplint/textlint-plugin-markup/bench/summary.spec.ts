import type { Budget, Measurement } from './summary.ts';

import { describe, expect, test } from 'vitest';

import { judge, summarize } from './summary.ts';

const ms = (name: string, ...values: readonly number[]): Measurement => ({ name, unit: 'ms', values });

describe('summarize', () => {
	test('the median and the 95th percentile are values that were measured', () => {
		const hundred = Array.from({ length: 100 }, (_, i) => 100 - i);
		expect(summarize([ms('a', ...hundred), ms('b', 7)])).toStrictEqual([
			{ name: 'a', unit: 'ms', count: 100, median: 50, p95: 95 },
			{ name: 'b', unit: 'ms', count: 1, median: 7, p95: 7 },
		]);
	});

	test('the values of one name are of one figure, whichever process they are from', () => {
		expect(summarize([ms('a', 1, 2), ms('b', 5), ms('a', 9)])).toStrictEqual([
			{ name: 'a', unit: 'ms', count: 3, median: 2, p95: 9 },
			{ name: 'b', unit: 'ms', count: 1, median: 5, p95: 5 },
		]);
	});

	test('a figure without a value is an error', () => {
		expect(() => summarize([ms('a')])).toThrow('A figure needs a value');
	});
});

describe('judge', () => {
	const figures = summarize([ms('base', 10), ms('figure', 15)]);
	const budget = (by: Budget['by'], limit: number): Budget => ({
		name: '',
		figure: 'figure',
		base: 'base',
		by,
		limit,
	});

	test.each([
		['ratio', 1.5, 1.5, true],
		['ratio', 1.4, 1.5, false],
		['difference', 5, 5, true],
		['difference', 4, 5, false],
	] as const)('the %s in a limit of %d', (by, limit, value, isMet) => {
		expect(judge([budget(by, limit)], figures)).toStrictEqual([{ ...budget(by, limit), value, isMet }]);
	});

	test('a budget of a figure that was not measured is an error', () => {
		expect(() => judge([{ ...budget('ratio', 1), base: 'renamed' }], figures)).toThrow(
			'No figure has the name renamed',
		);
	});
});
