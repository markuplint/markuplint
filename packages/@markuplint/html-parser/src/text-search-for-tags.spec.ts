import { describe, expect, test } from 'vitest';

import { HtmlParser } from './parser.js';

const summarize = (code: string) => {
	const doc = new HtmlParser().parse(code, { documentMode: 'fragment' });
	return {
		nodes: doc.nodeList.map(node => `${node.type}:${node.nodeName}:${JSON.stringify(node.raw)}@${node.offset}`),
		parseErrors: (doc.parseErrors ?? []).map(error => error.code),
	};
};

describe('The text of a script element is searched for tags, and no text makes the parse throw', () => {
	test('a CDATA section in an SVG script that holds a solidus is one text', () => {
		expect(summarize('<svg><script><![CDATA[ a<b / c ]]></script></svg>').nodes).toStrictEqual([
			'starttag:svg:"<svg>"@0',
			'starttag:script:"<script>"@5',
			'text:#text:"<![CDATA[ a<b / c ]]>"@13',
			'endtag:script:"</script>"@34',
			'endtag:svg:"</svg>"@43',
		]);
	});

	test('text that reads as a start tag with a solidus in it is the start tag that the HTML tokenizer reads', () => {
		// The tag goes on to the next `>`, so it takes the end tag of the script as attributes
		expect(summarize("<svg><script> a<b.c; ('x') </script></svg>").nodes).toStrictEqual([
			'starttag:svg:"<svg>"@0',
			'starttag:script:"<script>"@5',
			'text:#text:" a"@13',
			`starttag:b.c;:"<b.c; ('x') </script>"@15`,
			'endtag:svg:"</svg>"@36',
		]);
	});

	test('the text of an HTML script does not take part', () => {
		expect(summarize('<script> a<b / c </script>').nodes).toStrictEqual([
			'starttag:script:"<script>"@0',
			'endtag:script:"</script>"@17',
		]);
	});

	test('a less-than sign that starts no tag is text', () => {
		expect(summarize('<svg><script>if (a < b) {}</script></svg>').nodes).toStrictEqual([
			'starttag:svg:"<svg>"@0',
			'starttag:script:"<script>"@5',
			'text:#text:"if (a < b) {}"@13',
			'endtag:script:"</script>"@26',
			'endtag:svg:"</svg>"@35',
		]);
	});
});

describe('A start tag with a value that is not closed in a text', () => {
	test('is an invalid node, and so are the end tags that the tokenizer drops with it', () => {
		expect(summarize('<svg><script> a<b c=" </script></svg>')).toStrictEqual({
			nodes: [
				'starttag:svg:"<svg>"@0',
				'starttag:script:"<script>"@5',
				'text:#text:" a"@13',
				'invalid:#invalid:"<b c=\\" "@15',
				'invalid:#invalid:"</script>"@22',
				'invalid:#invalid:"</svg>"@31',
			],
			parseErrors: ['eof-in-tag'],
		});
	});

	test('is an invalid node in the content of an HTML element', () => {
		expect(summarize('<div>a<b c=" d</div>')).toStrictEqual({
			nodes: [
				'starttag:div:"<div>"@0',
				'text:#text:"a"@5',
				'invalid:#invalid:"<b c=\\" d"@6',
				'invalid:#invalid:"</div>"@14',
			],
			parseErrors: ['eof-in-tag'],
		});
	});
});

describe('A start tag that has a character after a solidus', () => {
	test('keeps its raw', () => {
		expect(summarize('<div><a/b>x</a></div>').nodes).toContain('starttag:a:"<a/b>"@5');
	});
});
