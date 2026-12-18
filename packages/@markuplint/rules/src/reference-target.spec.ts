import { MLEngine } from 'markuplint';
import { describe, expect, test } from 'vitest';

import rules from './index.js';

/*
 * `shadowrootreferencetarget` of a declarative shadow root (#5172) is the reference target proposal: a reference by ID to
 * the host resolves to an element in its shadow root. `no-experimental-features` and `no-nonstandard-features` (BCD's
 * flags) report it, and no other rule does: the references to a host with a reference target (`label for`, `list`,
 * `form`) are judged by the element it resolves to, and the accessible name of that element has the label of the host.
 * Every rule is enabled, as `scripts/spec-baseline/diagnostics.ts` does.
 */

async function lint(body: string) {
	const engine = await MLEngine.fromCode(
		`<!doctype html><html lang="en"><head><title>t</title></head><body><h1>t</h1>${body}</body></html>`,
		{
			name: 'fixture.html',
			config: { rules: Object.fromEntries(Object.keys(rules).map(name => [name, true])) },
			locale: 'en',
			ignoreExt: true,
			importPresetRules: true,
		},
	);
	const result = await engine.exec();
	return (result?.violations ?? []).map(v => ({
		ruleId: v.ruleId,
		severity: v.severity,
		line: v.line,
		col: v.col,
		message: v.message,
		raw: v.raw,
	}));
}

const FLAGS = (col: number) => [
	{
		ruleId: 'no-experimental-features',
		severity: 'warning',
		line: 1,
		col,
		message: 'The "shadowrootreferencetarget" attribute is experimental',
		raw: 'shadowrootreferencetarget',
	},
	{
		ruleId: 'no-nonstandard-features',
		severity: 'warning',
		line: 1,
		col,
		message: 'The "shadowrootreferencetarget" attribute is non-standard',
		raw: 'shadowrootreferencetarget',
	},
];

describe('shadowrootreferencetarget of a template', () => {
	test('reports the label of the host as naming the button that the reference target names, and no rule reports the host as a non-labelable target', async () => {
		expect(
			await lint(
				'<label for="n">Fancy</label><x-fancy-input id="n"><template shadowrootmode="open" shadowrootreferencetarget="i"><button id="i" type="button">Go</button></template></x-fancy-input>',
			),
		).toStrictEqual([
			...FLAGS(159),
			{
				ruleId: 'no-redundant-accessible-name',
				severity: 'warning',
				line: 1,
				col: 189,
				message: 'The accessible name from "label" overrides "content"',
				raw: '<button id="i" type="button">',
			},
		]);
	});

	test('reports only the two flags for the input of the proposal example, whose name is the label of the host', async () => {
		expect(
			await lint(
				'<label for="n">Fancy input</label><x-fancy-input id="n"><template shadowrootmode="closed" shadowrootreferencetarget="i"><input id="i"></template></x-fancy-input>',
			),
		).toStrictEqual(FLAGS(167));
	});
});
