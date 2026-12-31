import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { escape } from 'glob';

/** Identity function on POSIX. */
export function toSlash(filePath: string): string {
	return filePath.replaceAll('\\', '/');
}

export function fromFileURL(fileUrl: string): string {
	return fileURLToPath(fileUrl);
}

/**
 * Convert an absolute file path (Windows or POSIX) into a `file://` URL
 * suitable for `import()`. Bare module specifiers and relative paths are
 * returned unchanged.
 *
 * Node's `pathToFileURL()` is intentionally avoided: on Windows it
 * resolves a POSIX-style absolute path against the *current drive* and
 * emits `file:///D:/tmp/foo` instead of `file:///tmp/foo` (#3840); on
 * POSIX it likewise mishandles Windows-style drive paths. Constructing
 * the URL ourselves keeps the function OS-independent so POSIX CI
 * exercises the Windows code path. Each segment is percent-encoded so
 * that spaces (`Program Files`), non-ASCII characters (e.g. Japanese
 * usernames), and URL-reserved characters like `#` / `?` do not get
 * reinterpreted as fragment / query delimiters by Node's URL parser.
 *
 * Mirrors `packages/@markuplint/language-server/src/server/get-module.ts`'s `toImportSpecifier()` —
 * keep the two in sync when adjusting Windows-path handling.
 *
 * Not supported yet: UNC paths (`\\server\share\...`) are passed through
 * unchanged.
 *
 * @see https://github.com/markuplint/markuplint/issues/3840
 * @see https://github.com/markuplint/markuplint/issues/3836
 * @see https://nodejs.org/api/esm.html#urls
 */
export function toFileURL(filePath: string): string {
	const isWindowsAbsolute = /^[a-z]:[/\\]/i.test(filePath);
	const isPosixAbsolute = filePath.startsWith('/');
	if (!isWindowsAbsolute && !isPosixAbsolute) {
		return filePath;
	}
	if (isWindowsAbsolute) {
		// The drive-letter segment (`c:`) is kept as-is to match the
		// `pathToFileURL` output shape on Windows (`file:///c:/...`).
		const [drive, ...rest] = filePath.replaceAll('\\', '/').split('/');
		const encoded = [drive, ...rest.map(segment => encodeURIComponent(segment))].join('/');
		return `file:///${encoded}`;
	}
	// POSIX absolute path. Splitting `/tmp/foo` by `/` yields `['', 'tmp',
	// 'foo']`; the leading empty element produces the `file:///` prefix
	// after `join('/')`, so the round-trip is exactly `file:///tmp/foo`.
	const segments = filePath.split('/').map(segment => encodeURIComponent(segment));
	return `file://${segments.join('/')}`;
}

/** Normalizes for the `ignore` library, whose matching is gitignore-style. */
export function normalizeForIgnore(filePath: string, relative = false): string {
	const hasBang = filePath.startsWith('!');
	if (hasBang) {
		filePath = filePath.slice(1);
	}

	// Remove the local disk scheme of Windows OS (e.g. "C:", "P:")
	if (path.isAbsolute(filePath) || /^[a-z]:/i.test(filePath)) {
		filePath = filePath.replace(/^[a-z]:/i, '');
	}

	// Convert backslashes to forward slashes
	filePath = toSlash(filePath);

	if (relative) {
		// Strip leading slashes to make the path relative
		filePath = filePath.replace(/^\/+/, '');
	}

	if (hasBang) {
		filePath = `!${filePath}`;
	}

	return filePath;
}

/** Glob libraries require forward slashes. */
export function normalizeForGlob(filePath: string): string {
	return toSlash(filePath);
}

/**
 * Resolves a glob pattern from a directory, whose own name is not a part of the pattern: in `/app/[site]`, `./*.vue` is not
 * about `/app/s`.
 *
 * Where the name has nothing that a pattern would read, the result is a plain `path.resolve`. Otherwise it has escapes, and is
 * written with slashes on Windows too, as {@link toGlob} expects.
 *
 * @param dir - An absolute path
 * @param pattern - A path or a glob pattern. An absolute one is not of the directory
 * @param platform - For the tests of Windows on the other platforms
 */
export function resolveGlob(dir: string, pattern: string, platform: NodeJS.Platform = process.platform): string {
	const windows = platform === 'win32';
	const { isAbsolute, resolve } = windows ? path.win32 : path.posix;
	const base = windows ? toSlash(dir) : dir;
	const escaped = escape(base, { magicalBraces: true });
	if (escaped === base || isAbsolute(pattern)) {
		return resolve(dir, pattern);
	}
	const resolved = path.posix.join(escaped, windows ? toSlash(pattern) : pattern);
	// `join` makes one slash of the two that a path of a network has first
	const rooted = windows && base.startsWith('//') ? `/${resolved}` : resolved;
	// As `path.resolve` does, which keeps the slash of a root
	return rooted.replace(/(?<=[^/:])\/+$/, '');
}

/**
 * Makes a pattern for `glob` of what {@link resolveGlob} returns, or of a path of the platform.
 *
 * Windows writes a path with backslashes, and a glob reads one as an escape. What has a slash at its root has been written as a
 * pattern, and its backslashes are escapes. On the other platforms a backslash always is one (`\[id\]`, a directory of brackets).
 * That goes for what the user writes in `pretenders.scan` and `pretenders.globalComponents` too, unlike the patterns of
 * {@link resolveConfigPattern}.
 */
export function toGlob(pattern: string, platform: NodeJS.Platform = process.platform): string {
	return platform === 'win32' && !/^(?:[a-z]:)?\//i.test(pattern) ? normalizeForGlob(pattern) : pattern;
}

/**
 * Resolves a pattern of a configuration (`overrides`, `excludeFiles`) from its directory.
 *
 * A backslash that the user has written is a separator on every platform, so that a configuration can be shared with Windows.
 * Those of the result are the escapes of {@link resolveGlob}, or the separators of Windows.
 *
 * @param dir - An absolute path
 * @param pattern - A path or a glob pattern
 * @param platform - For the tests of Windows on the other platforms
 * @returns A pattern for {@link toMatchPattern}
 */
export function resolveConfigPattern(
	dir: string,
	pattern: string,
	platform: NodeJS.Platform = process.platform,
): string {
	// `\#a.html`, an escape of `.gitignore`, is a file in the directory: only Windows has a root without a slash
	const relative = platform === 'win32' ? pattern : pattern.replace(/^\\+/, './');
	return resolveGlob(dir, toSlash(relative), platform);
}

/**
 * Makes a pattern for the libraries that match a path without a drive letter.
 *
 * @param pattern - What {@link resolveConfigPattern} returns, possibly with the `!` prefix of an exclusion
 * @param relative - Whether the path has no slash at its root either, as the `ignore` library wants it
 * @param platform - For the tests of Windows on the other platforms
 * @returns The pattern, with the `!` prefix kept
 */
export function toMatchPattern(
	pattern: string,
	relative = false,
	platform: NodeJS.Platform = process.platform,
): string {
	const bang = pattern.startsWith('!') ? '!' : '';
	const glob = toGlob(pattern.slice(bang.length), platform).replace(/^[a-z]:/i, '');
	if (!relative) {
		return bang + glob;
	}
	// Without the slash, the name of a directory at the root would be an exclusion (`/!a`) or a comment (`/#a`)
	return bang + glob.replace(/^\/+(?=[!#])/, '\\').replace(/^\/+/, '');
}

/**
 * Whether `filePath` is written as a relative path: a `.` or `..` segment first, followed by
 * either separator (`./x`, `../x`, `.\x`, `..\x`) or by nothing (`.`, `..`). A dot-file name such
 * as `.markuplintrc` is not one.
 *
 * @param filePath - A value of a configuration that names a file or a module
 * @returns `true` for a relative path
 */
export function isRelativePath(filePath: string): boolean {
	return /^\.\.?(?:[/\\]|$)/.test(filePath);
}
