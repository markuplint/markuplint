/**
 * Which of the Rust workflows a change has to run: a decision of the `changes` job of
 * `.github/workflows/test.yml`, whose other one is `scripts/affected-tests/shards.ts`.
 *
 * A job that this decision skips reports success, and `ci-ok` passes on it, so a path missing here
 * is a Rust gate that silently does not run. The paths are therefore the `paths:` of the `push`
 * trigger of each workflow, and `ci-ok.spec.ts` fails when they differ.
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
 * Decides which workflows a change has to run.
 *
 * @param files - The paths a change touches, relative to the repository root. A moved file is
 *   listed under both of its paths (`git diff --no-renames`), so one moved out of `crates/` counts.
 * @returns For each workflow, whether a path of the change starts it
 */
export function touchedGates(files: readonly string[]): Record<RustGate, boolean> {
	const touches = (gate: RustGate) =>
		files.some(file =>
			RUST_GATES[gate].some(entry =>
				entry.endsWith('**') ? file.startsWith(entry.slice(0, -2)) : file === entry,
			),
		);
	return { rust: touches('rust'), cargo_deny: touches('cargo_deny'), js_native: touches('js_native') };
}
