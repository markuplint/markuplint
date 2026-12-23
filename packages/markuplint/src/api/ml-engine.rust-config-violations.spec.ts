import type { Config, Violation } from '@markuplint/ml-config';

import path from 'node:path';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { MLEngine } from './ml-engine.js';

const nativeAddonIsBuilt = await import('@markuplint/core').then(
	mod => typeof mod.lintHtml === 'function',
	() => false,
);

const unreadableSpec = path.resolve(import.meta.dirname, '../../test/unreadable-spec/spec.json');

/** Lints on one engine; the Rust one must not have fallen back to the TypeScript one. */
const lint = async (sourceCode: string, config: Config, rust: boolean): Promise<readonly Violation[]> => {
	const stderr = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
	try {
		const file = await MLEngine.toMLFile({ sourceCode, name: 'a.html' });
		const engine = new MLEngine(file!, {
			noSearchConfig: true,
			locale: 'en',
			experimentalRustCore: rust,
			config,
		});
		const result = await engine.exec();
		expect(stderr.mock.calls.map(([chunk]) => String(chunk)).join('')).not.toContain('[experimental-rust-core]');
		return result?.violations ?? [];
	} finally {
		stderr.mockRestore();
	}
};

const summarize = (violations: readonly Violation[]) =>
	violations.map(v => `${v.line}:${v.col} ${v.severity} ${v.ruleId} ${v.message}`);

/**
 * A config set through the API is named by a number that counts up in the process, so each engine
 * of a pair has a different one in a message that names it.
 */
const withoutConfigNumber = (summary: readonly string[]) =>
	summary.map(line => line.replace(/ in \d+$/, ' in <config>'));

/**
 * The reason that the selector parser gives for a selector it cannot read is its wording, which a
 * release of it may change: a fixed expectation names the selector and not the reason. The two
 * engines are still compared with the reason, as they must say the same.
 */
const withoutReason = (summary: readonly string[]) =>
	summary.map(line => line.replace(/(Invalid selector: ".*?") \(.*\)/, '$1 (<reason>)'));

/**
 * The Rust engine reports what `MLCore#verify` reports of a config before it runs a rule: a rule
 * that is not found, and the errors of the config and of expanding the named rules.
 */
describe.skipIf(!nativeAddonIsBuilt)(
	'experimentalRustCore reports the config the way the TypeScript engine does',
	() => {
		afterEach(() => {
			vi.restoreAllMocks();
		});

		const source = '<div id="a"></div><div id="a"></div><img>';

		it.each([
			['a rule the config sets', { rules: { 'no-duplicate-id': true } }],
			['a deprecated rule name', { rules: { 'deprecated-attr': true } }],
			['a rule that does not exist', { rules: { 'no-such-rule': true } }],
			[
				'a rule that does not exist and a rule that does',
				{ rules: { 'no-such-rule': true, 'no-duplicate-id': true } },
			],
			[
				'a named node rule without a scope',
				{ nodeRules: [{ name: 'nosep', selector: 'p', rules: { 'no-duplicate-id': true } }] },
			],
			['a named rule group whose base rule is not found', { rules: { 'code-styles/no-such-base': true } }],
			['a plugin that the configuration still names', { plugins: ['no-such-plugin-xyz'] }],
			[
				'a namespace wildcard of a node rule that is not false',
				{ nodeRules: [{ selector: 'div', rules: { 'a11y/*': true } }] },
			],
			[
				'a namespace wildcard of a child node rule that is not false',
				{ childNodeRules: [{ selector: 'body', rules: { 'a11y/*': true } }] },
			],
			['a namespace wildcard that is false', { nodeRules: [{ selector: 'div', rules: { 'a11y/*': false } }] }],
			[
				'a namespace wildcard that is false and covers a named rule group',
				{
					rules: { 'x/dup': { rules: { 'no-duplicate-id': true } } },
					nodeRules: [{ selector: 'div', rules: { 'x/*': false } }],
				},
			],
			[
				'a namespace wildcard that is false and covers another namespace',
				{
					rules: { 'x/dup': { rules: { 'no-duplicate-id': true } } },
					nodeRules: [{ selector: 'div', rules: { 'y/*': false } }],
				},
			],
			['a namespaced key that is not a named rule group', { rules: { 'x/no-duplicate-id': true } }],
			[
				'a selector of a node rule that cannot be read',
				{ nodeRules: [{ selector: 'p[', rules: { 'no-duplicate-id': true } }] },
			],
			[
				'a selector of a child node rule that cannot be read',
				{ childNodeRules: [{ selector: 'p[', rules: { 'no-duplicate-id': true } }] },
			],
			[
				'a selector of a node rule that has :closest(), an unsupported pseudo-class',
				{ nodeRules: [{ selector: 'p:closest(section)', rules: { 'no-duplicate-id': true } }] },
			],
		] as const)('has the violations that the TypeScript engine has for %s', async (_name, config) => {
			const expected = await lint(source, config as Config, false);
			const actual = await lint(source, config as Config, true);

			expect(withoutConfigNumber(summarize(actual))).toStrictEqual(withoutConfigNumber(summarize(expected)));
		});

		it('reports a namespace wildcard that is not false once for each element the node rule matches', async () => {
			const config: Config = { nodeRules: [{ selector: 'div', rules: { 'a11y/*': true } }] };
			const message =
				'1:1 warning config-error Namespace wildcard "a11y/*" only accepts false; use a specific rule name for options';

			expect(summarize(await lint(source, config, false))).toStrictEqual([message, message]);
			expect(summarize(await lint(source, config, true))).toStrictEqual([message, message]);
		});

		it('disables the rules of a namespace for the elements a node rule with a wildcard that is false matches', async () => {
			const disabled: Config = {
				rules: { 'x/dup': { rules: { 'no-duplicate-id': true } } },
				nodeRules: [{ selector: 'div', rules: { 'x/*': false } }],
			};
			const kept: Config = { ...disabled, nodeRules: [{ selector: 'div', rules: { 'y/*': false } }] };

			for (const rust of [false, true]) {
				expect(summarize(await lint(source, disabled, rust))).toStrictEqual([]);
				expect((await lint(source, kept, rust)).map(v => v.ruleId)).toStrictEqual(['no-duplicate-id']);
			}
		});

		it('reports a rule that does not exist as not found', async () => {
			const config: Config = { rules: { 'no-such-rule': true } };

			expect(summarize(await lint(source, config, false))).toStrictEqual([
				'1:1 warning config-error Rule not found: no-such-rule',
			]);
			expect(summarize(await lint(source, config, true))).toStrictEqual([
				'1:1 warning config-error Rule not found: no-such-rule',
			]);
		});

		it('fails the document for a selector it cannot read as the TypeScript engine does, with no rule run', async () => {
			const config: Config = { nodeRules: [{ selector: 'p[', rules: { 'no-duplicate-id': true } }] };
			const expected = await lint(source, config, false);
			const actual = await lint(source, config, true);

			expect(withoutReason(summarize(expected))).toStrictEqual([
				'1:0 error parse-error Invalid selector: "p[" (<reason>) in the configuration',
			]);
			expect(summarize(actual)).toStrictEqual(summarize(expected));
		});

		it('fails the document for a selector that has :closest() as the TypeScript engine does, with no rule run', async () => {
			const config: Config = {
				nodeRules: [{ selector: 'p:closest(section)', rules: { 'no-duplicate-id': true } }],
			};
			const expected = await lint(source, config, false);
			const actual = await lint(source, config, true);

			expect(summarize(expected)).toStrictEqual([
				'1:0 error parse-error Unsupported pseudo :closest(section) selector. in the configuration',
			]);
			expect(summarize(actual)).toStrictEqual(summarize(expected));
		});

		it('does not fail a document with no element for a selector it cannot read, as the TypeScript engine does', async () => {
			const config: Config = { nodeRules: [{ selector: 'p[', rules: { 'no-duplicate-id': true } }] };
			const expected = await lint('<!-- c -->', config, false);
			const actual = await lint('<!-- c -->', config, true);

			expect(expected.map(v => v.ruleId)).not.toContain('parse-error');
			expect(withoutConfigNumber(summarize(actual))).toStrictEqual(withoutConfigNumber(summarize(expected)));
		});

		it.each([
			[' ', 'Unsupported selector:  '],
			['p &', 'Unsupported nested selector: p &'],
			['zz|p', 'The zz namespace is not supported'],
			[':is(:bad)', 'Unsupported pseudo :bad selector.'],
			['p::before', 'Unsupported pseudo ::before selector.'],
			[':model()', 'The content model category is empty'],
			[':model(nothing)', 'Unknown content model category: nothing'],
			[':role()', 'Unknown role in WAI-ARIA 1.3: '],
			[':role(nothing|1.2)', 'Unknown role in WAI-ARIA 1.2: nothing'],
			[':role(roletype)', 'The roletype role is abstract: no element has it (WAI-ARIA 1.3)'],
			[':role(button|9)', 'Unsupported ARIA version: 9'],
			[':aria(nothing)', 'Unsupported syntax: nothing'],
			[':display-size(1)', 'Unsupported syntax: 1'],
			[
				':heading(a)',
				'Invalid selector: ":heading(a)" (the argument of :heading() is a comma-separated list of integers)',
			],
		])('fails the document for the selector "%s" of a node rule and of a pretender', async (selector, reason) => {
			const configs: Config[] = [
				{ nodeRules: [{ selector, rules: { 'no-duplicate-id': true } }] },
				{ childNodeRules: [{ selector, rules: { 'no-duplicate-id': true } }] },
				{ rules: { 'no-duplicate-id': true }, pretenders: { data: [{ selector, as: 'button' }] } },
			];

			for (const config of configs) {
				for (const rust of [false, true]) {
					expect(summarize(await lint('<my-a></my-a>', config, rust))).toStrictEqual([
						`1:0 error parse-error ${reason} in the configuration`,
					]);
				}
			}
		});

		it('names the file that declares the component for the selector of a pretender that has one', async () => {
			const filePath = path.resolve('components/button.tsx:1:7');
			const config: Config = { pretenders: { data: [{ selector: ':role()', as: 'button', filePath }] } };

			for (const rust of [false, true]) {
				expect(
					(await lint('<my-a></my-a>', config, rust)).map(
						v => `${v.line}:${v.col} ${v.ruleId} ${v.message} [${v.raw}]`,
					),
				).toStrictEqual([`1:0 parse-error Unknown role in WAI-ARIA 1.3:  in ${filePath} [:role()]`]);
			}
		});

		it.each([
			[
				'selector',
				{ selector: ':role()' },
				'1:0 error parse-error Unknown role in WAI-ARIA 1.3:  in the configuration',
			],
			[
				'regexSelector',
				{ regexSelector: { nodeName: '/[/' } },
				expect.stringContaining('1:1 error config-error'),
			],
		])('fixes nothing when a %s of a node rule cannot be read', async (_name, matcher, expected) => {
			const config = {
				rules: { 'case-sensitive-tag-name': true },
				nodeRules: [{ ...matcher, rules: { 'no-duplicate-id': true } }],
			} as Config;

			for (const rust of [false, true]) {
				const file = await MLEngine.toMLFile({ sourceCode: '<DIV></DIV>', name: 'a.html' });
				const result = await new MLEngine(file!, {
					noSearchConfig: true,
					locale: 'en',
					experimentalRustCore: rust,
					fix: true,
					config,
				}).exec();
				expect(result?.fixedCode).toBe('<DIV></DIV>');
				expect(summarize(result!.violations)).toStrictEqual([expected]);
			}
		});

		it.each([
			['a name', { nodeName: '/[/' }, '/[/'],
			['an attribute name', { attrName: '/a(/' }, '/a(/'],
			['an attribute value', { attrName: 'id', attrValue: '/*/' }, '/*/'],
			['a combination', { nodeName: 'div', combination: { combinator: ':has(~)', nodeName: '/)/' } }, '/)/'],
		] as const)(
			'reports a regular expression that cannot be read in %s of a regexSelector, with no rule run',
			async (_name, regexSelector, literal) => {
				const config: Config = { nodeRules: [{ regexSelector, rules: { 'no-duplicate-id': true } }] };
				const expected = await lint(source, config, false);

				// The rest of the message is that of the JavaScript engine
				expect(
					summarize(expected).map(line => line.replace(/: Invalid regular expression: .*$/, '')),
				).toStrictEqual([`1:1 error config-error Invalid regular expression literal "${literal}"`]);
				expect(summarize(await lint(source, config, true))).toStrictEqual(summarize(expected));
			},
		);

		it.each([
			[
				'no-restricted-element',
				{ rules: { 'no-restricted-element': ['p['] } },
				'InvalidSelectorError: Invalid selector: "p["',
			],
			[
				'require-element',
				{ rules: { 'require-element': [':bad'] } },
				'InvalidSelectorError: Unsupported pseudo :bad selector.',
			],
			[
				'permitted-contents',
				{ rules: { 'permitted-contents': [{ tag: 'x-a', contents: [{ oneOrMore: ':bad' }] }] } },
				'InvalidSelectorError: Unsupported pseudo :bad selector.',
			],
			['class-naming', { rules: { 'class-naming': '/[/' } }, 'Invalid regular expression literal "/[/"'],
			[
				'no-event-handler-attr',
				{ rules: { 'no-event-handler-attr': { options: { ignore: '/[/' } } } },
				'Invalid regular expression literal "/[/"',
			],
			[
				'no-restricted-attr',
				{
					rules: {
						'no-restricted-attr': {
							options: { disallowAttrs: [{ name: 'title', value: { pattern: '/[/' } }] },
						},
					},
				},
				'Invalid regular expression literal "/[/"',
			],
		] as const)(
			'fails the document for an option of %s that cannot be read, and drops what the other rules report',
			async (_name, config, message) => {
				const html = '<div id="a" class="a" onclick="a" title="a"><i id="a"></i><x-a><i></i></x-a></div>';
				const withAnother = { rules: { 'no-duplicate-id': true, ...config.rules } } as Config;

				for (const [rust, ruleId] of [
					[false, '@markuplint/ml-core'],
					[true, '@markuplint/core'],
				] as const) {
					const violations = await lint(html, withAnother, rust);
					expect(violations).toHaveLength(1);
					// The engine that failed is named, and the TypeScript one adds its stack
					expect(violations[0]).toMatchObject({
						ruleId,
						severity: 'error',
						message: expect.stringContaining(message),
					});
				}
			},
		);

		// A spec that extends the data may hold what no engine can read, and the author of the document did not write it.
		// The TypeScript engine fails the file.
		it.each([
			[
				'a content model',
				{
					html: '<ul><div></div></ul><i id="a"></i><i id="a"></i>',
					rules: { 'permitted-contents': true, 'no-duplicate-id': true },
					expected: [
						'1:1 warning config-error Invalid selector: "li[" (<reason>) in the spec content model',
						'1:38 error no-duplicate-id The value of the "id" attribute is duplicated',
					],
				},
			],
			[
				'a content model category',
				{
					html: '<span><div></div></span><i id="a"></i><i id="a"></i>',
					rules: { 'permitted-contents': true, 'no-duplicate-id': true },
					expected: [
						'1:1 warning config-error Invalid selector: "b:not-a-pseudo-class" (<reason>) in the spec content model',
						'1:42 error no-duplicate-id The value of the "id" attribute is duplicated',
					],
				},
			],
			[
				'a condition of ARIA, which two rules read',
				{
					html: '<nav role="navigation"></nav><nav role="button"></nav><i id="a"></i><i id="a"></i>',
					rules: { 'no-redundant-role': true, 'permitted-roles': true, 'no-duplicate-id': true },
					expected: [
						'1:1 warning config-error Invalid selector: "nav:not-a-pseudo-class" (<reason>) in the spec ARIA condition',
						'1:72 error no-duplicate-id The value of the "id" attribute is duplicated',
					],
				},
			],
			[
				'the type of an attribute',
				{
					html: '<p title="a"></p><p dir="a"></p>',
					rules: { 'no-invalid-attr-value': true },
					expected: [
						'1:1 warning config-error Invalid regular expression literal "/[/" in the spec type of the "title" attribute',
						'1:26 error no-invalid-attr-value The "dir" attribute expects either "ltr", "rtl", "auto"',
					],
				},
			],
		])(
			'warns once of what it cannot read in %s of the spec, does not judge by it, and goes on',
			async (_name, { html, rules, expected }) => {
				const config = { specs: { '.*': unreadableSpec }, rules } as Config;

				expect(withoutReason(summarize(await lint(html, config, true)))).toStrictEqual(expected);
				expect((await lint(html, config, false)).map(v => v.ruleId)).toStrictEqual(['@markuplint/ml-core']);
			},
		);

		it('has the violations that the TypeScript engine has for a pretender with a selector it cannot read', async () => {
			const config: Config = { pretenders: [{ selector: 'My[', as: { element: 'button' } }] };
			const expected = await lint(source, config, false);
			const actual = await lint(source, config, true);

			expect(withoutReason(withoutConfigNumber(summarize(expected)))).toStrictEqual([
				'1:1 warning config-error Invalid selector: "My[" (<reason>) in <config>',
			]);
			expect(withoutConfigNumber(summarize(actual))).toStrictEqual(withoutConfigNumber(summarize(expected)));
		});
	},
);
