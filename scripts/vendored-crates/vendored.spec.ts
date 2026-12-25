import type { ListTree, TreeListing } from './vendored.ts';

import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterEach, beforeEach, describe, expect, test } from 'vitest';

import { blobHash, checkUpstream, checkVendored, readManifest, syncVendored } from './vendored.ts';

const VENDOR = fileURLToPath(new URL('../../crates/vendor', import.meta.url));
const NONE = { undeclared: [], stale: [], outdated: [], missing: [], unknown: [] };

describe('crates/vendor', () => {
	test('is what upstream has, except the files that are listed as changed', () => {
		expect(checkVendored(VENDOR)).toStrictEqual(NONE);
	});

	test('names a full commit for each source and has its licence', () => {
		const { sources } = readManifest(VENDOR);

		expect(sources.map(source => source.name)).toStrictEqual(['react-compiler', 'napi', 'oxc', 'rust']);
		for (const { name, commit, paths } of sources) {
			expect(commit, name).toMatch(/^[\da-f]{40}$/);
			const licences = paths.filter(file => /(?:^|\/)LICENSE(?:-MIT)?$/.test(file));
			expect(licences, name).not.toStrictEqual([]);
			for (const licence of licences) {
				expect(readFileSync(path.join(VENDOR, name, licence), 'utf8'), licence).toMatch(/Permission is hereby/);
			}
		}
	});

	test('gives a reason for each changed file', () => {
		for (const [file, { reason }] of Object.entries(readManifest(VENDOR).changed)) {
			expect(reason, file).not.toBe('');
		}
	});
});

describe('blobHash', () => {
	test('is the name that git gives a blob', () => {
		// `printf 'hello\n' | git hash-object --stdin`
		expect(blobHash(Buffer.from('hello\n'))).toBe('ce013625030ba8dba906f756967f9e9ca394464a');
	});
});

describe('a vendor directory', () => {
	let root: string;
	let vendor: string;
	let from: string;

	function write(file: string, content: string) {
		mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
		writeFileSync(path.join(root, file), content);
	}

	/** @param made - The content of upstream that each changed file was made from */
	function writeManifest(made: Record<string, string>) {
		const changed = Object.fromEntries(
			Object.entries(made).map(([file, content]) => [
				file,
				{ reason: 'why', from: blobHash(Buffer.from(content)) },
			]),
		);
		const sources = [{ name: 'up', repository: 'https://example.com/up', commit: 'x', paths: ['LICENSE', 'src'] }];
		write('vendor/upstream.json', JSON.stringify({ sources, changed }));
	}

	beforeEach(() => {
		root = mkdtempSync(path.join(tmpdir(), 'vendored-crates-'));
		vendor = path.join(root, 'vendor');
		from = path.join(root, 'from');
		write('from/up/LICENSE', 'licence');
		write('from/up/tests/a.rs', 'not taken');
		write('from/up/src/a.rs', 'a');
		write('from/up/src/deep/b.rs', 'b');
		writeManifest({});
		syncVendored(vendor, from);
	});

	afterEach(() => {
		rmSync(root, { recursive: true, force: true });
	});

	test('has the listed paths and nothing else after a sync', () => {
		expect(checkVendored(vendor)).toStrictEqual(NONE);
		expect(
			readFileSync(path.join(vendor, 'upstream.lock'), 'utf8')
				.split('\n')
				.map(line => line.slice(41)),
		).toStrictEqual(['up/LICENSE', 'up/src/a.rs', 'up/src/deep/b.rs', '']);
	});

	test('reports a file that was changed without being listed', () => {
		write('vendor/up/src/a.rs', 'changed');

		expect(checkVendored(vendor)).toStrictEqual({ ...NONE, undeclared: ['up/src/a.rs'] });
	});

	test('accepts a changed file that is listed', () => {
		writeManifest({ 'up/src/a.rs': 'a' });
		write('vendor/up/src/a.rs', 'changed');

		expect(checkVendored(vendor)).toStrictEqual(NONE);
	});

	test('reports a listed file that is as upstream has it, and one that is not taken in', () => {
		writeManifest({ 'up/src/a.rs': 'a', 'up/src/gone.rs': 'gone' });

		expect(checkVendored(vendor)).toStrictEqual({ ...NONE, stale: ['up/src/gone.rs', 'up/src/a.rs'] });
	});

	test('reports a file that is missing and one that upstream does not have', () => {
		rmSync(path.join(vendor, 'up/src/a.rs'));
		write('vendor/up/src/ours.rs', 'ours');

		expect(checkVendored(vendor)).toStrictEqual({ ...NONE, missing: ['up/src/a.rs'], unknown: ['up/src/ours.rs'] });
	});

	test('takes a new version in, removes what upstream removed, and keeps a changed file', () => {
		writeManifest({ 'up/src/a.rs': 'a' });
		write('vendor/up/src/a.rs', 'ours');
		rmSync(path.join(from, 'up/src/deep'), { recursive: true });
		write('from/up/src/c.rs', 'c');

		expect(syncVendored(vendor, from)).toStrictEqual([]);
		expect(readFileSync(path.join(vendor, 'up/src/a.rs'), 'utf8')).toBe('ours');
		expect(checkVendored(vendor)).toStrictEqual(NONE);
	});

	test('names a changed file that upstream changed too', () => {
		writeManifest({ 'up/src/a.rs': 'a' });
		write('vendor/up/src/a.rs', 'ours');
		write('from/up/src/a.rs', 'theirs');

		expect(syncVendored(vendor, from)).toStrictEqual(['up/src/a.rs']);
		expect(readFileSync(path.join(vendor, 'up/src/a.rs'), 'utf8')).toBe('ours');
		// Until it is brought together by hand, and the manifest says so
		expect(syncVendored(vendor, from)).toStrictEqual(['up/src/a.rs']);
		expect(checkVendored(vendor)).toStrictEqual({ ...NONE, outdated: ['up/src/a.rs'] });
		writeManifest({ 'up/src/a.rs': 'theirs' });
		expect(syncVendored(vendor, from)).toStrictEqual([]);
		expect(checkVendored(vendor)).toStrictEqual(NONE);
	});

	test('keeps a changed file that upstream removed, and names it', () => {
		writeManifest({ 'up/src/a.rs': 'a' });
		write('vendor/up/src/a.rs', 'ours');
		rmSync(path.join(from, 'up/src/a.rs'));

		expect(syncVendored(vendor, from)).toStrictEqual(['up/src/a.rs']);
		expect(syncVendored(vendor, from)).toStrictEqual(['up/src/a.rs']);
		expect(readFileSync(path.join(vendor, 'up/src/a.rs'), 'utf8')).toBe('ours');
		// Until it is brought together by hand
		expect(checkVendored(vendor)).toStrictEqual({ ...NONE, stale: ['up/src/a.rs'], unknown: ['up/src/a.rs'] });
	});

	test('reports a directory that is no source, and every file of a source that is gone', () => {
		write('vendor/evil/src/lib.rs', 'x');
		write('vendor/Cargo.toml', '');
		rmSync(path.join(vendor, 'up'), { recursive: true });

		expect(checkVendored(vendor)).toStrictEqual({
			...NONE,
			missing: ['up/LICENSE', 'up/src/a.rs', 'up/src/deep/b.rs'],
			unknown: ['evil/src/lib.rs'],
		});
	});

	// Creating a link to a file needs a privilege on Windows, and the check runs on Linux
	describe.runIf(process.platform !== 'win32')('with a symbolic link', () => {
		test('reports one that upstream does not have, to a file and to a directory', () => {
			symlinkSync('a.rs', path.join(vendor, 'up/src/link.rs'));
			symlinkSync('deep', path.join(vendor, 'up/src/linked'));

			const { unknown, ...rest } = checkVendored(vendor);
			expect(unknown.toSorted()).toStrictEqual(['up/src/link.rs', 'up/src/linked']);
			expect({ ...rest, unknown: [] }).toStrictEqual(NONE);
		});

		test('reports one in the place of a file, though it leads to the same content', () => {
			write('elsewhere.rs', 'a');
			rmSync(path.join(vendor, 'up/src/a.rs'));
			symlinkSync(path.join(root, 'elsewhere.rs'), path.join(vendor, 'up/src/a.rs'));

			expect(checkVendored(vendor)).toStrictEqual({ ...NONE, undeclared: ['up/src/a.rs'] });
		});

		test('does not take one in, as the content that git has for it is its target', () => {
			symlinkSync('a.rs', path.join(from, 'up/src/link.rs'));

			expect(() => syncVendored(vendor, from)).toThrow('up/src/link.rs is not a file');
		});
	});

	describe('against the repository of upstream', () => {
		/** A repository as GitHub lists it; the hash of a directory is its path. */
		const repositoryOf =
			(files: Record<string, string>, asked: string[] = []): ListTree =>
			(repository, sha, isRecursive) => {
				asked.push(`${repository} ${sha}${isRecursive ? ' and all in it' : ''}`);
				const under = sha === 'x' ? '' : `${sha}/`;
				const tree = new Map<string, TreeListing['tree'][number]>();
				for (const [file, content] of Object.entries(files)) {
					if (!file.startsWith(under)) {
						continue;
					}
					const segments = file.slice(under.length).split('/');
					for (const depth of isRecursive ? segments.keys() : [0]) {
						const at = segments.slice(0, depth + 1).join('/');
						const isFile = depth === segments.length - 1;
						tree.set(at, {
							path: at,
							type: isFile ? 'blob' : 'tree',
							sha: isFile ? blobHash(Buffer.from(content)) : `${under}${at}`,
						});
					}
				}
				return { tree: [...tree.values()], truncated: false };
			};
		const files = {
			LICENSE: 'licence',
			'src/a.rs': 'a',
			'src/deep/b.rs': 'b',
			'tests/a.rs': 'not taken',
			'srcs.rs': 'not taken',
		};

		test('finds nothing when the lock has what upstream has, and lists no more than what is taken', () => {
			const asked: string[] = [];
			expect(checkUpstream(vendor, repositoryOf(files, asked))).toStrictEqual([]);
			expect(asked).toStrictEqual(['https://example.com/up x', 'https://example.com/up src and all in it']);
		});

		test('finds a file that was changed together with its line of the lock', () => {
			write('vendor/up/src/a.rs', 'changed');
			const lock = path.join(vendor, 'upstream.lock');
			const forged = readFileSync(lock, 'utf8').replace(
				blobHash(Buffer.from('a')),
				blobHash(Buffer.from('changed')),
			);
			writeFileSync(lock, forged);

			expect(checkVendored(vendor)).toStrictEqual(NONE);
			expect(checkUpstream(vendor, repositoryOf(files))).toStrictEqual(['up/src/a.rs']);
		});

		test('finds a line of the lock that upstream does not have, and a file of upstream that the lock leaves out', () => {
			const without = Object.fromEntries(Object.entries(files).filter(([file]) => file !== 'src/a.rs'));
			expect(checkUpstream(vendor, repositoryOf(without))).toStrictEqual(['up/src/a.rs']);
			expect(checkUpstream(vendor, repositoryOf({ ...files, 'src/new.rs': 'new' }))).toStrictEqual([
				'up/src/new.rs',
			]);
			// The licence is one of the paths that are taken, and so is the whole of `src`
			expect(checkUpstream(vendor, repositoryOf({ 'tests/a.rs': 'x' }))).toStrictEqual([
				'up/LICENSE',
				'up/src/a.rs',
				'up/src/deep/b.rs',
			]);
		});

		test('stops when GitHub does not list everything: what is left out would be reported as gone', () => {
			const list = repositoryOf(files);
			expect(() =>
				checkUpstream(vendor, (repository, sha, isRecursive) => ({
					...list(repository, sha, isRecursive),
					truncated: isRecursive,
				})),
			).toThrow('GitHub does not list all of src');
		});
	});

	test('is the same after a copy, whatever the platform', () => {
		cpSync(vendor, path.join(root, 'copy'), { recursive: true });

		expect(checkVendored(path.join(root, 'copy'))).toStrictEqual(NONE);
	});
});
