import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { afterAll, beforeAll, expect, test } from 'vitest';

import { MLEngine } from './index.js';

let dir: string;

beforeAll(async () => {
	dir = path.join(await realpath(await mkdtemp(path.join(os.tmpdir(), 'markuplint-glob-characters-'))), '[site]');
	await mkdir(path.join(dir, 'app', '[id]'), { recursive: true });
	await mkdir(path.join(dir, 'app', 'i'));
	for (const name of ['app/[id]/a.html', 'app/[id]/b.html', 'app/[id]/c.html', 'app/i/a.html']) {
		await writeFile(path.join(dir, name), '<img>');
	}
	await writeFile(
		path.join(dir, '.markuplintrc.json'),
		JSON.stringify({
			rules: { 'require-attr': true },
			excludeFiles: ['./app/[[]id]/b.html'],
			overrides: { './app/[[]id]/c.html': { rules: { 'require-attr': false } } },
		}),
	);
});

afterAll(async () => {
	await rm(path.dirname(dir), { recursive: true });
});

const lint = async (name: string) => {
	const filePath = path.join(dir, name);
	const file = await MLEngine.toMLFile(filePath);
	expect(file?.path).toBe(filePath);
	const result = await new MLEngine(file!, { locale: 'en' }).exec();
	return result?.violations.map(violation => violation.ruleId) ?? null;
};

test('the file of a path is linted with the configuration of a directory whose name has characters of a pattern', async () => {
	expect(await lint('app/[id]/a.html')).toStrictEqual(['require-attr']);
	expect(await lint('app/i/a.html')).toStrictEqual(['require-attr']);
});

test('excludeFiles and overrides apply to it', async () => {
	expect(await lint('app/[id]/b.html')).toBeNull();
	expect(await lint('app/[id]/c.html')).toStrictEqual([]);
});
