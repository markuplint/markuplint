import type { Config } from '@markuplint/ml-config';

import { describe, expect, test } from 'vitest';

import { lint } from './api/lint.js';
import { setGlobal } from './global-settings.js';
import { mlTest } from './testing-tool/index.js';

setGlobal({
	locale: 'en',
});

const HTML = '<center>a</center>';

/** A value of a file, which can be anything */
const written = (config: unknown) => config as Config;

async function verify(config: unknown, html = HTML) {
	const { violations } = await mlTest(html, written(config));
	return violations.map(({ ruleId, severity }) => [ruleId, severity]);
}

const reported = ['config-error', 'warning'];

/**
 * A violation with another severity is in no count of errors and warnings, so a run would pass with it.
 */
describe('a severity that is not one is reported, and the default one is used', () => {
	const rule = { 'no-obsolete-element': { severity: 'warn' } };
	const violation = ['no-obsolete-element', 'error'];

	test.each([
		['rules', { rules: rule }],
		['nodeRules', { nodeRules: [{ selector: 'center', rules: rule }] }],
		[
			'childNodeRules',
			{ rules: { 'no-obsolete-element': false }, childNodeRules: [{ selector: 'div', rules: rule }] },
			'<div><center>a</center></div>',
		],
	])('%s', async (_, config, html?: string) => {
		expect(await verify(config, html)).toStrictEqual([reported, violation]);
	});

	test('a named rule group', async () => {
		const group = { severity: 'warn', rules: { 'no-obsolete-element': true } };
		expect(await verify({ rules: { 'a/b': group } })).toStrictEqual([reported, violation]);
	});

	test('a rule whose default is a warning', async () => {
		const rules = { 'no-hardcoded-id': { severity: 'Error' } };
		expect(await verify({ rules }, '<p id="a">a</p>')).toStrictEqual([reported, ['no-hardcoded-id', 'warning']]);
	});

	test('over a `false` of the configuration that is extended, the rule is on', async () => {
		const extended = { rules: { 'no-obsolete-element': false } };
		const [result] = await lint([{ sourceCode: HTML, name: 'a.html' }], {
			defaultConfig: extended,
			config: written({ rules: rule }),
			noSearchConfig: true,
		});
		expect(result?.violations.map(({ ruleId, severity }) => [ruleId, severity])).toStrictEqual([
			reported,
			violation,
		]);
	});

	test('null is "not set", and is not reported', async () => {
		expect(await verify({ rules: { 'no-obsolete-element': { severity: null } } })).toStrictEqual([violation]);
	});
});

describe('the options of severity', () => {
	const DUPLICATE = '<p class="a" class="b">a</p>';

	test('parseError: the errors that have a code stay off', async () => {
		expect(await verify({ severity: { parseError: 'warn' } }, DUPLICATE)).toStrictEqual([reported]);
	});

	test('null is "not set"', async () => {
		expect(await verify({ severity: { parseError: null } }, DUPLICATE)).toStrictEqual([]);
	});

	test('deprecation: the notice keeps its default', async () => {
		const config = { severity: { deprecation: 'warn' }, rules: { 'required-attr': true } };
		expect(await verify(config, '<p>a</p>')).toStrictEqual([reported, ['rule-deprecation', 'warning']]);
	});

	test('of the API: that of the configuration applies, and the first file alone has the report', async () => {
		const results = await lint(
			[
				{ sourceCode: DUPLICATE, name: 'a.html' },
				{ sourceCode: DUPLICATE, name: 'b.html' },
			],
			{
				config: { severity: { parseError: 'info' } },
				severity: { parseError: 'warn' as never },
				noSearchConfig: true,
			},
		);
		expect(
			results.map(({ violations }) => violations.map(({ ruleId, severity }) => [ruleId, severity])),
		).toStrictEqual([[['parse-error', 'info'], reported], [['parse-error', 'info']]]);
		expect(results[0]!.violations[1]!.message).toBe(
			'Invalid severity: "warn" at severity.parseError (expected "error", "warning", "info", "off", true, false or an object with the codes as keys) in the options',
		);
	});

	test('of the API: a code that is not valid has the severity of the configuration', async () => {
		const [result] = await lint([{ sourceCode: DUPLICATE, name: 'a.html' }], {
			config: { severity: { parseError: 'info' } },
			severity: { parseError: { 'duplicate-attribute': 'warn' as never } },
			noSearchConfig: true,
		});
		expect(result?.violations.map(({ ruleId, severity }) => [ruleId, severity])).toStrictEqual([
			['parse-error', 'info'],
			reported,
		]);
	});

	test('a file that cannot be parsed has the report too', async () => {
		const [result] = await lint([{ sourceCode: 'const a = <div', name: 'a.jsx' }], {
			config: { parser: { '\\.jsx$': '@markuplint/jsx-parser' }, severity: { parseError: 'warn' as never } },
			noSearchConfig: true,
		});
		expect(result?.violations.map(({ ruleId, severity }) => [ruleId, severity])).toStrictEqual([
			['parse-error', 'error'],
			reported,
		]);
	});

	test('the option that holds it is named', async () => {
		const wrong = { severity: { deprecation: 'warn' as never } };
		const [result] = await lint([{ sourceCode: '<p>a</p>', name: 'a.html' }], {
			config: wrong,
			defaultConfig: { ...wrong },
			noSearchConfig: true,
		});
		expect(result?.violations.map(({ message }) => message.replace(/^.* in /, ''))).toStrictEqual([
			'the option "defaultConfig"',
			'the option "config"',
		]);
	});

	test('a selector that stops the document is reported once, and the severity as well', async () => {
		const nodeRules = [{ selector: 'div:hover', rules: { 'no-obsolete-element': { severity: 'warn' } } }];
		const [result] = await lint([{ sourceCode: '<p>a</p>', name: 'a.html' }], {
			config: written({ nodeRules }),
			noSearchConfig: true,
		});
		expect(result?.violations.map(({ ruleId, severity }) => [ruleId, severity])).toStrictEqual([
			['parse-error', 'error'],
			reported,
		]);
	});

	test.each(['off', false] as const)(
		'with parseError: %j, a selector that stops the document is a config-error',
		async parseError => {
			const [result] = await lint([{ sourceCode: '<p>a</p>', name: 'a.html' }], {
				config: { severity: { parseError }, nodeRules: [{ selector: 'div:hover', rules: {} }] },
				noSearchConfig: true,
			});
			expect(result?.violations.map(({ ruleId, severity }) => [ruleId, severity])).toStrictEqual([reported]);
		},
	);
});
