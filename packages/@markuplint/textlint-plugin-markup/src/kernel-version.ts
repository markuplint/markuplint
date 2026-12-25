import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getCallSites } from 'node:util';

const require = createRequire(import.meta.url);

/**
 * Tells the version of the textlint that is calling, which is that of its kernel, as textlint releases its packages
 * with one version.
 *
 * It is read from the file of the caller, not from the `textlint` that this package finds. The two are not the same when
 * a textlint that is installed globally, or in one workspace only, reads the plugin of another place.
 *
 * It has to be called before the first `await` of a step of the processor: the caller is not on the stack after that.
 *
 * @returns The version, or `null` when no file of a kernel calls, such as when textlint is bundled in another program
 */
export function getCallingKernelVersion(): string | null {
	for (const { scriptName } of getCallSites()) {
		const file = scriptName.startsWith('file:') ? fileURLToPath(scriptName) : scriptName;
		const [directory] = /^.*[/\\]@textlint[/\\]kernel(?=[/\\])/.exec(file) ?? [];
		if (directory !== undefined) {
			return require(path.join(directory, 'package.json')).version;
		}
	}
	return null;
}
