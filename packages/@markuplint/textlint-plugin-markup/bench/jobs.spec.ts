import type { Scenario } from './scenarios.ts';
import type { Measurement } from './summary.ts';

import { beforeAll, describe, expect, test } from 'vitest';

import { BUDGETS, JOBS } from './jobs.ts';
import { scenarios } from './scenarios.ts';

/**
 * The benchmark is run by hand, so nothing else tells that a change to the plugin, or to a parser that the sources are
 * read with (`@markuplint/html-parser`, `@markuplint/jsx-parser`), broke it. A scenario fails when it does not get the
 * diagnostics that it expects. No time is looked at here.
 */

const SMALLEST: Readonly<Record<Scenario, object>> = {
	stages: { sections: 1, iterations: 1 },
	files: { count: 2, sections: 1 },
	settings: { components: 2, iterations: 1 },
	scaling: { sizes: [1], iterations: 1 },
	editing: { edits: 3, sections: 1 },
};

const jobs = new Map(
	JOBS.map(({ scenario, options }) => {
		const smallest = { ...options, ...SMALLEST[scenario] };
		return [`${scenario} ${JSON.stringify(smallest)}`, { scenario, options: smallest }];
	}),
);

describe('the jobs, each at its smallest', () => {
	const measured: Measurement[] = [];

	beforeAll(async () => {
		for (const { scenario, options } of jobs.values()) {
			const run = scenarios[scenario] as (options: object) => Promise<readonly Measurement[]>;
			measured.push(...(await run(options)));
		}
	}, 60_000);

	test('every figure has a value, and no value is below zero', () => {
		expect(measured).not.toHaveLength(0);
		expect(
			measured.filter(({ values }) => values.length === 0 || values.some(value => !(value >= 0))),
		).toStrictEqual([]);
	});

	test.each(BUDGETS)('the budget "$name" is about figures that are measured', ({ figure, base }) => {
		// A figure has the size of what is measured in its name, and that is another one here
		const withoutSize = (name: string) => name.replaceAll(/\d+/g, 'N');
		const names = measured.map(({ name }) => withoutSize(name));
		expect(names).toContain(withoutSize(figure));
		expect(names).toContain(withoutSize(base));
	});
});
