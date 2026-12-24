import { mlRuleTest } from 'markuplint';
import { test, expect } from 'vitest';

import rule from './index.js';

test('[meta-charset-position-001] meta charset serialized after the first 1024 bytes', async () => {
	const padding = '#'.repeat(1002);
	const code = `<!doctype html><!--${padding}--><meta charset=utf-8>`;
	const metaOffset = code.indexOf('<meta');

	expect((await mlRuleTest(rule, code)).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: metaOffset + 1,
			raw: '<meta charset=utf-8>',
			message: 'The character encoding declaration must be within the first 1024 bytes of the document',
		},
	]);
});

test('[meta-charset-position-002] meta http-equiv content-type serialized after the first 1024 bytes', async () => {
	const padding = '#'.repeat(1002);
	const code = `<!doctype html><!--${padding}--><meta http-equiv="Content-Type" content="text/html; charset=utf-8">`;

	expect((await mlRuleTest(rule, code)).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1025,
			raw: '<meta http-equiv="Content-Type" content="text/html; charset=utf-8">',
			message: 'The character encoding declaration must be within the first 1024 bytes of the document',
		},
	]);
});

test('[meta-charset-position-003] meta charset within the first 1024 bytes', async () => {
	const padding = '#'.repeat(1001);
	const code = `<!doctype html><!--${padding}--><meta charset=utf-8>`;

	expect((await mlRuleTest(rule, code)).violations).toStrictEqual([]);
});

test('[meta-charset-position-004] no character encoding declaration present', async () => {
	expect((await mlRuleTest(rule, '<!doctype html><title>no charset</title>')).violations).toStrictEqual([]);
});

test('[meta-charset-position-005] the message is in Japanese with locale ja', async () => {
	const padding = '#'.repeat(1002);
	const code = `<!doctype html><!--${padding}--><meta charset=utf-8>`;

	expect((await mlRuleTest(rule, code, undefined, false, 'ja')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1025,
			raw: '<meta charset=utf-8>',
			message: '文字エンコーディング宣言は、文書の先頭1024バイト以内にあるべきです',
		},
	]);
});

test.each([
	[
		`<!doctype html><!--${'a'.repeat(1024)}--><meta charset="utf-8" class="x">`,
		{ rule: true, nodeRule: [{ selector: '.x', rule: false }] },
		[],
	],
	[
		`<!doctype html><!--${'a'.repeat(1024)}--><meta charset="utf-8" class="x">`,
		{ rule: false, nodeRule: [{ selector: '.x', rule: { severity: 'info' as const } }] },
		[
			{
				severity: 'info',
				message: 'The character encoding declaration must be within the first 1024 bytes of the document',
				line: 1,
				col: 1047,
				raw: '<meta charset="utf-8" class="x">',
			},
		],
	],
])(
	'[meta-charset-position-006] nodeRules turn the rule off for the element that declares the encoding: %s %j',
	async (code, config, expected) => {
		const { violations } = await mlRuleTest(rule, code, config);
		expect(violations).toStrictEqual(expected);
	},
);
