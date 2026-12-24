/**
 * The records of `fixtures/expected`: which file holds what, and how it is made.
 *
 * The specs hold an implementation to them, and `yarn jsx-baseline compare` sorts what an implementation gives now
 * against them; both make them from this one list. `crates/markuplint-jsx-parser/tests/records.rs` reads those of the
 * parser as well, and `scripts/rust-jsx/differences.rust.ts` all of them.
 *
 * @module
 */
import type { Implementation } from './implementation.ts';
import type { Recording } from './recording.ts';

import { PLAIN, PROJECTS, readFiles, readSnippets, SNIPPET_GROUPS, snippetFile } from './inputs.ts';
import { hasJsxParser, recordLint, recordParse, recordParserFlags, recordPretenders } from './record.ts';

/** A file of `fixtures/expected`. */
export interface ExpectedRecord {
	/** The name of the file. */
	readonly file: string;
	readonly kind: 'parse' | 'pretenders' | 'lint';
	readonly run: (implementation: Implementation) => Promise<Recording[]>;
}

async function inTurn<T>(items: readonly T[], run: (item: T) => Promise<Recording[]>): Promise<Recording[]> {
	const recordings: Recording[] = [];
	for (const item of items) {
		recordings.push(...(await run(item)));
	}
	return recordings;
}

/** Every record. */
export const RECORDS: readonly ExpectedRecord[] = [
	{
		file: 'flags.ndjson',
		kind: 'parse',
		run: implementation => Promise.resolve([recordParserFlags(implementation)]),
	},
	...SNIPPET_GROUPS.flatMap((group): ExpectedRecord[] => [
		{
			file: `${group}.parse.ndjson`,
			kind: 'parse',
			run: implementation =>
				Promise.resolve(readSnippets(group).map(code => recordParse(implementation, code, code))),
		},
		{
			file: `${group}.lint.ndjson`,
			kind: 'lint',
			run: implementation =>
				inTurn(readSnippets(group), code => recordLint(implementation, snippetFile(code), PLAIN)),
		},
	]),
	...PROJECTS.flatMap(({ name, base, modes, variants }): ExpectedRecord[] => [
		{
			file: `${name}.parse.ndjson`,
			kind: 'parse',
			run: implementation =>
				Promise.resolve(
					readFiles(base)
						.filter(file => hasJsxParser(file.path))
						.map(file => recordParse(implementation, file.name, file.source)),
				),
		},
		{
			file: `${name}.pretenders.ndjson`,
			kind: 'pretenders',
			run: implementation => recordPretenders(implementation, readFiles(base), base, { variants }),
		},
		...modes.map((mode): ExpectedRecord => ({
			file: `${name}.${mode.of.replaceAll(' ', '-')}.ndjson`,
			kind: 'lint',
			run: implementation => inTurn(readFiles(base), file => recordLint(implementation, file, mode)),
		})),
	]),
];

/**
 * The records of a kind.
 *
 * @param kind - The kind
 * @returns The records of it
 */
export function recordsOf(kind: ExpectedRecord['kind']): readonly ExpectedRecord[] {
	return RECORDS.filter(record => record.kind === kind);
}
