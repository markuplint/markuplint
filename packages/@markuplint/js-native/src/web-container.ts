import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, renameSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

/** The end of the name that a directory gets when the package is in it. */
const INSTALLED = '_installed';

/**
 * Installs the package of the module of WebAssembly out of the project, and says where it is.
 *
 * It is for WebContainer alone. No native code can be loaded there, but WebContainer says that it is Linux on x64, so the
 * package manager installs the native code for that, and not this package. As a dependency, everyone would have it.
 * `oxc-parser` and `rolldown` do the same.
 *
 * Each installation has a directory of its own, which is renamed when it is complete. So one that was stopped is never
 * taken for the package, and nothing that another process may be reading is changed or removed.
 *
 * @param name - The name of the package
 * @param version - Its version
 * @returns The path of the package
 */
export function downloadWasm(name: string, version: string): string {
	// No version has a `_`, so this is not the start of the name for another version, as `5.0.0-` is for 5.0.0-rc.1
	const prefix = path.join(tmpdir(), `markuplint-js-native-${version}_`);
	const packageIn = (directory: string) => path.join(directory, 'node_modules', name);

	const installed = readdirSync(tmpdir())
		.map(entry => path.join(tmpdir(), entry))
		.filter(directory => directory.startsWith(prefix) && directory.endsWith(INSTALLED))
		.map(directory => packageIn(directory))
		.find(directory => existsSync(directory));
	if (installed) {
		return installed;
	}

	process.stderr.write(`markuplint: downloading ${name}@${version}\n`);
	const temporary = mkdtempSync(prefix);
	const directory = `${temporary}${INSTALLED}`;
	try {
		// pnpm writes what is wrong to its standard output. It goes to the error output here, as the standard output is that
		// of the reporter
		execFileSync('pnpm', ['add', `${name}@${version}`], { cwd: temporary, stdio: ['ignore', 2, 'inherit'] });
		renameSync(temporary, directory);
	} finally {
		// Only what has failed still has this name
		rmSync(temporary, { recursive: true, force: true });
	}
	return packageIn(directory);
}
