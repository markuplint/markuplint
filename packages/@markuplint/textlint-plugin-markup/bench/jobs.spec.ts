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

describe('a budget that compares two processes', () => {
	const names = BUDGETS.flatMap(({ figure, base }) => [figure, base]).filter(name => name.startsWith('files: '));

	test('is there', () => {
		expect(names).not.toHaveLength(0);
	});

	// With one sample of each, a slow moment of the machine that falls on one of them breaks the budget
	test.each(names)('has three samples or more of "%s"', name => {
		const samples = JOBS.filter(job => job.scenario === 'files')
			.filter(({ options: { count, pretenders, route } }) =>
				name.startsWith(`files: ${count}, pretenders ${pretenders}, ${route}, `),
			)
			.map(({ samples }) => samples);
		expect(samples).toStrictEqual([expect.toSatisfy((count: number) => count >= 3)]);
	});
});

describe('a budget that compares two processes that find the settings', () => {
	const names = BUDGETS.flatMap(({ figure, base }) => [figure, base]).filter(name => name.startsWith('settings: '));

	test('is there', () => {
		expect(names).not.toHaveLength(0);
	});

	test.each(names)('has three samples or more of "%s"', name => {
		const samples = JOBS.filter(job => job.scenario === 'settings')
			.filter(({ options: { pretenders, components } }) =>
				name.startsWith(`settings: pretenders ${pretenders}, ${components} components, `),
			)
			.map(({ samples }) => samples);
		expect(samples).toStrictEqual([expect.toSatisfy((count: number) => count >= 3)]);
	});
});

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
