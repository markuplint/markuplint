import type { ChangeStatus, Plan } from './classify.ts';

import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterAll, beforeAll, describe, expect, test } from 'vitest';

import { parseChanges, plan, wholeSuiteReason } from './classify.ts';
import { createProbe } from './probe.ts';

test('the paths that git prints are read with their status, and any other status is a modification', () => {
	expect(parseChanges('M\0a b.ts\0A\0é.ts\0D\0c.ts\0T\0d.ts\0')).toStrictEqual([
		{ status: 'M', path: 'a b.ts' },
		{ status: 'A', path: 'é.ts' },
		{ status: 'D', path: 'c.ts' },
		{ status: 'M', path: 'd.ts' },
	]);
	expect(parseChanges('')).toStrictEqual([]);
});

describe('whether the whole suite runs is told without the specs as it is with them', () => {
	const probe = createProbe();

	test.each<[Plan['mode'], ChangeStatus, string]>([
		['full', 'M', 'crates/core/src/lib.rs'],
		['full', 'M', 'unknown-dir/file.txt'],
		['full', 'M', 'packages/@markuplint/html-spec/src/spec.a.json'],
		['full', 'D', 'packages/@markuplint/ml-core/src/gone.ts'],
		['full', 'D', 'scripts/gone.ts'],
		['full', 'M', '.github/workflows/test.yml'],
		['affected', 'M', 'packages/@markuplint/ml-core/src/index.ts'],
		['affected', 'D', 'packages/@markuplint/ml-core/src/gone.spec.ts'],
		['affected', 'M', 'scripts/js-native/index.ts'],
		['affected', 'M', 'test/fixture/001.html'],
		['affected', 'M', '.github/workflows/nightly.yml'],
		['affected', 'M', 'website/docs/index.md'],
	])('%s: %s %s', (mode, status, file) => {
		const changes = [{ status, path: file }];
		expect(plan(changes, probe).mode).toBe(mode);
		expect(wholeSuiteReason(changes) === null).toBe(mode === 'affected');
	});
});

describe('the command', () => {
	let root: string;

	// Out of the repository, where Node.js finds no `node_modules`: the job that runs it has installed nothing
	beforeAll(() => {
		root = mkdtempSync(path.join(tmpdir(), 'markuplint-shards-'));
		for (const directory of ['affected-tests', 'spec-citations']) {
			cpSync(path.resolve(import.meta.dirname, '..', directory), path.join(root, 'scripts', directory), {
				recursive: true,
			});
		}
		writeFileSync(path.join(root, 'package.json'), JSON.stringify({ type: 'module' }));
	});

	afterAll(() => {
		rmSync(root, { recursive: true, force: true });
	});

	const run = (input: string, ...args: readonly string[]) =>
		spawnSync(process.execPath, ['--experimental-strip-types', 'scripts/affected-tests/shards.ts', ...args], {
			cwd: root,
			encoding: 'utf8',
			input,
		});

	test('gives one for a selection', () => {
		expect(run('M\0README.md\0')).toMatchObject({ status: 0, stdout: 'shards=["1/1"]\n', stderr: '' });
	});

	test('gives three for the whole suite, and says why it runs', () => {
		expect(run('M\0README.md\0M\0yarn.lock\0')).toMatchObject({
			status: 0,
			stdout: 'shards=["1/3","2/3","3/3"]\n',
			stderr: 'Running every spec: yarn.lock can change any spec.\n',
		});
	});

	test('gives three when it is asked for the whole suite', () => {
		expect(run('', '--all')).toMatchObject({ status: 0, stdout: 'shards=["1/3","2/3","3/3"]\n', stderr: '' });
	});
});
