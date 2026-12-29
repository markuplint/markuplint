import { describe, expect, test } from 'vitest';

import { parser } from './parser.js';

/** The branches of each statement, with their content in the place of the range */
function read(source: string) {
	return (parser.parse(source).flatStatements ?? []).map(({ branches }) =>
		branches.map(
			({ type, expression, startOffset, endOffset }) =>
				`${type}(${expression}) ${source.slice(startOffset, endOffset)}`,
		),
	);
}

describe('a statement', () => {
	test.each([
		['<% if (a) { %>1<% } %>', [['if(a) 1']]],
		['<% if (a) { %>1<% } else if (b) { %>2<% } else { %>3<% } %>', [['if(a) 1', 'if:elseif(b) 2', 'if:else() 3']]],
		['<% xs.forEach(x => { %>1<% }) %>', [['each(xs) 1']]],
		['<% for (const x of xs) { %>1<% } %>', [['each(const x of xs) 1']]],
		['<%_ if (a) { _%>1<%_ } else { -%>2<%_ } _%>', [['if(a) 1', 'if:else() 2']]],
		['<div <% if (a) { %>id="a"<% } %>>', [['if(a) id="a"']]],
		[
			'<% switch (a) { case 1: %>1<% break; case 2: %>2<% break; default: %>3<% } %>',
			[['switch:case(1) 1', 'switch:case(2) 2', 'switch:default() 3']],
		],
	])('%s', (source, expected) => {
		expect(read(source)).toStrictEqual(expected);
	});
});

describe('one block has the end of a statement and a part of another one', () => {
	test.each([
		['<% if (a) { xs.forEach(x => { %>1<% }) } else { %>2<% } %>', [['if(a) 1', 'if:else() 2'], ['each(xs) 1']]],
		['<% if (a) { %>1<% } if (b) { %>2<% } %>', [['if(a) 1'], ['if(b) 2']]],
	])('%s', (source, expected) => {
		expect(read(source)).toStrictEqual(expected);
	});
});

describe('what is not read', () => {
	test.each([
		['<% form(function () { %>1<% }) %>', []],
		['<% if (a) { %>1', []],
		['<% } else { %>2<% } %>', []],
		[`<% if (a) { %>1<% b('%>') %>2<% } else { %>3<% } %>`, []],
		['<%= a %><%# if (a) { %><%# } %><%% if (a) { %>', []],
		['<p>a</p>', []],
	])('%s', (source, expected) => {
		expect(read(source)).toStrictEqual(expected);
	});
});

describe('the tags of a statement in a start tag', () => {
	/** The attributes, a block that is taken for one being a spread */
	const attributesOf = (source: string) =>
		parser
			.parse(source)
			.nodeList.flatMap(node => (node.type === 'starttag' ? node.attributes : []))
			.map(({ type, raw }) => [type, raw]);

	test.each([
		[
			'<p <% if (a) { %> id="b" <% } %> class="c">',
			[
				['attr', 'id="b"'],
				['attr', 'class="c"'],
			],
		],
		[
			'<p <% if (a) { %> id="b" <% } else { %> id="c" <% } %>>',
			[
				['attr', 'id="b"'],
				['attr', 'id="c"'],
			],
		],
		['<p <%# a %> id="b">', [['attr', 'id="b"']]],
	])('they are no attributes, as they render nothing: %s', (source, expected) => {
		expect(attributesOf(source)).toStrictEqual(expected);
	});

	test.each([
		['<p <% a() %>>', [['spread', '<% a() %>']]],
		['<p <% if (a) { %><%- b %><% } %>>', [['spread', '<% if (a) { %><%- b %><% } %>']]],
		['<p <% if (a) { %> <%- b %> <% } %>>', [['spread', '<%- b %>']]],
		// Without white space between them, the block and the attribute are one that is not known
		['<p <% if (a) { %>id="b"<% } %>>', [['spread', '<% if (a) { %>id="b"']]],
	])('what may render an attribute is one that is not known: %s', (source, expected) => {
		expect(attributesOf(source)).toStrictEqual(expected);
	});
});

test('the tags of a statement in the content render nothing, unlike the other blocks', () => {
	const blocks = parser
		.parse('<%# a %><% if (a) { %><%= b %><% } else { c() %><% d() %><% } %>')
		.nodeList.map(node => [node.raw, node.type === 'psblock' ? node.rendersNothing : null]);
	expect(blocks).toStrictEqual([
		['<%# a %>', undefined],
		['<% if (a) { %>', true],
		['<%= b %>', undefined],
		['<% } else { c() %>', true],
		['<% d() %>', undefined],
		['<% } %>', true],
	]);
});

test.each([
	['<% const a = 1; %>', true],
	['<%_ let a = b(c) -%>', true],
	['<% xs.push(1) %>', true],
	['<% item() %>', false],
	['<% a = 1; item(a) %>', false],
	['<% include a %>', false],
	['<%- a %>', false],
])('whether a code renders nothing: %s', (code, expected) => {
	const block = parser.parse(code).nodeList[0];
	expect(
		block?.type === 'psblock' && [block.rendersNothing ?? false, block.renderedText?.length === 0],
	).toStrictEqual([expected, expected]);
});

test.each([
	['<% item(() => { %><p>a</p><% }) %>', true],
	['<%_ item(() => { _%><p>a</p><%_ }) _%>', true],
	['<%- item(() => { %><p>a</p><% }) %>', true],
	['<%= item(() => { %><p>a</p><% }) %>', true],
	['<% function item() { %><p>a</p><% } %>', true],
	['<% item(() => { %><p>a</p><% }, () => { %><p>b</p><% }) %>', true],
	['<% xs.forEach(x => { %><p>a</p><% }) %>', false],
	['<%- xs.map(x => { %><p>a</p><% }) %>', false],
	['<% if (a) { %><p>a</p><% } %>', false],
	['<% (() => { %><p>a</p><% })() %>', false],
	['<%- item(a) %><p>a</p>', false],
])('whether what is in a tag is given to code: %s', (source, expected) => {
	expect(parser.parse(source).nodeList.some(({ nodeName }) => nodeName === '#unknown')).toBe(expected);
});

test('an output tag that a loop starts in renders something itself', () => {
	const source = '<%- xs.map(x => { %><p>a</p><% }) %>';
	expect(read(source)).toStrictEqual([['each(xs) <p>a</p>']]);
	const [block] = parser.parse(source).nodeList;
	expect(block?.type === 'psblock' && [block.rendersNothing, block.renderedText]).toStrictEqual([undefined, [null]]);
});
