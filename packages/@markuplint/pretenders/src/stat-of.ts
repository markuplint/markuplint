import fs from 'node:fs';

import { isFatalError } from '@markuplint/shared';

/**
 * The state of a file or a directory on the disk.
 *
 * @param filePath - The path
 * @returns `undefined` when there is none, or when it cannot be looked at: for what reads it, it is not there
 */
export function statOf(filePath: string): fs.Stats | undefined {
	try {
		return fs.statSync(filePath, { throwIfNoEntry: false });
	} catch (error) {
		if (isFatalError(error)) {
			throw error;
		}
		return undefined;
	}
}
