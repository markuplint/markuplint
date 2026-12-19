import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, test, expect } from 'vitest';

/**
 * Guards the two invariants of the root `.dockerignore` that the `docker` jobs
 * cannot see, because they build from a CI checkout, which has none of the
 * files the list is there to keep out:
 *
 * - It drops no tracked file but a submodule. `COPY . /markuplint` takes what
 *   the list leaves, so a pattern that matches a tracked file (a generated
 *   file's glob that also matches a committed fixture, say) would remove it
 *   from the image and fail the build only where that file is read. Git's own
 *   matcher answers this (`git ls-files --cached --ignored --exclude-from`),
 *   which reads a gitignore pattern like Docker does for the patterns used
 *   here, and matches `.git` at any depth where Docker matches it at the root,
 *   so the check can only be stricter. A submodule is exempt:
 *   `tests/external/validator` is read by the benchmark alone.
 * - What `.gitignore` keeps out of a commit because it holds credentials or one
 *   person's settings is kept out of the image as well. A build from a local
 *   clone sees those files; a build from the repository URL does not. They are
 *   read from the sections of `.gitignore` that are headed by the comments
 *   below, so a file added there is covered, and a heading that is renamed
 *   fails here instead of leaving the check empty.
 */

const rootDir = path.resolve(import.meta.dirname, '../../../..');

const PRIVATE_SECTIONS = ['# dotenv environment variables file', '# Claude settings'];

function git(...args: string[]) {
	return execFileSync('git', args, { cwd: rootDir, encoding: 'utf8' });
}

function lines(file: string) {
	return readFileSync(path.join(rootDir, file), 'utf8')
		.split('\n')
		.map(line => line.trim());
}

function patterns(file: string) {
	return lines(file).filter(line => line !== '' && !line.startsWith('#'));
}

/** The entries under a comment heading, up to the next blank line. */
function section(file: string, heading: string) {
	const all = lines(file);
	const start = all.indexOf(heading);
	if (start === -1) {
		return [];
	}
	const rest = all.slice(start + 1);
	const end = rest.indexOf('');
	return end === -1 ? rest : rest.slice(0, end);
}

describe('.dockerignore', () => {
	test('drops no tracked file but a submodule', () => {
		const submodules = new Set(
			git('ls-files', '--stage')
				.split('\n')
				.filter(line => line.startsWith('160000 '))
				.map(line => line.split('\t')[1]),
		);
		const dropped = git('ls-files', '--cached', '--ignored', '--exclude-from=.dockerignore')
			.split('\n')
			.filter(file => file !== '' && !submodules.has(file));

		expect(dropped).toStrictEqual([]);
	});

	test.each(PRIVATE_SECTIONS)('lists what .gitignore keeps out under "%s", at any depth', heading => {
		const entries = section('.gitignore', heading);
		expect(entries).not.toStrictEqual([]);

		const dockerignore = patterns('.dockerignore');
		for (const entry of entries) {
			expect(dockerignore, entry).toSatisfy(
				(list: readonly string[]) => list.includes(entry) || list.includes(`**/${entry}`),
			);
		}
	});

	test.each(['.git', '.worktree/', '.claude/worktrees/'])('lists %s, the tree of another checkout', entry => {
		expect(patterns('.dockerignore')).toContain(entry);
	});
});
