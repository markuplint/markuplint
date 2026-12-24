import { describe, expect, test } from 'vitest';

import { NO_TEXT, addToEnd, hasSentence, hasWord } from './sentence.js';

describe('a text has a sentence', () => {
	test.each([
		['これは文です。'],
		['一つ目。二つ目'],
		['「はい。」と答えた'],
		['これは文です．'],
		['これは文ですか？'],
		['これは文です！'],
		['これは文です.'],
		['（これは文です！）'],
		['「これは文です?」'],
		['This is a sentence.'],
		['“Is it?”'],
		['One sentence. And another'],
		['그것은 문장입니다.'],
		['यह एक वाक्य है।'],
	])('%s', text => {
		expect(hasSentence(text)).toBe(true);
	});
});

describe('a text has none', () => {
	test.each([
		[''],
		['りんご'],
		['名前：'],
		['（必須）'],
		['もっと見る…'],
		['・一つ目'],
		['１．はじめに'],
		['3.5インチ'],
		['example.comのドメイン'],
		['Yahoo!ニュース'],
		['Yahoo! ニュース'],
		['v1.2 released'],
		['Price: 3.50'],
	])('%s', text => {
		expect(hasSentence(text)).toBe(false);
	});
});

test.each([
	['文です。', true],
	['「文です。」', true],
	['A sentence.', true],
	['(Is it?)', true],
	['一つ目。二つ目', false],
	['文です。 ', true],
	['', false],
])('%j ends with a sentence: %j', (text, expected) => {
	expect(addToEnd(NO_TEXT, text).isSentence).toBe(expected);
});

test.each([
	[['文です', '。'], true],
	[['「文です。', '」'], true],
	[['文です。', ' ', '\n'], true],
	[['文です。', '', '」'], true],
	[['文です。 ', '」'], false],
	[['文です。', ' ', '」'], false],
	[['文です。', '次'], false],
	[['「', '」'], false],
])('%j ends with a sentence as one text: %j', (pieces, expected) => {
	// eslint-disable-next-line unicorn/no-array-reduce
	expect(pieces.reduce(addToEnd, NO_TEXT).isSentence).toBe(expected);
});

test.each([
	['一', true],
	['[1]', true],
	['a', true],
	['[, ]', false],
	['。', false],
	['', false],
])('%j has a word: %j', (text, expected) => {
	expect(hasWord(text)).toBe(expected);
});

test('the time for it grows with the length of the text', () => {
	expect(hasSentence(`${'!'.repeat(100_000)}一`)).toBe(false);
	expect(hasSentence(`!${')'.repeat(100_000)}一`)).toBe(false);
	expect(hasSentence(`${'!)'.repeat(100_000)}一`)).toBe(false);
	expect(hasSentence(`a${' '.repeat(100_000)}b`)).toBe(false);
});
