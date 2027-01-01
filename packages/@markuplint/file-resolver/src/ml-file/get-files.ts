import type { MLFile } from './ml-file.js';

import path from 'node:path';

import { glob } from 'glob';
import { minimatch } from 'minimatch';

import { getFile } from './get-file.js';

/**
 * Get files
 *
 * Supported glob patterns
 *
 * @param filePathOrGlob
 */
export async function getFiles(filePathOrGlob: string, ignoreGlob?: string): Promise<MLFile[]> {
	// `glob` takes `/` alone as a separator, and a path of Windows has `\`
	const pattern = filePathOrGlob.split(path.sep).join('/');
	const fileList = await glob(pattern, {}).catch<string[]>(() => []);
	const filtered = fileList.filter(fileName => !minimatch(fileName, ignoreGlob ?? ''));
	return filtered.map(fileName => getFile(fileName));
}
