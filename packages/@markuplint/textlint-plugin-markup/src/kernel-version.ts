import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);

/**
 * Reads the functions that are being called, the last one first.
 *
 * `getCallSites` of `node:util` tells the same, but not every runtime has it, and a named import of what is not there
 * keeps the whole plugin from being loaded.
 */
function readCallSites(): readonly NodeJS.CallSite[] {
	const { prepareStackTrace, stackTraceLimit } = Error;
	try {
		Error.stackTraceLimit = Number.POSITIVE_INFINITY;
		Error.prepareStackTrace = (_, callSites) => callSites;
		const { stack } = new Error('The call sites') as { readonly stack?: unknown };
		return Array.isArray(stack) ? stack : [];
	} finally {
		Error.prepareStackTrace = prepareStackTrace;
		Error.stackTraceLimit = stackTraceLimit;
	}
}

/**
 * Reads the version of the kernel that has a file.
 *
 * The manifest is looked for from the file upwards, as it is not always in `@textlint/kernel` itself: the cache of Deno
 * has a directory for each version in it.
 */
function readKernelVersion(file: string): string | null {
	for (
		let directory = path.dirname(file);
		directory !== path.dirname(directory);
		directory = path.dirname(directory)
	) {
		const manifest = path.join(directory, 'package.json');
		if (existsSync(manifest)) {
			const { name, version } = require(manifest);
			if (name === '@textlint/kernel') {
				return version;
			}
		}
	}
	return null;
}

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
	for (const callSite of readCallSites()) {
		const name = callSite.getFileName() ?? '';
		const file = name.startsWith('file:') ? fileURLToPath(name) : name;
		if (/[/\\]@textlint[/\\]kernel[/\\]/.test(file)) {
			return readKernelVersion(file);
		}
	}
	return null;
}

/**
 * Tells whether a kernel is calling to fix a file, when its version is not known.
 *
 * `_sequenceProcess` is the method of the kernel that does so. A bundler keeps the name of a method, also when it
 * minifies. The name is private to textlint, but it matters only for the versions before the first safe one, which are
 * all released. As {@link getCallingKernelVersion}, it has to be called before the first `await`.
 *
 * @returns `false` as well when something else than a kernel calls
 */
export function isCalledToFix(): boolean {
	return readCallSites().some(callSite => callSite.getFunctionName()?.split('.').at(-1) === '_sequenceProcess');
}
