import type { Block } from './workflow-reader.js';

import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, test, expect } from 'vitest';

import { readEntries, readJob, readTopLevel, readValue } from './workflow-reader.js';

/**
 * Guards which runs of `nightly.yml` wait for each other: those of one branch do, and those of two branches do not.
 *
 * The comment of `concurrency` in `nightly.yml` says why. A break would not be noticed: a scheduled run that is replaced
 * while it waits is cancelled, and `report` opens no Issue for a run that was cancelled.
 *
 * The groups may differ only as long as `report` is the one job that writes to the Issue and runs on `dev` alone, so
 * the spec holds that as well.
 *
 * No pull request runs `nightly.yml`, so this is the check that the group gets.
 */

const rootDir = path.resolve(import.meta.dirname, '../../../..');
const source = readFileSync(path.join(rootDir, '.github/workflows/nightly.yml'), 'utf8');
const lines = source.split(/\r?\n/).filter(line => !/^\s*#/.test(line));

const report = readJob(source, 'report');

/** The top-level `concurrency:`. */
function concurrency(): Block {
	const block = readTopLevel(source).get('concurrency');
	if (!block) {
		throw new Error('nightly.yml has no `concurrency:` at the top level');
	}
	return block;
}

/** The value of a key that is written on one line of a block. */
function valueOf(block: Block, key: string): string {
	const entry = readEntries(block).get(key);
	if (!entry) {
		throw new Error(`nightly.yml has no \`${key}\` where it is looked for`);
	}
	return readValue(entry);
}

/**
 * The group of a run on a ref. An expression other than the two here throws: one that differs between the schedule and
 * a run started by hand, such as `github.event_name`, would let two runs of `dev` write to the Issue at a time.
 */
function groupOn(ref: string): string {
	const values: Readonly<Record<string, string>> = { 'github.workflow': 'Nightly', 'github.ref': ref };
	return valueOf(concurrency(), 'group').replaceAll(/\$\{\{([^}]*)\}\}/g, (_, expression: string) => {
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
		expect(valueOf(concurrency(), 'cancel-in-progress')).toBe('false');
	});
});

describe('the Issue of the nightly tests', () => {
	test('is written by `report` only', () => {
		const writers = lines.filter(line => /\bissues:\s*['"]?write\b|\bwrite-all\b/.test(line));
		expect(writers).toHaveLength(1);
		expect(report.lines).toContain(writers[0]);
	});

	test('is written by a run on `dev` only', () => {
		// Without what is in parentheses, only `&&` is left, so no part of the condition can pass on another branch.
		let condition = valueOf(report, 'if');
		while (/\([^()]*\)/.test(condition)) {
			condition = condition.replaceAll(/\([^()]*\)/g, '');
		}
		expect(condition).toBe("${{ !cancelled && github.ref == 'refs/heads/dev' &&  }}");
	});
});
