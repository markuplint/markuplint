import { writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';

import { isCliEntry } from '../spec-citations/entry.ts';

import { COMMITTED, FILE } from './committed.ts';
import { makePrograms, toText } from './programs.ts';

const USAGE = `Usage: yarn js-analysis-programs [--out <file> [--seed <integer>] [--count <integer of 1 or more>]]

Without an option, it writes the programs that are in the repository.`;

/**
 * Writes programs into a file.
 *
 * @param argv - The options
 * @returns What to print
 */
export async function run(argv: readonly string[]): Promise<string> {
	const { values } = parseArgs({
		args: [...argv],
		options: { out: { type: 'string' }, seed: { type: 'string' }, count: { type: 'string' } },
	});
	const [seed, count] = [Number(values.seed ?? COMMITTED.seed), Number(values.count ?? COMMITTED.count)];
	// Others are not to take the place of the committed ones
	const isOfOthers = values.seed !== undefined || values.count !== undefined;
	if ((isOfOthers && !values.out) || !Number.isSafeInteger(seed) || !Number.isSafeInteger(count) || count < 1) {
		throw new Error(USAGE);
	}
	const file = values.out ?? FILE;
	writeFileSync(file, toText(await makePrograms(seed, count)));
	return `Wrote ${count} programs into ${file}`;
}

if (isCliEntry(import.meta.url)) {
	process.stdout.write(`${await run(process.argv.slice(2))}\n`);
}
