import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, test, expect } from 'vitest';

/**
 * Guards which runs of `nightly.yml` wait for each other: those of one branch do, and those of two branches do not.
 *
 * The comment of `concurrency` in `nightly.yml` says why. A break would not be noticed: a scheduled run that is replaced
 * while it waits is cancelled, and `report` opens no Issue for a run that was cancelled.
 *
 * The groups may differ only as long as `report` is the one job that writes to the Issue and runs on `dev` alone, so
 * the spec holds that as well.
 *
 * No pull request runs `nightly.yml`, so this is the check that the group gets. The file is read as text, by the
 * indentation that every workflow here uses: the repository has no YAML parser at the root.
 */

const rootDir = path.resolve(import.meta.dirname, '../../../..');
const source = readFileSync(path.join(rootDir, '.github/workflows/nightly.yml'), 'utf8');
const lines = source.split(/\r?\n/).filter(line => !/^\s*#/.test(line));

/** The lines below a key, down to the next line that is not indented deeper than the key. */
function blockOf(key: string, from: readonly string[] = lines): readonly string[] {
	const start = from.indexOf(key);
	if (start === -1) {
		throw new Error(`nightly.yml has no line \`${key}\``);
	}
	const indent = /^ */.exec(key)![0].length;
	const rest = from.slice(start + 1);
	const end = rest.findIndex(line => line.trim() !== '' && /^ */.exec(line)![0].length <= indent);
	return end === -1 ? rest : rest.slice(0, end);
}

/** The value of a key that is written on one line of a block. */
function valueOf(block: readonly string[], key: string): string {
	const line = block.find(text => text.trimStart().startsWith(`${key}: `));
	if (line === undefined) {
		throw new Error(`nightly.yml has no \`${key}\` where it is looked for`);
	}
	return line.slice(line.indexOf(':') + 1).trim();
}

/**
 * The group of a run on a ref. An expression other than the two here throws: one that differs between the schedule and
 * a run started by hand, such as `github.event_name`, would let two runs of `dev` write to the Issue at a time.
 */
function groupOn(ref: string): string {
	const values: Readonly<Record<string, string>> = { 'github.workflow': 'Nightly', 'github.ref': ref };
	return valueOf(blockOf('concurrency:'), 'group').replaceAll(/\$\{\{([^}]*)\}\}/g, (_, expression: string) => {
		const value = values[expression.trim()];
		if (value === undefined) {
			throw new Error(`the group of nightly.yml holds an expression that this spec does not know: ${expression}`);
		}
		return value;
	});
}

describe('the concurrency group of nightly.yml', () => {
	// The groups of all workflows share one namespace, so the name of the workflow is part of it.
	test('is the workflow and the branch', () => {
		expect(groupOn('refs/heads/dev')).toBe('Nightly-refs/heads/dev');
		expect(groupOn('refs/heads/topic')).toBe('Nightly-refs/heads/topic');
	});

	test('is the only one: a job with a group of its own could make two branches wait for each other', () => {
		expect(lines.filter(line => /^\s*concurrency:/.test(line))).toStrictEqual(['concurrency:']);
	});

	test('does not cancel a run that is going', () => {
		expect(valueOf(blockOf('concurrency:'), 'cancel-in-progress')).toBe('false');
	});
});

describe('the Issue of the nightly tests', () => {
	test('is written by `report` only', () => {
		const writers = lines.filter(line => /\bissues:\s*['"]?write\b|\bwrite-all\b/.test(line));
		expect(writers).toHaveLength(1);
		expect(blockOf('    report:')).toContain(writers[0]);
	});

	test('is written by a run on `dev` only', () => {
		// Without what is in parentheses, only `&&` is left, so no part of the condition can pass on another branch.
		let condition = valueOf(blockOf('    report:'), 'if');
		while (/\([^()]*\)/.test(condition)) {
			condition = condition.replaceAll(/\([^()]*\)/g, '');
		}
		expect(condition).toBe("${{ !cancelled && github.ref == 'refs/heads/dev' &&  }}");
	});
});
