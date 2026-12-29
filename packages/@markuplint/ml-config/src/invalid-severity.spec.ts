import type { Config } from './types.js';

import { describe, expect, test } from 'vitest';

import { omitInvalidSeverity, omitInvalidSeverityOptions } from './invalid-severity.js';
import { mergeConfig } from './merge-config.js';

/** A value of a file, which can be anything */
const written = (config: unknown) => config as Config;

const RULE = 'expected "error", "warning" or "info"';
const OPTION = 'expected "error", "warning", "info", "off", true or false';
const PARSE_ERROR = 'expected "error", "warning", "info", "off", true, false or an object with the codes as keys';

describe('where a severity is written', () => {
	const setting = { severity: 'warn', options: { a: 1 } };
	const rules = { x: setting };
	const cleaned = { x: { options: { a: 1 } } };

	test.each<[path: string, expected: string, config: unknown, result: unknown]>([
		['rules["x"].severity', RULE, { rules }, { rules: cleaned }],
		[
			'rules["a/b"].severity',
			RULE,
			{ rules: { 'a/b': { severity: 'warn', rules: {} } } },
			{ rules: { 'a/b': { rules: {} } } },
		],
		[
			'rules["a/b"].rules["x"].severity',
			RULE,
			{ rules: { 'a/b': { rules } } },
			{ rules: { 'a/b': { rules: cleaned } } },
		],
		[
			'nodeRules["p"].rules["x"].severity',
			RULE,
			{ nodeRules: [{ selector: 'p', rules }] },
			{ nodeRules: [{ selector: 'p', rules: cleaned }] },
		],
		[
			'nodeRules["a/b"].rules["x"].severity',
			RULE,
			{ nodeRules: [{ name: 'a/b', selector: 'p', rules }] },
			{ nodeRules: [{ name: 'a/b', selector: 'p', rules: cleaned }] },
		],
		[
			'nodeRules[{"nodeName":"/p/"}].rules["x"].severity',
			RULE,
			{ nodeRules: [{ selector: 'p' }, { regexSelector: { nodeName: '/p/' }, rules }] },
			{ nodeRules: [{ selector: 'p' }, { regexSelector: { nodeName: '/p/' }, rules: cleaned }] },
		],
		[
			'childNodeRules["p"].rules["x"].severity',
			RULE,
			{ childNodeRules: [{ selector: 'p', rules }] },
			{ childNodeRules: [{ selector: 'p', rules: cleaned }] },
		],
		[
			'overrides["*.vue"].rules["x"].severity',
			RULE,
			{ overrides: { '*.vue': { rules } } },
			{ overrides: { '*.vue': { rules: cleaned } } },
		],
		[
			'overrides["*.vue"].severity.deprecation',
			OPTION,
			{ overrides: { '*.vue': { severity: { deprecation: 'warn' } } } },
			{ overrides: { '*.vue': { severity: {} } } },
		],
		[
			'severity.parseError',
			PARSE_ERROR,
			{ severity: { parseError: 'warn', deprecation: 'off' } },
			{ severity: { deprecation: 'off' } },
		],
		[
			'severity.parseError["duplicate-attribute"]',
			OPTION,
			{ severity: { parseError: { 'duplicate-attribute': 'warn', 'nested-comment': 'off' } } },
			{ severity: { parseError: { 'duplicate-attribute': undefined, 'nested-comment': 'off' } } },
		],
		['severity.deprecation', OPTION, { severity: { deprecation: 'warn' } }, { severity: {} }],
		['severity', 'expected an object', { severity: 'warn' }, {}],
	])('%s', (path, expected, config, result) => {
		const before = structuredClone(config);
		const omitted = omitInvalidSeverity(written(config));
		expect(omitted.config).toStrictEqual(result);
		expect(omitted.invalid.map(({ message }) => message)).toStrictEqual([
			`Invalid severity: "warn" at ${path} (${expected})`,
		]);
		// The one that is given stays as it is, as others read it too
		expect(config).toStrictEqual(before);
	});

	test.each([[], ['error']])('an array is no object of the options: %j', (...severity) => {
		expect(omitInvalidSeverity(written({ severity }))).toStrictEqual({
			config: {},
			invalid: [
				{ message: 'Invalid severity: an array at severity (expected an object)', raw: '"severity": an array' },
			],
		});
		expect(omitInvalidSeverity(written({ severity: { parseError: severity } }))).toStrictEqual({
			config: { severity: {} },
			invalid: [
				{
					message: `Invalid severity: an array at severity.parseError (${PARSE_ERROR})`,
					raw: '"parseError": an array',
				},
			],
		});
	});

	test('two entries of one selector are told apart', () => {
		const entry = { selector: 'p', rules };
		const { invalid } = omitInvalidSeverity(written({ nodeRules: [entry, entry] }));
		expect(invalid.map(({ message }) => message)).toStrictEqual([
			`Invalid severity: "warn" at nodeRules["p"].rules["x"].severity (${RULE})`,
			`Invalid severity: "warn" at nodeRules["p" #2].rules["x"].severity (${RULE})`,
		]);
	});

	test('the glob of overrides is the one that is written', () => {
		const { invalid } = omitInvalidSeverity(written({ overrides: { '/a/*.vue': { rules } } }), glob =>
			glob.slice(3),
		);
		expect(invalid[0]?.message).toContain(' at overrides["*.vue"].rules["x"].severity ');
	});

	test('each place is told, though the rule and the value are the same', () => {
		const { invalid } = omitInvalidSeverity(written({ rules, nodeRules: [{ selector: 'p', rules }] }));
		expect(new Set(invalid.map(({ message }) => message)).size).toBe(2);
	});
});

describe('what is a severity', () => {
	test.each(['error', 'warning', 'info'])('%s of a rule', severity => {
		const config = written({ rules: { x: { severity } } });
		expect(omitInvalidSeverity(config)).toStrictEqual({ config, invalid: [] });
	});

	test.each([
		['Error', '"Error"'],
		['off', '"off"'],
		['', '""'],
		['"', String.raw`"\""`],
		[1, '1'],
		[true, 'true'],
		[['error'], 'an array'],
		[{}, 'an object'],
		[() => {}, 'a function'],
	])('%j of a rule is not', (severity, value) => {
		const { config, invalid } = omitInvalidSeverity(written({ rules: { x: { severity } } }));
		expect(config).toStrictEqual({ rules: { x: {} } });
		expect(invalid.map(({ message }) => message)).toStrictEqual([
			`Invalid severity: ${value} at rules["x"].severity (${RULE})`,
		]);
	});

	test.each(['error', 'warning', 'info', 'off', true, false])('%j of an option', severity => {
		const config = written({
			severity: { parseError: { 'nested-comment': severity }, deprecation: severity },
		});
		const omitted = omitInvalidSeverity(config);
		expect(omitted.config).toBe(config);
		expect(omitted.invalid).toStrictEqual([]);
	});
});

describe('null is "not set": it is taken out without a message', () => {
	test.each<[config: unknown, result: unknown]>([
		[{ severity: null }, {}],
		[{ severity: { parseError: null, deprecation: null } }, { severity: {} }],
		[
			{ severity: { parseError: { 'nested-comment': null } } },
			{ severity: { parseError: { 'nested-comment': undefined } } },
		],
		[
			{ rules: { x: { severity: null }, 'a/b': { severity: undefined, rules: {} } } },
			{ rules: { x: {}, 'a/b': { rules: {} } } },
		],
	])('%j', (config, result) => {
		expect(omitInvalidSeverity(written(config))).toStrictEqual({ config: result, invalid: [] });
	});
});

describe('a code whose severity is not valid has the one of the configuration below', () => {
	const parseError = { 'duplicate-attribute': 'warn', 'nested-comment': 'off' };
	const merge = (below: unknown, config: unknown) =>
		mergeConfig(omitInvalidSeverity(written(below)).config, omitInvalidSeverity(written(config)).config);

	test.each([
		['error', 'error'],
		[false, false],
		[{ 'duplicate-attribute': 'info' }, 'info'],
		[{ 'nested-comment': 'info' }, undefined],
		['warn', undefined],
		[undefined, undefined],
	])('%j', (below, severity) => {
		const { severity: merged } = merge({ severity: { parseError: below } }, { severity: { parseError } });
		expect(merged).toStrictEqual({
			parseError: { 'duplicate-attribute': severity, 'nested-comment': 'off' },
		});
	});

	test('through one that has it wrong as well', () => {
		const middle = { severity: { parseError: { 'duplicate-attribute': 'Error' } } };
		const { severity } = merge(merge({ severity: { parseError: 'info' } }, middle), { severity: { parseError } });
		expect(severity).toStrictEqual({ parseError: { 'duplicate-attribute': 'info', 'nested-comment': 'off' } });
	});

	test('in overrides, for the glob and over the configuration itself', () => {
		const overrides = { '*.vue': { severity: { parseError } } };
		const inGlob = merge({ overrides: { '*.vue': { severity: { parseError: 'info' } } } }, { overrides });
		expect(inGlob.overrides?.['*.vue']?.severity?.parseError).toStrictEqual({
			'duplicate-attribute': 'info',
			'nested-comment': 'off',
		});
		const config = merge({ overrideMode: 'merge', severity: { parseError: 'error' } }, { overrides });
		expect(mergeConfig(config, config.overrides!['*.vue']).severity?.parseError).toStrictEqual({
			'duplicate-attribute': 'error',
			'nested-comment': 'off',
		});
	});
});

test.each([
	{},
	{ rules: null, nodeRules: null, childNodeRules: null, overrides: null },
	{ rules: undefined, nodeRules: undefined, overrides: { '*.vue': null } },
	{ rules: { x: null, y: false, z: ['severity'], w: 'warn', v: { value: { severity: 'warn' } } } },
	{ rules: { 'a/b': { rules: { x: null } } } },
	{ nodeRules: [null, { selector: 'p' }, { selector: 'p', rules: null }] },
	{ rules: 'warn', nodeRules: 'warn' },
	{ rules: [{ severity: 'warn' }] },
	{ severity: { parseError: {} } },
	{ rules: { severity: true, x: { options: { severity: 'warn' } } } },
])('%j has none to take out, and is given back as it is', value => {
	const config = written(value);
	const omitted = omitInvalidSeverity(config);
	expect(omitted.config).toBe(config);
	expect(omitted.invalid).toStrictEqual([]);
});

test('the options alone', () => {
	const options = { parseError: 'warn', deprecation: 'info' } as never;
	const { options: valid, invalid } = omitInvalidSeverityOptions(options);
	expect(valid).toStrictEqual({ deprecation: 'info' });
	expect(invalid).toStrictEqual([
		{ message: `Invalid severity: "warn" at severity.parseError (${PARSE_ERROR})`, raw: '"parseError": "warn"' },
	]);
	expect(omitInvalidSeverityOptions()).toStrictEqual({ options: undefined, invalid: [] });
});
