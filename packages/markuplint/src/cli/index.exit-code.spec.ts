// One of the `index*.spec.ts` that hold the CLI specs by topic; `index.spec.ts` says why.
// The exit decision across formats and flags is covered in-process by `command.spec.ts`;
// this spawns the binary once to cover the path from `command()` to the process exit code.
import path from 'node:path';

import { execa } from '@markuplint/test-tools';
import { describe, test, expect } from 'vitest';

const entryFilePath = path.resolve(import.meta.dirname, '../../bin/markuplint.mjs');

const escape = (path: string) => path.replaceAll('\\', '\\\\'); // For Windows

describe('--format JSON exit code', () => {
	test('--no-allow-warnings exits with 1 and still prints the warnings as JSON', async () => {
		const fixtureDir = path.resolve(import.meta.dirname, '../../test/exit-code');
		const targetFilePath = path.join(fixtureDir, 'fragment.html');

		const { stdout, stderr, exitCode } = await execa(
			entryFilePath,
			[
				escape(targetFilePath),
				'--config',
				escape(path.join(fixtureDir, 'warning.json')),
				'--no-search-config',
				'--format',
				'JSON',
				'--no-allow-warnings',
			],
			{ reject: false, env: { LANG: 'en' } },
		);
		expect(JSON.parse(stdout)).toStrictEqual([
			{
				severity: 'warning',
				message: 'It is hard-coded',
				line: 1,
				col: 6,
				raw: 'id="fixed"',
				ruleId: 'no-hardcoded-id',
				filePath: targetFilePath,
			},
		]);
		expect(stderr).toBe('');
		expect(exitCode).toBe(1);
	});
});

describe('a severity of the configuration that is not one', () => {
	const fixtureDir = path.resolve(import.meta.dirname, '../../test/exit-code');
	const run = (target: string, config: string, ...flags: readonly string[]) =>
		execa(
			entryFilePath,
			[
				escape(path.join(fixtureDir, target)),
				'--config',
				escape(path.join(fixtureDir, config)),
				'--no-search-config',
				...flags,
			],
			{ reject: false, env: { LANG: 'en' } },
		);

	test.each(['invalid-severity-name.json', 'invalid-severity-case.json'])(
		'%s: the severity of the violation is the default one, an error',
		async config => {
			const { stderr, exitCode } = await run('obsolete.html', config, '--format', 'GitHub');
			expect(stderr).toMatch(/^::error .*\(no-obsolete-element\)$/m);
			expect(stderr).toMatch(/^::warning .*Invalid severity.*\(config-error\)$/m);
			expect(exitCode).toBe(1);
		},
	);

	test.each([
		[[], 0],
		[['--no-allow-warnings'], 1],
		[['--max-warnings', '0'], 1],
	])('without a violation, the report of it counts as a warning: %j', async (flags, expected) => {
		const { exitCode } = await run('fragment.html', 'invalid-severity-name.json', ...flags);
		expect(exitCode).toBe(expected);
	});

	test('--show-config details has the message, as the value is not in the configuration', async () => {
		const { stdout } = await run('fragment.html', 'invalid-severity-name.json', '--show-config', 'details');
		expect(JSON.parse(stdout)).toMatchObject({
			computedConfig: { rules: { 'no-obsolete-element': {} } },
			errors: [
				{
					message: expect.stringContaining(
						'Invalid severity: "warn" at rules["no-obsolete-element"].severity',
					),
					filePath: path.join(fixtureDir, 'invalid-severity-name.json'),
				},
			],
		});
	});

	test('--show-config tells it on STDERR, and STDOUT has the configuration alone', async () => {
		const { exitCode, stdout, stderr } = await run('fragment.html', 'invalid-severity-name.json', '--show-config');
		expect(JSON.parse(stdout)).toMatchObject({ rules: { 'no-obsolete-element': {} } });
		expect(stderr).toContain('Warning: Invalid severity: "warn" at rules["no-obsolete-element"].severity');
		expect(exitCode).toBe(0);
	});
});
