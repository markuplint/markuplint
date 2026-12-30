import type { MLFile } from './ml-file.js';

import { statSync } from 'node:fs';
import path from 'node:path';

import { glob } from 'glob';
import { minimatch } from 'minimatch';

import { normalizeForGlob } from '../path-utils.js';
import { fileExists } from '../utils.js';
import { getFile } from './get-file.js';

/**
 * Gets the files that a path or a glob pattern names.
 *
 * The path of a file that exists is that file, whatever the names in it are: tools such as lint-staged pass the names of files,
 * and `app/[id]/page.html` of a dynamic route is not `app/i/page.html`.
 *
 * A backslash is a separator on every platform, for a command that is shared with Windows (`src\*.html`). Elsewhere than on
 * Windows, one before a character of a pattern is an escape first (`app/\[id\]/*.html`), and a separator when that finds nothing.
 *
 * @param filePathOrGlob - A path or a glob pattern
 * @param ignoreGlob - A glob pattern of the files to leave out
 * @returns The files that exist
 */
export async function getFiles(filePathOrGlob: string, ignoreGlob?: string): Promise<MLFile[]> {
	const fileList = await find(filePathOrGlob);
	const filtered = fileList.filter(fileName => !minimatch(fileName, normalizeForGlob(ignoreGlob ?? '')));
	return filtered.map(fileName => getFile(fileName));
}

async function find(filePathOrGlob: string): Promise<readonly string[]> {
	const slashed = normalizeForGlob(filePathOrGlob);
	for (const filePath of [filePathOrGlob, slashed]) {
		if (fileExists(filePath) && statSync(filePath, { throwIfNoEntry: false })?.isFile()) {
			// As `glob` gives it, for `ignoreGlob`: `../<the working directory>/node_modules/a.html` is `node_modules/a.html`
			return [path.isAbsolute(filePath) ? path.normalize(filePath) : path.relative('', filePath)];
		}
	}
	if (process.platform !== 'win32') {
		const escaped = filePathOrGlob.replaceAll(/\\(?![!()*+?@[\\\]{}])/g, '/');
		const fileList = escaped === slashed ? [] : await globFiles(escaped);
		if (fileList.length > 0) {
			return fileList;
		}
	}
	return globFiles(slashed);
}

function globFiles(pattern: string) {
	return glob(pattern, {}).catch<string[]>(() => []);
}
