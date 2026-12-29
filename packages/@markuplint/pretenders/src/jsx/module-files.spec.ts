import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, expect, test } from 'vitest';

import { clearPretenderCaches } from '../index.js';

import { moduleFiles } from './module-files.js';

let project = '';

const at = (name: string) => path.join(project, name);

async function write(files: Readonly<Record<string, string>>) {
	await mkdir(project, { recursive: true });
	await Promise.all(Object.entries(files).map(([name, text]) => writeFile(at(name), text)));
}

const find = (...names: readonly string[]) =>
	moduleFiles(names.map(at), { followImports: true, sources: undefined, dependencies: undefined }).map(
		({ filePath }) => path.basename(filePath),
	);

beforeEach(async () => {
	project = await realpath(await mkdtemp(path.join(os.tmpdir(), 'module-files-')));
	clearPretenderCaches();
});

afterEach(async () => {
	await rm(project, { recursive: true, force: true });
});

test('a file comes after those that it imports, in the order in which it imports them', async () => {
	await write({
		'a.ts': 'import "./b"; import "./c";',
		'b.ts': 'import "./d";',
		'c.ts': 'import "./d"; import "./a";',
		'd.ts': '',
	});
	expect(find('a.ts')).toStrictEqual(['d.ts', 'b.ts', 'c.ts', 'a.ts']);
	expect(find('d.ts', 'a.ts', 'c.ts')).toStrictEqual(['d.ts', 'b.ts', 'c.ts', 'a.ts']);
});

test('a chain of imports can be long', async () => {
	const count = 6000;
	const names = Array.from({ length: count }, (_, i) => [`m${i}.ts`, `import "./m${i + 1}";`] as const);
	await write(Object.fromEntries(names));
	const found = find('m0.ts');
	expect([found.length, found[0], found.at(-1)]).toStrictEqual([count, `m${count - 1}.ts`, 'm0.ts']);
});

test('a declaration has no component, whatever it declares', async () => {
	await write({ 'a.ts': '', 'b.d.ts': '', 'c.d.mts': '', 'd.d.css.ts': '', 'e.data.ts': '' });
	expect(find('a.ts', 'b.d.ts', 'c.d.mts', 'd.d.css.ts', 'e.data.ts')).toStrictEqual(['a.ts', 'e.data.ts']);
});
