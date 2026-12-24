import type { MLParser } from '@markuplint/ml-ast';

import { parser as jsxParser } from '@markuplint/jsx-parser';
import { parser as markdownParser } from '@markuplint/markdown-parser';
import { describe, expect, test } from 'vitest';

import { createTestDocument } from '../../test/index.js';

function textsOf(source: string, parser?: MLParser) {
	const document = createTestDocument(source, parser && { parser });
	return document.nodeList.filter(node => node.is(node.TEXT_NODE));
}

function blocksOf(source: string) {
	const document = createTestDocument(source, { parser: jsxParser });
	return document.nodeList.filter(node => node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK));
}

describe('MLText#renderedText', () => {
	test.each([
		['<p>a</p>', [{ text: 'a', start: 0, end: 1 }]],
		[
			'<p>a&amp;b</p>',
			[
				{ text: 'a', start: 0, end: 1 },
				{ text: '&', start: 1, end: 6 },
				{ text: 'b', start: 6, end: 7 },
			],
		],
		['<p>\n\ta\n\tb\n</p>', [{ text: '\n\ta\n\tb\n', start: 0, end: 7 }]],
		// The tokenizer reads no reference here
		['<iframe>&lt;</iframe>', [{ text: '&lt;', start: 0, end: 4 }]],
		// A CDATA section is its characters as written
		[
			'<svg>a&amp;<![CDATA[&amp;]]>&lt;</svg>',
			[
				{ text: 'a', start: 0, end: 1 },
				{ text: '&', start: 1, end: 6 },
				{ text: '&amp;', start: 15, end: 20 },
				{ text: '<', start: 23, end: 27 },
			],
		],
		['<svg><![CDATA[a', [{ text: 'a', start: 9, end: 10 }]],
	])('of %j is the data, piece by piece', (source, pieces) => {
		const [text] = textsOf(source);
		expect(text?.renderedText).toStrictEqual(pieces);
		expect(text?.renderedText.map(piece => piece.text).join('')).toBe(text?.data);
	});

	test('of JSX has its lines put together, which the data has not', () => {
		const [text] = textsOf('<p>\n\ta&lt;\n\tb\n</p>', jsxParser);
		expect(text?.data).toBe('\n\ta<\n\tb\n');
		expect(text?.renderedText).toStrictEqual([
			{ text: 'a', start: 2, end: 3 },
			{ text: '<', start: 3, end: 7 },
			{ text: ' ', start: 7, end: 9 },
			{ text: 'b', start: 9, end: 10 },
		]);
	});

	test('of the indentation in JSX is nothing', () => {
		expect(textsOf('<p>\n\t<b />\n</p>', jsxParser).map(text => text.renderedText)).toStrictEqual([[], []]);
	});

	test.each([
		// The parser reads the text otherwise than HTML does, and says only what it gives
		['`a&amp;b`', 'a&amp;b', [{ text: 'a&amp;b', start: 0, end: 7 }]],
		[String.raw`a\*b`, 'a*b', [{ text: 'a*b', start: 0, end: 4 }]],
	])('of %j of Markdown is the data that the parser gives', (source, data, pieces) => {
		const text = textsOf(source, markdownParser).find(node => node.data === data);
		expect(text?.renderedText).toStrictEqual(pieces);
	});
});

describe('MLBlock#renderedText', () => {
	test('is what the parser says of the block', () => {
		expect(
			blocksOf("<p>{/* comment */}{'a'}{ok && 'b'}{value}</p>").map(block => block.renderedText),
		).toStrictEqual([
			[],
			[{ text: 'a', start: 2, end: 3 }],
			[null, { text: 'b', start: 8, end: 9 }, null],
			undefined,
		]);
	});
});
