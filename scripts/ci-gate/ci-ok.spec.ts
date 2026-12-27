/**
 * Fails when a job that gates a pull request is left out of `ci-ok`, the one check that the branch
 * protection requires (`.github/workflows/test.yml` says why it is one). A job that `ci-ok` does
 * not `need` can be red while `ci-ok` is green, and the merge queue goes by `ci-ok` alone.
 *
 * A workflow that `test.yml` calls (`uses: ./.github/workflows/…`) is a gate of the same kind, so
 * it must not also trigger on a pull request by itself: that run would be a check outside `ci-ok`,
 * and a red result there blocks nothing. The set of the called workflows is pinned too: dropping
 * the `uses:` of `rust.yml` while its `needs` entry stays would put the Rust gate outside `ci-ok`
 * and no other check here would notice.
 *
 * A job that `changes` skips reports success, so a mistake in how `changes` reaches the jobs that wait
 * for it (the called workflows and `docker`) is a gate that silently never runs: the outputs the jobs
 * read must be the ones `changes` declares and `changes.ts` prints, and the `paths:` of each called
 * workflow's own `push` trigger must be the paths that `changes.ts` decides on.
 *
 * The files are read as text, as `scripts/release-lines/consistency.spec.ts` does: the repository
 * has no YAML parser at the root, and these checks need only the keys at a known indent.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, test } from 'vitest';

import { RUST_GATES } from './changes.ts';

const root = path.resolve(import.meta.dirname, '../..');

function read(file: string): string {
	return readFileSync(path.join(root, file), 'utf8');
}

const linesOf = (source: string) => source.split(/\r?\n/);

/** A job key at the indent of the files here, with an optional trailing comment. */
const JOB_KEY = /^ {4}([\w-]+):\s*(?:#.*)?$/;

function jobNames(source: string): readonly string[] {
	const lines = linesOf(source);
	const start = lines.indexOf('jobs:');
	if (start === -1) {
		throw new Error('no `jobs:` in the workflow');
	}
	const rest = lines.slice(start + 1);
	const end = rest.findIndex(line => /^[^\s#]/.test(line));
	return (end === -1 ? rest : rest.slice(0, end))
		.map(line => JOB_KEY.exec(line)?.[1])
		.filter((name): name is string => name !== undefined);
}

/** The lines of one job, from its key to the next job (or the end of the file). */
function jobLines(source: string, job: string): readonly string[] {
	const lines = linesOf(source);
	const start = lines.findIndex(line => JOB_KEY.exec(line)?.[1] === job);
	if (start === -1) {
		throw new Error(`no job \`${job}\` in the workflow`);
	}
	const rest = lines.slice(start + 1);
	const end = rest.findIndex(line => JOB_KEY.test(line) || /^[^\s#]/.test(line));
	return end === -1 ? rest : rest.slice(0, end);
}

/** Only the block form of `needs:` is read; a job without one throws, so it never reads another job's. */
function jobNeeds(source: string, job: string): readonly string[] {
	const lines = jobLines(source, job);
	const needs = lines.findIndex(line => /^ {8}needs:\s*$/.test(line));
	if (needs === -1) {
		throw new Error(`job \`${job}\` has no block-form \`needs:\``);
	}
	const items: string[] = [];
	for (const line of lines.slice(needs + 1)) {
		const item = /^ {12}- ([\w-]+)\s*(?:#.*)?$/.exec(line);
		if (!item) {
			break;
		}
		items.push(item[1] ?? '');
	}
	return items;
}

function calledWorkflows(source: string): readonly string[] {
	return [...source.matchAll(/^ {8}uses: \.\/(\.github\/workflows\/[\w-]+\.ya?ml)\s*$/gm)].map(
		([, file = '']) => file,
	);
}

/** The lines of the `on:` block. A flow form (`on: [push]`) throws: it is not read here. */
function onLines(source: string): readonly string[] {
	const lines = linesOf(source);
	const start = lines.indexOf('on:');
	if (start === -1) {
		throw new Error('no block-form `on:` in the workflow');
	}
	const rest = lines.slice(start + 1);
	const end = rest.findIndex(line => /^[^\s#]/.test(line));
	return end === -1 ? rest : rest.slice(0, end);
}

const triggersOf = (source: string) =>
	onLines(source)
		.map(line => /^ {4}([\w-]+):/.exec(line)?.[1])
		.filter((name): name is string => name !== undefined);

/** The `paths:` of the `push` trigger. */
function pushPaths(source: string): readonly string[] {
	const lines = onLines(source);
	const push = lines.indexOf('    push:');
	const rest = push === -1 ? [] : lines.slice(push + 1);
	const end = rest.findIndex(line => /^ {4}[\w-]+:/.test(line));
	const own = end === -1 ? rest : rest.slice(0, end);
	const paths = own.findIndex(line => /^ {8}paths:\s*$/.test(line));
	if (paths === -1) {
		return [];
	}
	const items: string[] = [];
	for (const line of own.slice(paths + 1)) {
		const item = /^ {12}- (?:'([^']+)'|"([^"]+)"|([^\s'"#]+))\s*(?:#.*)?$/.exec(line);
		if (!item) {
			break;
		}
		items.push(item[1] ?? item[2] ?? item[3] ?? '');
	}
	return items;
}

/** The names under `outputs:` of the `changes` job that carry the output of the same name of its step. */
function changesOutputs(source: string): readonly string[] {
	return jobLines(source, 'changes')
		.map(line => /^ {12}(\w+): \$\{\{ steps\.diff\.outputs\.\1 \}\}\s*$/.exec(line)?.[1])
		.filter((name): name is string => name !== undefined);
}

describe('the readers of a workflow', () => {
	const source = [
		'jobs:',
		'    a:',
		'        runs-on: ubuntu-latest',
		'    b:',
		'        needs: a',
		'        uses: ./.github/workflows/b.yml',
		'    ci-ok:',
		'        needs:',
		'            - a',
		'            - b # why',
		'        runs-on: ubuntu-latest',
	].join('\n');

	test('read the jobs, the needs of one, and the called files', () => {
		expect(jobNames(source)).toStrictEqual(['a', 'b', 'ci-ok']);
		expect(jobNeeds(source, 'ci-ok')).toStrictEqual(['a', 'b']);
		expect(calledWorkflows(source)).toStrictEqual(['.github/workflows/b.yml']);
	});

	test('read a CRLF file as an LF file', () => {
		expect(jobNeeds(source.replaceAll('\n', '\r\n'), 'ci-ok')).toStrictEqual(['a', 'b']);
	});

	test('stop at the next top-level key, and do not read the needs of another job', () => {
		expect(jobNames(`${source}\nother:\n    not-a-job:\n`)).toStrictEqual(['a', 'b', 'ci-ok']);
		expect(() => jobNeeds(source, 'a')).toThrow('has no block-form `needs:`');
		expect(() => jobNeeds(source, 'missing')).toThrow('no job `missing`');
		expect(() => jobNeeds('jobs:\n    ci-ok:\n        needs: [a, b]\n', 'ci-ok')).toThrow('has no block-form');
	});

	test('read the triggers, the paths of push, and the outputs of changes', () => {
		const workflow = [
			'on:',
			'    workflow_call:',
			'    pull_request:',
			'        paths:',
			"            - 'x/**'",
			'    push:',
			'        branches:',
			'            - dev',
			'        paths:',
			"            - 'crates/**'",
			"            - '.github/workflows/rust.yml'",
			'    schedule:',
			"        - cron: '17 4 * * 1'",
			'jobs:',
			'    changes:',
			'        outputs:',
			'            rust: ${{ steps.diff.outputs.rust }}',
		].join('\n');
		expect(triggersOf(workflow)).toStrictEqual(['workflow_call', 'pull_request', 'push', 'schedule']);
		expect(pushPaths(workflow)).toStrictEqual(['crates/**', '.github/workflows/rust.yml']);
		expect(changesOutputs(workflow)).toStrictEqual(['rust']);
		expect(() => triggersOf('on: [push]\njobs:\n')).toThrow('no block-form `on:`');
	});

	test('read a job key with a comment, and push paths in any quoting', () => {
		const workflow = [
			'on:',
			'    push:',
			'        paths:',
			'            - a/**',
			'            - "b/**" # why',
			"            - 'c.yml'",
			'jobs:',
			'    first: # why',
			'        runs-on: ubuntu-latest',
			'    second:',
			'        needs: first',
		].join('\n');
		expect(pushPaths(workflow)).toStrictEqual(['a/**', 'b/**', 'c.yml']);
		expect(jobNames(workflow)).toStrictEqual(['first', 'second']);
		expect(jobLines(workflow, 'first')).toStrictEqual(['        runs-on: ubuntu-latest']);
	});
});

describe('test.yml', () => {
	const source = read('.github/workflows/test.yml');

	test('has a ci-ok that needs every other job', () => {
		const others = jobNames(source).filter(name => name !== 'ci-ok');
		expect(jobNeeds(source, 'ci-ok').toSorted()).toStrictEqual(others.toSorted());
	});

	test('calls the Rust workflows', () => {
		expect(calledWorkflows(source).toSorted()).toStrictEqual([
			'.github/workflows/cargo-deny.yml',
			'.github/workflows/js-native.yml',
			'.github/workflows/rust.yml',
		]);
	});

	test.each(['rust', 'cargo-deny', 'js-native', 'docker'])(
		'%s waits for changes and reads an output that changes declares',
		job => {
			const lines = jobLines(source, job);
			expect(lines).toContain('        needs: changes');
			const read = lines.flatMap(line =>
				[...line.matchAll(/needs\.changes\.outputs\.(\w+)/g)].map(([, name]) => name),
			);
			expect(read.length).toBeGreaterThan(0);
			expect(changesOutputs(source)).toStrictEqual(expect.arrayContaining(read));
		},
	);

	test('builds the image when changes says so, and leaves no other decision to a step', () => {
		const lines = jobLines(source, 'docker');
		expect(lines.filter(line => /^ {8}if:/.test(line))).toStrictEqual([
			"        if: ${{ needs.changes.outputs.docker == 'true' }}",
		]);
		expect(lines.filter(line => /^ {12,}(?:- )?if:/.test(line))).toStrictEqual([]);
	});

	test('leaves a build of the image to the queue only on a pull request into dev, which has one', () => {
		const changes = jobLines(source, 'changes').map(line => line.trim());
		const start = changes.indexOf('gate_options=()');
		const end = changes.findIndex(line => line.includes('scripts/ci-gate/index.ts'));
		expect(changes.slice(start, end)).toStrictEqual([
			'gate_options=()',
			'if [ "$EVENT_NAME" = pull_request ] && [ "$BASE_REF" = dev ]; then',
			'gate_options+=(--before-queue)',
			'fi',
			'if [ -n "$base" ]; then',
		]);
		expect(changes.filter(line => line.includes('gate_options'))).toHaveLength(3);
	});

	test('decides in the merge queue too, on what the entry adds to its base', () => {
		const changes = jobLines(source, 'changes');
		expect(changes).toContain("        if: ${{ github.event_name != 'push' }}");
		expect(changes).toContain('                  EVENT_NAME: ${{ github.event_name }}');
		expect(changes).toContain('                  BASE_REF: ${{ github.base_ref }}');
		expect(changes).toContain('                  MERGE_GROUP_BASE_SHA: ${{ github.event.merge_group.base_sha }}');
	});

	test('runs the specs in the shards that changes gives', () => {
		const lines = jobLines(source, 'test');
		expect(lines).toContain('        needs: changes');
		expect(lines).toContain('                shard: ${{ fromJSON(needs.changes.outputs.shards) }}');
		const changes = jobLines(source, 'changes');
		// Without it, a `git diff` that fails is read as a change of nothing
		expect(changes).toContain('                  set -euo pipefail');
		// A selection only where the merge queue runs the whole suite
		expect(changes).toContain(
			'                  if [ -n "$base" ] && [ "$EVENT_NAME" = pull_request ] && [ "$BASE_REF" = dev ]; then',
		);
		const commands = changes.filter(line => line.includes('scripts/affected-tests/shards.ts'));
		expect(commands.map(line => line.trim())).toStrictEqual([
			'git diff -z --name-status --no-renames "$base" HEAD | node --experimental-strip-types scripts/affected-tests/shards.ts 2> "$why" >> "$GITHUB_OUTPUT" || { cat "$why" >&2; exit 1; }',
			'node --experimental-strip-types scripts/affected-tests/shards.ts --all >> "$GITHUB_OUTPUT"',
		]);
	});

	test('runs either the selection or a shard of the whole suite, whatever the shard is', () => {
		const lines = jobLines(source, 'test');
		const conditions = lines.flatMap((line, index) =>
			/^ {12}- name: Test \(/.test(line) ? [lines[index + 1]?.trim()] : [],
		);
		expect(conditions).toStrictEqual(["if: matrix.shard == '1/1'", "if: matrix.shard != '1/1'"]);
	});

	test('checks the types of the specs in the first shard, whatever their number is', () => {
		const lines = jobLines(source, 'test');
		const step = lines.indexOf('            - name: Type-check spec files');
		expect(lines.slice(step + 1, step + 3).map(line => line.trim())).toStrictEqual([
			"if: startsWith(matrix.shard, '1/')",
			'run: yarn test:types',
		]);
	});

	test('gives changes.ts the paths as they are in the tree: without `-z`, git quotes one that is not ASCII', () => {
		const diffs = jobLines(source, 'changes').filter(line => line.includes('scripts/ci-gate/index.ts'));
		expect(diffs).toHaveLength(1);
		expect(diffs[0]?.trim()).toBe(
			'git diff -z --name-only --no-renames "$base" HEAD | node --experimental-strip-types scripts/ci-gate/index.ts "${gate_options[@]}" >> "$GITHUB_OUTPUT"',
		);
	});

	test('says yes to every gate when there is nothing to diff against', () => {
		const fallback = jobLines(source, 'changes').filter(line => line.includes('=true'));
		expect(fallback).toHaveLength(1);
		expect(
			[...(fallback[0] ?? '').matchAll(/(\w+)=true/g)]
				.map(([, name = '']) => name.replace(/^n(?=rust|cargo|js|docker)/, ''))
				.toSorted(),
		).toStrictEqual([...Object.keys(RUST_GATES), 'docker'].toSorted());
	});

	test('declares the outputs that changes.ts prints', () => {
		expect(changesOutputs(source).toSorted()).toStrictEqual(
			[...Object.keys(RUST_GATES), 'docker', 'shards'].toSorted(),
		);
	});
});

describe('a workflow that test.yml calls', () => {
	const called = calledWorkflows(read('.github/workflows/test.yml'));

	test.each(called)('%s is reusable and does not trigger on a pull request by itself', file => {
		const triggers = triggersOf(read(file));
		expect(triggers).toContain('workflow_call');
		expect(triggers).not.toContain('pull_request');
		expect(triggers).not.toContain('pull_request_target');
		expect(triggers).not.toContain('workflow_run');
	});

	test.each(called)('%s has the push paths that changes.ts decides on', file => {
		const gate = path.basename(file, '.yml').replaceAll('-', '_') as keyof typeof RUST_GATES;
		expect(pushPaths(read(file)).toSorted()).toStrictEqual([...RUST_GATES[gate]].toSorted());
	});
});
