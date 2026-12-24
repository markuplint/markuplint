import { stat } from 'node:fs/promises';
import path from 'node:path';

import { glob } from 'glob';

/**
 * Finds the files that the CLI is given.
 *
 * An input that is the name of a file is that file and no pattern: a shell writes the names of the files in place of a
 * pattern without quotes, and `src/[id].tsx` would be read as `src/i.tsx` or `src/d.tsx`.
 *
 * @param input - Glob patterns and names of files. A relative one is read from `cwd`
 * @param cwd - An absolute path
 * @returns The absolute paths of the files, each of them once, and the inputs that no file is found for
 */
export async function getFileList(input: readonly string[], cwd = process.cwd()) {
	const found = await Promise.all(input.map(pattern => findFiles(pattern, cwd)));
	return {
		files: [...new Set(found.flat())],
		notFound: input.filter((_, i) => found[i]!.length === 0),
	};
}

async function findFiles(pattern: string, cwd: string) {
	const filePath = path.resolve(cwd, pattern);
	if (await isFile(filePath)) {
		return [filePath];
	}
	// The pattern stays relative, as the name of a directory of `cwd` may have a character of a pattern.
	// A glob reads a backslash as an escape, which it is only where it does not separate the names of a path
	const normalized = path.sep === '\\' ? pattern.replaceAll('\\', '/') : pattern;
	return await glob(normalized, { cwd, absolute: true, nodir: true });
}

/** The errors of a path that no file has: a pattern is seldom the name of a file, and may be longer than one can be */
const NO_FILE: ReadonlySet<unknown> = new Set(['ENOENT', 'ENOTDIR', 'ENAMETOOLONG']);

async function isFile(filePath: string) {
	try {
		const stats = await stat(filePath);
		return stats.isFile();
	} catch (error) {
		if (error instanceof Error && 'code' in error && NO_FILE.has(error.code)) {
			return false;
		}
		// A file that cannot be read is not told as one that is not found
		throw error;
	}
}
