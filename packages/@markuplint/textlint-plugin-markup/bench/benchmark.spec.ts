import type { Job } from './jobs.ts';
import type { Budget } from './summary.ts';

import { describe, expect, test } from 'vitest';

import { runBenchmark } from './benchmark.ts';

/** The benchmark is a command of Node.js, whose options it starts its processes with. */
const isNode = !('bun' in process.versions) && !('deno' in process.versions);

const FIGURE = 'settings: pretenders none, 0 components, file';

const job = (samples: number): Job => ({
	scenario: 'settings',
	options: { pretenders: 'none', components: 0, iterations: 1 },
	samples,
});

const budget = (name: string, limit: number): Budget => ({ name, figure: FIGURE, base: FIGURE, by: 'ratio', limit });

describe.runIf(isNode)('runBenchmark', () => {
	test('a job is run in as many processes as it has samples, and their values are one figure', () => {
		const { result, report, isMet } = runBenchmark([job(2)], [budget('itself', 1)]);
		expect(result.measurements.map(({ name, values }) => [name, values.length])).toStrictEqual([
			[FIGURE, 1],
			[FIGURE, 1],
		]);
		expect(result.environment.node).toBe(process.version);
		expect(report).toContain(`\n| ${FIGURE} | 2 | `);
		expect(report).toContain('\n| itself | x 1.00 | x 1.00 | met |\n');
		expect(isMet).toBe(true);
	});

	test('a budget that is not met is told', () => {
		const { report, isMet } = runBenchmark([job(1)], [budget('itself', 1), budget('half of itself', 0.5)]);
		expect(report).toContain('\n| itself | x 1.00 | x 1.00 | met |\n');
		expect(report).toContain('\n| half of itself | x 1.00 | x 0.50 | NOT MET |\n');
		expect(isMet).toBe(false);
	});
});
