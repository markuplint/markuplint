import { MLEngine } from 'markuplint';
import { describe, expect, test } from 'vitest';

import rules from './index.js';

/*
 * `priority` and `hint` of the button proposal (#5158) are experimental names that no rule but
 * `no-experimental-features` reports: no rule reads them to infer anything. Every rule is enabled, as
 * `scripts/spec-baseline/diagnostics.ts` does, and the attributes are in the order `attr-order` accepts.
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
	return (result?.violations ?? []).map(v => `${v.ruleId}: ${v.message}`);
}

const HINT = 'no-experimental-features: The "hint" attribute is experimental';
const PRIORITY = 'no-experimental-features: The "priority" attribute is experimental';

describe('priority and hint of a button', () => {
	test.each([
		['<button hint="destructive" priority="higher" type="submit">Delete</button>', [HINT, PRIORITY]],
		['<button popovertarget="p" priority="lower">Open</button><div id="p" popover>x</div>', [PRIORITY]],
		['<form><button priority="normal" type="reset">Reset</button></form>', [PRIORITY]],
		['<button disabled hint="destructive" priority="lower" type="button">Delete</button>', [HINT, PRIORITY]],
	])('are reported only as experimental by every rule: %s', async (html, expected) => {
		expect(await lint(html)).toStrictEqual(expected);
	});
});
