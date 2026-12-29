/**
 * Small programs to hold the analysis of `crates/markuplint-js-analysis` to.
 *
 * What the analysis says that a function returns has to have in it whatever the function can return. Whether it does is
 * not left to examples that somebody thinks of, as the faults are in what nobody thinks of: a `finally` that a `continue`
 * goes through, a pattern that throws halfway, a `case` that writes to the variable. So the programs are random, and what
 * they return is not derived but observed: JavaScript runs each of them many times, with a parameter whose methods take
 * the branches at random.
 *
 * - An element that comes straight through variables and branches has to be named by the analysis. One that comes through
 *   anything else (a call, an object, a function inside) is recorded with a `~`: it may be unknown, as that can always be
 *   right to say. How much is said to be so is held by the numbers of `tests/returned/programs.rs`.
 * - A third of the programs have a bit of everything (`large-writer.ts`). Each of them can have only some of its `PARTS`, and
 *   most are about one variable: in a program of everything at once, hardly anything that is written to a variable gets as
 *   far as the `return`. Another third have little more than what leaves a `try` and a loop (`small-writer.ts`), and the last
 *   one is about what objects and lists have in them, and what functions return (`value-writer.ts`).
 * - What the analysis has no result for is in none of them (`eval`, a `namespace`, `arguments` in sloppy mode), and a program that throws
 *   each time is left out: there is nothing to compare.
 * - Those that `cargo test` reads (`tests/returned/programs.rs`) are committed, as it runs without Node.js. A spec makes them
 *   again and compares, so after a change here, `yarn js-analysis-programs` has to write them again.
 * - Each program has random numbers of its own, for how it is written and for how it runs, so a program is the same whatever
 *   the others do. What it returns can still depend on the engine, as each has faults of its own: V8 evaluates `f()` in
 *   `({ a: f().b } = null)` before it throws.
 *
 * To look at more programs than a commit should have:
 *
 * ```shell
 * yarn js-analysis-programs --out /tmp/programs.txt --seed 7 --count 100000
 * # In `crates/`
 * JS_ANALYSIS_PROGRAMS=/tmp/programs.txt cargo test --release -p markuplint-js-analysis says_whatever_a_program_returned
 * ```
 *
 * @module
 */
import { mulberry32 } from '../spec-baseline/stats.ts';

import { LargeWriter } from './large-writer.ts';
import { withoutMarks } from './marks.ts';
import { run } from './run.ts';
import { SmallWriter } from './small-writer.ts';
import { ValueWriter } from './value-writer.ts';

/** A program, and what it returned. */
export interface Program {
	/** A function or a class on one line. With an `export`, it is in strict mode. */
	readonly source: string;
	/**
	 * One at least: `<e0>`, `~<e0>`, `null`, `undefined`, `true`, `'text'`, a property of the parameter (`param0.o.a`), or
	 * `other` for whatever else.
	 */
	readonly returned: readonly string[];
}

/**
 * Makes programs, and runs them.
 *
 * @param seed - Another seed gives other programs
 * @param count - How many to make
 * @returns The programs, each with what it returned
 */
export async function makePrograms(seed: number, count: number): Promise<Program[]> {
	const seeds = mulberry32(seed);
	const next = () => mulberry32(seeds() * 2 ** 32);
	const programs: Program[] = [];
	while (programs.length < count) {
		const [forWriting, forRunning] = [next(), next()];
		const kind = forWriting();
		const writer =
			kind < 0.35
				? new SmallWriter(forWriting)
				: kind < 0.65
					? new LargeWriter(forWriting)
					: new ValueWriter(forWriting);
		const program = writer.program();
		const returned = await run(program, forRunning);
		if (returned.length > 0) {
			programs.push({ source: withoutMarks(program, 'source'), returned });
		}
	}
	return programs;
}

/**
 * Writes programs as `tests/returned/programs.rs` reads them: each on a line, and on the next one what it returned.
 *
 * @param programs - What to write
 * @returns The text of the file
 */
export function toText(programs: readonly Program[]): string {
	return programs.map(({ source, returned }) => `${source}\n${returned.join(' ')}\n`).join('');
}
