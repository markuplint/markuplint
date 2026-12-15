import { describe, test, expect } from 'vitest';

import { parseStructuredFieldList } from './structured-field.js';

// @see https://www.rfc-editor.org/rfc/rfc9651#name-parsing-structured-fields

describe('valid', () => {
	test.each([
		['(a b)', ['inner-list'], 'an inner list of tokens'],
		['("https://example.com/*" response-origin);redirects=block', ['inner-list'], 'a string, a token, a parameter'],
		['(), (a)', ['inner-list', 'inner-list'], 'an empty inner list'],
		['1, (a)', ['item', 'inner-list'], 'an item and an inner list'],
		['  (a)', ['inner-list'], 'leading SP is discarded'],
		['(a)\t', ['inner-list'], 'trailing OWS is discarded'],
		['(a),\t(b)', ['inner-list', 'inner-list'], 'OWS around a comma'],
		['( a )', ['inner-list'], 'SP inside an inner list'],
		['(a); x', ['inner-list'], 'SP after a semicolon'],
		['(a);a;a', ['inner-list'], 'a duplicate key is not an error'],
		['(a;x=1)', ['inner-list'], 'a parameter of an item in an inner list'],
		['(a);*key.1_-=?1', ['inner-list'], 'every key character'],
		[':aGk:', ['item'], 'missing padding is accepted'],
		[':aGk=:', ['item'], 'padding'],
		[':aGl:', ['item'], 'non-zero pad bits are accepted'],
		[':aG=:', ['item'], 'partial padding'],
		['::', ['item'], 'an empty byte sequence'],
		['?0, ?1', ['item', 'item'], 'booleans'],
		['@1659578233', ['item'], 'a date'],
		['%"f%c3%bc"', ['item'], 'a display string'],
		['%"%f0%9f%98%80"', ['item'], 'a display string with a 4-byte UTF-8 sequence'],
		['%"a\\b"', ['item'], 'a backslash is an ordinary character of a display string'],
		['1.5, -12', ['item', 'item'], 'numbers'],
		['123456789012.123, 123456789012345', ['item', 'item'], 'the longest decimal and integer'],
		['"a \\"b\\" \\\\c"', ['item'], 'string escapes'],
		['*tok:en/1', ['item'], 'token characters'],
		['', [], 'an empty list'],
		[' ', [], 'an empty list after SP'],
	])('%j: %s', (value, kinds) => {
		expect(parseStructuredFieldList(value)).toMatchObject({
			ok: true,
			members: kinds.map(kind => ({ kind })),
		});
	});

	test('a member is the text it was parsed from', () => {
		expect(parseStructuredFieldList(' (a);x=1 , b;y')).toMatchObject({
			ok: true,
			members: [
				{ kind: 'inner-list', token: { value: '(a);x=1', offset: 1 } },
				{ kind: 'item', token: { value: 'b;y', offset: 11 } },
			],
		});
	});

	test('an inner list has its items, without their parameters, and its own parameters', () => {
		expect(parseStructuredFieldList('("x";p 1);redirects=block;webrtc')).toMatchObject({
			ok: true,
			members: [
				{
					kind: 'inner-list',
					items: [
						{ type: 'string', token: { value: '"x"', offset: 1 } },
						{ type: 'integer', token: { value: '1', offset: 7 } },
					],
					parameters: [
						{ key: 'redirects', type: 'token', token: { value: 'block', offset: 20 } },
						{ key: 'webrtc', type: 'boolean', token: { value: 'webrtc', offset: 26 } },
					],
				},
			],
		});
	});
});

describe('invalid', () => {
	test.each([
		// > Discard any leading SP characters from input_string.
		// @see https://www.rfc-editor.org/rfc/rfc9651#name-parsing-structured-fields
		['\t(a)', { reason: 'unexpected-space', raw: '\t', offset: 0 }, 'a leading TAB'],
		[',(a)', { reason: 'unexpected-token', raw: ',', offset: 0 }, 'a leading comma'],
		['(a', { reason: 'missing-token', raw: '', offset: 2 }, 'an unclosed inner list'],
		['(', { reason: 'missing-token', raw: '', offset: 1 }, 'an unclosed empty inner list'],
		['(a ', { reason: 'missing-token', raw: '', offset: 3 }, 'an unclosed inner list after SP'],
		['(a),', { reason: 'missing-token', raw: '', offset: 4 }, 'a trailing comma'],
		['(a) ,,', { reason: 'unexpected-comma', raw: ',', offset: 5 }, 'a second comma'],
		['(a) (b)', { reason: 'missing-comma', raw: '(', offset: 4 }, 'no comma between members'],
		['(a)(b)', { reason: 'unexpected-token', raw: '(', offset: 3 }, 'no comma or space between members'],
		['(a) )', { reason: 'unexpected-token', raw: ')', offset: 4 }, 'a character that cannot start a member'],
		['(a) \n(b)', { reason: 'unexpected-newline', raw: '\n', offset: 4 }, 'LF after SP'],
		['(a),\n(b)', { reason: 'unexpected-newline', raw: '\n', offset: 4 }, 'LF after a comma'],
		['(a) ;x', { reason: 'unexpected-space', raw: ' ', offset: 3 }, 'SP before a semicolon'],
		['(a);', { reason: 'missing-token', raw: '', offset: 4 }, 'a semicolon without a key'],
		['(a);x=', { reason: 'missing-token', raw: '', offset: 6 }, 'a parameter without a value'],
		['(a);Redirects=block', { reason: 'unexpected-token', raw: 'R', offset: 4 }, 'an uppercase key'],
		['(a\tb)', { reason: 'unexpected-space', raw: '\t', offset: 2 }, 'TAB inside an inner list'],
		['(ä)', { reason: 'unexpected-token', raw: 'ä', offset: 1 }, 'non-ASCII'],
		['(😀)', { reason: 'unexpected-token', raw: '😀', offset: 1 }, 'non-ASCII, a surrogate pair'],
		['"x', { reason: 'missing-token', raw: '', offset: 2 }, 'an unclosed string'],
		['"\\', { reason: 'missing-token', raw: '', offset: 2 }, 'a backslash at the end of a string'],
		['"\\a"', { reason: 'unexpected-token', raw: 'a', offset: 2 }, 'an escape other than \\" and \\\\'],
		['"a\tb"', { reason: 'unexpected-space', raw: '\t', offset: 2 }, 'TAB inside a string'],
		['"\u007F"', { reason: 'unexpected-token', raw: '\u007F', offset: 1 }, 'DEL inside a string'],
		['?2', { reason: 'unexpected-token', raw: '2', offset: 1 }, 'a boolean other than ?0 and ?1'],
		['@a', { reason: 'unexpected-token', raw: 'a', offset: 1 }, 'a date that is not a number'],
		['@1.5', { reason: 'syntax-error', raw: '@1.5', offset: 0 }, 'a decimal date'],
		['1.', { reason: 'syntax-error', raw: '1.', offset: 0 }, 'a decimal without fraction digits'],
		['1.2345', { reason: 'syntax-error', raw: '1.2345', offset: 0 }, 'four fraction digits'],
		[
			'123456789012.12345',
			{ reason: 'syntax-error', raw: '123456789012.1234', offset: 0 },
			'a decimal longer than 16 characters',
		],
		[
			'1234567890123.1',
			{ reason: 'syntax-error', raw: '1234567890123', offset: 0 },
			'13 integer digits of a decimal',
		],
		['1234567890123456', { reason: 'syntax-error', raw: '1234567890123456', offset: 0 }, '16 integer digits'],
		['-', { reason: 'missing-token', raw: '', offset: 1 }, 'a sign without digits'],
		[':aGk', { reason: 'missing-token', raw: '', offset: 4 }, 'an unclosed byte sequence'],
		[':a*:', { reason: 'unexpected-token', raw: '*', offset: 2 }, 'a character outside base64'],
		[':a:', { reason: 'syntax-error', raw: ':a:', offset: 0 }, '4n+1 base64 characters'],
		[':a=b:', { reason: 'syntax-error', raw: ':a=b:', offset: 0 }, '= before the end'],
		[':aGk==:', { reason: 'syntax-error', raw: ':aGk==:', offset: 0 }, 'more = than padding needs'],
		[':YWJj==:', { reason: 'syntax-error', raw: ':YWJj==:', offset: 0 }, '= after a complete quantum'],
		[':aGk===:', { reason: 'syntax-error', raw: ':aGk===:', offset: 0 }, 'three ='],
		['%a', { reason: 'unexpected-token', raw: 'a', offset: 1 }, '% not followed by a quote'],
		['%"ab', { reason: 'missing-token', raw: '', offset: 4 }, 'an unclosed display string'],
		['%"%', { reason: 'missing-token', raw: '', offset: 3 }, 'a truncated escape'],
		['%"%a', { reason: 'missing-token', raw: '', offset: 4 }, 'a one-digit escape'],
		['%"%A9"', { reason: 'unexpected-token', raw: 'A', offset: 3 }, 'uppercase hex'],
		['%"a\tb"', { reason: 'unexpected-space', raw: '\t', offset: 3 }, 'TAB inside a display string'],
		['%"\u007F"', { reason: 'unexpected-token', raw: '\u007F', offset: 2 }, 'DEL inside a display string'],
		['%"%ff"', { reason: 'syntax-error', raw: '%"%ff"', offset: 0 }, 'an invalid UTF-8 lead byte'],
		['%"%c0%80"', { reason: 'syntax-error', raw: '%"%c0%80"', offset: 0 }, 'an overlong UTF-8 form'],
		['%"%e0%80%80"', { reason: 'syntax-error', raw: '%"%e0%80%80"', offset: 0 }, 'an overlong 3-byte form'],
		['%"%ed%a0%80"', { reason: 'syntax-error', raw: '%"%ed%a0%80"', offset: 0 }, 'a surrogate'],
		['%"%f4%90%80%80"', { reason: 'syntax-error', raw: '%"%f4%90%80%80"', offset: 0 }, 'above U+10FFFF'],
		['%"%c3"', { reason: 'syntax-error', raw: '%"%c3"', offset: 0 }, 'a truncated sequence'],
		['%"%e2%28%a1"', { reason: 'syntax-error', raw: '%"%e2%28%a1"', offset: 0 }, 'a bad continuation byte'],
		['!', { reason: 'unexpected-token', raw: '!', offset: 0 }, 'a character that starts no item'],
	])('%j: %s', (value, expected) => {
		expect(parseStructuredFieldList(value)).toMatchObject({
			ok: false,
			unmatched: { matched: false, ...expected },
		});
	});
});
