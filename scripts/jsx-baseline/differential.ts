/**
 * Runs two implementations on the files of a directory and compares what they give.
 *
 * The records in `fixtures/expected` answer the same question for the inputs of this repository without the reference
 * at hand. This is for what they cannot hold: the sources of a real project, which are too many to record and not ours
 * to keep.
 *
 * @module
 */
import type { Difference } from './compare.ts';
import type { Implementation } from './implementation.ts';
import type { LintMode, SourceFile } from './record.ts';
import type { Recording } from './recording.ts';

import { compareRecordings } from './compare.ts';
import { readFiles } from './inputs.ts';
import { hasJsxParser, recordLint, recordParse, recordPretenders } from './record.ts';

/** What is recorded of a file. */
export const PARTS = ['parse', 'pretenders', 'lint', 'lint-auto'] as const;

/** One of {@link PARTS}. */
export type Part = (typeof PARTS)[number];

/** What to compare on. */
export interface DifferentialOptions {
	/** The directory of the files. */
	readonly base: string;
	readonly parts: readonly Part[];
	/** Called for each part, with the count of its recordings, so that a report can say what it was made of. */
	readonly onPart?: (part: Part, files: number, recordings: number) => void;
}

const MODES: Readonly<Record<'lint' | 'lint-auto', LintMode>> = {
	lint: { of: 'lint' },
	'lint-auto': { of: 'lint with auto', pretenders: { auto: true } },
};

async function record(
	implementation: Implementation,
	files: readonly SourceFile[],
	part: Part,
	base: string,
): Promise<Recording[]> {
	switch (part) {
		case 'parse': {
			return files
				.filter(file => hasJsxParser(file.path))
				.map(file => recordParse(implementation, file.name, file.source));
		}
		case 'pretenders': {
			return recordPretenders(implementation, files, base);
		}
		default: {
			const recordings: Recording[] = [];
			for (const file of files) {
				recordings.push(...(await recordLint(implementation, file, MODES[part])));
			}
			return recordings;
		}
	}
}

/**
 * Compares two implementations on the files of a directory.
 *
 * @param before - The reference
 * @param after - The other one
 * @param options - The files, and what to compare of them
 * @returns Every difference
 */
export async function compareImplementations(
	before: Implementation,
	after: Implementation,
	options: DifferentialOptions,
): Promise<Difference[]> {
	const files = readFiles(options.base);
	const differences: Difference[] = [];
	for (const part of options.parts) {
		const old = await record(before, files, part, options.base);
		const now = await record(after, files, part, options.base);
		options.onPart?.(part, files.length, old.length);
		differences.push(...compareRecordings(old, now));
	}
	return differences;
}
