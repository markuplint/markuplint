/**
 * Reads the paths a change touches from the standard input, and prints which Rust workflows it has to
 * run, as the `name=true|false` lines that the `changes` job of `.github/workflows/test.yml` appends to
 * `$GITHUB_OUTPUT`. The paths are what `git diff -z --name-only` prints: without `-z`, git quotes a path
 * that is not ASCII, and it is then in no directory that is looked for.
 *
 * ```sh
 * git diff -z --name-only --no-renames HEAD^1 HEAD | node --experimental-strip-types scripts/ci-gate/index.ts
 * ```
 */
import { readFileSync } from 'node:fs';

import { RUST_GATES, splitPaths, touchedGates } from './changes.ts';

const touched = touchedGates(splitPaths(readFileSync(0, 'utf8')));

for (const gate of Object.keys(RUST_GATES) as (keyof typeof RUST_GATES)[]) {
	process.stdout.write(`${gate}=${touched[gate]}\n`);
}
