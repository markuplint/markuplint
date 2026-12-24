import { describe, expect, test } from 'vitest';

import { ignoreBlock } from './ignore-block.js';

const tags = [
	{ type: 'block', start: '<%', end: '%>' },
	{ type: 'comment', start: '{#', end: '#}' },
];

/** What is the name of each tag that has a block in or directly after it, and whether the block is a part of it */
const namesOf = (source: string) =>
	[...(ignoreBlock(source, tags).tagNames?.values() ?? [])].map(
		({ start, end, isEndTag, hasBlock }) =>
			`${isEndTag ? '/' : ''}${source.slice(start, end)}${hasBlock ? ' ?' : ''}`,
	);

describe('the name of a tag with a block', () => {
	test.each([
		['a block goes on with it', '<h<% n %>>a</h<% n %>>', ['h<% n %> ?', '/h<% n %> ?']],
		['a block is in it', '<my-<% n %>-item></my-<% n %>-item>', ['my-<% n %>-item ?', '/my-<% n %>-item ?']],
		['a block is it', '<<% n %> class="a">a</<% n %>>', ['<% n %> ?', '/<% n %> ?']],
		['two blocks are it', '<<% n %><% m %>>a</<% n %><% m %>>', ['<% n %><% m %> ?', '/<% n %><% m %> ?']],
		['the blocks have other spaces', '<h<%n%>>a</h<%  n\n%>>', ['h<%n%> ?', '/h<%  n\n%> ?']],
		['the letters have another case', '<H<% n %>>a</h<% n %>>', ['H<% n %> ?', '/h<% n %> ?']],
		['there is no end tag', '<h<% n %>>a', ['h<% n %> ?']],
		['the end tag has another block', '<h<% n %>>a</h<% m %>>', ['h<% n %> ?', '/h<% m %> ?']],
		['the start tag is in another file', 'a</h<% n %>>', ['/h<% n %> ?']],
	])('has the block in it: %s', (_, source, names) => {
		expect(namesOf(source)).toStrictEqual(names);
	});

	test.each([
		['the name is that of an element', '<li<% a %>>a', ['li']],
		['the name is that of an element that is void', '<input<% a %>>', ['input']],
		['the name is that of a custom element', '<my-item<% a %>>', ['my-item']],
		['the name is that of an element, and its end tag has a block', '<li<% a %>>a</li<% b %>>', ['li', '/li']],
		['an end tag has the name', '<foo<% a %>>a</foo>', ['foo']],
		['an end tag has the name in other letters', '<Foo<% a %>>a</foo >', ['Foo']],
		['an end tag has the name before it', '<<% t %><% a %>>a</<% t %>>', ['<% t %> ?', '/<% t %> ?']],
		['a start tag has the name', '<foo>a</foo<% a %>>', ['/foo']],
	])('ends before the block: %s', (_, source, names) => {
		expect(namesOf(source)).toStrictEqual(names);
	});

	test.each([
		['nothing but a block is after a less-than sign', 'a <<% b %> c'],
		['a word is after the block, and no end tag repeats them', '<p>Under <<% a %>px</p>'],
		['no end tag repeats the block', '<<% a %>>b</<% c %>>'],
		['white space is before the block', '<p <% a %>>'],
		['the block is a value', '<p id=<% a %>>'],
		['the block is after a solidus', '<br/<% a %>>'],
		['the block is before a name', '<p><% a %>b</p>'],
		['what is before it is no letter', 'a <1<% b %>>'],
		['no block is in a tag', '<p><% a %></p>'],
	])('is not looked for: %s', (_, source) => {
		expect(ignoreBlock(source, tags).tagNames).toBeUndefined();
	});

	test('is the longest one that an end tag has', () => {
		expect(namesOf('<h<% n %><% a %>>a</h<% n %>><h></h>')).toStrictEqual(['h<% n %> ?', '/h<% n %> ?']);
	});

	test('tells what it starts with, and what to compare it by', () => {
		const names = ignoreBlock('<H<%n%>>a</h<% n %>>', tags).tagNames!;
		expect(
			[...names].map(([offset, { tagStart, literal, key }]) => [offset, tagStart, literal, key]),
		).toStrictEqual([
			[0, 0, 'h', 'h <%n%>'],
			[9, 9, 'h', 'h <%n%>'],
		]);
	});
});
