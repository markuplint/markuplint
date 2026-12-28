/**
 * Reads the paths a change touches from the standard input, and prints which Rust workflows it has to run,
 * whether it has to build the Docker image (`docker`) and whether it has to test the VS Code extension
 * (`vscode`), as the `name=true|false` lines that the `changes` job of `.github/workflows/test.yml` appends
 * to `$GITHUB_OUTPUT`. The paths are what `git diff -z --name-only` prints: without `-z`, git quotes a path
 * that is not ASCII, and it is then in no directory that is looked for.
 *
 * ```sh
 * git diff -z --name-only --no-renames HEAD^1 HEAD | node --experimental-strip-types scripts/ci-gate/index.ts
 * ```
 *
 * `--before-queue` says that the merge queue runs before the merge, which leaves some builds of the image
 * and some tests of the extension to it (`touchesImage`, `touchesExtension`).
 */
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';

import { RUST_GATES, splitPaths, touchedGates, touchesExtension, touchesImage } from './changes.ts';

const { values } = parseArgs({ options: { 'before-queue': { type: 'boolean', default: false } } });

const files = splitPaths(readFileSync(0, 'utf8'));
const touched = touchedGates(files);

for (const gate of Object.keys(RUST_GATES) as (keyof typeof RUST_GATES)[]) {
	process.stdout.write(`${gate}=${touched[gate]}\n`);
}
const options = { beforeQueue: values['before-queue'] };
process.stdout.write(`docker=${touchesImage(files, options)}\n`);
process.stdout.write(`vscode=${touchesExtension(files, options)}\n`);
