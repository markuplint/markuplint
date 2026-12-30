import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterAll, beforeAll, expect, test } from 'vitest';

import { getFiles } from './get-files.js';

let dir: string;

beforeAll(async () => {
	dir = await realpath(await mkdtemp(path.join(tmpdir(), 'markuplint-get-files-')));
	for (const name of [
		'app/[id]/a.html',
		'app/i/a.html',
		'app/(group)/{b,c}/a.html',
		'src/a.html',
		'src/b.html',
		'src/{a,b}.html',
		'srca.html',
	]) {
		await mkdir(path.dirname(path.join(dir, name)), { recursive: true });
		await writeFile(path.join(dir, name), '');
	}
});

afterAll(async () => {
	await rm(dir, { recursive: true });
});

const find = async (name: string, ignoreGlob?: string) => {
	const files = await getFiles(`${dir}/${name}`, ignoreGlob);
	return files.map(file => path.relative(dir, file.path).replaceAll('\\', '/')).toSorted();
};

test('a path of a file is that file, whatever the names in it are', async () => {
	expect(await find('app/[id]/a.html')).toStrictEqual(['app/[id]/a.html']);
	expect(await find('app/(group)/{b,c}/a.html')).toStrictEqual(['app/(group)/{b,c}/a.html']);
	expect(await find('src/a.html')).toStrictEqual(['src/a.html']);
	expect(await find('src/{a,b}.html')).toStrictEqual(['src/{a,b}.html']);
});

test('a path of the platform', async () => {
	const [file] = await getFiles(path.join(dir, 'app', '[id]', 'a.html'));
	expect(file?.path).toBe(path.join(dir, 'app', '[id]', 'a.html'));
});

test('what is no path of a file is a pattern', async () => {
	expect(await find('app/[i]/a.html')).toStrictEqual(['app/i/a.html']);
	expect(await find('src/{b,a}.html')).toStrictEqual(['src/a.html', 'src/b.html']);
	expect(await find('app/[id]/*.html')).toStrictEqual(['app/i/a.html']);
	expect(await find('app/[x]/a.html')).toStrictEqual([]);
});

test('a file of the ignored ones is left out, by its path too', async () => {
	expect(await find('app/[id]/a.html', '**/app/**')).toStrictEqual([]);
});

test.runIf(process.platform !== 'win32')('a backslash is an escape, or else a separator', async () => {
	expect(await find(String.raw`app/\[id\]/a.html`)).toStrictEqual(['app/[id]/a.html']);
	expect(await find(String.raw`app/\[id\]/*.html`)).toStrictEqual(['app/[id]/a.html']);
	expect(await find(String.raw`src\?.html`)).toStrictEqual(['src/a.html', 'src/b.html']);
	expect(await find(String.raw`src\a.html`)).toStrictEqual(['src/a.html']);
	expect(await find(String.raw`src\a.htm?`)).toStrictEqual(['src/a.html']);
	expect(await find(String.raw`app\[id]\a.html`)).toStrictEqual(['app/[id]/a.html']);
});

test('a relative path is one from the working directory, as a file of a pattern is', async () => {
	const here = path.basename(process.cwd());
	expect(await getFiles(`../${here}/package.json`, 'package.json')).toStrictEqual([]);
	expect(await getFiles(`../${here}/package.jso[n]`, 'package.json')).toStrictEqual([]);
	const [file] = await getFiles(`../${here}/package.json`);
	expect(file?.path).toBe(path.resolve('package.json'));
});

test.runIf(process.platform === 'win32')('both separators in one pattern', async () => {
	expect(await find(String.raw`src\?.html`)).toStrictEqual(['src/a.html', 'src/b.html']);
	expect(await find(String.raw`src\a.html`)).toStrictEqual(['src/a.html']);
	expect(await find(String.raw`src\a.htm?`)).toStrictEqual(['src/a.html']);
	expect(await find(String.raw`app\[id]\a.html`)).toStrictEqual(['app/[id]/a.html']);
});
