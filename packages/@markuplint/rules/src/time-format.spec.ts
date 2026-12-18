import { MLEngine } from 'markuplint';
import { describe, expect, test } from 'vitest';

import rules from './index.js';

/*
 * The formatting attributes of the localized time proposal (#5160) are experimental names that no rule but
 * `no-experimental-features` reports, where a `format` reads them. Every rule is enabled, as
 * `scripts/spec-baseline/diagnostics.ts` does, and the attributes are in the alphabetical order `attr-order` accepts.
 */

async function lint(body: string) {
	const engine = await MLEngine.fromCode(
		`<!doctype html><html lang="en"><head><title>t</title></head><body><h1>t</h1><p>${body}</p></body></html>`,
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

const experimental = (name: string) => `no-experimental-features: The "${name}" attribute is experimental`;

describe('the formatting attributes of a time', () => {
	test.each([
		[
			'<time datetime="2026-06-17T08:13:41.099Z" format="datetime">(fallback display)</time>',
			[experimental('format')],
		],
		[
			'<time datetime="2026-06-23T20:37:07.255570068+02:00[Europe/Amsterdam]" format="datetime" timezone="input">fallback</time>',
			[experimental('format'), experimental('timezone')],
		],
		[
			'<time datetime="2026-06-17T08:13:41Z" format="time" hour12 timeprecision="hour">fallback</time>',
			[experimental('format'), experimental('hour12'), experimental('timeprecision')],
		],
		[
			'<time calendar="gregory" datefields="year-month-day-weekday" datelength="short" datetime="2026-06-17" format="date" hour12 timezonestyle="short">fallback</time>',
			[
				experimental('calendar'),
				experimental('datefields'),
				experimental('datelength'),
				experimental('format'),
				experimental('hour12'),
				experimental('timezonestyle'),
			],
		],
	])('are reported only as experimental by every rule: %s', async (html, expected) => {
		expect(await lint(html)).toStrictEqual(expected);
	});
});
