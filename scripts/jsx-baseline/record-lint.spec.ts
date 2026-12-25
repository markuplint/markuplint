/**
 * Holds what every rule reports for the inputs, and the code after the fix, to the records in `fixtures/expected` (see
 * `record-parse.spec.ts` for how a change is accepted). The files are linted without anything said of their
 * components, with the components found by `@markuplint/pretenders`, and with components written by hand. The
 * configuration loads `@markuplint/jsx-parser`, `@markuplint/vue-parser`, `@markuplint/svelte-parser`,
 * `@markuplint/astro-parser` and `@markuplint/mdx-parser`, the rules of `@markuplint/rules`, and
 * `@markuplint/react-spec`, `@markuplint/vue-spec` and `@markuplint/svelte-spec`.
 */
import { join } from 'node:path';

import { describe, expect, test } from 'vitest';

import { isCrash } from '../spec-baseline/diagnostics.ts';
import { EXPECTED, PLAIN, snippetFile } from './inputs.ts';
import { recordLint } from './record.ts';
import { toText } from './recording.ts';
import { recordsOf } from './records.ts';
import { WORKSPACE } from './workspace.ts';

describe('what the rules report', () => {
	test.each(recordsOf('lint'))('$file', { timeout: 60_000 }, async ({ file, run }) => {
		const recordings = await run(WORKSPACE);
		// A rule that throws leaves the record without what the others would have said
		const crashes = recordings.filter(
			({ error, of, items }) =>
				error !== undefined || (!of.endsWith(' fix') && items.some(item => isCrash(item))),
		);
		expect(crashes).toStrictEqual([]);
		await expect(toText(recordings)).toMatchFileSnapshot(join(EXPECTED, file));
	});
});

describe('a name of a namespace', () => {
	test.each([
		['<svg><use xlink : href="#a"/></svg>', '<svg><use xlink:href="#a"/></svg>'],
		['<svg><use xlink/*a*/:href/></svg>', '<svg><use xlink:href/></svg>'],
		['<svg xml : space="&#97;"/>', '<svg xml:space="&#97;"/>'],
		['<svg xml : space={"a"}/>', '<svg xml:space={"a"}/>'],
	])('%s is linted as %s', async (spaced, joined) => {
		const [found, expected] = await Promise.all(
			[spaced, joined].map(async code => {
				const [{ items } = { items: [] }] = await recordLint(WORKSPACE, snippetFile(code), PLAIN);
				return items.map(({ ruleId, message }) => ({ ruleId, message }));
			}),
		);
		expect(expected).not.toStrictEqual([]);
		expect(found).toStrictEqual(expected);
	});
});
