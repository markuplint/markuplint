import { MLEngine } from 'markuplint';
import { describe, expect, test } from 'vitest';

import rules from './index.js';

/*
 * The `poster` element of the proposal (#5168; the pull request whatwg/html#12585 defines it, and the markup below is adapted from its examples) is an experimental element
 * that no rule but `no-experimental-features` reports: no rule reads it to infer anything else. Every rule is enabled, as
 * `scripts/spec-baseline/diagnostics.ts` does.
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

const POSTER = 'no-experimental-features: The "poster" element is experimental';

describe('the poster element', () => {
	test.each([
		[
			'<video poster="skater.jpg" src="skater.mp4"><poster><img alt="A skateboarder." height="800" sizes="(max-width: 800px) 100vw, 1200px" srcset="skater.jpg 800w, skater-lrg.jpg 1200w" width="800"></poster></video>',
			[POSTER],
		],
		[
			'<video loading="lazy" src="skater.mp4"><poster><picture><source srcset="skater-9x16.avif" type="image/avif"><img alt="A skateboarder." height="16" src="skater-9x16.jpg" width="9"></picture></poster></video>',
			[POSTER],
		],
		[
			'<video src="skater.mp4"><poster aria-label="Still" hidden role="none"><img alt="A skateboarder." height="1" src="a" width="1"></poster></video>',
			[POSTER, 'role-supports-aria-prop: The "aria-label" ARIA property is disallowed on the "none" role'],
		],
		['<video src="skater.mp4"><poster><img alt="" height="1" src="a" width="1"></poster></video>', [POSTER]],
	])(
		'is reported as experimental, and what is in it as on any element, by every rule: %s',
		async (html, expected) => {
			expect(await lint(html)).toStrictEqual(expected);
		},
	);
});
