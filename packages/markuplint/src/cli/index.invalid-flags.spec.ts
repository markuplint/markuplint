// One of the `index*.spec.ts` that hold the CLI specs by topic; `index.spec.ts` says why.
import path from 'node:path';

import { execa } from '@markuplint/test-tools';
import { describe, test, expect } from 'vitest';

const entryFilePath = path.resolve(import.meta.dirname, '../../bin/markuplint.mjs');
const fixtureDir = path.resolve(import.meta.dirname, '../../test');

const escape = (path: string) => path.replaceAll('\\', '\\\\'); // For Windows

/** Runs the CLI on a file of `test/` with a configuration of it */
function lint(config: string, target: string, ...args: readonly string[]) {
	const configPath = escape(path.join(fixtureDir, config));
	return execa(
		entryFilePath,
		[
			'--no-color',
			'--no-search-config',
			'--config',
			configPath,
			...args,
			...target.split(' ').map(file => escape(path.join(fixtureDir, file))),
		],
		{ reject: false },
	);
}

/** Runs the CLI on a file that has one warning and no error */
function run(...args: readonly string[]) {
	return lint('exit-code/warning.json', 'exit-code/fragment.html', ...args);
}

describe('a value that a flag does not accept', () => {
	test.each([
		['--severity-parse-error', 'notice', 'exit-code/warning.json', 'exit-code/fragment.html'],
		// The configuration has deprecated names of rules, whose notices would be gone with `off`
		['--severity-deprecation', 'of', 'config-error-dedupe/config.json', 'config-error-dedupe/clean-1.html'],
		['--format', 'nosuch', 'exit-code/warning.json', 'exit-code/fragment.html'],
	])('%s %s is told on STDERR, and the run goes on as without it', async (flag, value, config, target) => {
		const [without, { exitCode, stdout, stderr }] = await Promise.all([
			lint(config, target),
			lint(config, target, flag, value),
		]);
		const [first, ...rest] = stderr.split('\n');
		expect(first).toContain(`Warning: ${flag} does not accept "${value}", so the value is ignored. It accepts `);
		expect(rest.join('\n')).toBe(without.stderr);
		expect(without.stderr).not.toBe('');
		expect(stdout).toBe(without.stdout);
		expect(exitCode).toBe(without.exitCode);
	});

	test('--max-warnings abc is told, and sets no limit', async () => {
		const { exitCode, stderr } = await run('--max-warnings', 'abc');
		expect(stderr.split('\n')[0]).toBe('Warning: --max-warnings accepts only a number, so the value is ignored.');
		expect(stderr).toContain('1 warning');
		expect(exitCode).toBe(0);
	});

	test('--max-count abc is told once for all the files, and sets no limit', async () => {
		const files = 'max-count/a.html max-count/b.html';
		const [without, { exitCode, stderr }] = await Promise.all([
			lint('max-count/config.json', files),
			lint('max-count/config.json', files, '--max-count', 'abc'),
		]);
		const [first, ...rest] = stderr.split('\n');
		expect(first).toBe('Warning: --max-count accepts only a number, so the value is ignored.');
		expect(rest.join('\n')).toBe(without.stderr);
		expect(without.stderr).toMatch(/ [2-9] problems /);
		expect(exitCode).toBe(without.exitCode);
	});

	test('a fatal parse error stays an error with --severity-parse-error notice', async () => {
		const { exitCode, stderr } = await execa(
			entryFilePath,
			[
				'--no-color',
				'--severity-parse-error',
				'notice',
				escape(path.resolve(import.meta.dirname, '../../../../test/fixture/pug/004.pug')),
			],
			{ reject: false },
		);
		expect(stderr).toContain('Warning: --severity-parse-error does not accept "notice"');
		expect(stderr).toContain('error: ');
		expect(exitCode).toBe(1);
	});

	test('--show-config=detail is told, and STDOUT has the configuration alone', async () => {
		const [without, { exitCode, stdout, stderr }] = await Promise.all([
			run('--show-config='),
			run('--show-config=detail'),
		]);
		expect(stderr).toBe(
			'Warning: --show-config does not accept "detail", so the value is ignored. It accepts "details" or no value.',
		);
		expect(stdout).toBe(without.stdout);
		expect(exitCode).toBe(0);
	});

	test('STDOUT of --format JSON has the report alone', async () => {
		const { exitCode, stdout, stderr } = await run('--format', 'JSON', '--max-count', 'abc');
		expect(stderr).toBe('Warning: --max-count accepts only a number, so the value is ignored.');
		expect(JSON.parse(stdout)).toHaveLength(1);
		expect(exitCode).toBe(0);
	});

	test.each([
		['--no-format', '--format'],
		['--no-severity-parse-error', '--severity-parse-error'],
		['--no-severity-deprecation', '--severity-deprecation'],
	])('%s does not end the run', async (negated, flag) => {
		const { exitCode, stderr } = await run(negated);
		expect(stderr).toContain(`Warning: ${flag} does not accept "false"`);
		expect(stderr).toContain('1 warning');
		expect(exitCode).toBe(0);
	});

	test('it is told once with --search', async () => {
		const { exitCode, stderr } = await run('--search', '#fixed', '--format', 'nosuch');
		expect(stderr.match(/does not accept/g)).toHaveLength(1);
		expect(exitCode).toBe(0);
	});

	test('it is told once with the standard input', async () => {
		const { exitCode, stderr } = await execa(
			entryFilePath,
			[
				'--no-color',
				'--config',
				escape(path.join(fixtureDir, 'exit-code/warning.json')),
				'--format',
				'nosuch',
				'-',
			],
			{
				reject: false,
				input: '<div id="fixed"></div>',
			},
		);
		expect(stderr.match(/does not accept/g)).toHaveLength(1);
		expect(stderr).toContain('1 warning');
		expect(exitCode).toBe(0);
	});
});

test('accepted values are not told, whatever their case and the white space around them are', async () => {
	const args = ['--max-warnings', '5', '--severity-parse-error', 'INFO'];
	const [simple, padded] = await Promise.all([
		run('--format', 'simple', ...args),
		run('--format', ' Simple ', ...args),
	]);
	expect(simple.stderr).not.toContain('Warning:');
	expect(padded.stderr).toBe(simple.stderr);
});
