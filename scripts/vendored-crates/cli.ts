import type { ListTree, TreeListing } from './vendored.ts';

import { execFileSync } from 'node:child_process';
import { closeSync, mkdtempSync, openSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import { checkUpstream, checkVendored, syncVendored } from './vendored.ts';

const VENDOR = fileURLToPath(new URL('../../crates/vendor', import.meta.url));

/** Asks GitHub with its command, which has the token of the user or of the job. */
const listTree: ListTree = (repository, sha, isRecursive) => {
	const name = new URL(repository).pathname.slice(1);
	const directory = mkdtempSync(path.join(tmpdir(), 'vendored-crates-'));
	const file = path.join(directory, 'tree.json');
	try {
		// Into a file, as a wrapper of `gh` that ends before the pipe is read would cut what it writes
		const output = openSync(file, 'w');
		try {
			execFileSync('gh', ['api', `repos/${name}/git/trees/${sha}${isRecursive ? '?recursive=1' : ''}`], {
				stdio: ['ignore', output, 'inherit'],
			});
		} finally {
			closeSync(output);
		}
		return JSON.parse(readFileSync(file, 'utf8')) as TreeListing;
	} finally {
		rmSync(directory, { recursive: true, force: true });
	}
};

const { positionals, values } = parseArgs({
	allowPositionals: true,
	options: { from: { type: 'string' }, upstream: { type: 'boolean', default: false } },
});

switch (positionals[0]) {
	case 'check': {
		const problems = Object.entries(checkVendored(VENDOR)).flatMap(([kind, files]: [string, readonly string[]]) =>
			files.map(file => `${kind}: ${file}`),
		);
		if (values.upstream) {
			problems.push(
				...checkUpstream(VENDOR, listTree).map(file => `not as upstream has it in the lock: ${file}`),
			);
		}
		process.stdout.write(
			problems.length > 0
				? `${problems.join('\n')}\n`
				: `The vendored sources are as declared${values.upstream ? ', and the lock is as upstream' : ''}.\n`,
		);
		process.exitCode = problems.length > 0 ? 1 : 0;
		break;
	}
	case 'sync': {
		if (!values.from) {
			throw new Error('sync needs --from <directory of the checkouts>');
		}
		const conflicts = syncVendored(VENDOR, path.resolve(values.from));
		for (const file of conflicts) {
			process.stdout.write(`changed here, and changed or removed upstream, bring together by hand: ${file}\n`);
		}
		process.exitCode = conflicts.length > 0 ? 1 : 0;
		break;
	}
	default: {
		process.stdout.write(
			'Usage: yarn vendored-crates check [--upstream] | sync --from <directory of the checkouts>\n',
		);
		process.exitCode = 1;
	}
}
