import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, test } from 'vitest';

import { ROOT } from './implementation.ts';
import { installedClosure, publishedFiles } from './size.ts';

let root = '';

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), 'jsx-baseline-'));
});

afterEach(() => {
	rmSync(root, { recursive: true, force: true });
});

const install = (path: string, manifest: object, bytes: number) => {
	const directory = join(root, path);
	mkdirSync(directory, { recursive: true });
	const text = JSON.stringify(manifest);
	writeFileSync(join(directory, 'package.json'), text);
	writeFileSync(join(directory, 'index.js'), ' '.repeat(bytes));
	return text.length + bytes;
};

const names = (closure: ReturnType<typeof installedClosure>) =>
	closure.map(({ name, version }) => `${name}@${version}`).toSorted();

describe('installedClosure', () => {
	test('follows what a package needs, and says by which way', () => {
		install('node_modules/a', { name: 'a', version: '1.0.0', dependencies: { b: '*' } }, 10);
		const size = install('node_modules/b', { name: 'b', version: '1.0.0', dependencies: { a: '*' } }, 100);
		const closure = installedClosure(root, ['a']);
		expect(names(closure)).toStrictEqual(['a@1.0.0', 'b@1.0.0']);
		expect(closure[0]).toStrictEqual({ name: 'b', version: '1.0.0', bytes: size, path: ['a', 'b'] });
	});

	test('takes the version that the package itself would load, and counts both when there are two', () => {
		install('node_modules/a', { name: 'a', version: '1.0.0', dependencies: { b: '*', c: '*' } }, 1);
		install('node_modules/a/node_modules/b', { name: 'b', version: '2.0.0' }, 1);
		install('node_modules/b', { name: 'b', version: '1.0.0' }, 1);
		install('node_modules/c', { name: 'c', version: '1.0.0', dependencies: { b: '*' } }, 1);
		expect(names(installedClosure(root, ['a']))).toStrictEqual(['a@1.0.0', 'b@1.0.0', 'b@2.0.0', 'c@1.0.0']);
	});

	test('follows a peer dependency, but not an optional one, and leaves out a binary of another platform', () => {
		install(
			'node_modules/a',
			{
				name: 'a',
				version: '1.0.0',
				dependencies: { 'a-win32': '*' },
				optionalDependencies: { 'a-win32': '*' },
				peerDependencies: { b: '*', c: '*' },
				peerDependenciesMeta: { c: { optional: true } },
			},
			1,
		);
		install('node_modules/b', { name: 'b', version: '1.0.0' }, 1);
		install('node_modules/c', { name: 'c', version: '1.0.0' }, 1);
		expect(names(installedClosure(root, ['a']))).toStrictEqual(['a@1.0.0', 'b@1.0.0']);
	});

	/** A package that is a link to a directory of the repository, as Yarn installs a workspace. */
	const link = (name: string, manifest: object) => {
		install(`packages/${name}`, { name, version: '1.0.0', ...manifest }, 10);
		mkdirSync(join(root, 'node_modules'), { recursive: true });
		symlinkSync(join(root, 'packages', name), join(root, 'node_modules', name), 'junction');
		return realpathSync(join(root, 'packages', name));
	};

	test('counts of a package of this repository what a publish takes, wherever it is in the package', () => {
		const a = link('a', { dependencies: { b: '*' } });
		const b = link('b', {});
		writeFileSync(join(a, 'a.darwin-arm64.node'), ' '.repeat(1000));
		writeFileSync(join(a, 'a.spec.ts'), ' '.repeat(5));
		const asked: string[] = [];
		const closure = installedClosure(root, ['a'], from => {
			asked.push(from);
			return new Map([
				[a, ['index.js', 'a.darwin-arm64.node']],
				[b, ['index.js']],
			]);
		});
		expect(closure.map(({ name, bytes }) => [name, bytes])).toStrictEqual([
			['a', 1010],
			['b', 10],
		]);
		// Once for all of them: Yarn takes seconds to start
		expect(asked).toStrictEqual([root]);
	});

	test('stops for a package of this repository that is not published: nobody could install what needs it', () => {
		const a = link('a', {});
		expect(() => installedClosure(root, ['a'], () => new Map())).toThrow(`${a} is not published`);
	});

	test('stops for a dependency that is not there: a size without it would be too small', () => {
		install('node_modules/a', { name: 'a', version: '1.0.0', dependencies: { b: '*' } }, 1);
		expect(() => installedClosure(root, ['a'])).toThrow('b is not installed, and a needs it');
	});
});

describe('publishedFiles', () => {
	test('has a file at the root of a package that its .npmignore does not name, and no source', () => {
		const published = publishedFiles(ROOT);
		const files = published.get(realpathSync(join(ROOT, 'packages', '@markuplint', 'types'))) ?? [];
		expect(files).toContain('types.schema.json');
		expect(files).toContain('package.json');
		expect(files.filter(file => file.startsWith('src/'))).toStrictEqual([]);
		expect(published.has(realpathSync(ROOT))).toBe(false);
	}, 60_000);
});
