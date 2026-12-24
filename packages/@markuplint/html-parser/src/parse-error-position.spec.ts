import type { MLASTParseErrorCode } from '@markuplint/ml-ast';

import { ErrorCodes } from 'parse5';
import { describe, expect, test } from 'vitest';

import { parser } from './parser.js';

/** The code, the line and the column, and the text of an error */
type Expected = readonly [code: MLASTParseErrorCode, position: string, raw: string];

function cases(rows: readonly (readonly [code: string, ...expected: Expected[]])[]) {
	return rows.map(([code, ...expected]) => [code, expected] as const);
}

function errorsOf(code: string): Expected[] {
	return (parser.parse(code).parseErrors ?? []).map(error => [
		error.code,
		`${error.startLine}:${error.startCol}`,
		error.raw,
	]);
}

describe('a character reference is the error, from its `&` to its last character', () => {
	test.each(
		cases([
			['<p>&xyz;</p>', ['unknown-named-character-reference', '1:4', '&xyz;']],
			['<p>&amp text</p>', ['missing-semicolon-after-character-reference', '1:4', '&amp']],
			['<p>&ampfoo</p>', ['missing-semicolon-after-character-reference', '1:4', '&amp']],
			['<p>&notit;</p>', ['missing-semicolon-after-character-reference', '1:4', '&not']],
			['<p>&#38 a</p>', ['missing-semicolon-after-character-reference', '1:4', '&#38']],
			['<p>&#x26</p>', ['missing-semicolon-after-character-reference', '1:4', '&#x26']],
			['<p>&#;</p>', ['absence-of-digits-in-numeric-character-reference', '1:4', '&#;']],
			['<p>&#x;</p>', ['absence-of-digits-in-numeric-character-reference', '1:4', '&#x;']],
			['<p>&#xg</p>', ['absence-of-digits-in-numeric-character-reference', '1:4', '&#x']],
			['<p>&#a</p>', ['absence-of-digits-in-numeric-character-reference', '1:4', '&#']],
			['<p>&#0;</p>', ['null-character-reference', '1:4', '&#0;']],
			['<p>&#xD800;</p>', ['surrogate-character-reference', '1:4', '&#xD800;']],
			['<p>&#x1;</p>', ['control-character-reference', '1:4', '&#x1;']],
			['<p>&#x1FFFE;x</p>', ['noncharacter-character-reference', '1:4', '&#x1FFFE;']],
			['<p>&#x1FFFE;;</p>', ['noncharacter-character-reference', '1:4', '&#x1FFFE;']],
			[
				'<p>&#x1FFFE x</p>',
				['missing-semicolon-after-character-reference', '1:4', '&#x1FFFE'],
				['noncharacter-character-reference', '1:4', '&#x1FFFE'],
			],
			['<p>&#x110000;</p>', ['character-reference-outside-unicode-range', '1:4', '&#x110000;']],
			[
				'<p>&#1234567890123456789012345678901234567890;</p>',
				['character-reference-outside-unicode-range', '1:4', '&#1234567890123456789012345678901234567890;'],
			],
			[
				'<p>&amp&xyz;</p>',
				['missing-semicolon-after-character-reference', '1:4', '&amp'],
				['unknown-named-character-reference', '1:8', '&xyz;'],
			],
			['<p>\n  a &xyz; b</p>', ['unknown-named-character-reference', '2:5', '&xyz;']],
			['<p>a\r\n&xyz;</p>', ['unknown-named-character-reference', '2:1', '&xyz;']],
			['<p>😀 &xyz;</p>', ['unknown-named-character-reference', '1:7', '&xyz;']],
			['\u{FEFF}<p>&xyz;</p>', ['unknown-named-character-reference', '1:5', '&xyz;']],
			['<head>&xyz;</head>', ['unknown-named-character-reference', '1:7', '&xyz;']],
		]),
	)('%j', (code, expected) => {
		expect(errorsOf(code)).toStrictEqual(expected);
	});
});

describe('a reference that has no such name is an error in a value as well', () => {
	test.each(
		cases([
			[
				'<p title="&xyz;&amp">a</p>',
				['unknown-named-character-reference', '1:11', '&xyz;'],
				['missing-semicolon-after-character-reference', '1:16', '&amp'],
			],
			[`<a href='?a=1&b;c'>a</a>`, ['unknown-named-character-reference', '1:14', '&b;']],
			['<p title=&xyz;>a</p>', ['unknown-named-character-reference', '1:10', '&xyz;']],
			['<p title="\n&notit;">a</p>', ['unknown-named-character-reference', '2:1', '&notit;']],
			[
				'</p title="&xyz;">',
				['unknown-named-character-reference', '1:12', '&xyz;'],
				['end-tag-with-attributes', '1:18', ''],
			],
			['<a href="?a&copy=1&copyx=2&b=3&c">a</a>'],
			['<p title="&amp;xyz; & ; &; &#38; &lang; a&b c;">a</p>'],
		]),
	)('%j', (code, expected) => {
		expect(errorsOf(code)).toStrictEqual(expected);
	});
});

describe('a character that is not allowed where it is is the error', () => {
	test.each(
		cases([
			['<p a"b=1>', ['unexpected-character-in-attribute-name', '1:5', '"']],
			['<p a<b>', ['unexpected-character-in-attribute-name', '1:5', '<']],
			['<p a=b"c>', ['unexpected-character-in-unquoted-attribute-value', '1:7', '"']],
			['<p a=b=c>', ['unexpected-character-in-unquoted-attribute-value', '1:7', '=']],
			['<p =a>', ['unexpected-equals-sign-before-attribute-name', '1:4', '=']],
			['<p a / b>', ['unexpected-solidus-in-tag', '1:6', '/']],
			['<p a/b>', ['unexpected-solidus-in-tag', '1:5', '/']],
			['</p/>', ['end-tag-with-trailing-solidus', '1:4', '/']],
			['a\0b', ['unexpected-null-character', '1:2', '\0']],
			['<p a\0b>', ['unexpected-null-character', '1:5', '\0']],
			['ab\u0001cd', ['control-character-in-input-stream', '1:3', '\u0001']],
			['a\uFFFEb', ['noncharacter-in-input-stream', '1:2', '\uFFFE']],
			['a\u{1FFFE}b', ['noncharacter-in-input-stream', '1:2', '\u{1FFFE}']],
			['a\uD800b', ['surrogate-in-input-stream', '1:2', '\uD800']],
		]),
	)('%j', (code, expected) => {
		expect(errorsOf(code)).toStrictEqual(expected);
	});
});

describe('the line and the column are those of the nodes', () => {
	test.each(
		cases([
			['<p>a &\nb</p>\n<p>&xyz;</p>', ['unknown-named-character-reference', '3:4', '&xyz;']],
			['<p>a &\r\nb</p>\r\n<p>&xyz;</p>', ['unknown-named-character-reference', '3:4', '&xyz;']],
			['<p title="a &\nb">&xyz;</p>', ['unknown-named-character-reference', '2:4', '&xyz;']],
			['a\r<p>&xyz;</p>', ['unknown-named-character-reference', '1:6', '&xyz;']],
		]),
	)('%j', (code, expected) => {
		expect(errorsOf(code)).toStrictEqual(expected);
	});
});

describe('another error is the word that it is in or after', () => {
	test.each(
		cases([
			['<p id="a" id="b">a</p>', ['duplicate-attribute', '1:11', 'id']],
			['<p\n\tid="a"\n\tid="b">a</p>', ['duplicate-attribute', '3:2', 'id']],
			['<!DOCTYPE html PUBLIC>', ['missing-doctype-public-identifier', '1:16', 'PUBLIC']],
			['<!-- a <!-- b --> c -->', ['nested-comment', '1:9', '!--']],
			['<!-- a --!>', ['incorrectly-closed-comment', '1:8', '--!']],
			['<!a>', ['incorrectly-opened-comment', '1:2', '!a']],
			["<p a='1'b='2'>", ['missing-whitespace-between-attributes', '1:9', 'b']],
			['<p a=>', ['missing-attribute-value', '1:6', '']],
			['</>', ['missing-end-tag-name', '1:3', '']],
			['<div /><p>a', ['non-void-html-element-start-tag-with-trailing-solidus', '1:1', '<div />']],
		]),
	)('%j', (code, expected) => {
		expect(errorsOf(code)).toStrictEqual(expected);
	});
});

test('the text is the source from the start to the end of the error, whatever the error is', () => {
	// Each of them has an error of another kind, and each has text before it, on its line and on the line above
	const parts = [
		'&xyz; &amp &#; &#0; &#xD800; &#1; &#xFFFE; &#x110000;',
		'a &\nb &\r\n<p a="&\n">&xyz;</p>',
		'a\rb &\r<p>&xyz;</p>',
		'<p a a a"b c=d"e =f g= / h>',
		`<p a='1'b='2' c= ><p a / b><div />`,
		'<!-- a <!-- b --> <!-- c --!> <!--> <!a> <?b> <![CDATA[c]]>',
		'<1></1></></p a></p/>',
		'<!DOCTYPE><!DOCTYPE x "y"><!DOCTYPE html PUBLIC"a""b"c><!DOCTYPEhtml PUBLIC><!DOCTYPE html PUBLIC a>',
		'<!DOCTYPE html PUBLIC "a><!DOCTYPE html SYSTEM><!DOCTYPE html SYSTEM"a"><!DOCTYPE html SYSTEM a>',
		'<!DOCTYPE html SYSTEM "a>',
		'a\0b\u0001c\uFFFEd\uD800e',
		'<table><b>a</b></table><b><i></b></i><a><a></a></a><svg><![CDATA[f',
		'<script><!--<script>',
		'<?a',
		'<p a="',
		'</',
		'<!-- a',
		'<!DOCTYPE html',
	];
	const codes = new Set<string>();
	for (const part of parts) {
		const code = `<div>\nabc ${part}`;
		for (const error of parser.parse(code).parseErrors ?? []) {
			const before = code.slice(0, error.startOffset).split('\n');
			const through = code.slice(0, error.endOffset).split('\n');
			expect(error).toStrictEqual({
				code: error.code,
				startOffset: error.startOffset,
				startLine: before.length,
				startCol: before.at(-1)!.length + 1,
				endOffset: error.endOffset,
				endLine: through.length,
				endCol: through.at(-1)!.length + 1,
				raw: code.slice(error.startOffset, error.endOffset),
			});
			codes.add(error.code);
		}
	}
	// The ones that are left are of the tree construction, which tells the range of a token
	expect(Object.values(ErrorCodes).filter(code => !codes.has(code))).toStrictEqual([
		'non-conforming-doctype',
		'missing-doctype',
		'misplaced-doctype',
		'end-tag-without-matching-open-element',
		'closing-of-element-with-open-child-elements',
		'disallowed-content-in-noscript-in-head',
		'open-elements-left-after-eof',
		'abandoned-head-element-child',
		'misplaced-start-tag-for-head-element',
		'nested-noscript-in-head',
	]);
});
