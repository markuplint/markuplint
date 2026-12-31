import { describe, test, expect } from 'vitest';

import {
	toSlash,
	fromFileURL,
	toFileURL,
	normalizeForIgnore,
	normalizeForGlob,
	resolveGlob,
	toGlob,
	resolveConfigPattern,
	toMatchPattern,
} from './path-utils.js';

test('toSlash: converts backslashes to forward slashes', () => {
	expect(toSlash('C:\\Users\\foo\\file.html')).toBe('C:/Users/foo/file.html');
});

test('toSlash: preserves POSIX paths', () => {
	expect(toSlash('/unix/path')).toBe('/unix/path');
});

test('toSlash: handles mixed separators', () => {
	expect(toSlash('C:\\path/mixed\\file')).toBe('C:/path/mixed/file');
});

test('toSlash: handles empty string', () => {
	expect(toSlash('')).toBe('');
});

test('normalizeForIgnore: POSIX absolute path without relative', () => {
	expect(normalizeForIgnore('/Users/project/file.html')).toBe('/Users/project/file.html');
});

test('normalizeForIgnore: POSIX absolute path with relative', () => {
	expect(normalizeForIgnore('/Users/project/file.html', true)).toBe('Users/project/file.html');
});

test('normalizeForIgnore: preserves bang prefix', () => {
	expect(normalizeForIgnore('!dir/file')).toBe('!dir/file');
});

test('normalizeForIgnore: preserves bang prefix with relative', () => {
	expect(normalizeForIgnore('!/dir/file', true)).toBe('!dir/file');
});

test('normalizeForIgnore: preserves glob wildcard', () => {
	expect(normalizeForIgnore('*')).toBe('*');
});

test('normalizeForIgnore: Windows backslash path with relative', () => {
	expect(normalizeForIgnore('C:\\Users\\project\\file.html', true)).toBe('Users/project/file.html');
});

test('normalizeForIgnore: Windows backslash path without relative', () => {
	expect(normalizeForIgnore('C:\\Users\\project\\file.html')).toBe('/Users/project/file.html');
});

test('normalizeForIgnore: Windows P: drive path', () => {
	expect(normalizeForIgnore('P:\\project\\src\\file.html', true)).toBe('project/src/file.html');
});

test('normalizeForGlob: POSIX path unchanged', () => {
	expect(normalizeForGlob('src/**/*.html')).toBe('src/**/*.html');
});

test('normalizeForGlob: converts backslashes', () => {
	expect(normalizeForGlob('src\\**\\*.html')).toBe('src/**/*.html');
});

test('normalizeForIgnore: lowercase drive letter', () => {
	expect(normalizeForIgnore('c:\\Users\\file.html', true)).toBe('Users/file.html');
});

test('normalizeForIgnore: D: drive', () => {
	expect(normalizeForIgnore('D:\\Data\\file.html')).toBe('/Data/file.html');
});

test('normalizeForIgnore: forward-slash Windows path', () => {
	expect(normalizeForIgnore('C:/Users/project/file.html')).toBe('/Users/project/file.html');
});

test('normalizeForIgnore: does not strip non-drive-letter prefixes', () => {
	expect(normalizeForIgnore('npm:package')).toBe('npm:package');
});

test('normalizeForIgnore: empty string', () => {
	expect(normalizeForIgnore('')).toBe('');
});

test('normalizeForIgnore: POSIX root only', () => {
	expect(normalizeForIgnore('/')).toBe('/');
});

test('normalizeForIgnore: POSIX root with relative', () => {
	expect(normalizeForIgnore('/', true)).toBe('');
});

test('normalizeForIgnore: path with spaces', () => {
	expect(normalizeForIgnore('C:\\Program Files\\app\\file.html', true)).toBe('Program Files/app/file.html');
});

test('normalizeForIgnore: path with CJK characters', () => {
	expect(normalizeForIgnore('C:\\Users\\日本語\\file.html', true)).toBe('Users/日本語/file.html');
});

test('normalizeForIgnore: bang prefix with Windows drive', () => {
	expect(normalizeForIgnore('!C:\\Users\\file.html', true)).toBe('!Users/file.html');
});

test('normalizeForIgnore: UNC-style backslash path', () => {
	expect(normalizeForIgnore('\\\\server\\share\\file.html')).toBe('//server/share/file.html');
});

test('normalizeForIgnore: UNC-style backslash path with relative', () => {
	expect(normalizeForIgnore('\\\\server\\share\\file.html', true)).toBe('server/share/file.html');
});

test('normalizeForGlob: preserves drive letter', () => {
	expect(normalizeForGlob('C:\\Users\\**\\*.html')).toBe('C:/Users/**/*.html');
});

// fileURLToPath requires a drive letter on Windows (e.g. file:///C:/...),
// so POSIX-style file URLs are only valid on non-Windows platforms.
test.skipIf(process.platform === 'win32')('fromFileURL: POSIX file URL', () => {
	expect(fromFileURL('file:///home/user/file')).toBe('/home/user/file');
});

test.skipIf(process.platform === 'win32')('fromFileURL: handles URL-encoded characters', () => {
	expect(fromFileURL('file:///home/user/my%20file')).toBe('/home/user/my file');
});

test.skipIf(process.platform !== 'win32')('fromFileURL: Windows file URL with drive letter', () => {
	expect(fromFileURL('file:///C:/Users/project/file.html')).toBe('C:\\Users\\project\\file.html');
});

test('fromFileURL: throws on non-file protocol', () => {
	expect(() => fromFileURL('http://example.com')).toThrow();
});

test('fromFileURL: throws on invalid URL', () => {
	expect(() => fromFileURL('not-a-url')).toThrow();
});

test('toFileURL: converts a Windows drive-letter absolute path to a file:// URL', () => {
	expect(toFileURL('C:\\Users\\a\\markuplint\\lib\\index.mjs')).toBe('file:///C:/Users/a/markuplint/lib/index.mjs');
});

test('toFileURL: converts a lowercase-drive Windows path to a file:// URL', () => {
	expect(toFileURL('c:\\Users\\name\\node_modules\\markuplint\\lib\\index.mjs')).toBe(
		'file:///c:/Users/name/node_modules/markuplint/lib/index.mjs',
	);
});

test('toFileURL: never leaves a bare drive-letter prefix as the import specifier', () => {
	const result = toFileURL('c:\\foo\\bar.mjs');
	expect(result.startsWith('file://')).toBe(true);
	expect(result).not.toMatch(/^c:/);
});

test('toFileURL: URL-encodes spaces in Windows paths (Program Files)', () => {
	expect(toFileURL('c:\\Program Files\\node_modules\\markuplint\\lib\\index.mjs')).toBe(
		'file:///c:/Program%20Files/node_modules/markuplint/lib/index.mjs',
	);
});

test('toFileURL: URL-encodes non-ASCII characters in Windows paths', () => {
	expect(toFileURL('c:\\Users\\太郎\\lib.mjs')).toBe('file:///c:/Users/%E5%A4%AA%E9%83%8E/lib.mjs');
});

test('toFileURL: URL-encodes reserved characters like # in Windows paths', () => {
	expect(toFileURL('c:\\Users\\foo#bar\\lib.mjs')).toBe('file:///c:/Users/foo%23bar/lib.mjs');
});

test('toFileURL: URL-encodes reserved characters like ? in Windows paths', () => {
	expect(toFileURL('c:\\Users\\foo?\\lib.mjs')).toBe('file:///c:/Users/foo%3F/lib.mjs');
});

test('toFileURL: converts a POSIX absolute path to a file:// URL', () => {
	expect(toFileURL('/tmp/markuplint/lib/index.mjs')).toBe('file:///tmp/markuplint/lib/index.mjs');
});

test('toFileURL: URL-encodes spaces in POSIX paths', () => {
	expect(toFileURL('/tmp/my project/lib.mjs')).toBe('file:///tmp/my%20project/lib.mjs');
});

test('toFileURL: URL-encodes non-ASCII characters in POSIX paths', () => {
	expect(toFileURL('/home/太郎/lib.mjs')).toBe('file:///home/%E5%A4%AA%E9%83%8E/lib.mjs');
});

test('toFileURL: URL-encodes reserved characters like # in POSIX paths', () => {
	expect(toFileURL('/home/foo#bar/lib.mjs')).toBe('file:///home/foo%23bar/lib.mjs');
});

test('toFileURL: URL-encodes reserved characters like ? in POSIX paths', () => {
	expect(toFileURL('/home/foo?/lib.mjs')).toBe('file:///home/foo%3F/lib.mjs');
});

test('toFileURL: does not convert bare module specifiers like "markuplint"', () => {
	expect(toFileURL('markuplint')).toBe('markuplint');
});

test('toFileURL: does not convert scoped bare specifiers like "@markuplint/pug-parser"', () => {
	expect(toFileURL('@markuplint/pug-parser')).toBe('@markuplint/pug-parser');
});

test('toFileURL: does not accidentally prefix ./ specifiers with file:///', () => {
	expect(toFileURL('./local.js')).toBe('./local.js');
});

test('toFileURL: does not convert ../ relative specifiers', () => {
	expect(toFileURL('../lib/index.js')).toBe('../lib/index.js');
});

test('toFileURL: does not convert empty strings', () => {
	expect(toFileURL('')).toBe('');
});

test('toFileURL: leaves UNC paths as-is for the caller to handle (not supported yet)', () => {
	// UNC path handling is tracked as a follow-up (see PR description for #3795).
	// Assert the current behavior so any future change is explicit.
	expect(toFileURL('\\\\server\\share\\foo.mjs')).toBe('\\\\server\\share\\foo.mjs');
});

describe('resolveGlob and toGlob', () => {
	test('a directory with nothing that a pattern would read', () => {
		expect(resolveGlob('/app', './ui/*.vue', 'linux')).toBe('/app/ui/*.vue');
		expect(resolveGlob(String.raw`C:\app`, './ui/*.vue', 'win32')).toBe(String.raw`C:\app\ui\*.vue`);
		expect(toGlob(String.raw`C:\app\ui\*.vue`, 'win32')).toBe('C:/app/ui/*.vue');
	});

	test('a pattern with both separators is read as one', () => {
		for (const [dir, pattern] of [
			[String.raw`C:\app`, String.raw`./ui\*.vue`],
			[String.raw`C:\app`, String.raw`C:/app\ui/*.vue`],
			['C:/app', String.raw`ui\*.vue`],
		] as const) {
			expect(toGlob(resolveGlob(dir, pattern, 'win32'), 'win32'), pattern).toBe('C:/app/ui/*.vue');
		}
	});

	test('a directory whose name looks like a pattern', () => {
		expect(resolveGlob('/app/[site]/(a)/{b,c}', './*.vue', 'linux')).toBe(
			String.raw`/app/\[site\]/\(a\)/\{b,c\}/*.vue`,
		);
		expect(resolveGlob('/app/[site]', '../ui/*.vue', 'linux')).toBe('/app/ui/*.vue');
		expect(resolveGlob(String.raw`C:\app\[site]`, String.raw`.\ui\*.vue`, 'win32')).toBe(
			String.raw`C:/app/\[site\]/ui/*.vue`,
		);
		expect(resolveGlob(String.raw`\\host\share\[site]`, 'main.ts', 'win32')).toBe(
			String.raw`//host/share/\[site\]/main.ts`,
		);
	});

	test('an absolute pattern is not of the directory', () => {
		expect(resolveGlob('/app/[site]', '/ui/[ab].vue', 'linux')).toBe('/ui/[ab].vue');
		expect(resolveGlob(String.raw`C:\app\[site]`, 'D:/ui/*.vue', 'win32')).toBe(String.raw`D:\ui\*.vue`);
	});

	test('the escapes of a pattern stay', () => {
		expect(toGlob(String.raw`/app/\[site\]/*.vue`, 'linux')).toBe(String.raw`/app/\[site\]/*.vue`);
		expect(toGlob(String.raw`C:/app/\[site\]/*.vue`, 'win32')).toBe(String.raw`C:/app/\[site\]/*.vue`);
		expect(toGlob(String.raw`//host/share/\[site\]/*.vue`, 'win32')).toBe(String.raw`//host/share/\[site\]/*.vue`);
	});
});

describe('resolveConfigPattern and toMatchPattern', () => {
	test('a backslash of the user is a separator, on every platform and in every directory', () => {
		expect(resolveConfigPattern('/app', String.raw`.\src\*.html`, 'linux')).toBe('/app/src/*.html');
		expect(resolveConfigPattern('/app', String.raw`/ui\*.html`, 'linux')).toBe('/ui/*.html');
		expect(resolveConfigPattern('/app/[site]', String.raw`.\src\*.html`, 'linux')).toBe(
			String.raw`/app/\[site\]/src/*.html`,
		);
		expect(
			toMatchPattern(resolveConfigPattern(String.raw`C:\app`, String.raw`C:/ui\*.html`, 'win32'), false, 'win32'),
		).toBe('/ui/*.html');
	});

	test('a backslash at the start is no root but on Windows', () => {
		expect(resolveConfigPattern('/app', String.raw`\#a.html`, 'linux')).toBe('/app/#a.html');
		expect(resolveConfigPattern('/app/[site]', String.raw`\!a.html`, 'linux')).toBe(
			String.raw`/app/\[site\]/!a.html`,
		);
		expect(toMatchPattern(resolveConfigPattern('C:\\app', String.raw`\a.html`, 'win32'), false, 'win32')).toBe(
			'/a.html',
		);
	});

	test('a slash at the end is left out in every directory', () => {
		expect(resolveConfigPattern('/app', './src/**/', 'linux')).toBe('/app/src/**');
		expect(resolveConfigPattern('/app/[site]', './src/**/', 'linux')).toBe(String.raw`/app/\[site\]/src/**`);
		expect(resolveConfigPattern('/', '.', 'linux')).toBe('/');
		expect(resolveConfigPattern('C:\\', '.', 'win32')).toBe('C:\\');
	});

	test('the drive letter, the slash at the root and the prefix', () => {
		expect(toMatchPattern(String.raw`!C:\app\src\*.html`, false, 'win32')).toBe('!/app/src/*.html');
		expect(toMatchPattern(String.raw`!C:\app\src\*.html`, true, 'win32')).toBe('!app/src/*.html');
		expect(toMatchPattern(String.raw`C:/app/\[site\]/*.html`, true, 'win32')).toBe(String.raw`app/\[site\]/*.html`);
		expect(toMatchPattern(String.raw`!/app/\[site\]/*.html`, true, 'linux')).toBe(String.raw`!app/\[site\]/*.html`);
	});

	test('a directory at the root is no exclusion and no comment', () => {
		expect(toMatchPattern('/!a/*.html', true, 'linux')).toBe(String.raw`\!a/*.html`);
		expect(toMatchPattern('!/#a/*.html', true, 'linux')).toBe(String.raw`!\#a/*.html`);
		expect(toMatchPattern('/!a/*.html', false, 'linux')).toBe('/!a/*.html');
	});
});
