import type { MLCoreParams } from './ml-core.js';
import type { Config } from '@markuplint/ml-config';
import type { MLMLSpec } from '@markuplint/ml-spec';

import spec from '@markuplint/html-spec';
import { parser } from '@markuplint/jsx-parser';
import { describe, test, expect } from 'vitest';

import { convertRuleset } from './convert-ruleset.js';
import { MLCore } from './ml-core.js';
import { createRule } from './ml-rule/create-test-rule.js';
import { createTestDocument } from './test/index.js';

/** A rule that reports every element */
const rule = createRule<boolean>({
	name: 'x',
	defaultSeverity: 'error',
	async verify({ document, report }) {
		await document.walkOn('Element', el => {
			report({ scope: el, message: 'found' });
		});
	},
});

/** A rule that reports every element with a fix that inserts the text of its option */
const fixing = createRule<boolean, { text: string }>({
	name: 'y',
	defaultSeverity: 'error',
	defaultOptions: { text: 'a' },
	async verify({ document, report }) {
		await document.walkOn('Element', el => {
			report({
				scope: el,
				message: 'found',
				fix: fixer => fixer.replaceRange([el.startOffset, el.startOffset], el.rule.options.text),
			});
		});
	},
});

async function verifyWith(sourceCode: string, config: Config, options: { fix: boolean }) {
	const params: MLCoreParams = {
		parser,
		sourceCode,
		ruleset: convertRuleset(config),
		rules: [rule, fixing],
		locale: { locale: 'en' },
		schemas: [spec as unknown as MLMLSpec, {}],
		ruleCommonSettings: {},
		parserOptions: {},
		severity: {},
		pretenders: [],
		filename: 'test.tsx',
	};
	return (await new MLCore(params).verify(options)).violations;
}

async function verify(sourceCode: string, config: Config) {
	const params: MLCoreParams = {
		parser,
		sourceCode,
		ruleset: convertRuleset(config),
		rules: [rule],
		locale: { locale: 'en' },
		schemas: [spec as unknown as MLMLSpec, {}],
		ruleCommonSettings: {},
		parserOptions: {},
		severity: {},
		pretenders: [],
		filename: 'test.tsx',
	};
	return (await new MLCore(params).verify()).violations.map(v => v.raw);
}

describe('a selector of `nodeRules` that the markup does not decide', () => {
	const on: Config = { rules: { x: true }, nodeRules: [{ selector: '[data-k="x"]', rules: { x: false } }] };
	const off: Config = { rules: { x: false }, nodeRules: [{ selector: '[data-k="x"]', rules: { x: true } }] };

	test('is met: the element is read with the rule that the selector sets', async () => {
		expect(await verify('<div data-k="x"></div>', on)).toStrictEqual([]);
		expect(await verify('<div data-k="x"></div>', off)).toStrictEqual(['<div data-k="x">']);
	});

	test('is not met: the element is read with the rule that the configuration sets', async () => {
		expect(await verify('<div data-k="y"></div>', on)).toStrictEqual(['<div data-k="y">']);
		expect(await verify('<div data-k="y"></div>', off)).toStrictEqual([]);
	});

	test('a value that is known only when it is rendered: only what the rule reports with and without it is reported', async () => {
		expect(await verify('<div data-k={k}></div>', on)).toStrictEqual([]);
		expect(await verify('<div data-k={k}></div>', off)).toStrictEqual([]);
	});

	test('an attribute that a spread attribute may set: only what the rule reports with and without it is reported', async () => {
		expect(await verify('<div {...props}></div>', on)).toStrictEqual([]);
		expect(await verify('<div {...props}></div>', off)).toStrictEqual([]);
	});

	test('only the element for which the selector is not decided is read both ways', async () => {
		expect(await verify('<><div data-k={k}></div><p></p></>', on)).toStrictEqual(['<>', '<p>']);
	});
});

describe('a selector of `childNodeRules` that the markup does not decide', () => {
	test('the children are read with and without the rule that it sets', async () => {
		const config: Config = {
			rules: { x: true },
			childNodeRules: [{ selector: '[data-k="x"]', rules: { x: false } }],
		};
		expect(await verify('<div data-k={k}><p></p></div>', config)).toStrictEqual(['<div data-k={k}>']);
		expect(await verify('<div data-k="x"><p></p></div>', config)).toStrictEqual(['<div data-k="x">']);
		expect(await verify('<div data-k="y"><p></p></div>', config)).toStrictEqual(['<div data-k="y">', '<p>']);
	});
});

describe('what both readings report', () => {
	test('a violation whose severity differs between the readings is not reported', async () => {
		const config: Config = {
			rules: { x: true },
			nodeRules: [{ selector: '[data-k="x"]', rules: { x: { severity: 'warning' } } }],
		};
		expect(await verify('<div data-k="y"></div>', config)).toStrictEqual(['<div data-k="y">']);
		expect(await verify('<div data-k={k}></div>', config)).toStrictEqual([]);
	});

	test('a violation is kept with its fix when both readings give the same one, and without it when they differ', async () => {
		const same: Config = {
			rules: { y: { value: true, options: { text: 'a' } } },
			nodeRules: [{ selector: '[data-k="x"]', rules: { y: { value: true, options: { text: 'a' } } } }],
		};
		const differ: Config = {
			rules: { y: { value: true, options: { text: 'a' } } },
			nodeRules: [{ selector: '[data-k="x"]', rules: { y: { value: true, options: { text: 'b' } } } }],
		};
		const code = '<div data-k={k}></div>';
		const kept = await verifyWith(code, same, { fix: true });
		expect(kept.map(v => v.fix?.edits.length)).toStrictEqual([1]);
		const dropped = await verifyWith(code, differ, { fix: true });
		expect(dropped.map(v => [v.raw, v.fix])).toStrictEqual([['<div data-k={k}>', undefined]]);
	});

	test('the mapping of the document is the one of the first reading after the verification', async () => {
		const config: Config = {
			rules: { x: true },
			nodeRules: [{ selector: '[data-k="x"]', rules: { x: false } }],
		};
		const params: MLCoreParams = {
			parser,
			sourceCode: '<div data-k={k}></div>',
			ruleset: convertRuleset(config),
			rules: [rule],
			locale: { locale: 'en' },
			schemas: [spec as unknown as MLMLSpec, {}],
			ruleCommonSettings: {},
			parserOptions: {},
			severity: {},
			pretenders: [],
			filename: 'test.tsx',
		};
		const core = new MLCore(params);
		await core.verify();
		const document = core.document;
		if (document instanceof Error) {
			throw document;
		}
		expect(document.nodeList.map(node => node.rules.x)).toStrictEqual([true]);
		expect((await core.verify()).violations).toStrictEqual([]);
	});
});

describe('a regex selector of `nodeRules` that the markup does not decide', () => {
	test('is read under both readings', async () => {
		const config: Config = {
			rules: { x: true },
			nodeRules: [{ regexSelector: { attrName: 'data-k', attrValue: 'x' }, rules: { x: false } }],
		};
		expect(await verify('<div data-k="y"></div>', config)).toStrictEqual(['<div data-k="y">']);
		expect(await verify('<div data-k={k}></div>', config)).toStrictEqual([]);
	});
});

test('the mapping that is restored has the settings that a selector gives as they were', () => {
	const document = createTestDocument('<><p class={c} /><b class="x" /></>', {
		parser,
		config: { nodeRules: [{ selector: '.x', rules: { x: false } }] },
	});
	document.setRule(rule as never);
	const selected = () => ['p', 'b'].map(name => document.querySelector(name)?.selectedRule?.disabled);
	expect(selected()).toStrictEqual([undefined, true]);
	const restore = document.applyUndecidedRuleSelectors();
	expect(selected()).toStrictEqual([true, true]);
	restore();
	expect(selected()).toStrictEqual([undefined, true]);
});

describe('a setting turns off the named rules of a selector', () => {
	const named = { selector: 'p', name: 'n/x', rules: { x: true } };

	test.each([
		['nodeRules, by the base rule', { nodeRules: [named, { selector: '.a', rules: { x: false } }] }],
		['nodeRules, with a severity', { nodeRules: [named, { selector: '.a', rules: { x: { value: false } } }] }],
		['nodeRules, by the namespace', { nodeRules: [named, { selector: '.a', rules: { 'n/*': false } }] }],
		[
			'childNodeRules, by the base rule',
			{ nodeRules: [named], childNodeRules: [{ selector: 'div.b', rules: { x: { value: false } } }] },
		],
		[
			'childNodeRules, by the namespace',
			{ nodeRules: [named], childNodeRules: [{ selector: 'div.b', rules: { 'n/*': { value: false } } }] },
		],
	])('%s', async (_, config) => {
		const code = '<><div class="b"><p class="a" /></div><p /></>';
		expect(await verify(code, config as Config)).toStrictEqual(['<p />']);
	});
});
