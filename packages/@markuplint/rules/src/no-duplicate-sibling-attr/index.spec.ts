import { mlRuleTest } from 'markuplint';
import { test, expect } from 'vitest';

import rule from './index.js';

test('[no-duplicate-sibling-attr-001] multiple track default is invalid', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<video><track kind="subtitles" src="a.vtt" default><track kind="captions" src="b.vtt" default></video>',
	);
	expect(violations).toStrictEqual([
		expect.objectContaining({
			severity: 'error',
			raw: '<track kind="captions" src="b.vtt" default>',
			message: 'The "default" attribute must not appear on more than one "track" element within the same parent',
		}),
	]);
});

test('[no-duplicate-sibling-attr-002] single track default is valid', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<video><track kind="subtitles" src="a.vtt" default><track kind="captions" src="b.vtt"></video>',
	);
	expect(violations).toStrictEqual([]);
});

test('[no-duplicate-sibling-attr-003] multiple track default in audio is invalid', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<audio><track kind="subtitles" src="a.vtt" default><track kind="captions" src="b.vtt" default></audio>',
	);
	expect(violations).toStrictEqual([
		expect.objectContaining({
			severity: 'error',
			raw: '<track kind="captions" src="b.vtt" default>',
			message: 'The "default" attribute must not appear on more than one "track" element within the same parent',
		}),
	]);
});

test('[no-duplicate-sibling-attr-004] the message is in Japanese with locale ja', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<video><track kind="subtitles" src="a.vtt" default><track kind="captions" src="b.vtt" default></video>',
		undefined,
		false,
		'ja',
	);

	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 52,
			message: '「default」属性は、同じ親の中にある複数の「track」要素に指定するべきではありません',
			raw: '<track kind="captions" src="b.vtt" default>',
		},
	]);
});

test.each([
	'<video><track default /><T as="track" default /></video>',
	'<video><T as="track" default /><track default /></video>',
])(
	'[no-duplicate-sibling-attr-005] an attribute that a component whose `as` attribute names the element may take for itself is not judged (%s)',
	async source => {
		const { violations } = await mlRuleTest(rule, source, { parser: { '.*': '@markuplint/jsx-parser' } });
		expect(violations).toStrictEqual([]);
	},
);

test.each([
	'<video><track default /><track default {...p} /></video>',
	'<video><track default {...p} /><track default /></video>',
])(
	'[no-duplicate-sibling-attr-006] an attribute that a spread after it may override is not judged (%s)',
	async source => {
		const { violations } = await mlRuleTest(rule, source, { parser: { '.*': '@markuplint/jsx-parser' } });
		expect(violations).toStrictEqual([]);
	},
);
