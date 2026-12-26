/**
 * Puts the code that other machines have built into the packages.
 *
 * It must not be unpacked into the checkout. The machines that build it run the build scripts of other people's crates, and
 * the job that publishes it may publish every package of the repository. A manifest, a script or a whole package that came
 * with the code would be published too, and `git status` does not show them when they bring a `.gitignore`.
 *
 * @module
 */
import { copyFileSync, readdirSync, rmSync } from 'node:fs';
import path from 'node:path';

import { builtFiles } from './targets.ts';

/**
 * @param from - What was built: for each package a directory, which has the name of that of the package
 * @param root - The root of the repository
 * @param options - `partial`: a package of which nothing was built is left as it is, as a pull request builds only some of
 *   the packages. `publish.yml` must not set it
 * @throws {Error} When a file is missing or there is another one. Then nothing is copied
 */
export function take(from: string, root: string, { partial = false }: { readonly partial?: boolean } = {}): void {
	const wanted = new Map(
		builtFiles().map(file => [file.replace(/^packages\/@markuplint\//, ''), path.join(root, file)]),
	);
	const found = readdirSync(from, { recursive: true, withFileTypes: true })
		.filter(entry => !entry.isDirectory())
		.map(entry => ({
			name: path.relative(from, path.join(entry.parentPath, entry.name)).replaceAll(path.sep, '/'),
			// Not a link: what it leads to is a file of this machine
			isFile: entry.isFile(),
		}));

	const others = found.filter(({ name, isFile }) => !isFile || !wanted.has(name)).map(({ name }) => name);
	if (others.length > 0) {
		throw new Error(`${from} has more than the native code:\n${others.join('\n')}`);
	}
	if (partial && found.length === 0) {
		throw new Error(`${from} has no native code`);
	}
	const built = new Set(found.map(({ name }) => path.posix.dirname(name)));
	const taken = [...wanted].filter(([name]) => !partial || built.has(path.posix.dirname(name)));
	const missing = taken.map(([name]) => name).filter(name => !found.some(file => file.name === name));
	if (missing.length > 0) {
		throw new Error(`${from} lacks:\n${missing.join('\n')}`);
	}
	for (const [name, destination] of taken) {
		// For the reason that `build()` of `index.ts` has
		rmSync(destination, { force: true });
		copyFileSync(path.join(from, name), destination);
	}
}
