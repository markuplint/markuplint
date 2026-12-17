import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, test, expect } from 'vitest';

/**
 * Guards how the workflows under `.github/workflows/` get Yarn: through the
 * `./.github/actions/setup-yarn` action, after `actions/setup-node` in the same
 * job, and never by running `corepack enable` themselves; and that the action
 * and the Dockerfile pin the same Corepack, in the form Renovate reads.
 *
 * Node.js ships no Corepack from 25 on, so a bare `corepack enable` runs
 * whichever Corepack the runner image has. The Linux image has one, so a job
 * that runs it passes there; on the Windows runner with Node.js 26 it left the
 * image's Yarn 1.22.22 first on PATH, and `yarn install` refused the
 * `packageManager` of the project. Windows runs only in `test-vscode.yml` and
 * `nightly.yml`, so for a workflow that runs on Linux alone this spec is the
 * check a pull request gets (`ROOT_INPUTS` in `scripts/affected-tests/classify.ts`
 * selects it for every workflow). The action installs Corepack with the npm of
 * the Node.js that `actions/setup-node` set up, so it has to run after that
 * step; `cache: yarn` of `actions/setup-node` runs yarn, so it counts as yarn
 * that runs before the action.
 *
 * The action may come from another checkout of the repository
 * (`./<dir>/.github/actions/setup-yarn`), as in `website-vrt.yml`, whose
 * `pull_request_target` runs on the head of a pull request.
 *
 * A job is the block under `jobs:` that starts at a key indented by four
 * spaces, the indentation every workflow here uses, and each workflow is
 * required to have one. Lines that start with `#` and step names are skipped.
 */

const rootDir = path.resolve(import.meta.dirname, '../../../..');
const workflowsDir = path.join(rootDir, '.github/workflows');

const SETUP_YARN = /^\s*(?:-\s+)?uses:\s+\.\/(?:[\w.-]+\/)?\.github\/actions\/setup-yarn\s*$/;
const SETUP_NODE = /^\s*(?:-\s+)?uses:\s+actions\/setup-node@/;
const RUNS_YARN = /(?:^|[\s|;&(])yarn(?:\s|$)/;
const COREPACK_ENABLE = /\bcorepack\s+enable\b/;
const STEP_NAME = /^\s*(?:-\s+)?name:/;
const JOB_KEY = /^ {4}[\w-]+:\s*(?:#.*)?$/;

interface Job {
	readonly name: string;
	/** The lines of the job, comments and step names removed, with their 1-based line numbers. */
	readonly lines: readonly { readonly line: number; readonly text: string }[];
}

function jobsOf(source: string): Job[] {
	const jobs: { name: string; lines: { line: number; text: string }[] }[] = [];
	let inJobs = false;
	for (const [index, text] of source.split(/\r?\n/).entries()) {
		if (/^jobs:\s*(?:#.*)?$/.test(text)) {
			inJobs = true;
			continue;
		}
		if (/^\S/.test(text)) {
			inJobs = false;
		}
		if (!inJobs || /^\s*#/.test(text)) {
			continue;
		}
		if (JOB_KEY.test(text)) {
			jobs.push({ name: text.trim().replace(/:.*$/, ''), lines: [] });
			continue;
		}
		if (!STEP_NAME.test(text)) {
			jobs.at(-1)?.lines.push({ line: index + 1, text });
		}
	}
	return jobs;
}

/** The problems of one job, as `<line>: <what>`. */
function problemsOf(job: Job): string[] {
	const problems: string[] = [];
	const setupNode = job.lines.find(({ text }) => SETUP_NODE.test(text));
	const setupYarn = job.lines.find(({ text }) => SETUP_YARN.test(text));
	for (const { line, text } of job.lines) {
		if (COREPACK_ENABLE.test(text)) {
			problems.push(`${line}: runs \`corepack enable\` itself`);
		}
	}
	const firstYarn = job.lines.find(({ text }) => !SETUP_YARN.test(text) && RUNS_YARN.test(text));
	if (firstYarn && !setupYarn) {
		problems.push(`${firstYarn.line}: runs yarn without the setup-yarn action`);
	}
	if (setupYarn && (!setupNode || setupNode.line > setupYarn.line)) {
		problems.push(`${setupYarn.line}: runs the setup-yarn action before actions/setup-node`);
	}
	if (setupYarn && firstYarn && firstYarn.line < setupYarn.line) {
		problems.push(`${firstYarn.line}: runs yarn before the setup-yarn action`);
	}
	return problems;
}

const workflows = readdirSync(workflowsDir).filter(file => /\.ya?ml$/.test(file));

describe('workflows get Yarn through the setup-yarn action', () => {
	test('there are workflows to check', () => {
		expect(workflows.length).toBeGreaterThan(0);
	});

	test('the check reports each way a job can get Yarn wrong, and only those', () => {
		const source = [
			'on: push',
			'jobs:',
			'    bare:',
			'        steps:',
			'            - uses: actions/setup-node@v1',
			'            - run: corepack enable',
			'            - run: yarn install',
			'    early:',
			'        steps:',
			'            - uses: ./.github/actions/setup-yarn',
			'            - uses: actions/setup-node@v1',
			'            - run: yarn install',
			'    nonode:',
			'        steps:',
			'            - uses: ./.github/actions/setup-yarn',
			'    cached:',
			'        steps:',
			'            - uses: actions/setup-node@v1',
			'              with:',
			'                  cache: yarn',
			'            - uses: ./.github/actions/setup-yarn',
			'    based:',
			'        steps:',
			'            - uses: actions/setup-node@v1',
			'            - uses: ./.base/.github/actions/setup-yarn',
			'            - run: yarn install',
			'    good: # a trailing comment',
			'        steps:',
			'            - name: Set up yarn',
			'              uses: actions/setup-node@v1',
			'            - name: Set up yarn',
			'              uses: ./.github/actions/setup-yarn',
			'            # corepack enable',
			'            - run: yarn install',
		].join('\n');
		expect(Object.fromEntries(jobsOf(source).map(job => [job.name, problemsOf(job)]))).toStrictEqual({
			bare: ['6: runs `corepack enable` itself', '7: runs yarn without the setup-yarn action'],
			early: ['10: runs the setup-yarn action before actions/setup-node'],
			nonode: ['15: runs the setup-yarn action before actions/setup-node'],
			cached: ['20: runs yarn before the setup-yarn action'],
			based: [],
			good: [],
		});
	});

	test.each(workflows)('%s', file => {
		const jobs = jobsOf(readFileSync(path.join(workflowsDir, file), 'utf8'));
		expect(jobs.length).toBeGreaterThan(0);
		const problems = jobs.flatMap(job => problemsOf(job).map(problem => `${job.name} ${problem}`));
		expect(problems).toStrictEqual([]);
	});
});

describe('the Corepack that CI and the Docker image install', () => {
	const renovate = JSON.parse(readFileSync(path.join(rootDir, '.github/renovate.json'), 'utf8')) as {
		customManagers: { managerFilePatterns: string[]; matchStrings: string[] }[];
	};

	/** The `corepack` pin that the custom managers of Renovate read from a file. */
	function pinOf(file: string): string | undefined {
		const source = readFileSync(path.join(rootDir, file), 'utf8');
		for (const manager of renovate.customManagers) {
			if (!manager.managerFilePatterns.some(pattern => new RegExp(pattern.slice(1, -1)).test(file))) {
				continue;
			}
			for (const matchString of manager.matchStrings) {
				const groups = new RegExp(matchString).exec(source)?.groups;
				if (groups?.depName === 'corepack' && groups.datasource === 'npm') {
					return groups.currentValue;
				}
			}
		}
		return undefined;
	}

	test('is pinned in both, in the form Renovate reads, to the same version', () => {
		const action = pinOf('.github/actions/setup-yarn/action.yml');
		const dockerfile = pinOf('Dockerfile');
		expect(action).toMatch(/^\d+\.\d+\.\d+$/);
		expect(dockerfile).toBe(action);
	});
});
