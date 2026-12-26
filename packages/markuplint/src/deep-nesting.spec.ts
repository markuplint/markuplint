/**
 * What comes after the parser calls itself for each level of the tree, and a `RangeError` there ends the whole run
 * (`isFatalError`). Only a real run shows how deep it can go.
 */
import type { Config } from '@markuplint/ml-config';

import rules from '@markuplint/rules';
import { describe, expect, test } from 'vitest';

import { lint } from './api/lint.js';

/** How many levels `@markuplint/jsx-parser` reads: `MAX_LEVELS` of its `nodes.ts`. */
const DEEPEST = 700;

const EVERY_RULE: Config = { rules: Object.fromEntries(Object.keys(rules).map(name => [name, true])) };

/** Elements in each other, and a text in the last one, which is a level too. */
const nested = (name: string, levels: number) => {
	const others = levels - 2;
	return `${`<${name}>`.repeat(others)}<${name} className="innermost">a</${name}>${`</${name}>`.repeat(others)}`;
};

const lintJSX = (sources: readonly string[], config: Config) =>
	lint(
		sources.map((sourceCode, index) => ({ sourceCode, name: `${index}.jsx` })),
		{
			noSearchConfig: true,
			config: {
				parser: { '\\.jsx$': '@markuplint/jsx-parser' },
				specs: { '\\.jsx$': '@markuplint/react-spec' },
				...config,
			},
		},
	);

describe('JSX that is nested deeply', { timeout: 60_000 }, () => {
	test('goes through every rule when the parser reads it', async () => {
		const [result] = await lintJSX([nested('div', DEEPEST)], EVERY_RULE);
		expect(result?.violations).toStrictEqual([]);
	});

	test('goes through `permitted-contents` when only the innermost element has the rule', async () => {
		const [result] = await lintJSX([nested('a', DEEPEST)], {
			nodeRules: [{ selector: '.innermost', rules: { 'permitted-contents': true } }],
		});
		// Each of the others disallows an `<a>` in it, and has no rule
		expect(result?.violations).toHaveLength(0);
		expect(new Set(result?.violations.map(({ ruleId }) => ruleId))).toStrictEqual(new Set());
	});

	test('goes through `permitted-contents` when each element disallows what is nested in it', async () => {
		// Each `<a>` is asked for all that is in it (`:has()`)
		const [result] = await lintJSX([nested('a', DEEPEST)], { rules: { 'permitted-contents': true } });
		expect(result?.violations).toHaveLength(DEEPEST - 2);
	});

	test('is an error of its file alone when it is deeper', async () => {
		const [first, deep, deeper, last] = await lintJSX(
			['<img src="a.png" />', nested('div', DEEPEST + 1), nested('div', 20_000), '<img src="a.png" />'],
			{ rules: { 'require-accessible-name': true } },
		);
		expect(deep?.violations).toMatchObject([{ ruleId: 'parse-error', line: 1 }]);
		expect(deeper?.violations).toMatchObject([{ ruleId: 'parse-error', line: 1 }]);
		expect(first?.violations).toMatchObject([{ ruleId: 'require-accessible-name' }]);
		expect(last?.violations).toStrictEqual(first?.violations);
	});
});
