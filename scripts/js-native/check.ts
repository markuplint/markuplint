import { existsSync } from 'node:fs';
import path from 'node:path';

import { builtFiles } from './targets.ts';

/**
 * Fails for a package without its code: npm publishes it all the same, and a version cannot be published again. Lerna runs
 * it before it publishes anything, by whoever and from wherever, as `prepublishOnly` of the root.
 *
 * @param root - The root of the repository
 * @throws {Error} When a file is missing
 */
export function check(root: string): void {
	const missing = builtFiles().filter(file => !existsSync(path.join(root, file)));
	if (missing.length > 0) {
		throw new Error(`Not built:\n${missing.join('\n')}`);
	}
}
