import nodeFs from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { afterAll, beforeAll, expect, test, vi } from 'vitest';

import { getFileList } from './input.js';

let root: string;

beforeAll(async () => {
	root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'pretenders-input-')));
	for (const file of ['src/a.tsx', 'src/b.vue', 'src/deep/c.tsx', 'src/[id].tsx', '[app]/d.tsx']) {
		const filePath = path.join(root, file);
		await fs.mkdir(path.dirname(filePath), { recursive: true });
		await fs.writeFile(filePath, '');
	}
});

afterAll(async () => {
	await fs.rm(root, { recursive: true, force: true, maxRetries: 3 });
});

/** The files as they are named in `beforeAll`, and the patterns that no file is found for */
async function read(input: readonly string[], cwd = root) {
	const { files, notFound } = await getFileList(input, cwd);
	return {
		files: files.map(file => path.relative(root, file).split(path.sep).join('/')).toSorted(),
		isAbsolute: files.every(file => path.isAbsolute(file)),
		notFound,
	};
}

test('finds them in one order, whichever order the directory gives', async () => {
	const readdir = nodeFs.readdir as (...args: unknown[]) => void;
	const spy = vi
		.spyOn(nodeFs, 'readdir')
		.mockImplementation(((
			directory: string,
			options: object,
			callback: (error: unknown, entries?: readonly unknown[]) => void,
		) =>
			readdir(directory, options, (error: unknown, entries?: readonly unknown[]) =>
				callback(error, entries?.toReversed()),
			)) as never);
	try {
		const { files } = await getFileList(['src/*.*'], root);
		expect(files.map(file => path.basename(file))).toStrictEqual(['[id].tsx', 'a.tsx', 'b.vue']);
		expect(spy).toHaveBeenCalled();
	} finally {
		spy.mockRestore();
	}
});

test('finds the files of a relative pattern', async () => {
	expect(await read(['./src/**/*.{tsx,vue}'])).toStrictEqual({
		files: ['src/[id].tsx', 'src/a.tsx', 'src/b.vue', 'src/deep/c.tsx'],
		isAbsolute: true,
		notFound: [],
	});
});

test('finds the files of a pattern that has the separators of the platform', async () => {
	expect(await read([path.join('src', '*.vue'), path.join(root, 'src', 'deep', '*.tsx')])).toStrictEqual({
		files: ['src/b.vue', 'src/deep/c.tsx'],
		isAbsolute: true,
		notFound: [],
	});
});

test('finds the files of a relative pattern in a directory whose name would be a pattern', async () => {
	expect(await read(['*.tsx'], path.join(root, '[app]'))).toStrictEqual({
		files: ['[app]/d.tsx'],
		isAbsolute: true,
		notFound: [],
	});
});

test('takes the name of a file as it is, though it would be a pattern', async () => {
	expect(await read(['src/[id].tsx', path.join(root, '[app]', 'd.tsx')])).toStrictEqual({
		files: ['[app]/d.tsx', 'src/[id].tsx'],
		isAbsolute: true,
		notFound: [],
	});
});

test('has a file once, whichever patterns it is found by', async () => {
	expect(await read(['src/a.tsx', './src/*.tsx', 'src/**/*.tsx'])).toStrictEqual({
		files: ['src/[id].tsx', 'src/a.tsx', 'src/deep/c.tsx'],
		isAbsolute: true,
		notFound: [],
	});
});

test('tells the patterns that no file is found for', async () => {
	expect(await read(['src/*.svelte', 'src/a.tsx', 'none.tsx'])).toStrictEqual({
		files: ['src/a.tsx'],
		isAbsolute: true,
		notFound: ['src/*.svelte', 'none.tsx'],
	});
});

test('takes a path that no file can have for a pattern', async () => {
	const long = `{${Array.from({ length: 100 }, (_, i) => `none${i}`).join(',')},src/a}.tsx`;
	expect(await read(['src/a.tsx/b.tsx', long])).toStrictEqual({
		files: ['src/a.tsx'],
		isAbsolute: true,
		notFound: ['src/a.tsx/b.tsx'],
	});
});

test.runIf(path.sep === '/')('reads a backslash as an escape where it is no separator', async () => {
	expect(await read([String.raw`src/\[id\].*`])).toStrictEqual({
		files: ['src/[id].tsx'],
		isAbsolute: true,
		notFound: [],
	});
});
