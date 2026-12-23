import { nodeListToDebugMaps, parseEmbedded } from '@markuplint/parser-utils';
import { describe, test, expect } from 'vitest';

import { parser } from './index.js';

const place = { offset: 30, line: 3, col: 9 } as const;

describe('an HTML code that is a part of a larger source', () => {
	test.each([
		['elements', '<p a="b"\n c>x</p>\n<br>'],
		['text at the start', 'x <b>y</b>'],
		['white space at the start', ' \n <b>y</b>'],
		['an end tag that nothing opens', '</b>'],
		['a head', '<head><title>x</title></head>'],
		['a document', '<!doctype html>\n<html><body>x</body></html>'],
		['a document that omits its first tags', '<script>x</script>\n<html>'],
		['a parse error', '<p a a>x'],
	])('has the tree and the positions that a parse with the offsets of its place gives: %s', (_, code) => {
		const document = parseEmbedded(code, place, (rawCode, offsets) => parser.parse(rawCode, offsets));
		const expected = parser.parse(code, {
			offsetOffset: place.offset,
			offsetLine: place.line,
			offsetColumn: place.col,
		});
		expect(nodeListToDebugMaps(document.nodeList, true)).toStrictEqual(
			nodeListToDebugMaps(expected.nodeList, true),
		);
		expect(document.parseErrors).toStrictEqual(expected.parseErrors);
	});
});
