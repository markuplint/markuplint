import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, expect, test } from 'vitest';

import { run } from './cli.ts';
import { FILE } from './committed.ts';
import { makePrograms, toText } from './programs.ts';

let directory = '';

beforeEach(() => {
	directory = mkdtempSync(path.join(tmpdir(), 'js-analysis-'));
});

afterEach(() => {
	rmSync(directory, { recursive: true, force: true });
});

test('writes the programs of a seed into another file', async () => {
	const file = path.join(directory, 'programs.txt');
	expect(await run(['--out', file, '--seed', '2', '--count', '3'])).toBe(`Wrote 3 programs into ${file}`);
	expect(readFileSync(file, 'utf8')).toBe(toText(await makePrograms(2, 3)));
});

test.each([
	['others in the place of the committed ones', ['--seed', '2']],
	['others in the place of the committed ones', ['--count', '3']],
	['no number', ['--out', 'x', '--seed', 'a']],
	['no program', ['--out', 'x', '--count', '0']],
	['half a program', ['--out', 'x', '--count', '1.5']],
])('stops for %s: %j', async (_, argv) => {
	const committed = readFileSync(FILE, 'utf8');
	await expect(run(argv)).rejects.toThrow('Usage: yarn js-analysis-programs');
	expect(readFileSync(FILE, 'utf8')).toBe(committed);
});
