import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, test, expect } from 'vitest';

/**
 * Guards how a workflow judges the results of its other jobs (`needs.*.result`): only `success` and `skipped` pass, and
 * every other result fails, also one that nobody has heard of. The comment of `report` in `nightly.yml` says why.
 *
 * Two jobs give a verdict: `report` of `nightly.yml`, which opens and closes the Issue of the nightly tests, and `ci-ok`
 * of `test.yml`, the check that the merge queue waits for. `ci-ok` has no checkout, so the two cannot share a script.
 * This spec holds the lines of the verdict to the same text in both, and runs them with `bash`, as the runner does. The
 * step of `ci-ok` is run as a whole. The rest of `report` is only read, as it writes to GitHub.
 *
 * No pull request runs `report`, and `actionlint`, which `yarn lint` runs over the workflows, does not run their lines,
 * so this is the check that the verdict gets.
 *
 * The files are read as text, by the indentation that every workflow here uses: the repository has no YAML parser at
 * the root.
 */

const rootDir = path.resolve(import.meta.dirname, '../../../..');
const workflowsDir = path.join(rootDir, '.github/workflows');

/** The job of each workflow that gives a verdict. */
const VERDICTS = [
	['nightly.yml', 'report'],
	['test.yml', 'ci-ok'],
] as const;

const JOB_KEY = /^ {4}([\w-]+):\s*(?:#.*)?$/;

/** `needs.docker.result`, `needs['docker'].result`, `needs.*.result` and `toJSON(needs)` */
const READS_A_RESULT = /\bneeds(?:\.[\w*-]+|\[[^\]]+\])\.result\b|\btoJSON\(\s*needs\s*\)/i;

function linesOf(workflow: string): string[] {
	return readFileSync(path.join(workflowsDir, workflow), 'utf8').split(/\r?\n/);
}

/** The lines of each job, without comments, by its name. */
function jobsOf(workflow: string): ReadonlyMap<string, readonly string[]> {
	const lines = linesOf(workflow);
	const jobs = new Map<string, string[]>();
	let current: string[] | undefined;
	for (const line of lines.slice(lines.indexOf('jobs:') + 1)) {
		const name = JOB_KEY.exec(line)?.[1];
		if (name) {
			current = [];
			jobs.set(name, current);
		} else if (!/^\s*#/.test(line)) {
			current?.push(line);
		}
	}
	return jobs;
}

function jobOf(workflow: string, name: string): readonly string[] {
	const job = jobsOf(workflow).get(name);
	if (!job) {
		throw new Error(`${workflow} has no job \`${name}\``);
	}
	return job;
}

/** The jobs that a job needs, written as `[a, b]` or as a list below the key. */
function needsOf(job: readonly string[]): string[] {
	const index = job.findIndex(line => /^ {8}needs:/.test(line));
	const flow = /^ {8}needs:\s*\[([^\]]*)\]/.exec(job[index] ?? '')?.[1];
	if (flow !== undefined) {
		return flow.split(',').map(name => name.trim());
	}
	const rest = job.slice(index + 1);
	const end = rest.findIndex(line => !/^ {12}- /.test(line));
	return rest.slice(0, end === -1 ? undefined : end).map(line => line.replace(/^\s*- /, '').replace(/\s+#.*$/, ''));
}

/** The script of the step of a job that gives the verdict, without the indentation of the block. */
function scriptOf(workflow: string, name: string) {
	const job = jobOf(workflow, name);
	const first = job.findIndex(line => line.trim() === 'failed=true');
	const key = job.findLastIndex((line, index) => index < first && /^\s*run: \|$/.test(line));
	if (key === -1) {
		throw new Error(
			`\`${name}\` of ${workflow} has no step with a line \`failed=true\`, with which a verdict starts`,
		);
	}
	const block = job.slice(key + 1);
	const indent = /^ */.exec(block[0]!)![0];
	const length = block.findIndex(line => line.trim() !== '' && !line.startsWith(indent));
	const lines = block.slice(0, length === -1 ? undefined : length).map(line => line.slice(indent.length));
	const start = lines.indexOf('failed=true');
	const end = lines.indexOf('done', start);
	if (start === -1 || end === -1) {
		throw new Error(`The verdict of ${workflow} is not a loop from \`failed=true\` to \`done\``);
	}
	return {
		script: lines.join('\n'),
		verdict: lines.slice(start, end + 1).join('\n'),
		before: lines.slice(0, start),
		after: lines.slice(end + 1),
	};
}

/**
 * Runs lines of a workflow with the variables that its `env:` gives them. Lines that could write to GitHub are refused
 * before any of them has run.
 */
function run(script: string, variables: Readonly<Record<string, string>>) {
	const command = /\b(?:gh|git|curl|wget)\b/.exec(script);
	if (command) {
		throw new Error(`The lines to run call \`${command[0]}\``);
	}
	const assignments = Object.entries({ GITHUB_STEP_SUMMARY: '/dev/null', ...variables }).map(
		([name, value]) => `${name}='${value}'`,
	);
	const { status, stdout, error } = spawnSync('bash', ['-e', '-c', [...assignments, script].join('\n')], {
		encoding: 'utf8',
	});
	if (error) {
		throw error;
	}
	return { status, stdout };
}

const PASSED: readonly (readonly [what: string, results: string])[] = [
	['a night on which every job passed', 'success success success success success success success success'],
	[
		'jobs that are skipped between two that passed',
		'success skipped skipped skipped skipped skipped skipped success',
	],
	['a pull request, and the queue', 'success success skipped success'],
	['a push', 'success skipped success skipped'],
];

const FAILED: readonly (readonly [what: string, results: string])[] = [
	['a job that no runner picked up', 'success success success abandoned success success success success'],
	[
		'the first job, for which the others are skipped',
		'abandoned skipped skipped skipped skipped skipped skipped skipped',
	],
	['the last job', 'success skipped skipped skipped skipped skipped skipped abandoned'],
	['a job of a pull request', 'success abandoned skipped success'],
	['a job that failed', 'success failure skipped success'],
	['a job that was cancelled', 'success cancelled skipped success'],
	['a result that is not known', 'success timed_out skipped success'],
	['a conclusion of a check that is not a result of a job', 'success neutral skipped success'],
	['a word that ends with a result that passes', 'success unsuccess skipped success'],
	['a word that starts with a result that passes', 'success successful skipped success'],
	['no result at all', ''],
];

describe.each(VERDICTS)('the verdict of %s, in %s', (workflow, name) => {
	const { script, verdict, before, after } = scriptOf(workflow, name);

	test.each(PASSED)('passes %s: %s', (_, RESULTS) => {
		expect(run(`${verdict}\necho "failed=$failed"`, { RESULTS })).toStrictEqual({
			status: 0,
			stdout: 'failed=false\n',
		});
	});

	test.each(FAILED)('does not pass %s: %s', (_, RESULTS) => {
		expect(run(`${verdict}\necho "failed=$failed"`, { RESULTS })).toStrictEqual({
			status: 0,
			stdout: 'failed=true\n',
		});
	});

	test('passes the two results, and no other, by their names', () => {
		expect(verdict.split('\n').filter(line => line.includes('failed=false'))).toStrictEqual([
			'        success | skipped) failed=false ;;',
		]);
	});

	test('reads the results of the jobs, and nothing else sets them or the verdict', () => {
		expect(jobOf(workflow, name)).toContain("                  RESULTS: ${{ join(needs.*.result, ' ') }}");
		expect(script).not.toMatch(/\bRESULTS=/);
		expect([...before, ...after].filter(line => /\bfailed=/.test(line))).toStrictEqual([]);
	});

	test('ends the step with a failure', () => {
		expect(after.filter(line => line.includes('$failed'))).toStrictEqual(['if [ "$failed" = true ]; then']);
		const branch = after.slice(after.indexOf('if [ "$failed" = true ]; then'));
		expect(branch[branch.indexOf('fi') - 1]).toBe('    exit 1');
	});

	test('is not switched off', () => {
		expect(jobOf(workflow, name).filter(line => line.includes('continue-on-error'))).toStrictEqual([]);
	});

	test('is of every other job of the workflow', () => {
		const others = [...jobsOf(workflow).keys()].filter(other => other !== name);
		expect(needsOf(jobOf(workflow, name)).toSorted()).toStrictEqual(others.toSorted());
	});
});

test('the two verdicts are the same lines', () => {
	expect(scriptOf('test.yml', 'ci-ok').verdict).toBe(scriptOf('nightly.yml', 'report').verdict);
});

describe('`ci-ok`', () => {
	const { script } = scriptOf('test.yml', 'ci-ok');

	describe.each(['pull_request', 'merge_group', 'push'])('on %s', EVENT_NAME => {
		test.each(PASSED)('passes %s: %s', (_, RESULTS) => {
			expect(run(script, { RESULTS, EVENT_NAME }).status).toBe(0);
		});

		test.each(FAILED)('does not pass %s: %s', (_, RESULTS) => {
			expect(run(script, { RESULTS, EVENT_NAME }).status).toBe(1);
		});
	});

	// A job that needs one that failed is skipped by default, and a required check that is skipped does not block a merge
	test('runs whatever the results are', () => {
		expect(jobOf('test.yml', 'ci-ok').filter(line => /^ {8}if:/.test(line))).toStrictEqual([
			'        if: ${{ always() }}',
		]);
	});
});

/**
 * Every line of a workflow that reads the result of another job from `needs`. A new one is to name the results that
 * pass, or to join all of them for a verdict as above, and is then added here.
 */
test('the lines that read a result from `needs` are known', () => {
	const readers = readdirSync(workflowsDir)
		.filter(name => /\.ya?ml$/.test(name))
		.toSorted()
		.flatMap(name =>
			linesOf(name)
				.map(line => line.trim())
				.filter(line => !line.startsWith('#') && READS_A_RESULT.test(line))
				.map(line => `${name}: ${line}`),
		);
	expect(readers).toStrictEqual([
		"nightly.yml: if: ${{ !cancelled() && needs.prepare.result == 'success' }}",
		"nightly.yml: if: ${{ !cancelled() && needs.prepare.result == 'success' }}",
		"nightly.yml: if: ${{ !cancelled() && github.ref == 'refs/heads/dev' && (needs.prepare.outputs.run == 'true' || needs.prepare.result != 'success' || !contains(fromJSON('[\"success\", \"skipped\"]'), needs.docker.result) || !contains(fromJSON('[\"success\", \"skipped\"]'), needs.js-native.result)) }}",
		"nightly.yml: RESULTS: ${{ join(needs.*.result, ' ') }}",
		"test.yml: RESULTS: ${{ join(needs.*.result, ' ') }}",
	]);
});
