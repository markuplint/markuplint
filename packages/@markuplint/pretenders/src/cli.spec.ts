import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

import { afterAll, beforeAll, expect, test } from 'vitest';

const bin = path.resolve(import.meta.dirname, '..', 'bin', 'pretenders.mjs');

let root: string;

beforeAll(async () => {
	root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'pretenders-cli-')));
	await fs.mkdir(path.join(root, 'src'));
	await fs.writeFile(path.join(root, 'src', 'Button.jsx'), 'export const Button = () => <button type="button" />;\n');
});

afterAll(async () => {
	await fs.rm(root, { recursive: true, force: true, maxRetries: 3 });
});

async function run(...patterns: readonly string[]) {
	const { stderr } = await promisify(execFile)(process.execPath, [bin, ...patterns, '--out', 'out.json'], {
		cwd: root,
	});
	const { data } = JSON.parse(await fs.readFile(path.join(root, 'out.json'), 'utf8'));
	return { stderr, selectors: data.map((pretender: { readonly selector: string }) => pretender.selector) };
}

test('writes the components of the files that a pattern finds', async () => {
	expect(await run('./src/*.jsx')).toStrictEqual({ stderr: '', selectors: ['Button'] });
});

test('warns of a pattern that finds no file', async () => {
	expect(await run('./src/*.jsx', './components/*.jsx')).toStrictEqual({
		stderr: 'No file is found for "./components/*.jsx"\n',
		selectors: ['Button'],
	});
});
