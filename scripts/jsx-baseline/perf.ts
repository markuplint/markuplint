/**
 * Times the parser and the scanner of a checkout, alone or against another one, with the harness of
 * `scripts/spec-baseline` (`perf.ts` there says how the samples are taken and why no figure is written into the
 * repository). The scenarios are in `perf-child.ts`.
 *
 * Two checkouts are measured in one run, with their processes interleaved, and there is no way to compare two runs: of
 * one implementation measured twice, one run after the other, the start took half of the time in the second run and a
 * lint after an edit a third more, with intervals that did not contain 1, because of what else the machine did in
 * those minutes.
 *
 * Two checkouts are compared only when they are in the same kind of place. Of one implementation, the copy in the
 * directory for temporary files took a third longer to load than the one in a home directory, in every run, and no more
 * than a copy beside it: a program that looks at each file that is opened does not look at all directories alike. The
 * time on a processor (`cpu-*`) was the same, and it depends less on what else the machine does.
 *
 * A figure that is said to be higher is not yet a regression. Of two samples of one distribution, the interval leaves 1
 * out on the high side in 4 % of the cases with 9 processes and in 14 % with 2 (which is why every scenario has as many
 * processes as the others, and a long one has fewer iterations instead), and a run has more than twenty figures: one of
 * them is to be expected. Measure again with another `--seed`; what is higher in both is a difference. A checkout
 * measured against itself shows what the machine makes of nothing.
 *
 * @module
 */
import type { ComparisonRow, PerfPlan, Result } from '../spec-baseline/perf.ts';
import type { Difference } from './compare.ts';
import type { ChildOptions } from './perf-child.ts';

import { fileURLToPath } from 'node:url';

import { runPerf } from '../spec-baseline/perf.ts';

const CHILD = fileURLToPath(new URL('perf-child.ts', import.meta.url));

/** How a run is set up. */
export interface PerfOptions {
	/** The directory of each checkout, by the name that it has in the result. */
	readonly roots: Readonly<Record<string, string>>;
	readonly seed: number;
	/** How many processes each scenario has for each checkout. */
	readonly processes: number;
}

/**
 * Says what a run measures.
 *
 * @param options - How it is set up
 * @returns The plan for the harness, which has every scenario once for each checkout
 */
export function planOf({ roots, seed, processes }: PerfOptions): PerfPlan<ChildOptions> {
	return {
		seed,
		child: CHILD,
		scenarios: Object.fromEntries(
			Object.entries(roots).flatMap(([side, root]) =>
				Object.entries({
					'start-parser': { processes, options: { root, iterations: 1 } },
					'start-pretenders': { processes, options: { root, iterations: 1 } },
					parse: { processes, options: { root, iterations: 5 } },
					lint: { processes, options: { root, iterations: 3, files: 20 } },
					scan: { processes, options: { root, iterations: 3 } },
					edit: { processes, options: { root, iterations: 5 } },
				}).map(([name, scenario]) => [`${side}:${name}`, scenario]),
			),
		),
	};
}

/**
 * Takes the figures of one checkout out of a result.
 *
 * @param result - The figures of all of them
 * @param side - The name of the checkout
 * @returns Its figures, by the names without it
 */
export function sideOf(result: Result, side: string): Result {
	return Object.fromEntries(
		Object.entries(result)
			.filter(([name]) => name.startsWith(`${side}:`))
			.map(([name, series]) => [name.slice(side.length + 1), series]),
	);
}

/**
 * Measures the checkouts.
 *
 * @param options - How the run is set up
 * @param onRun - Called before each process, for progress
 * @returns The series of each checkout, by its name and that of the figure
 */
export function measure(options: PerfOptions, onRun?: Parameters<typeof runPerf>[1]): Record<string, Result> {
	const result = runPerf(planOf(options), onRun);
	return Object.fromEntries(Object.keys(options.roots).map(side => [side, sideOf(result, side)]));
}

/**
 * Turns a comparison of two results into the differences of a report.
 *
 * @param rows - The ratios of the second result to the first
 * @returns One difference for each figure that was measured to be higher: more time, or more memory. An interval that
 *   contains 1 is no difference
 */
export function performanceDifferences(rows: readonly ComparisonRow[]): Difference[] {
	return rows
		.filter(row => row.low > 1)
		.map(row => ({
			class: 'performance',
			input: row.name,
			of: 'perf',
			field: row.part,
			before: 1,
			after: Number(row.ratio.toFixed(3)),
		}));
}
