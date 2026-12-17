import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, test, expect } from 'vitest';

/**
 * Guards how the workflows under `.github/workflows/` start Vitest: through
 * `yarn vitest`, never through `npx` or `npm exec`.
 *
 * `npx` and `npm exec` read the `node_modules/.bin/vitest` entry that Yarn
 * wrote, and what they do with it depends on the npm release bundled with the
 * job's Node.js and on the shell. In Git Bash on the Windows runner of
 * `nightly.yml` (`shell: bash`) that failed before any spec ran, with
 * `Cannot find module '...\vitest\vitest.mjs'`. `yarn vitest` takes the binary
 * from the package's own `bin` field and does not go through npm, the same way
 * on every OS. Only `nightly.yml` runs on Windows, a day after the merge and
 * outside any pull request, so this spec is what a pull request sees.
 *
 * The check reads the files of `.github/workflows/` line by line, skips lines
 * that start with `#`, and matches the direct form, `npx` or `npm exec`
 * followed by flags and `vitest`. The composite actions under
 * `.github/actions/` are not read: they set up tools and start no Vitest. It
 * does not look at other launchers (`bunx`, `pnpm dlx`, `deno run`): the jobs
 * that use them run on Linux only, which this failure does not reach.
 */

const rootDir = path.resolve(import.meta.dirname, '../../../..');
const workflowsDir = path.join(rootDir, '.github/workflows');

/** `npx vitest`, `npx -y vitest@latest`, `npx --no -- vitest` and `npm exec vitest`. */
const NPM_LAUNCHED_VITEST = /\b(?:npx|npm\s+exec)\s+(?:-\S*\s+)*vitest\b/;

const workflows = readdirSync(workflowsDir).filter(file => /\.ya?ml$/.test(file));

describe('workflows start Vitest through yarn', () => {
	test('there are workflows to check', () => {
		expect(workflows.length).toBeGreaterThan(0);
	});

	test.each([
		'npx vitest run',
		'npx vitest@latest run',
		'npx -y vitest run',
		'npx --yes vitest run',
		'npx --no -- vitest run',
		'npx -p vitest vitest run',
		'npm exec vitest',
		'npm exec -- vitest run',
	])('the pattern catches `%s`', command => {
		expect(NPM_LAUNCHED_VITEST.test(`command: ${command}`)).toBe(true);
	});

	test.each(['yarn vitest run', 'bunx --bun vitest run', 'node_modules/vitest/vitest.mjs run', 'npx lerna publish'])(
		'the pattern leaves `%s` alone',
		command => {
			expect(NPM_LAUNCHED_VITEST.test(`command: ${command}`)).toBe(false);
		},
	);

	test.each(workflows)('%s starts Vitest through neither `npx` nor `npm exec`', file => {
		const lines = readFileSync(path.join(workflowsDir, file), 'utf8').split(/\r?\n/);
		const offending = lines.flatMap((line, index) =>
			NPM_LAUNCHED_VITEST.test(line) && !/^\s*#/.test(line) ? [`${index + 1}: ${line.trim()}`] : [],
		);
		expect(offending, 'start Vitest with `yarn vitest`: `npx` did not start it in Git Bash on Windows').toEqual([]);
	});
});
