/** The values of one figure, each measured on its own. */
export type Measurement = {
	readonly name: string;
	readonly unit: 'ms' | 'bytes';
	readonly values: readonly number[];
};

/** What is reported of the values of all the measurements of one name. */
export type Figure = Omit<Measurement, 'values'> & {
	readonly count: number;
	readonly median: number;
	/** The 95th percentile, by the nearest rank */
	readonly p95: number;
};

/** A limit on how the median of one figure stands to that of another, or on how far they are apart. */
export type Budget = {
	readonly name: string;
	readonly figure: string;
	readonly base: string;
	readonly by: 'ratio' | 'difference';
	readonly limit: number;
};

/** A budget after a run. */
export type Verdict = Budget & {
	/** The ratio or the difference that the limit is for */
	readonly value: number;
	readonly isMet: boolean;
};

/**
 * @param measurements - The measurements. Those of the same name, from two processes, are one figure
 * @returns The figures, in the order in which their names first come
 */
export function summarize(measurements: readonly Measurement[]): readonly Figure[] {
	const byName = new Map<string, { unit: Measurement['unit']; values: number[] }>();
	for (const { name, unit, values } of measurements) {
		const figure = byName.get(name) ?? { unit, values: [] };
		figure.values.push(...values);
		byName.set(name, figure);
	}
	return Array.from(byName, ([name, { unit, values }]) => {
		const sorted = values.toSorted((a, b) => a - b);
		return { name, unit, count: sorted.length, median: rank(sorted, 0.5), p95: rank(sorted, 0.95) };
	});
}

function rank(sorted: readonly number[], quantile: number): number {
	const value = sorted[Math.max(Math.ceil(sorted.length * quantile) - 1, 0)];
	if (value === undefined) {
		throw new Error('A figure needs a value');
	}
	return value;
}

/**
 * @param budgets - The limits
 * @param figures - The figures that the limits are of
 * @returns Each limit, with the value it is about and whether the value is in it
 * @throws An error when a limit is about a figure that was not measured
 */
export function judge(budgets: readonly Budget[], figures: readonly Figure[]): readonly Verdict[] {
	const medianOf = (name: string) => {
		const figure = figures.find(figure => figure.name === name);
		if (!figure) {
			throw new Error(`No figure has the name ${name}`);
		}
		return figure.median;
	};
	return budgets.map(budget => {
		const figure = medianOf(budget.figure);
		const base = medianOf(budget.base);
		const value = budget.by === 'ratio' ? figure / base : figure - base;
		return { ...budget, value, isMet: value <= budget.limit };
	});
}
