/**
 * Holds the trees that `@markuplint/jsx-parser` gives for the inputs to the records in `fixtures/expected`.
 *
 * The records are what the parser on TypeScript ESTree gave at the commit of `pinned.ts`, its mistakes included. A
 * change of the parser that is meant to change them is accepted by writing them again after reading what the
 * differences are: `yarn build`, `yarn jsx-baseline compare`, which sorts them, then
 * `npx vitest run scripts/jsx-baseline -u`. Without the build, all of it is about the parser as it was built last.
 * Then `cargo test` in `crates/`: `markuplint-jsx-parser` is held to the same records (its `tests/records.rs`). What the
 * Rust parser gives otherwise is listed against them too: `scripts/rust-jsx/differences.rust.ts` says how to write that.
 */
import { join } from 'node:path';

import { describe, expect, test } from 'vitest';

import { EXPECTED, readSnippets, SNIPPET_GROUPS } from './inputs.ts';
import { recordParse } from './record.ts';
import { toText } from './recording.ts';
import { recordsOf } from './records.ts';
import { WORKSPACE } from './workspace.ts';

describe('the tree of each input, and what the parser says of its language', () => {
	test.each(recordsOf('parse'))('$file', async ({ file, run }) => {
		const recordings = await run(WORKSPACE);
		// Source that is refused is a `ParserError`; any other error is a fault, which is not to be recorded as an answer
		const names = recordings.flatMap(({ error }) => (error ? [error.name] : []));
		expect(names.filter(name => name !== 'ParserError')).toStrictEqual([]);
		await expect(toText(recordings)).toMatchFileSnapshot(join(EXPECTED, file));
	});
});

describe('the inputs', () => {
	test('no snippet is in a list twice: the code is the name of its record', () => {
		for (const group of SNIPPET_GROUPS) {
			const snippets = readSnippets(group);
			expect(new Set(snippets).size, group).toBe(snippets.length);
		}
	});

	test('some of the syntax is refused, so that the errors are recorded, and most is not', () => {
		const failed = readSnippets('syntax')
			.map(code => recordParse(WORKSPACE, code, code))
			.filter(recording => recording.error);
		expect(failed.length).toBeGreaterThan(30);
		expect(failed.length).toBeLessThan(readSnippets('syntax').length / 2);
	});
});
