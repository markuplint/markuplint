import { MLEngine } from 'markuplint';
import { describe, expect, test } from 'vitest';

import rules from './index.js';

/*
 * The `toolbar` element of the proposal (#5163; its explainer is the Open UI explainer that the data cites) is an experimental
 * element that no rule but `no-experimental-features` reports: no rule reads it to infer anything else. Every rule is enabled,
 * as `scripts/spec-baseline/diagnostics.ts` does.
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

const TOOLBAR = 'no-experimental-features: The "toolbar" element is experimental';
const DISABLED = 'no-experimental-features: The "disabled" attribute is experimental';

describe('the toolbar element', () => {
	test.each([
		[
			'<toolbar aria-label="Main"><button type="button">Undo</button><button type="button">Redo</button></toolbar>',
			[TOOLBAR],
		],
		['<toolbar><legend>Formatting</legend><button type="button">Bold</button></toolbar>', [TOOLBAR]],
		['<toolbar aria-label="Main" disabled><button type="button">Bold</button></toolbar>', [TOOLBAR, DISABLED]],
	])('is reported only as experimental by every rule: %s', async (html, expected) => {
		expect(await lint(html)).toStrictEqual(expected);
	});
});
