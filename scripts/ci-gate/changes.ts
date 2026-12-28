/**
 * Which of the Rust workflows a change has to run, and whether it has to build the Docker image and to test
 * the VS Code extension: decisions of the `changes` job of `.github/workflows/test.yml`, whose other one is
 * `scripts/affected-tests/shards.ts`.
 *
 * A job that these decisions skip reports success, and `ci-ok` passes on it, so a path missing here
 * is a gate that silently does not run. The paths of the Rust workflows are therefore the `paths:` of
 * the `push` trigger of each, and `ci-ok.spec.ts` fails when they differ. The image has no such
 * second list to compare with: a path missing from its list shows in the nightly tests of `dev`, which
 * build the image whatever has changed. Nor has the extension, which the nightly tests do not run: a path
 * missing from its list shows only at the next change to a path of it.
 */

/**
 * The paths that start each workflow, as its `paths:` has them. An entry that ends with `**` is what
 * begins with the rest of it, any other is a file.
 */
export const RUST_GATES = {
	rust: [
		'.cargo/**',
		'crates/**',
		'.github/workflows/rust.yml',
		// What `crates/markuplint-jsx-parser/tests/records.rs` reads
		'packages/@markuplint/pretenders/test/fixtures/**',
		'scripts/jsx-baseline/fixtures/**',
		'test/fixture/jsx/**',
	],
	cargo_deny: [
		'.cargo/**',
		'crates/**',
		'deny.toml',
		'scripts/vendored-crates/**',
		'.github/workflows/cargo-deny.yml',
	],
	js_native: [
		'.cargo/**',
		'crates/**',
		'packages/@markuplint/js-native**',
		'scripts/js-native/**',
		'.github/workflows/js-native.yml',
	],
} as const;

/**
 * The paths whose change has to build the Docker image. The image holds the whole checkout, but the
 * sources are not listed: the job `test` builds them too, and the nightly tests build the image with
 * them. An entry reads as in {@link RUST_GATES}, or is a pattern.
 *
 * The build takes a few minutes on two runners, and most pull requests of Renovate change
 * `yarn.lock`, so a pull request that the merge queue follows does not build the image for
 * `installed`: its other jobs install the same dependencies and build the same native code on Linux
 * x64, and the queue builds the image before the merge. What breaks in the image alone, or on arm64
 * alone, is then found in the queue.
 */
export const IMAGE_PATHS = {
	/** The image itself, and its check: whether it still builds and starts after a change to one of them shows only in a build. */
	itself: [
		'Dockerfile',
		'.dockerignore',
		// The line breaks of the `ENTRYPOINT`
		'.gitattributes',
		// The `ENTRYPOINT`
		'packages/markuplint/bin/markuplint.mjs',
		'scripts/docker-smoke.sh',
		'.github/workflows/test.yml',
	],
	/** What is installed and built in the image. */
	installed: [
		// The Yarn that Corepack installs comes from its `packageManager`
		'package.json',
		'yarn.lock',
		'.yarnrc.yml',
		'scripts/js-native/**',
		/^(?:crates\/)?\.cargo\/config\.toml$/,
		/^crates\/(?:.*\/)?(?:Cargo\.(?:toml|lock)|build\.rs)$/,
	],
} as const;

/**
 * The paths whose change has to test the VS Code extension (`test-vscode.yml`). An entry reads as in
 * {@link IMAGE_PATHS}.
 *
 * The extension runs the language server of the checkout and, through it, markuplint and the other
 * packages, so a change to any of them alone can break it. But it seldom does, and nearly every pull
 * request changes a package: on each push of each of them, the three jobs took about as much time of the
 * runners as the specs of the packages. So a pull request that the merge queue follows does not run them for
 * `loaded`, and what breaks in the extension alone is then found in the queue, before the merge.
 */
export const EXTENSION_PATHS = {
	/** The extension, the server that it starts, and what its tests are run with. */
	itself: [
		'vscode/**',
		'packages/@markuplint/language-server/**',
		'.github/workflows/test-vscode.yml',
		// Windows is the platform where Yarn is not the one of the runner image, and no other job of a
		// pull request runs on it
		'.github/actions/setup-yarn/**',
	],
	/** What the server loads. */
	loaded: ['packages/**'],
} as const;

/**
 * Files under {@link EXTENSION_PATHS} that neither the extension nor its tests load: documents, and the specs of the
 * packages. Those in `vscode/test` are the tests of the extension.
 */
const NOT_IN_EXTENSION = /\.md$|^packages\/.*\.spec\.[cm]?[jt]s$/;

/** The name of a workflow as an output of the `changes` job. */
export type RustGate = keyof typeof RUST_GATES;

/**
 * Reads the list of paths that git ends with a NUL, which no path can have in it.
 *
 * @param output - What `git diff -z --name-only` prints
 * @returns The paths
 */
export function splitPaths(output: string): string[] {
	return output.split('\0').filter(file => file !== '');
}

/**
 * Tells whether an entry of a list stands for a path.
 *
 * @param file - The path, relative to the repository root
 * @param entry - An entry of {@link RUST_GATES}, {@link IMAGE_PATHS} or {@link EXTENSION_PATHS}
 * @returns Whether the entry stands for the path
 */
export function matches(file: string, entry: string | RegExp): boolean {
	if (typeof entry !== 'string') {
		return entry.test(file);
	}
	return entry.endsWith('**') ? file.startsWith(entry.slice(0, -2)) : file === entry;
}

/**
 * Decides which workflows a change has to run.
 *
 * @param files - The paths a change touches, relative to the repository root. A moved file is
 *   listed under both of its paths (`git diff --no-renames`), so one moved out of `crates/` counts.
 * @returns For each workflow, whether a path of the change starts it
 */
export function touchedGates(files: readonly string[]): Record<RustGate, boolean> {
	const touches = (gate: RustGate) => files.some(file => RUST_GATES[gate].some(entry => matches(file, entry)));
	return { rust: touches('rust'), cargo_deny: touches('cargo_deny'), js_native: touches('js_native') };
}

/**
 * Decides whether a change has to build the Docker image.
 *
 * @param files - The paths a change touches, as {@link touchedGates} takes them
 * @param options - How the run that asks stands to the merge queue
 * @param options.beforeQueue - Whether the merge queue runs after this and before the merge, so that
 *   the image can be left to it unless the image itself changes
 * @returns Whether this run builds the image
 */
export function touchesImage(files: readonly string[], { beforeQueue }: { readonly beforeQueue: boolean }): boolean {
	const paths = beforeQueue ? IMAGE_PATHS.itself : [...IMAGE_PATHS.itself, ...IMAGE_PATHS.installed];
	return files.some(file => paths.some(entry => matches(file, entry)));
}

/**
 * Decides whether a change has to test the VS Code extension.
 *
 * @param files - The paths a change touches, as {@link touchedGates} takes them
 * @param options - How the run that asks stands to the merge queue
 * @param options.beforeQueue - Whether the merge queue runs after this and before the merge, so that
 *   the tests can be left to it unless the extension itself changes
 * @returns Whether this run tests the extension
 */
export function touchesExtension(
	files: readonly string[],
	{ beforeQueue }: { readonly beforeQueue: boolean },
): boolean {
	const paths = beforeQueue ? EXTENSION_PATHS.itself : [...EXTENSION_PATHS.itself, ...EXTENSION_PATHS.loaded];
	return files.some(file => !NOT_IN_EXTENSION.test(file) && paths.some(entry => matches(file, entry)));
}
