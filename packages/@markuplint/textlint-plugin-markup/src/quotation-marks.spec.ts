import { describe, expect, test } from 'vitest';

import { guessLanguage, quotationMarksOf } from './quotation-marks.js';

describe('the marks of a language', () => {
	test.each([
		['ja', '「」', '『』'],
		['ja-JP', '「」', '『』'],
		['JA-jp', '「」', '『』'],
		['ja-Latn-JP-hepburn', '「」', '『』'],
		['en', '“”', '‘’'],
		['de-AT', '„“', '‚‘'],
		// A region or a script has marks of its own
		['fr', '«»', '«»'],
		['fr-CA', '«»', '”“'],
		['pt', '“”', '‘’'],
		['pt-PT', '«»', '“”'],
		['bs', '„”', '‘’'],
		['bs-Cyrl', '„“', '‚‘'],
		// Those of the language that is its parent
		['no', '«»', '‘’'],
		['nb', '«»', '‘’'],
		['nb-NO', '«»', '‘’'],
		['nn', '«»', '‘’'],
		['ht', '«»', '«»'],
		// A region tells the script
		['zh', '“”', '‘’'],
		['zh-CN', '“”', '‘’'],
		['zh-TW', '「」', '『』'],
		['zh-Hant-HK', '「」', '『』'],
	])('%s', (language, marks, innerMarks) => {
		expect(quotationMarksOf(language, 0).join('')).toBe(marks);
		expect(quotationMarksOf(language, 1).join('')).toBe(innerMarks);
		expect(quotationMarksOf(language, 2).join('')).toBe(innerMarks);
	});

	test.each([['xx'], ['x-klingon'], ['japanese'], ['ja_JP'], ['日本語']])(
		'%s: those of English, for one that is not known',
		language => {
			expect(quotationMarksOf(language, 0).join('')).toBe('“”');
		},
	);
});

test.each([[undefined], ['']])('%j: a language that is not told has those of English', language => {
	expect(quotationMarksOf(language, 0).join('')).toBe('“”');
	expect(quotationMarksOf(language, 1).join('')).toBe('‘’');
});

describe('the language of a text', () => {
	test.each([
		['はいと言った。', 'ja'],
		['ウェブ', 'ja'],
		['他说好。', undefined],
		['He said yes.', undefined],
		['', undefined],
	])('%j', (text, language) => {
		expect(guessLanguage(text)).toBe(language);
	});
});
