import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, test, expect } from 'vitest';

/**
 * Guards how the workflows under `.github/workflows/` start Vitest: through
 * `yarn vitest`, never through `npx` or `npm exec`.
 *
 * In Git Bash on the Windows runner of `test.yml` (`shell: bash`), `npx vitest`
 * failed before any spec ran, with `Cannot find module '...\vitest\vitest.mjs'`.
 * The same job passed on Linux and macOS. The cause inside npm was not pinned
 * down. `yarn vitest` takes the binary from the package's own `bin` field and
 * does not go through npm, so the workflows start Vitest that way on every OS.
 *
 * The check reads the files of `.github/workflows/` (the repository has no
 * composite action) line by line, skips lines that start with `#`, and matches
 * the direct form, `npx` or `npm exec` followed by flags and `vitest`. It does
 * not look at other launchers (`bunx`, `pnpm dlx`, `deno run`): no workflow of
 * this line uses them, and they do not go through the npm bin shim that failed
 * here. It does not follow a command that is split over lines with a trailing
 * backslash, it does not match `npm exec -c 'vitest ...'`, and it does not
 * skip a flag whose value is a separate word (`npx --workspace x vitest`): a
 * workflow that needs one of those forms has to extend the pattern.
 */

const __filename = fileURLToPath(import.meta.url);
const rootDir = path.resolve(path.dirname(__filename), '../../../..');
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
