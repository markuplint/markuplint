import { MLEngine } from 'markuplint';
import { describe, expect, test } from 'vitest';

import rules from './index.js';

/*
 * `import` of the module stylesheet link proposal (#5170) is an experimental name that no rule but
 * `no-experimental-features` reports on a stylesheet link: no rule reads it to infer anything, and it stands in for
 * `href` where `require-attr` asks for one. Every rule is enabled, as `scripts/spec-baseline/diagnostics.ts` does.
 * `import` is written before `rel`, the order `attr-order` accepts.
 */

async function lint(head: string, body = '') {
	const engine = await MLEngine.fromCode(
		`<!doctype html><html lang="en"><head><title>t</title>${head}</head><body><h1>t</h1>${body}</body></html>`,
		{
			name: 'fixture.html',
			config: { rules: Object.fromEntries(Object.keys(rules).map(name => [name, true])) },
			locale: 'en',
			ignoreExt: true,
			importPresetRules: true,
		},
	);
	const result = await engine.exec();
	return (result?.violations ?? []).map(v => `${v.ruleId}: ${v.message}`);
}

const IMPORT = 'no-experimental-features: The "import" attribute is experimental';

describe('import of a stylesheet link', () => {
	test.each([
		['<link import="foo" rel="stylesheet">', [IMPORT]],
		['<link import="./foo.css" rel="stylesheet">', [IMPORT]],
		['<link href="/foo.css" import="foo" rel="stylesheet">', [IMPORT]],
		['<link import="foo" media="(min-width: 600px)" rel="stylesheet">', [IMPORT]],
	])('is reported only as experimental by every rule: %s', async (html, expected) => {
		expect(await lint(html)).toStrictEqual(expected);
	});

	test('is reported only as experimental in a noscript of the head', async () => {
		expect(await lint('<noscript><link import="foo" rel="stylesheet"></noscript>')).toStrictEqual([IMPORT]);
	});

	test('is reported only as experimental in the body too', async () => {
		expect(await lint('', '<link import="foo" rel="stylesheet">')).toStrictEqual([IMPORT]);
	});

	test('written after rel, as the explainer does, also gets the attribute order reported', async () => {
		expect(await lint('<link rel="stylesheet" import="foo">')).toStrictEqual([
			'attr-order: "import" should be before "rel"',
			IMPORT,
		]);
	});
});
