import { parser as jsxParser } from '@markuplint/jsx-parser';
import { createTestDocument } from '@markuplint/ml-core';
import { describe, expect, test } from 'vitest';

import { readProse } from './prose.js';

const textsOf = (document: Parameters<typeof readProse>[0]) =>
	readProse(document).map(({ chunks }) => chunks.map(({ text }) => text).join(''));
const readHTML = (source: string) => textsOf(createTestDocument(source));
const readJSX = (source: string) => textsOf(createTestDocument(`const a = ${source};`, { parser: jsxParser }));

describe('a line break', () => {
	test.each([
		[
			'of a text folded in the source',
			'<p>\n\t一二三四五、\n\t六七八九十、\n\t六七。\n</p>',
			'一二三四五、六七八九十、六七。',
		],
		['with CRLF', '<p>\r\n\t一\r\n\t二\r\n</p>', '一二'],
		['with CR', '<p>一\r二</p>', '一二'],
		['more than one', '<p>一\n\n \n二</p>', '一二'],
		['between half-width katakana', '<p>ｱ\nｲ</p>', 'ｱｲ'],
		['between characters of two code units', '<p>𠮷\n𠮷</p>', '𠮷𠮷'],
		['after a character with a variation selector', '<p>葛\u{E0100}\n城</p>', '葛\u{E0100}城'],
		['beside a full-width space', '<p>一\n\u3000二</p>', '一\u3000二'],
		['after a punctuation mark of Japanese', '<p>一、\nABC</p>', '一、ABC'],
		['before a punctuation mark of Japanese', '<p>ABC\n「一」</p>', 'ABC「一」'],
		['before a zero width space', '<p>abc\n\u200Bdef</p>', 'abc\u200Bdef'],
		['after a zero width space', '<p>abc\u200B\ndef</p>', 'abc\u200Bdef'],
		['before a tag', '<p>ウ\n\t<b>エブ</b></p>', 'ウエブ'],
		['after a tag', '<p>ウ<b>\n\tエブ</b></p>', 'ウエブ'],
		['on both sides of a tag', '<p>ウ\n\t<b>\n\t\tエブ</b></p>', 'ウエブ'],
		['on both sides of a comment', '<p>一\n\t<!-- comment -->\n\t二</p>', '一二'],
		['written as a character reference', '<p>一&#10;二</p>', '一二'],
	])('%s is not there between two characters of Japanese or Chinese', (_, source, text) => {
		expect(readHTML(source)).toStrictEqual([text]);
	});

	test.each([
		['words of English', '<p>Hello\n\tworld</p>', 'Hello world'],
		['words of Korean', '<p>한국어\n문장</p>', '한국어 문장'],
		['a word of Korean and a bracket', '<p>그는\n「네」</p>', '그는 「네」'],
		['Japanese and English', '<p>日本\nJapan</p>', '日本 Japan'],
		['an emoji', '<p>一😀\n二</p>', '一😀 二'],
		['a no-break space', '<p>一\u00A0\n二</p>', '一\u00A0 二'],
	])('is a space beside %s', (_, source, text) => {
		expect(readHTML(source)).toStrictEqual([text]);
	});
});

describe('spaces and tabs', () => {
	test.each([
		['<p>一  二\t\t三</p>', '一 二 三'],
		['<p>一 <b> 二</b></p>', '一 二'],
		['<p>一&#32; &#32;二</p>', '一 二'],
		// The space stays when a line break is on the other side of a tag
		['<p>一 <b>\n二</b></p>', '一 二'],
		['<p>一\n<b> 二</b></p>', '一 二'],
	])('%j: a run of them is one space', (source, text) => {
		expect(readHTML(source)).toStrictEqual([text]);
	});

	test.each([['\u00A0'], ['\u3000'], ['\u2003']])('%j is a character of the text', character => {
		const text = `${character}一${character}${character}二${character}`;
		expect(readHTML(`<p>\n${text}\n</p>`)).toStrictEqual([text]);
	});
});

describe('where the white space is shown as it is written', () => {
	test.each([
		['<pre>\n  一\n    二\r\n  三\n</pre>', '一\n    二\n  三'],
		['<pre>一\n  <b>二</b>\r三</pre>', '一\n  二\n三'],
		['<textarea>一\n  二</textarea>', '一\n  二'],
		['<listing>一\n  二</listing>', '一\n  二'],
		['<plaintext>一\n  二', '一\n  二'],
	])('%j: it is of the text, with each line break as a LF', (source, text) => {
		expect(readHTML(source)).toStrictEqual([text]);
	});

	test.each(['pre', 'textarea', 'listing', 'plaintext', 'xmp'])('%s, in JSX', name => {
		expect(readJSX(`<${name}>一{'\\n  二'}</${name}>`)).toStrictEqual(['一\n  二']);
	});
});

/** The compiler has joined the lines, so that a space between them is one for every browser. */
describe('the lines of JSX', () => {
	test.each([
		['<p>\n\t一二三四五、\n\t六七八九十、\n\t六七。\n</p>', '一二三四五、 六七八九十、 六七。'],
		['<p>\n\tウ\n\t<b>エブ</b>\n</p>', 'ウエブ'],
		['<p>\n\tウ{/* comment */}\n\tエブ\n</p>', 'ウエブ'],
		["<p>\n\tウ{' '}\n\t<b>エブ</b>\n</p>", 'ウ エブ'],
		["<p>ウ{' '}{' '} エブ</p>", 'ウ エブ'],
		['<p>\n\tHello\n\tworld\n</p>', 'Hello world'],
		// A line break that a string renders is one for the style sheet
		["<p>一{'\\n'}二</p>", '一二'],
		["<pre>一{'\\n  '}二</pre>", '一\n  二'],
	])('%j', (source, text) => {
		expect(readJSX(source)).toStrictEqual([text]);
	});
});

describe('the place in the source', () => {
	const chunksOf = (source: string) => readProse(createTestDocument(source)).flatMap(({ chunks }) => chunks);

	test('a space comes from the white space that it stands for', () => {
		expect(chunksOf('<p>\n\tab\n\t cd  <b> ef</b></p>')).toStrictEqual([
			{ start: 5, raw: 'ab', text: 'ab' },
			{ start: 7, raw: '\n\t ', text: ' ' },
			{ start: 10, raw: 'cd', text: 'cd' },
			{ start: 12, raw: '  ', text: ' ' },
			{ start: 18, raw: 'ef', text: 'ef' },
		]);
	});

	test('a space that several parts of one text give comes from all of them', () => {
		expect(chunksOf('<p>a &#32; b</p>')).toStrictEqual([
			{ start: 3, raw: 'a', text: 'a' },
			{ start: 4, raw: ' &#32; ', text: ' ' },
			{ start: 11, raw: 'b', text: 'b' },
		]);
	});

	test('the marks around a quotation come from nothing', () => {
		expect(chunksOf('<pre lang="ja"><q> a </q></pre>')).toStrictEqual([
			{ text: '「' },
			{ start: 18, raw: ' a ', text: ' a ' },
			{ text: '」' },
		]);
	});

	test('the characters that nothing is changed of are in one chunk', () => {
		expect(chunksOf('<p> a b c </p>')).toStrictEqual([{ start: 4, raw: 'a b c', text: 'a b c' }]);
	});

	test('a line without a character before a code is in no chunk', () => {
		const chunks = chunksOf('<pre><code>\n<b>  a</b></code></pre>');
		expect(chunks.map(({ start, raw }) => [start, raw])).toStrictEqual([[15, '  a']]);
	});

	test('a line break that is not there is in no chunk', () => {
		expect(chunksOf('<p>一\n\t二</p>')).toStrictEqual([
			{ start: 3, raw: '一', text: '一' },
			{ start: 6, raw: '二', text: '二' },
		]);
	});
});

describe('the time', () => {
	// It grows with the length of the source. With the square of it, each of these would take a minute or more
	test.each([
		['white space in a text', `<p>一${' '.repeat(200_000)}二</p>`],
		['line breaks in a text', `<p>一${'&#10;'.repeat(200_000)}二</p>`],
		['white space at the end of a text that is shown as it is', `<pre>一${' '.repeat(200_000)}</pre>`],
		['line breaks between the characters', `<p>${'一\n'.repeat(100_000)}</p>`],
		['characters that are not shown', `<p>一${'\u200D'.repeat(100_000)}\n二</p>`],
	])('for many %s', (_, source) => {
		expect(readHTML(source)).toHaveLength(1);
	});
});
