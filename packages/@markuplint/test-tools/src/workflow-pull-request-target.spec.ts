import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, test, expect } from 'vitest';

/**
 * Guards which workflows start on `pull_request_target`, and what they run.
 *
 * GitHub blocks this event in a public repository, unless an Actions policy of the repository allows it for the file,
 * which the policy names by its path (Settings → Actions → Policies). A workflow that is added with this event, or a
 * listed one that is renamed, leaves only a failed run without a job, and no required check fails. No file of the
 * repository shows the policy, so the list here has to be kept equal to it by hand.
 *
 * The event gives a workflow a token that can write and the secrets, also for a pull request from a fork. A listed
 * workflow therefore runs only the actions named here, and no script: nothing of the pull request can get into it
 * through a checkout, an artifact or a title that is put into a shell. `workflow_run` is not blocked, but gives the
 * same rights, so it is held to the same list.
 *
 * The files are read as text, by the indentation that every workflow here uses, so that no YAML parser is needed. A
 * form of `on:` that the reader does not know throws, and a job or a step that is not written as a block is reported.
 *
 * @see https://github.blog/changelog/2026-11-02-pull_request_target-blocked-by-default-december-2/
 * @see https://docs.github.com/en/actions/how-tos/administer/control-workflow-execution
 */

const rootDir = path.resolve(import.meta.dirname, '../../../..');
const workflowsDir = path.join(rootDir, '.github/workflows');

const PRIVILEGED_EVENTS: ReadonlySet<string> = new Set(['pull_request_target', 'workflow_run']);

/** The workflows that may start on a privileged event, with the actions that each may run. */
const ALLOWED: Readonly<Record<string, readonly string[]>> = {
	'labeler.yml': ['actions/labeler'],
};

const EVENT = /^[a-z_]+$/;

function eventName(text: string): string {
	const name = text.trim().replace(/^(['"])(.*)\1$/, '$2');
	if (!EVENT.test(name)) {
		throw new Error(`not the name of an event: ${text}`);
	}
	return name;
}

/** The events that start a workflow. */
function eventsOf(source: string): string[] {
	const lines = source.split(/\r?\n/).filter(line => line.trim() !== '' && !/^\s*#/.test(line));
	const start = lines.findIndex(line => /^(?:on|'on'|"on"):/.test(line));
	if (start === -1) {
		throw new Error('no `on:` in the workflow');
	}
	const inline = lines[start]!.replace(/^[^:]+:/, '')
		.replace(/\s#.*$/, '')
		.trim();
	if (inline !== '') {
		const list = /^\[(.*)\]$/.exec(inline)?.[1];
		return list === undefined ? [eventName(inline)] : list.split(',').map(name => eventName(name));
	}
	const rest = lines.slice(start + 1);
	const end = rest.findIndex(line => /^[^\s-]/.test(line));
	const block = end === -1 ? rest : rest.slice(0, end);
	const indent = /^ */.exec(block[0] ?? '')![0].length;
	const events = block
		.filter(line => /^ */.exec(line)![0].length === indent)
		.map(line => {
			const text = line.replace(/\s#.*$/, '').trim();
			return eventName(text.startsWith('- ') ? text.slice(2) : text.replace(/:.*$/, ''));
		});
	if (events.length === 0) {
		throw new Error('no event in `on:`');
	}
	return events;
}

const isPrivileged = (source: string) => eventsOf(source).some(event => PRIVILEGED_EVENTS.has(event));

/**
 * What a workflow runs besides the actions it may: each script, each container, and each other action or workflow. An
 * action has to be pinned to a commit. A flow mapping or an alias could hold any of them, so it is reported too.
 */
function forbiddenIn(source: string, actions: readonly string[]): string[] {
	const problems: string[] = [];
	for (const [index, text] of source.split(/\r?\n/).entries()) {
		const line = text.replace(/^\s*#.*$|\s#.*$/, '').replaceAll(/\$\{\{.*?\}\}/g, '');
		const report = (what: string) => problems.push(`${index + 1}: ${what}`);
		const [, key, value = ''] = /^\s*(?:-\s+)*(['"]?[\w-]+['"]?)\s*:(.*)$/.exec(line) ?? [];
		const name = key?.replaceAll(/['"]/g, '');
		if (name === 'run') {
			report('runs a script');
		}
		if (name === 'container' || name === 'services') {
			report('runs a container');
		}
		if (name === 'uses') {
			const used = value.trim().replace(/^(['"])(.*)\1$/, '$2');
			const [action = '', ref = ''] = used.split('@');
			if (!actions.includes(action)) {
				report(`uses ${used}`);
			} else if (!/^[\da-f]{40}$/.test(ref)) {
				report(`uses ${used}, which is not pinned to a commit`);
			}
		}
		if (/[{}]|^\s*(?:-\s+)*<<|(?:^|[\s:[,-])[*&]\w/.test(line)) {
			report('is not written as a block');
		}
	}
	return problems;
}

const workflows = readdirSync(workflowsDir).filter(file => /\.ya?ml$/.test(file));
const read = (file: string) => readFileSync(path.join(workflowsDir, file), 'utf8');

describe('the readers of a workflow', () => {
	test.each<[string, string, readonly string[]]>([
		['a name', 'on: pull_request_target\njobs:\n', ['pull_request_target']],
		['an inline list', "on: [push, 'pull_request_target'] # why\njobs:\n", ['push', 'pull_request_target']],
		[
			'a list',
			'on:\n    - push\n    # why\n    - pull_request_target # why\njobs:\n',
			['push', 'pull_request_target'],
		],
		['a list without indentation', 'on:\n- push\n- pull_request_target\njobs:\n', ['push', 'pull_request_target']],
		[
			'a mapping',
			'on:\n    push:\n        branches:\n            - dev\n\n    pull_request_target:\n        types: [opened]\njobs:\n',
			['push', 'pull_request_target'],
		],
		['a quoted key', '"on":\n    pull_request_target:\n', ['pull_request_target']],
		['a key in single quotes', "'on':\r\n    push:\r\njobs:\r\n", ['push']],
		[
			'a mapping with an anchor',
			'on:\n    push: &x\n    pull_request_target: *x\n',
			['push', 'pull_request_target'],
		],
	])('read the events of %s', (_, source, events) => {
		expect(eventsOf(source)).toStrictEqual(events);
	});

	test.each([
		['an inline mapping', 'on: { pull_request_target: {} }\njobs:\n'],
		['a list over several lines', 'on: [\n    push,\n]\njobs:\n'],
		['an alias', 'on: *events\njobs:\n'],
		['a merge key', 'on:\n    <<: *events\njobs:\n'],
		['nothing', 'on:\njobs:\n'],
		['no `on:`', 'jobs:\n'],
	])('throw on %s', (_, source) => {
		expect(() => eventsOf(source)).toThrow(Error);
	});

	test.each<[string, boolean]>([
		['pull_request_target', true],
		['workflow_run', true],
		['pull_request', false],
		['push', false],
	])('take %s as privileged: %s', (event, expected) => {
		expect(isPrivileged(`on:\n    ${event}:\njobs:\n`)).toBe(expected);
	});

	test.each<[string, string]>([
		['            - run: echo', 'runs a script'],
		['              run: |', 'runs a script'],
		['            - "run": echo', 'runs a script'],
		['        container: example/image', 'runs a container'],
		['        services:', 'runs a container'],
		['        uses: ./.github/workflows/other.yml', 'uses ./.github/workflows/other.yml'],
		['            - uses: actions/checkout@v1', 'uses actions/checkout@v1'],
		["            - 'uses': 'actions/checkout@v1'", 'uses actions/checkout@v1'],
		['            - uses: actions/labeler@v1', 'uses actions/labeler@v1, which is not pinned to a commit'],
		['            - { run: echo }', 'is not written as a block'],
		['        steps: [{ uses: actions/checkout@v1 }]', 'is not written as a block'],
		['        steps: *steps', 'is not written as a block'],
		['            - *step', 'is not written as a block'],
		['              <<: *step', 'is not written as a block'],
	])('report `%s`', (line, problem) => {
		expect(forbiddenIn(`jobs:\n${line}`, ['actions/labeler'])).toStrictEqual([`2: ${problem}`]);
	});

	test('report nothing else', () => {
		const pinned = `actions/labeler@${'0123456789'.repeat(4)}`;
		const source = [
			'jobs:',
			'    a:',
			'        permissions:',
			'            contents: read',
			'        runs-on: ubuntu-latest',
			'        steps:',
			'            # - run: echo',
			`            - uses: ${pinned} # v1 { run }`,
			`            - uses: '${pinned}'`,
			'              if: ${{ github.actor }}',
		].join('\r\n');
		expect(forbiddenIn(source, ['actions/labeler'])).toStrictEqual([]);
	});
});

describe('a workflow with the rights of the base repository', () => {
	test('is on the list', () => {
		const privileged = workflows.filter(file => isPrivileged(read(file)));
		expect(privileged.toSorted()).toStrictEqual(Object.keys(ALLOWED).toSorted());
	});

	test.each(Object.entries(ALLOWED))('%s runs only %j', (file, actions) => {
		expect(forbiddenIn(read(file), actions)).toStrictEqual([]);
	});
});
