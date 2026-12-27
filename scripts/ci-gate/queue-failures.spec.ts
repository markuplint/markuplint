import type { TimelineItem } from './queue-failures.ts';

import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';

import {
	readEntries,
	readItems,
	readJob,
	readTopLevel,
} from '../../packages/@markuplint/test-tools/src/workflow-reader.ts';

import { failuresSinceLastPush, verdictOn } from './queue-failures.ts';

const push: TimelineItem = { __typename: 'HeadRefForcePushedEvent' };
const commit: TimelineItem = { __typename: 'PullRequestCommit' };
const removed = (reason: string): TimelineItem => ({ __typename: 'RemovedFromMergeQueueEvent', reason });

describe('failuresSinceLastPush', () => {
	test.each<[string, readonly TimelineItem[], number]>([
		['nothing has happened', [], 0],
		['a commit, and no failure', [commit], 0],
		['a failure', [commit, push, removed('failed_checks')], 1],
		['a failure and the merge after it', [commit, push, removed('failed_checks'), removed('merged')], 1],
		['failures of the same commit', [commit, removed('failed_checks'), removed('failed_checks')], 2],
		['timeouts of the same commit', [commit, removed('checks_timed_out'), removed('checks_timed_out')], 2],
		['a failure and a timeout', [commit, removed('failed_checks'), removed('checks_timed_out')], 2],
		[
			'another removal between two failures',
			[removed('failed_checks'), removed('manual'), removed('failed_checks')],
			2,
		],
		[
			'removals that are no result of the checks',
			[commit, removed('merge_conflict'), removed('invalid_merge_commit')],
			0,
		],
		['a force push after the failures', [removed('failed_checks'), removed('failed_checks'), push], 0],
		['a commit after the failures', [removed('failed_checks'), removed('failed_checks'), commit], 0],
		['a failure of each of two heads', [commit, removed('failed_checks'), commit, removed('failed_checks')], 1],
	])('%s', (_, items, count) => {
		expect(failuresSinceLastPush(items)).toBe(count);
	});
});

test('the first failure makes Renovate wait, and the second stops it', () => {
	expect([0, 1, 2, 14].map(count => verdictOn(count))).toStrictEqual(['pass', 'wait', 'stop', 'stop']);
});

// The `gh` that stands in for the real one is a shell script
describe.skipIf(process.platform === 'win32')('dequeued.ts', () => {
	let directory: string;

	beforeAll(() => {
		directory = mkdtempSync(path.join(tmpdir(), 'markuplint-dequeued-'));
		writeFileSync(
			path.join(directory, 'gh'),
			[
				'#!/bin/sh',
				`printf '%s\\n' "$@" > '${directory}/args'`,
				`cat '${directory}/output'`,
				`exit "$(cat '${directory}/status')"`,
				'',
			].join('\n'),
			{ mode: 0o755 },
		);
	});

	beforeEach(() => {
		vi.stubEnv('PATH', [directory, '/usr/bin', '/bin'].join(path.delimiter));
	});

	afterEach(() => {
		vi.unstubAllEnvs();
	});

	afterAll(() => {
		rmSync(directory, { recursive: true, force: true });
	});

	const run = (number: string, items: readonly TimelineItem[], status = 0) => {
		writeFileSync(path.join(directory, 'output'), JSON.stringify(items));
		writeFileSync(path.join(directory, 'status'), String(status));
		return spawnSync(
			process.execPath,
			['--experimental-strip-types', '--no-warnings', path.join(import.meta.dirname, 'dequeued.ts'), number],
			{ encoding: 'utf8' },
		);
	};

	test('prints the verdict as `$GITHUB_OUTPUT` takes it, and the count elsewhere', () => {
		expect(run('12', [commit])).toMatchObject({ status: 0, stdout: 'verdict=pass\n' });
		expect(run('12', [commit, removed('failed_checks')])).toMatchObject({ status: 0, stdout: 'verdict=wait\n' });
		const stopped = run('12', [commit, removed('failed_checks'), removed('failed_checks')]);
		expect(stopped).toMatchObject({ status: 0, stdout: 'verdict=stop\n' });
		expect(stopped.stderr).toContain('#12 has failed 2 time(s)');
	});

	test('asks for the newest pushes and removals, with the reason of these', () => {
		run('12', []);
		const args = readFileSync(path.join(directory, 'args'), 'utf8');
		expect(args).toContain('--field=number=12\n');
		expect(args).toContain(
			'timelineItems(last: 100, itemTypes: [HEAD_REF_FORCE_PUSHED_EVENT, PULL_REQUEST_COMMIT, REMOVED_FROM_MERGE_QUEUE_EVENT])',
		);
		expect(args).toContain('nodes { __typename ... on RemovedFromMergeQueueEvent { reason } }');
	});

	test('gives no verdict when `gh` fails, or on what is not a number', () => {
		const failed = run('12', [], 1);
		expect(failed.status).not.toBe(0);
		expect(failed.stdout).toBe('');
		const invalid = run('12 --x', []);
		expect(invalid.status).not.toBe(0);
		expect(invalid.stdout).toBe('');
	});
});

describe('renovate-dequeued.yml', () => {
	const source = readFileSync(
		path.resolve(import.meta.dirname, '../../.github/workflows/renovate-dequeued.yml'),
		'utf8',
	);
	const lines = source.split(/\r?\n/);
	/** The lines of the step that starts with a text. */
	const stepOf = (first: string) => {
		const steps = readEntries(readJob(source, 'queue-failures')).get('steps');
		const step = steps && readItems(steps).find(({ lines }) => lines[0]?.trim().startsWith(first));
		if (!step) {
			throw new Error(`renovate-dequeued.yml has no step that starts with \`${first}\``);
		}
		return step.lines.map(line => line.trim());
	};

	test('starts when a pull request leaves the queue of dev', () => {
		expect(readTopLevel(source).get('on')?.lines).toStrictEqual([
			'    pull_request:',
			'        types: [dequeued]',
			'        branches:',
			'            - dev',
		]);
	});

	test('looks at the pull requests of Renovate only, and not at a merge', () => {
		expect(lines.filter(line => /^ {8}if:/.test(line))).toStrictEqual([
			"        if: ${{ github.event.pull_request.user.login == 'renovate[bot]' && github.event.reason != 'MERGE' }}",
		]);
	});

	test('runs the script of the base with a token that cannot write', () => {
		expect(stepOf('uses: actions/checkout@')).toContain('ref: ${{ github.base_ref }}');
		expect(lines.filter(line => /^ +[a-z-]+: (?:read|write)\b/.test(line)).map(line => line.trim())).toStrictEqual([
			'contents: read',
			'pull-requests: read',
		]);
		expect(stepOf('name: Count')).toStrictEqual(
			expect.arrayContaining([
				'id: count',
				'GH_TOKEN: ${{ github.token }}',
				'PR_NUMBER: ${{ github.event.pull_request.number }}',
				'run: node --experimental-strip-types scripts/ci-gate/dequeued.ts "$PR_NUMBER" >> "$GITHUB_OUTPUT"',
			]),
		);
	});

	test('fails for the verdict, and not for an error of a step before it', () => {
		for (const step of ['uses: actions/checkout@', 'name: Use Node.js', 'name: Count']) {
			expect(stepOf(step), step).toContain('continue-on-error: true');
		}
		const wait = stepOf('name: Hold');
		expect(wait).toContain("if: ${{ steps.count.outputs.verdict == 'wait' }}");
		const stop = stepOf('name: Stop');
		expect(stop).toContain("if: ${{ steps.count.outputs.verdict == 'stop' }}");
		expect(stop.at(-1)).toBe('exit 1');
		expect(lines.filter(line => line.includes('continue-on-error:'))).toHaveLength(3);
	});

	test('waits for less time than the job has', () => {
		const seconds = Number(/^run: sleep (\d+)$/.exec(stepOf('name: Hold').at(-1) ?? '')?.[1]);
		const minutes = Number(/timeout-minutes: (\d+)/.exec(lines.join('\n'))?.[1]);
		expect(seconds).toBeGreaterThan(0);
		expect(minutes * 60).toBeGreaterThan(seconds);
	});
});
