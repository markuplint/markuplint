import type { MLASTDocument, MLASTParseError } from '@markuplint/ml-ast';

import { describe, expect, test } from 'vitest';

import { HtmlParser } from './parser.js';

const EMBEDDED_PARSE_ERROR: MLASTParseError = {
	code: 'eof-in-tag',
	startOffset: 0,
	startLine: 1,
	startCol: 1,
	endOffset: 1,
	endLine: 1,
	endCol: 2,
	raw: '<',
};

/**
 * Throws after the parse has written the state of the document (`startTagOffsets` and the like) and the embedded
 * parse errors, which is what any failure of a later step does.
 */
class ThrowingParser extends HtmlParser {
	shouldThrow = false;

	afterParse(...args: Parameters<HtmlParser['afterParse']>) {
		const nodeList = super.afterParse(...args);
		if (this.shouldThrow) {
			this.accumulateParseErrors([EMBEDDED_PARSE_ERROR]);
			throw new Error('failed');
		}
		return nodeList;
	}
}

const summarize = (doc: MLASTDocument) =>
	doc.nodeList.map(node => `${node.type}:${node.nodeName}:${JSON.stringify(node.raw)}`);

describe('The parser after a parse that threw', () => {
	const code = '<div><p>x</p></div>';

	test('parses the next document as a fresh parser does', () => {
		const parser = new ThrowingParser();
		parser.shouldThrow = true;
		expect(() => parser.parse(code)).toThrow('failed');
		parser.shouldThrow = false;

		const expected = summarize(new HtmlParser().parse(code));
		expect(summarize(parser.parse(code))).toStrictEqual(expected);
		expect(summarize(parser.parse('<div><p>y</p></div>'))).toStrictEqual(
			summarize(new HtmlParser().parse('<div><p>y</p></div>')),
		);
	});

	test('does not hand the parse errors of the failed document to the next one', () => {
		const parser = new ThrowingParser();
		parser.shouldThrow = true;
		expect(() => parser.parse(code)).toThrow('failed');
		parser.shouldThrow = false;

		expect(parser.parse(code).parseErrors).toStrictEqual(new HtmlParser().parse(code).parseErrors);
	});

	test('does not keep the depth that the failed parse was given', () => {
		const parser = new ThrowingParser();
		parser.shouldThrow = true;
		expect(() => parser.parse(code, { depth: 3 })).toThrow('failed');
		parser.shouldThrow = false;

		expect(parser.parse(code).nodeList.map(node => node.depth)).toStrictEqual(
			new HtmlParser().parse(code).nodeList.map(node => node.depth),
		);
	});
});
