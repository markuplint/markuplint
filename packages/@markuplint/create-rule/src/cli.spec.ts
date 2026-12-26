import { mkdir, mkdtemp, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { execa } from '@markuplint/test-tools';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';

const entryFilePath = path.resolve(import.meta.dirname, '../bin/create-rule.mjs');

// The command looks for the repository of markuplint from the working directory up, and writes the rule into it. This
// one has what it looks for and nothing else, so that nothing is written into the real one.
let repositoryDir: string;
let rulesDir: string;

beforeAll(async () => {
	repositoryDir = await realpath(await mkdtemp(path.join(os.tmpdir(), 'create-rule-cli-')));
	rulesDir = path.join(repositoryDir, 'packages', '@markuplint', 'rules', 'src');
	await mkdir(rulesDir, { recursive: true });
	await writeFile(path.join(repositoryDir, 'package.json'), JSON.stringify({ name: 'markuplint-packages' }));
});

afterAll(async () => {
	await rm(repositoryDir, { recursive: true, force: true, maxRetries: 3 });
});

const createCoreRule = (ruleName: string, severity: string) =>
	execa(entryFilePath, ['-p', 'core', '-r', ruleName, '-d', 'Description', '-c', 'a11y', '-s', severity], {
		cwd: repositoryDir,
		reject: false,
	});

describe('--severity', () => {
	test.each(['error', 'warning', 'info'])('a core rule is created with the severity %s', async severity => {
		const ruleName = `no-${severity}`;
		const { exitCode, stderr } = await createCoreRule(ruleName, severity);
		expect(stderr).toBe('');
		expect(exitCode).toBe(0);
		const index = await readFile(path.join(rulesDir, ruleName, 'index.ts'), 'utf8');
		// The output is formatted by Prettier, which picks the quote
		expect(index).toMatch(new RegExp(`defaultSeverity: ["']${severity}["'],`));
	});

	test('a value that is no severity is refused with the ones that are', async () => {
		const { exitCode, stderr } = await createCoreRule('no-notice', 'notice');
		expect(stderr).toContain('Invalid --severity "notice". Must be one of: error, warning, info');
		expect(exitCode).toBe(1);
		expect(await readdir(rulesDir)).not.toContain('no-notice');
	});
});
