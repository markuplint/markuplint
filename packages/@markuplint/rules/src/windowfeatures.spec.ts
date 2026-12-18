import { MLEngine } from 'markuplint';
import { describe, expect, test } from 'vitest';

import rules from './index.js';

/*
 * The audit of the issue (#5011): no rule assumes an explicit `target` for a link that has `windowfeatures`, nor infers
 * how the link opens from `target` (the draft implies a new top-level traversable when the features ask for a split view
 * or a popup). Every rule is enabled, as `scripts/spec-baseline/diagnostics.ts` does, so a rule that the data or a
 * later change makes read `target` shows here.
 */

async function lint(html: string) {
	const engine = await MLEngine.fromCode(html, {
		name: 'fixture.html',
		config: { rules: Object.fromEntries(Object.keys(rules).map(name => [name, true])) },
		locale: 'en',
		ignoreExt: true,
		importPresetRules: true,
	});
	const result = await engine.exec();
	return (result?.violations ?? []).map(v => `${v.ruleId}: ${v.message}`);
}

describe('windowfeatures of a link that has no target', () => {
	test('is reported only as experimental by every rule', async () => {
		expect(
			await lint(
				'<!doctype html><html lang="en"><head><title>t</title></head><body><h1>t</h1><a href="/a" windowfeatures="split,splitposition=right,splitsize=40">Open alongside</a></body></html>',
			),
		).toStrictEqual(['no-experimental-features: The "windowfeatures" attribute is experimental']);
	});

	test('is reported as experimental and as ineffective for a target that is an existing navigable', async () => {
		expect(
			await lint(
				'<!doctype html><html lang="en"><head><title>t</title></head><body><h1>t</h1><a href="/a" target="_self" windowfeatures="popup">Open</a></body></html>',
			),
		).toStrictEqual([
			'no-experimental-features: The "windowfeatures" attribute is experimental',
			'no-ineffective-attr: The "windowfeatures" attribute is ineffective. It doesn\'t need the attribute',
		]);
	});
});
