import type { Segment, TextRange } from './source-map.js';
import type { TextlintMessage } from '@textlint/types';

import { describe, expect, test } from 'vitest';

import { LineIndex } from './line-index.js';
import { restoreMessages } from './restore.js';
import { SourceMap } from './source-map.js';

/** The projected text is `ウエブ。⏎⏎ab⏎⏎cd`. The second and the third block are partial. */
const source = '<div>ウ<span>エ\r\nブ</span>。</div>\n<i>ab</i>\n<i>cd</i>';
const at = (text: string) => source.indexOf(text);
const [first, second, third] = [{ isPartial: false }, { isPartial: true }, { isPartial: true }];
const map = new SourceMap([
	{ range: [0, 1], source: [at('ウ'), at('ウ') + 1], isExact: true, block: first },
	{ range: [1, 2], source: [at('エ'), at('エ') + 1], isExact: true, block: first },
	{ range: [2, 3], source: [at('ブ'), at('ブ') + 1], isExact: true, block: first },
	{ range: [3, 4], source: [at('。'), at('。') + 1], isExact: true, block: first },
	{ range: [6, 8], source: [at('ab'), at('ab') + 2], isExact: true, block: second },
	{ range: [10, 12], source: [at('cd'), at('cd') + 2], isExact: true, block: third },
]);

function message(range: readonly [number, number], rest: Partial<TextlintMessage> = {}): TextlintMessage {
	return {
		type: 'lint',
		ruleId: 'rule',
		message: 'message',
		severity: 2,
		index: range[0],
		// These are the places in the projected text, which the source has to replace
		line: 100,
		column: 100,
		range,
		loc: { start: { line: 100, column: 100 }, end: { line: 100, column: 100 } },
		...rest,
	};
}

const restore = (messages: readonly TextlintMessage[], partialTextRules: readonly string[] = []) =>
	restoreMessages(messages, map, new LineIndex(source), new Set(partialTextRules));

describe('the place', () => {
	test('is that of the source, with lines and columns that start at 1', () => {
		expect(restore([message([0, 3], { ruleId: 'prh', severity: 1, data: { a: 1 } })])).toStrictEqual([
			{
				type: 'lint',
				ruleId: 'prh',
				message: 'message',
				severity: 1,
				data: { a: 1 },
				index: 5,
				line: 1,
				column: 6,
				range: [5, 16],
				loc: { start: { line: 1, column: 6 }, end: { line: 2, column: 2 } },
			},
		]);
	});

	test('a diagnostic at a place that the source does not have is left out', () => {
		expect(restore([message([5, 6])])).toStrictEqual([]);
	});
});

describe('a partial block', () => {
	test('a diagnostic about it is left out', () => {
		expect(restore([message([6, 8])])).toStrictEqual([]);
		expect(restore([message([6, 8])], ['other'])).toStrictEqual([]);
	});

	test('a diagnostic about it is kept when its rule is named', () => {
		expect(restore([message([6, 8])], ['rule']).map(({ range }) => range)).toStrictEqual([
			[at('ab'), at('ab') + 2],
		]);
	});

	test.each([
		['one that is not', [0, 8] as const],
		['another partial block', [6, 12] as const],
	])('a diagnostic about it and %s is left out, even when its rule is named', (_, range) => {
		expect(restore([message(range)], ['rule'])).toStrictEqual([]);
	});
});

describe('blocks of fragments', () => {
	// `ab⏎⏎cd⏎⏎ef`
	const inFragments = new SourceMap([
		{ range: [0, 2], source: [0, 2], isExact: true, block: { isPartial: false, fragment: 1 } },
		{ range: [4, 6], source: [2, 4], isExact: true, block: { isPartial: false, fragment: 1 } },
		{ range: [8, 10], source: [4, 6], isExact: true, block: { isPartial: false, fragment: 2 } },
	]);
	const rangesOf = (range: TextRange, partialTextRules: readonly string[] = []) =>
		restoreMessages([message(range)], inFragments, new LineIndex(source), new Set(partialTextRules)).map(
			({ range }) => range,
		);

	test('a diagnostic about blocks that are shown together is kept', () => {
		expect(rangesOf([0, 6])).toStrictEqual([[0, 4]]);
		expect(rangesOf([8, 10])).toStrictEqual([[4, 6]]);
	});

	test('a diagnostic about blocks that are not known to be is left out, even when its rule is named', () => {
		expect(rangesOf([0, 10])).toStrictEqual([]);
		expect(rangesOf([4, 10], ['rule'])).toStrictEqual([]);
	});
});

test('a fix and a suggestion are left out, as they are for the projected text', () => {
	const fix = { range: [0, 3], text: 'ウェブ' } as const;
	const [restored] = restore([message([0, 3], { fix, suggestions: [{ id: '1', message: 'message', fix }] })]);
	expect(restored).toBeDefined();
	expect(restored).not.toHaveProperty('fix');
	expect(restored).not.toHaveProperty('suggestions');
});

describe('what a filter rule ignores', () => {
	const ignore = (range: readonly [number, number], ignoringRuleId = '*') =>
		({ type: 'ignore', ruleId: 'filter', range, ignoringRuleId }) as unknown as TextlintMessage;

	test.each([
		['of the same range', ignore([0, 3])],
		['in the range', ignore([0, 4])],
		['of the rule that is named', ignore([0, 3], 'rule')],
	])('a diagnostic %s is left out, along with what says so', (_, ignored) => {
		expect(restore([ignored, message([0, 3])])).toStrictEqual([]);
		expect(restore([message([0, 3]), ignored])).toStrictEqual([]);
	});

	test.each([
		['that begins before the range', ignore([1, 4])],
		['that ends after the range', ignore([0, 2])],
		['of another rule than the one that is named', ignore([0, 3], 'other')],
	])('a diagnostic %s is kept', (_, ignored) => {
		expect(restore([ignored, message([0, 3])])).toStrictEqual(restore([message([0, 3])]));
	});

	// In the source, the range that is ignored would have the other diagnostic in it
	test.each([
		[
			'a character reference',
			// `ab&cd` of `ab&amp;cd`
			[{ range: [0, 5], source: [0, 9], isExact: false, block: first }],
			{ ignored: [3, 5], kept: [0, 2], sourceOfKept: [0, 9] },
		],
		[
			'a text that HTML moves out of a table',
			// `ab⏎⏎cd` of `a<table><td>cd</td>b</table>`
			[
				{ range: [0, 1], source: [0, 1], isExact: true, block: first },
				{ range: [1, 2], source: [19, 20], isExact: true, block: first },
				{ range: [4, 6], source: [12, 14], isExact: true, block: { isPartial: false } },
			],
			{ ignored: [0, 2], kept: [4, 6], sourceOfKept: [12, 14] },
		],
	] satisfies [string, readonly Segment[], Record<'ignored' | 'kept' | 'sourceOfKept', TextRange>][])(
		'is its range in the projected text: %s',
		(_, segments, { ignored, kept, sourceOfKept }) => {
			const messages = [
				ignore(ignored),
				message(ignored, { message: 'ignored' }),
				message(kept, { message: 'kept' }),
			];
			const restored = restoreMessages(messages, new SourceMap(segments), new LineIndex(''), new Set());
			expect(restored.map(({ message, range }) => ({ message, range }))).toStrictEqual([
				{ message: 'kept', range: sourceOfKept },
			]);
		},
	);
});
