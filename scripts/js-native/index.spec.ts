/**
 * Runs the script as `yarn build:js-native` does, in a copy: it writes into the repository that it is in, and what it says
 * depends on what has been built there.
 */
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, expect, test } from 'vitest';

import manifest from '../../package.json' with { type: 'json' };

import { builtFiles } from './targets.ts';

const REPOSITORY = path.resolve(import.meta.dirname, '../..');
const [, ...COMMAND] = manifest.scripts['build:js-native'].split(' ');

let root: string;
let from: string;

beforeEach(() => {
	root = mkdtempSync(path.join(tmpdir(), 'markuplint-build-js-native-'));
	cpSync(path.join(REPOSITORY, 'scripts/js-native'), path.join(root, 'scripts/js-native'), { recursive: true });
	// Not that of the repository: Deno warns on the standard error of a workspace in it that is not here
	writeFileSync(path.join(root, 'package.json'), JSON.stringify({ type: 'module' }));
	from = path.join(root, 'from');
	for (const file of builtFiles()) {
		mkdirSync(path.join(root, path.dirname(file)), { recursive: true });
		const built = path.join(from, path.basename(path.dirname(file)), path.basename(file));
		mkdirSync(path.dirname(built), { recursive: true });
		writeFileSync(built, '');
	}
});

afterEach(() => {
	rmSync(root, { recursive: true, force: true });
});

const run = (...args: readonly string[]) =>
	spawnSync(process.execPath, [...COMMAND, ...args], { cwd: root, encoding: 'utf8' });

test('`--check` fails until `--from` has put the code into the packages', () => {
	expect(run('--check')).toMatchObject({
		status: 1,
		stderr: expect.stringContaining(`Not built:\n${builtFiles().join('\n')}\n`),
	});
	expect(run('--from', 'from')).toMatchObject({ status: 0, stderr: '' });
	expect(run('--check')).toMatchObject({ status: 0, stderr: '' });
});

test('`--partial` lets `--from` take what is there, which `--check` does not accept', () => {
	rmSync(path.join(from, 'js-native-wasm32'), { recursive: true });
	expect(run('--from', 'from')).toMatchObject({ status: 1, stderr: expect.stringContaining(' lacks:\n') });
	expect(run('--from', 'from', '--partial')).toMatchObject({ status: 0, stderr: '' });
	expect(run('--check')).toMatchObject({
		status: 1,
		stderr: expect.stringContaining('Not built:\npackages/@markuplint/js-native-wasm32/markuplint.wasm\n'),
	});
});

test.each([[['--partial']], [['--partial', '--check']], [['--partial', '--target', 'wasm32-unknown-unknown']]])(
	'`--partial` without `--from` is not passed over: %s',
	args => {
		expect(run(...args)).toMatchObject({
			status: 1,
			stderr: expect.stringContaining('`--partial` is for `--from`\n'),
		});
	},
);

test.each([
	['--target, --from, --check', ['--check', '--from', 'from', '--target', 'wasm32-unknown-unknown']],
	['--from, --check', ['--from', 'from', '--check']],
	['--target, --from', ['--built', '--from', 'from']],
])('no option is passed over without a word: %s', (names, args) => {
	expect(run(...args)).toMatchObject({
		status: 1,
		stderr: expect.stringContaining(`Give one of them at a time: ${names}\n`),
	});
	expect(builtFiles().filter(file => existsSync(path.join(root, file)))).toStrictEqual([]);
});

test('it says what there is a package for', () => {
	const { status, stderr } = run('--target', 'riscv64gc-unknown-linux-gnu');
	expect(status).toBe(1);
	expect(/There is no package for .+/.exec(stderr)?.[0]).toMatchInlineSnapshot(
		`"There is no package for riscv64gc-unknown-linux-gnu. Build \`wasm32-unknown-unknown\` for it, or one of: aarch64-apple-darwin, x86_64-apple-darwin, aarch64-unknown-linux-gnu, aarch64-unknown-linux-musl, x86_64-unknown-linux-gnu, x86_64-unknown-linux-musl, aarch64-pc-windows-msvc, x86_64-pc-windows-msvc"`,
	);
});
