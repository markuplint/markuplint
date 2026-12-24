import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, test } from 'vitest';

import { run } from './cli.ts';
import { ROOT } from './implementation.ts';

let directory = '';

beforeEach(() => {
	directory = mkdtempSync(join(tmpdir(), 'jsx-baseline-'));
});

afterEach(() => {
	rmSync(directory, { recursive: true, force: true });
});

describe('run', () => {
	test('prints the usage for a command that it does not know, and for none', async () => {
		expect(await run([])).toContain('Usage: yarn jsx-baseline');
		expect(await run(['unknown'])).toContain('--processes');
	});

	test.each([
		[['perf', '--processes', '0'], '--processes takes an integer of 1'],
		[['size', '--top', 'x'], '--top takes an integer of 1'],
		// An interval over one process has no width: every ratio but 1 would be a difference
		[['perf', '--old', ROOT, '--processes', '1'], '--processes takes an integer of 2'],
		[['compare', '--limit=-1'], '--limit takes an integer of 0'],
		[['compare', '--parts', 'parse,x'], '--parts takes parse, pretenders, lint, lint-auto, not "x"'],
		[['compare', '--old', 'x'], '--old is for the files of a directory'],
		[['compare', 'x'], '--old takes the checkout of the reference'],
		[['pinned'], 'Usage'],
	])('stops for %j', async (argv, message) => {
		await expect(Promise.resolve().then(() => run(argv))).rejects.toThrow(message);
	});

	test('compares two checkouts on the files of a directory, and says how much it compared', async () => {
		writeFileSync(join(directory, 'a.tsx'), 'export const A = () => <a/>;\n');
		writeFileSync(join(directory, 'b.txt'), '<b/>');
		const report = await run(['compare', directory, '--old', ROOT, '--parts', 'parse,lint']);
		expect(report).toContain('parse: 1 files, 1 recordings');
		expect(report).toContain('lint: 1 files, 2 recordings');
		expect(report).toContain('lost: 0, added: 0, changed: 0');
	}, 60_000);

	test('lists what the packages bring', async () => {
		const report = await run(['size', '--top', '1']);
		expect(report).toMatch(/@markuplint\/jsx-parser \+ @markuplint\/pretenders: \d+ packages/);
	}, 60_000);
});
