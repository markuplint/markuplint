import type { CLIOptions } from './bootstrap.js';

import { describe, test, expect } from 'vitest';

import { help } from './bootstrap.js';
import { getInvalidFlagMessages, parseFormatFlag, parseSeverityFlag } from './flag-values.js';

/** The flags as meow gives them when none is given */
const DEFAULTS = { maxCount: 0, maxWarnings: -1 };

function messagesOf(flags: Readonly<Record<string, unknown>>) {
	return getInvalidFlagMessages({ ...DEFAULTS, ...flags } as unknown as CLIOptions);
}

describe('parseSeverityFlag', () => {
	test.each([
		['error', 'error'],
		['warning', 'warning'],
		['INFO', 'info'],
		[' off ', 'off'],
	])('%j is %j', (value, expected) => {
		expect(parseSeverityFlag(value)).toBe(expected);
	});

	test.each([undefined, '', 'notice', 'of', false] as const)('%j is no severity', value => {
		expect(parseSeverityFlag(value)).toBeUndefined();
	});
});

describe('parseFormatFlag', () => {
	test.each([
		['JSON', 'json'],
		['simple', 'simple'],
		[' GitHub ', 'github'],
		['STANDARD', 'standard'],
	])('%j is %j', (value, expected) => {
		expect(parseFormatFlag(value)).toBe(expected);
	});

	test.each([undefined, '', 'nosuch', false] as const)('%j is no format', value => {
		expect(parseFormatFlag(value)).toBeUndefined();
	});
});

describe('getInvalidFlagMessages', () => {
	test.each([
		{},
		{ format: 'JSON' },
		{ format: ' simple ' },
		{ severityParseError: 'INFO', severityDeprecation: 'off' },
		{ maxCount: 10, maxWarnings: 0 },
		{ maxCount: 1.5, maxWarnings: -3 },
		{ showConfig: '' },
		{ showConfig: 'details' },
	])('nothing is told of %j', flags => {
		expect(messagesOf(flags)).toStrictEqual([]);
	});

	test.each(['nosuch', '', false])('--format %j', format => {
		expect(messagesOf({ format })).toStrictEqual([
			`--format does not accept "${format}", so the value is ignored. It accepts "JSON", "Simple", "GitHub" and "Standard".`,
		]);
	});

	test.each([
		['--severity-parse-error', { severityParseError: 'notice' }, 'notice'],
		['--severity-parse-error', { severityParseError: '' }, ''],
		['--severity-deprecation', { severityDeprecation: 'of' }, 'of'],
		['--severity-deprecation', { severityDeprecation: false }, 'false'],
	])('%s: %j', (name, flags, value) => {
		expect(messagesOf(flags)).toStrictEqual([
			`${name} does not accept "${value}", so the value is ignored. It accepts "error", "warning", "info" and "off".`,
		]);
	});

	test.each([
		['--max-count', { maxCount: Number.NaN }],
		['--max-warnings', { maxWarnings: Number.NaN }],
	])('%s with what is not a number', (name, flags) => {
		expect(messagesOf(flags)).toStrictEqual([`${name} accepts only a number, so the value is ignored.`]);
	});

	test.each(['detail', 'DETAILS', ' details ', false])('--show-config %j', showConfig => {
		expect(messagesOf({ showConfig })).toStrictEqual([
			`--show-config does not accept "${showConfig}", so the value is ignored. It accepts "details" or no value.`,
		]);
	});

	test('each invalid flag has a message of its own', () => {
		expect(messagesOf({ format: 'nosuch', maxWarnings: Number.NaN })).toStrictEqual([
			'--format does not accept "nosuch", so the value is ignored. It accepts "JSON", "Simple", "GitHub" and "Standard".',
			'--max-warnings accepts only a number, so the value is ignored.',
		]);
	});

	test.each([
		['--format', { format: '' }],
		['--severity-parse-error', { severityParseError: '' }],
		['--severity-deprecation', { severityDeprecation: '' }],
	])('the values that it names for %s are those of the help', (name, flags) => {
		const line = help.split('\n').find(line => line.trimStart().startsWith(name))!;
		const documented = /Supports? ([^.]*)\./.exec(line)![1]!.match(/"[^"]*"/g);
		const told = messagesOf(flags)[0]!
			.split('It accepts ')[1]!
			.match(/"[^"]*"/g);
		expect(told).toStrictEqual(documented);
	});
});
