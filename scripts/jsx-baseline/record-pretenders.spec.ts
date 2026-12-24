/**
 * Holds what every function of `@markuplint/pretenders` gives for the projects to the records in `fixtures/expected`
 * (see `record-parse.spec.ts` for how a change is accepted). The scanners of the template languages load their own
 * parsers: `@markuplint/vue-parser`, `@markuplint/svelte-parser`, `@markuplint/astro-parser`, `@markuplint/mdx-parser`.
 */
import { join } from 'node:path';

import { describe, expect, test } from 'vitest';

import { EXPECTED, PROJECTS, readFiles } from './inputs.ts';
import { toText } from './recording.ts';
import { recordsOf } from './records.ts';
import { WORKSPACE } from './workspace.ts';

describe('the components of each project', () => {
	// Each file is scanned by a TypeScript program of its own, several times
	test.each(recordsOf('pretenders'))('$file', { timeout: 60_000 }, async ({ file, run }) => {
		const recordings = await run(WORKSPACE);
		expect(recordings.filter(recording => recording.error)).toStrictEqual([]);
		await expect(toText(recordings)).toMatchFileSnapshot(join(EXPECTED, file));
	});
});

describe('what the caches of the scanners hold', () => {
	test('a scan gives the same from the caches as without them', { timeout: 60_000 }, async () => {
		const page = PROJECTS.flatMap(({ base }) => readFiles(base)).find(file => file.name === 'page.tsx');
		if (!page) {
			throw new Error('There is no page.tsx');
		}
		const { autoScan, clearPretenderCaches } = WORKSPACE.pretenders;
		clearPretenderCaches();
		const cold = await autoScan(page.path, page.source);
		const warm = await autoScan(page.path, page.source);
		clearPretenderCaches();
		const again = await autoScan(page.path, page.source);
		expect(cold.length).toBeGreaterThan(0);
		expect(warm).toStrictEqual(cold);
		expect(again).toStrictEqual(cold);
	});
});
