import { expect, test } from 'vitest';

import { parser } from './parser.js';

function errorsOf(code: string) {
	return (parser.parse(code, { documentMode: 'fragment' }).parseErrors ?? []).map(error => [
		error.code,
		`${error.startLine}:${error.startCol}`,
		error.raw,
	]);
}

test.each([
	['content', '<p><%= a %></p>'],
	['content, over lines', '<%\n a\n%>\n<p></p>'],
	['an attribute name of which the same characters are written', '<p data-<%= a %>="1" data-<%= b %>="2"></p>'],
	['the digits of a character reference', '<p>&#<%= a %>;</p>'],
	['the last digits of a character reference', '<p>&#x26<%= a %>;</p>'],
	['the hexadecimal digits of a character reference, in a value', '<p title="&#x<%= a %>;"></p>'],
	['the name of a character reference', '<p>&<%= a %>;</p>'],
])('a block is no error of the markup: %s', (_, code) => {
	expect(errorsOf(code)).toStrictEqual([]);
});

test.each([
	['<p><%= a %>&xyz;<%= b %></p>', ['unknown-named-character-reference', '1:12', '&xyz;']],
	['<%\n a\n%>\n<p>&xyz;</p>', ['unknown-named-character-reference', '4:4', '&xyz;']],
	['<p>&amp<%= a %></p>', ['missing-semicolon-after-character-reference', '1:4', '&amp']],
	['<p>&#0;<%= a %></p>', ['null-character-reference', '1:4', '&#0;']],
	['<p id="a" <%= a %> id="b"></p>', ['duplicate-attribute', '1:20', 'id']],
	['<!-- <%= a %> <!-- -->', ['nested-comment', '1:16', '!--']],
])('the markup next to a block has its errors: %s', (code, expected) => {
	expect(errorsOf(code)).toStrictEqual([expected]);
});

test('the text of an error that has a block in it is the source', () => {
	expect(errorsOf('<div class="<%= a %>" />')).toStrictEqual([
		['non-void-html-element-start-tag-with-trailing-solidus', '1:1', '<div class="<%= a %>" />'],
	]);
});
