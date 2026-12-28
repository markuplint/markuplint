import type { CLIOptions } from '../cli/bootstrap.js';

import stripAnsi from 'strip-ansi';
import { expect, test } from 'vitest';

import { simpleReporter } from './simple-reporter.js';

test('the names of the rules are in one column whatever the characters of the messages are', () => {
	const violation = { severity: 'error', line: 1, col: 1, raw: '', ruleId: 'the-rule' } as const;
	const lines = simpleReporter(
		{
			filePath: 'file.html',
			sourceCode: '',
			fixedCode: '',
			status: 'processed',
			violations: ['abcdef', 'é→', '日本', '😀'].map(message => ({ ...violation, message })),
		},
		{} as CLIOptions,
	);
	expect(lines.slice(1).map(line => stripAnsi(line))).toStrictEqual([
		'  1:1 ✖  abcdef the-rule ',
		'  1:1 ✖  é→     the-rule ',
		'  1:1 ✖  日本   the-rule ',
		'  1:1 ✖  😀     the-rule ',
	]);
});
