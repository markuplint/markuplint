import type { MLASTText } from '@markuplint/ml-ast';

import { describe, test, expect } from 'vitest';

import { ignoreBlock, restoreNode } from './ignore-block.js';
import { Parser } from './parser.js';

const tags = [
	{
		type: 'ejs-tag',
		start: /<%/,
		end: /%>/,
	},
];

describe('ignoreBlock', () => {
	test('basic', () => {
		const result = ignoreBlock('<div><%= test %></div>', tags);
		expect(result).toStrictEqual({
			source: '<div><%= test %></div>',
			replaced: '<div><!></div>',
			stack: [
				{
					type: 'ejs-tag',
					index: 5,
					startTag: '<%',
					taggedCode: '= test ',
					endTag: '%>',
					resolved: false,
				},
			],
			maskChar: '',
		});
	});

	test('2 tags', () => {
		const result = ignoreBlock('<div><%= test %></div><div><%= test2 %></div>', tags);
		expect(result).toStrictEqual({
			source: '<div><%= test %></div><div><%= test2 %></div>',
			replaced: '<div><!></div><div><!></div>',
			stack: [
				{
					type: 'ejs-tag',
					index: 5,
					startTag: '<%',
					taggedCode: '= test ',
					endTag: '%>',
					resolved: false,
				},
				{
					type: 'ejs-tag',
					index: 27,
					startTag: '<%',
					taggedCode: '= test2 ',
					endTag: '%>',
					resolved: false,
				},
			],
			maskChar: '',
		});
	});

	test('without closing tag', () => {
		const result = ignoreBlock('<div><%= test', tags);
		expect(result).toStrictEqual({
			source: '<div><%= test',
			replaced: '<div><!>',
			stack: [
				{
					type: 'ejs-tag',
					index: 5,
					startTag: '<%',
					taggedCode: '= test',
					endTag: null,
					resolved: false,
				},
			],
			maskChar: '',
		});
	});

	test('with line break', () => {
		const result = ignoreBlock('<div><% if () {\n\t\n} %></div>', tags);
		expect(result).toStrictEqual({
			source: '<div><% if () {\n\t\n} %></div>',
			replaced: '<div><!\n\n></div>',
			stack: [
				{
					type: 'ejs-tag',
					index: 5,
					startTag: '<%',
					taggedCode: ' if () {\n\t\n} ',
					endTag: '%>',
					resolved: false,
				},
			],
			maskChar: '',
		});
	});

	test('CRLF', () => {
		const result = ignoreBlock('<div><%\r\nif () {\r\n}\r\n%></div>', tags);
		expect(result).toStrictEqual({
			source: '<div><%\r\nif () {\r\n}\r\n%></div>',
			replaced: '<div><!\n\n\n></div>',
			stack: [
				{
					type: 'ejs-tag',
					index: 5,
					startTag: '<%',
					taggedCode: '\r\nif () {\r\n}\r\n',
					endTag: '%>',
					resolved: false,
				},
			],
			maskChar: '',
		});
	});

	test('multiple tags', () => {
		const result = ignoreBlock('<% 1 %>2<%= 3 %>4<%_ 5 _%>6<%- 7 -%>8<%% 9 %>', [
			{
				type: 'ejs-whitespace-slurping',
				start: /<%_/,
				end: /%>/,
			},
			{
				type: 'ejs-output-value',
				start: /<%=/,
				end: /%>/,
			},
			{
				type: 'ejs-output-unescaped',
				start: /<%-/,
				end: /%>/,
			},
			{
				type: 'ejs-comment',
				start: /<%#/,
				end: /%>/,
			},
			{
				type: 'ejs-scriptlet',
				start: /<%(?!%)/,
				end: /%>/,
			},
		]);

		expect(result).toStrictEqual({
			source: '<% 1 %>2<%= 3 %>4<%_ 5 _%>6<%- 7 -%>8<%% 9 %>',
			replaced: '<!>2<!>4<!>6<!>8<%% 9 %>',
			stack: [
				{
					type: 'ejs-scriptlet',
					index: 0,
					startTag: '<%',
					taggedCode: ' 1 ',
					endTag: '%>',
					resolved: false,
				},
				{
					type: 'ejs-output-value',
					index: 8,
					startTag: '<%=',
					taggedCode: ' 3 ',
					endTag: '%>',
					resolved: false,
				},
				{
					type: 'ejs-whitespace-slurping',
					index: 17,
					startTag: '<%_',
					taggedCode: ' 5 _',
					endTag: '%>',
					resolved: false,
				},
				{
					type: 'ejs-output-unescaped',
					index: 27,
					startTag: '<%-',
					taggedCode: ' 7 -',
					endTag: '%>',
					resolved: false,
				},
			],
			maskChar: '',
		});
	});
});

describe('ignoreBlock in a start tag', () => {
	const mask = (length: number) => ignoreBlock('', tags).maskChar.repeat(length);

	test('a block in the place of an attribute is masked as the characters of a name', () => {
		expect(ignoreBlock('<div <%= attrs %> class="a"></div>', tags).replaced).toBe(
			`<div ${mask(12)} class="a"></div>`,
		);
	});

	test('a block in an unquoted value is masked as the characters of the value', () => {
		expect(ignoreBlock('<div id=<%= id %>></div>', tags).replaced).toBe(`<div id=${mask(9)}></div>`);
	});

	test('a block in a quoted value, or after the tag, is a bogus comment', () => {
		expect(ignoreBlock('<div id="<%= id %>"></div>', tags).replaced).toBe(`<div id="<!${mask(6)}>"></div>`);
		expect(ignoreBlock('<div title="a>b"><%= x %></div>', tags).replaced).toBe(
			`<div title="a>b"><!${mask(5)}></div>`,
		);
		expect(ignoreBlock('<script>if (a<b) {}</script><%= x %>', tags).replaced).toBe(
			`<script>if (a<b) {}</script><!${mask(5)}>`,
		);
	});
});

describe('ignoreBlock: a code of many blocks', () => {
	// The limit is far above what a time that grows with the size takes (well under a second), and far below what one
	// that grows with the square of the size takes (tens of seconds)
	test.each([
		['in content', 'text of a template <%= value %>\n'.repeat(100_000)],
		['in one start tag', `<p ${'<%= value %> '.repeat(30_000)}>`],
		['after a `<` and a letter that is no tag', `a <b ${'<%= value %> '.repeat(30_000)}`],
	])('is masked in a time that does not grow with the square of its size: %s', (_, source) => {
		const start = performance.now();
		const { replaced } = ignoreBlock(source, tags);
		const elapsed = performance.now() - start;
		expect(replaced).toHaveLength(source.length);
		expect(replaced).not.toContain('value');
		expect(elapsed).toBeLessThan(5000);
	});
});

describe('restoreNode: a list of nodes that is not in the order of the code', () => {
	test('has the blocks in the places of their nodes', () => {
		class TestParser extends Parser<never> {}
		const source = '<%a%><%b%><%c%>';
		const text = (offset: number): MLASTText => ({
			uuid: `${offset}`,
			type: 'text',
			nodeName: '#text',
			raw: '<!@@>',
			offset,
			line: 1,
			col: offset + 1,
			depth: 0,
			parentNode: null,
			parentNodeUuid: null,
		});
		const nodeList = restoreNode(new TestParser(), [text(5), text(0), text(10)], ignoreBlock(source, tags, '@'));
		expect(nodeList.map(node => `${node.raw}@${node.offset}`)).toStrictEqual(['<%b%>@5', '<%a%>@0', '<%c%>@10']);
	});
});
