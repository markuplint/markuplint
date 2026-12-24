import { fileURLToPath } from 'node:url';

import { parser } from '@markuplint/jsx-parser';
import { describe, expect, test } from 'vitest';

import { runChild } from '../spec-baseline/perf.ts';
import { ROOT } from './implementation.ts';
import { generateComponent, SCENARIOS } from './perf-child.ts';
import { performanceDifferences, planOf, sideOf } from './perf.ts';

describe('generateComponent', () => {
	test('has the elements that it says, in expressions and out of them', () => {
		const names = (sections: number) =>
			parser
				.parse(generateComponent(sections))
				.nodeList.filter(node => node.type === 'starttag')
				.map(node => node.nodeName);
		expect(names(1).toSorted()).toStrictEqual(
			['a', 'b', 'button', 'h2', 'i', 'img', 'input', 'li', 'main', 'p', 'section', 'ul'].toSorted(),
		);
		expect(names(5)).toHaveLength(11 * 5 + 1);
	});

	test('is another source for another seed', () => {
		expect(generateComponent(1, 1)).not.toBe(generateComponent(1, 2));
	});
});

describe('planOf', () => {
	const scenarios = (processes: number) => planOf({ roots: { old: 'a', new: 'b' }, seed: 1, processes }).scenarios;

	test('runs every scenario of the child for each checkout', () => {
		const names = Object.keys(SCENARIOS);
		expect(Object.keys(scenarios(9)).toSorted()).toStrictEqual(
			[...names.map(name => `old:${name}`), ...names.map(name => `new:${name}`)].toSorted(),
		);
		expect(scenarios(9)['old:parse']?.options.root).toBe('a');
		expect(scenarios(9)['new:parse']?.options).toStrictEqual({ ...scenarios(9)['old:parse']?.options, root: 'b' });
	});

	test('gives every scenario as many processes, as an interval over fewer is too narrow', () => {
		expect(new Set(Object.values(scenarios(9)).map(({ processes }) => processes))).toStrictEqual(new Set([9]));
	});
});

describe('a process of a timing', () => {
	test('reports the figures of its scenario by the names of its side', { timeout: 60_000 }, () => {
		const child = fileURLToPath(new URL('perf-child.ts', import.meta.url));
		const measurements = runChild('new:start-parser', { root: ROOT, iterations: 1 }, child);
		expect(measurements.map(({ name }) => name)).toStrictEqual([
			'new:start-parser-import',
			'new:start-parser-first-parse',
			'new:cpu-start-parser',
			'new:max-rss-start-parser',
		]);
		for (const { name, values } of measurements) {
			expect(
				values.every(value => value > 0),
				name,
			).toBe(true);
		}
	});
});

describe('sideOf', () => {
	test('has the figures of one checkout, by the names that both have', () => {
		const series = (value: number) => ({ unit: 'ms' as const, processes: [[value]] });
		const result = { 'old:parse': series(1), 'new:parse': series(2), 'new:scan': series(3) };
		expect(sideOf(result, 'old')).toStrictEqual({ parse: series(1) });
		expect(sideOf(result, 'new')).toStrictEqual({ parse: series(2), scan: series(3) });
	});
});

describe('performanceDifferences', () => {
	test('reports what was measured to be higher, and nothing whose interval has 1 in it', () => {
		const row = (name: string, low: number, high: number) => ({
			name,
			part: 'rest' as const,
			ratio: (low + high) / 2,
			low,
			high,
		});
		expect(performanceDifferences([row('a', 1.1, 1.3), row('b', 0.9, 1.3), row('c', 0.5, 0.7)])).toStrictEqual([
			{ class: 'performance', input: 'a', of: 'perf', field: 'rest', before: 1, after: 1.2 },
		]);
	});
});
