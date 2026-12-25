/**
 * Gives the packages the version of a stable release: `yarn release [<kind of the version>]`. The `release` skill says
 * what comes before and after.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { releaseArgs } from './args.ts';

const root = path.resolve(import.meta.dirname, '../..');
const read = (file: string): unknown => JSON.parse(readFileSync(path.join(root, file), 'utf8'));

const { version } = read('lerna.json') as { readonly version: string };

// Not `yarn lerna`: on Windows, `yarn` is a `.cmd` file, which only a shell runs
const { bin } = read('node_modules/lerna/package.json') as { readonly bin: { readonly lerna: string } };
const lerna = path.join(root, 'node_modules/lerna', bin.lerna);
const { status, error } = spawnSync(process.execPath, [lerna, ...releaseArgs(version, process.argv.slice(2))], {
	stdio: 'inherit',
});
if (error) {
	throw error;
}
process.exitCode = status ?? 1;
