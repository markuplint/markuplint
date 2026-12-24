import fs from 'node:fs';

import { isFatalError } from '@markuplint/shared';

/**
 * Whether a path is a symbolic link, wherever it points to.
 *
 * @param filePath - The path
 * @returns `false` when there is nothing, or when it cannot be looked at
 */
export function isSymbolicLink(filePath: string): boolean {
	return ask(() => fs.lstatSync(filePath, { throwIfNoEntry: false }))?.isSymbolicLink() ?? false;
}

/**
 * The state of a file or a directory on the disk.
 *
 * @param filePath - The path
 * @returns `undefined` when there is none, or when it cannot be looked at: for what reads it, it is not there
 */
export function statOf(filePath: string): fs.Stats | undefined {
	return ask(() => fs.statSync(filePath, { throwIfNoEntry: false }));
}

function ask(stat: () => fs.Stats | undefined): fs.Stats | undefined {
	try {
		return stat();
	} catch (error) {
		if (isFatalError(error)) {
			throw error;
		}
		return undefined;
	}
}
