import type { TextRange } from './source-map.js';

import { findFirstIndex } from './search.js';

/** A range in which the diagnostics of a rule are ignored. */
export type IgnoredRange = {
	readonly range: TextRange;
	/** The id of the rule, or `*` for every rule */
	readonly ignoringRuleId: string;
};

/**
 * The ranges in which diagnostics are ignored, to ask for many diagnostics.
 *
 * A file can have a directive for each of its paragraphs. If every diagnostic was compared with every range, the time
 * would grow with the one times the other.
 */
export class IgnoredRanges {
	/**
	 * By the rule, sorted by their starts. The end of each is the last one of all that start where it does or before, as a
	 * diagnostic is ignored when any one of them reaches its end
	 */
	readonly #byRule: ReadonlyMap<string, readonly TextRange[]>;

	/**
	 * @param ignored - The ranges, in any order. They can overlap
	 */
	constructor(ignored: readonly IgnoredRange[]) {
		const byRule = new Map<string, TextRange[]>();
		for (const { range, ignoringRuleId } of ignored.toSorted((a, b) => a.range[0] - b.range[0])) {
			const ranges = byRule.get(ignoringRuleId) ?? [];
			ranges.push([range[0], Math.max(range[1], ranges.at(-1)?.[1] ?? range[1])]);
			byRule.set(ignoringRuleId, ranges);
		}
		this.#byRule = byRule;
	}

	/**
	 * Compares as textlint does (`filter-ignored-process.ts` of `@textlint/kernel`).
	 *
	 * @param ruleId - The rule of a diagnostic
	 * @param range - Its range
	 * @returns Whether the whole of it is in one of the ranges for the rule
	 */
	has(ruleId: string, [start, end]: TextRange): boolean {
		return [ruleId, '*'].some(id => {
			const ranges = this.#byRule.get(id) ?? [];
			const last = ranges[findFirstIndex(ranges.length, index => ranges[index]![0] > start) - 1];
			return last !== undefined && end <= last[1];
		});
	}
}
