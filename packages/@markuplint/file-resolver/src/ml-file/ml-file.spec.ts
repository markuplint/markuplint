import { describe, test, expect } from 'vitest';

import { resolveConfigPattern } from '../path-utils.js';
import { MLFile } from './ml-file.js';

test('file path', () => {
	const file = new MLFile('/dir/file');
	expect(file.nPath).toBe('/dir/file');
	expect(file.nDirname).toBe('/dir');

	const file2 = new MLFile('/dir/dir2/file.html');
	expect(file2.nPath).toBe('/dir/dir2/file.html');
	expect(file2.nDirname).toBe('/dir/dir2');
});

test('file matches', () => {
	const file = new MLFile('/dir/file');
	expect(file.matches('/dir/*')).toBeTruthy();
	expect(file.matches('/**/*')).toBeTruthy();
	expect(file.matches('/dir2/*')).toBeFalsy();

	const file2 = new MLFile('/dir/dir2/file.html');
	expect(file2.matches('/dir/*')).toBeFalsy();
	expect(file2.matches('/**/*')).toBeTruthy();
	expect(file2.matches('/dir2/*')).toBeFalsy();
	expect(file2.matches('/dir/**/*')).toBeTruthy();
	expect(file2.matches('/dir/**/*.html')).toBeTruthy();
	expect(file2.matches('/dir/**/*.css')).toBeFalsy();
	expect(file2.matches('/dir/**/*.{html,css}')).toBeTruthy();
});

test('ignored', () => {
	const file = new MLFile('/dir/file');
	expect(file.ignored(['*'])).toBeTruthy();
	expect(file.ignored(['dir'])).toBeTruthy();
	expect(file.ignored(['dir/file'])).toBeTruthy();
	expect(file.ignored(['!dir/file'])).toBeFalsy();

	// It can't cancel because its parent is ignored.
	expect(file.ignored(['*', '!dir/file'])).toBeTruthy();

	// It can cancel because its parent is canceled.
	expect(file.ignored(['*', '!dir', 'dir/*', '!dir/file'])).toBeFalsy();
});

test('ignored with absolute path patterns', () => {
	const file = new MLFile('/project/src/file.html');
	// gitignore-style: pattern must match from the root of the relative path
	expect(file.ignored(['project/src/file.html'])).toBeTruthy();
	expect(file.ignored(['project'])).toBeTruthy();
	expect(file.ignored(['**/file.html'])).toBeTruthy();
	expect(file.ignored(['!project/src/file.html'])).toBeFalsy();
});

test('file exists', async () => {
	const file = new MLFile({ sourceCode: '<html></html>' });
	expect(await file.isExist()).toBeTruthy();
});

test('code-base file with a subdirectory-relative name resolves against workspace', () => {
	// A relative `name` that includes subdirectories (e.g. from a VS Code document
	// opened below the workspace root) must resolve to the file's actual location,
	// not collapse to the workspace root + basename.
	//
	// Asserted via the normalized accessors, as the other path tests here do:
	// `path` runs through `path.resolve`, which on Windows prepends the cwd's drive
	// letter and uses backslashes, so a POSIX-shaped literal would only hold on
	// POSIX. Normalizing strips the drive and unifies separators, leaving the part
	// this test is actually about — that `src/components/` survives.
	const file = new MLFile({ sourceCode: '<div></div>', name: 'src/components/Button.tsx', workspace: '/project' });
	expect(file.nPath).toBe('/project/src/components/Button.tsx');
	expect(file.nDirname).toBe('/project');
});

test('isReadonly tells whether setCode() throws', () => {
	const fileBase = new MLFile('/dir/file');
	expect(fileBase.isReadonly).toBe(true);
	expect(() => fileBase.setCode('a')).toThrow('This file object is readonly');

	const codeBase = new MLFile({ sourceCode: 'a' });
	expect(codeBase.isReadonly).toBe(false);
	expect(() => codeBase.setCode('b')).not.toThrow();
});

describe('a directory whose name has characters of a pattern', () => {
	const DIRECTORIES = ['[site]', '[[...slug]]', '{b,c}', 'a {b,c}', '(group)', '*', 'a*b', 'a?b', '@(a)', '!a', '#a'];

	test.each(DIRECTORIES)('%s', name => {
		for (const parent of ['/app', '']) {
			const file = new MLFile(`${parent}/${name}/src/a.html`);
			const ofDirectory = (pattern: string) => resolveConfigPattern(`${parent}/${name}`, pattern, 'linux');

			for (const pattern of ['./src/*.html', String.raw`.\src\*.html`, './src/**/']) {
				expect(file.matches(ofDirectory(pattern)), pattern).toBe(true);
				expect(file.ignored(ofDirectory(pattern)), pattern).toBe(true);
			}
			expect(file.matches(ofDirectory('./src/*.css'))).toBe(false);
			expect(file.ignored(ofDirectory('./src/*.css'))).toBe(false);
			expect(file.matches(`!${ofDirectory('./src/*.html')}`)).toBe(false);
			expect(file.ignored([ofDirectory('./src/*.html'), `!${ofDirectory('./src/a.html')}`])).toBe(false);
		}
	});

	test.each([
		['/app/[site]', '/app/s/a.html'],
		['/app/{b,c}', '/app/b/a.html'],
		['/app/a{b,c}', '/app/a/b/a.html'],
		['/app/*', '/app/other/a.html'],
		['/app/a*b', '/app/a/xb/a.html'],
		['/app/a*b', '/app/axb/a.html'],
		['/app/a?b', '/app/axb/a.html'],
	])('%s is no pattern of %s', (dir, filePath) => {
		const pattern = resolveConfigPattern(dir, './*.html', 'linux');
		expect(new MLFile(filePath).matches(pattern)).toBe(false);
		expect(new MLFile(filePath).ignored(pattern)).toBe(false);
	});

	test('the ways to write such a name in a pattern', () => {
		const of = (name: string) => new MLFile(`/app/${name}/a.html`);
		const pattern = (name: string) => resolveConfigPattern('/app', `./${name}/*.html`, 'linux');

		for (const [name, written] of [
			['[id]', '[[]id]'],
			['[[...slug]]', '[[][[]...slug]]'],
		] as const) {
			expect(of(name).matches(pattern(written))).toBe(true);
			expect(of(name).ignored(pattern(written))).toBe(true);
			expect(of('i').matches(pattern(written))).toBe(false);
			expect(of('i').ignored(pattern(written))).toBe(false);
		}
		expect(of('{b,c}').matches(pattern('?b,c}'))).toBe(true);
		expect(of('b').matches(pattern('{b,c}'))).toBe(true);
		expect(of('{b,c}').ignored(pattern('{b,c}'))).toBe(true);
		expect(of('b').ignored(pattern('{b,c}'))).toBe(false);
	});

	test.runIf(process.platform !== 'win32')('a backslash in a name', () => {
		const dir = String.raw`/app/[x]\y`;
		const file = new MLFile(`${dir}/a.html`);
		expect(file.matches(resolveConfigPattern(dir, './*.html'))).toBe(true);
		expect(file.ignored(resolveConfigPattern(dir, './*.html'))).toBe(true);
	});
});
