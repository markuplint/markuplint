import { parser as jsxParser } from '@markuplint/jsx-parser';
import { createTestDocument } from '@markuplint/ml-core';
import { describe, expect, test } from 'vitest';

import { readComments } from './comments.js';

const valuesOf = (comments: ReturnType<typeof readComments>) => comments.map(({ value }) => value);

describe('HTML', () => {
	test('has the comments at any depth, each at its offset', () => {
		const source = '<!-- 一 --><p>a<!--二--></p><table><!--三--><tr><td>b</table>';
		const comments = readComments(createTestDocument(source));
		expect(comments).toStrictEqual([
			{ start: 0, value: ' 一 ' },
			{ start: source.indexOf('<!--二'), value: '二' },
			{ start: source.indexOf('<!--三'), value: '三' },
		]);
	});

	test.each([
		['<p>a<!--\nb\n--></p>', '\nb\n'],
		['<p>a<!-- b --!></p>', ' b '],
		['<p>a<!-- b', ' b'],
		['<p>a<!-- b -- c --></p>', ' b -- c '],
		['<p>a<!----></p>', ''],
		['<p>a<!--></p>', ''],
		['<p>a<!---></p>', ''],
		// The parser of HTML makes a comment of it
		['<p>a<!b></p>', '<!b>'],
	])('%j: what is written in the comment', (source, value) => {
		expect(valuesOf(readComments(createTestDocument(source)))).toStrictEqual([value]);
	});
});

test('HTML has none of a script or of a style sheet', () => {
	const source = '<script>/* a */ // b</script><style>/* c */</style><p title="<!-- d -->">e</p>';
	expect(readComments(createTestDocument(source))).toStrictEqual([]);
});

test.each([
	['/** b */', ' b '],
	['/**\n * b\n * c\n */', '\n b\n c\n '],
	['/*\r\n\t* b\r\n*/', '\r\n b\r\n'],
	['/***** b *****/', ' b ****'],
	['/* b * c */', ' b * c '],
	['/**/', ''],
	['/***/', ''],
	['// * b', ' * b'],
])('%j in a script: it is what is written between the marks', (source, value) => {
	const document = createTestDocument(`const a = <p>${source.startsWith('//') ? '' : `{${source}}`}</p>; ${source}`, {
		parser: jsxParser,
	});
	expect(new Set(valuesOf(readComments(document)))).toStrictEqual(new Set([value]));
});

test('JSX has those of the script as well', () => {
	const source = `/* 一 */
// 二
const a = <p title="/* no comment */">{/* 三 */}b{ok /* 四 */ && <b /* 五 */>c</b>}</p>;`;
	const comments = readComments(createTestDocument(source, { parser: jsxParser }));
	expect(valuesOf(comments)).toStrictEqual([' 一 ', ' 二', ' 三 ', ' 四 ', ' 五 ']);
	expect(comments.map(({ start }) => source.slice(start, start + 2))).toStrictEqual(['/*', '//', '/*', '/*', '/*']);
});
