/**
 * An installation without the native code of the JSX parser is not an error of the source: a `parse-error` can be turned
 * off, and then no JSX would be linted and nobody would be told. Nor is it lost on the way out.
 */
import path from 'node:path';

import { execa } from '@markuplint/test-tools';
import { expect, test } from 'vitest';

import { lint } from './api/lint.js';

const FIXTURE = path.resolve(import.meta.dirname, '../test/native-code-error');
const FILE = path.join(FIXTURE, 'a.jsx');
const CONFIG = path.join(FIXTURE, 'config.json');
const MESSAGE = 'markuplint cannot load its native code';

test('the API throws it', async () => {
	await expect(lint([FILE], { configFile: CONFIG, noSearchConfig: true })).rejects.toThrow(
		expect.objectContaining({ name: 'NativeCodeError', message: MESSAGE }),
	);
});

test('the CLI fails, and writes the message to the error output', async () => {
	const { stdout, stderr, exitCode } = await execa(
		path.resolve(import.meta.dirname, '../bin/markuplint.mjs'),
		[FILE, '--config', CONFIG, '--no-search-config', '--format', 'JSON'].map(value =>
			value.replaceAll('\\', '\\\\'),
		),
		{ reject: false },
	);
	expect(exitCode).toBe(1);
	expect(stderr).toContain(MESSAGE);
	expect(stdout).toBe('');
});
