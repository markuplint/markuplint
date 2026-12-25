/**
 * The reference of the comparisons: this repository at a commit of `dev`, built in a directory of its own.
 *
 * The parser of that commit is the one in Rust, and its scanner is the one in TypeScript. Another implementation of either
 * has to give what that one gives, or something else on purpose.
 *
 * It is a commit and not the release before it (`5.11.0`), because the parser was fixed after that release: against it,
 * every one of those fixes would be a difference. It is not a dependency either. As an alias in `package.json`
 * (`npm:@markuplint/jsx-parser@5.11.0`) its own `@markuplint/*` dependencies would be taken from the workspace, which
 * is the implementation under test. A checkout has the `yarn.lock` of its commit, so the reference stays the same when the
 * dependencies of this one move.
 *
 * A change of the rules moves it too: when `dev` gets one that has nothing to do with the move to Rust, every report that
 * it adds or takes away would be a difference, so the reference becomes the commit that has it. The records say what the
 * change is (`-u`, see `record-parse.spec.ts`).
 *
 * It is made with `tar` and `env`, so not on Windows, and needs Rust for the native code.
 *
 * @module
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, relative, resolve } from 'node:path';

import { entryOf, ROOT } from './implementation.ts';

/** The commit of the reference, on `dev`. */
export const PINNED_COMMIT = '837d612b196bd9a41cadf7aec68eab948ff75346';

/** The file in the checkout that says which commit was built there. It is empty until the build has come to its end. */
export const MARKER = '.jsx-baseline-commit';

/** Runs a program in a directory. */
export type Run = (program: string, args: readonly string[], cwd: string) => void;

const runProgram: Run = (program, args, cwd) => {
	// The standard output is for the report of the command that asked for the checkout
	execFileSync(program, args, { cwd, stdio: ['ignore', 2, 2] });
};

/**
 * Makes the checkout of the reference, unless it is there.
 *
 * @param directory - Where to: a directory that is empty, does not exist or is such a checkout, outside of this one
 * @param run - Runs a program
 * @returns `true` when it was made, `false` when it was there
 */
export function preparePinned(directory: string, run: Run = runProgram): boolean {
	const target = resolve(directory);
	const fromRoot = relative(ROOT, target);
	if (!fromRoot.startsWith('..') && !isAbsolute(fromRoot)) {
		// The formatter, the linters and Git would take its files for those of this checkout
		throw new Error(`${target} is in this checkout: give a directory outside of it`);
	}
	mkdirSync(target, { recursive: true });
	const marker = join(target, MARKER);
	if (readdirSync(target).length > 0) {
		const built = existsSync(marker) ? readFileSync(marker, 'utf8') : undefined;
		if (built === PINNED_COMMIT) {
			return false;
		}
		throw new Error(
			built === ''
				? `This command began to build ${target}, and did not finish it: delete it first`
				: `${target} is not empty, and is not the checkout of ${PINNED_COMMIT} that this command made`,
		);
	}
	writeFileSync(marker, '');
	const archive = join(target, 'pinned.tar');
	run('git', ['archive', '--format=tar', `--output=${archive}`, PINNED_COMMIT], ROOT);
	run('tar', ['-xf', archive], target);
	rmSync(archive, { force: true });
	run('yarn', ['install', '--immutable'], target);
	// Nx takes the first directory above that is a workspace for the root, and the main checkout is one for a directory
	// beside this worktree: it would build that and report a success. Its daemon would go on after the build, for hours. `env`
	// also wins over what is set already
	run('env', [`NX_WORKSPACE_ROOT_PATH=${target}`, 'NX_DAEMON=false', 'yarn', 'build'], target);
	if (!existsSync(entryOf(target, 'markuplint'))) {
		throw new Error(`${target} was not built, though the build reported no error`);
	}
	run('yarn', ['build:js-native'], target);
	writeFileSync(marker, PINNED_COMMIT);
	return true;
}
