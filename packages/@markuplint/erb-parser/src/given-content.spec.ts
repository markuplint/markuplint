import type { MLASTNodeTreeItem } from '@markuplint/ml-ast';

import { nodeListToDebugMaps } from '@markuplint/parser-utils';
import { describe, expect, test } from 'vitest';

import { parser } from './parser.js';

/** The nodes, indented by their depth. What each one is in is checked on both sides */
function read(source: string) {
	const { nodeList } = parser.parse(source);
	const nodes = new Map<string, MLASTNodeTreeItem>(nodeList.map(node => [node.uuid, node]));
	return nodeList.map(node => {
		const parent = node.parentNodeUuid === null ? null : nodes.get(node.parentNodeUuid);
		expect(node.depth).toBe(parent ? parent.depth + 1 : 0);
		if (parent) {
			expect('childNodes' in parent && parent.childNodes).toContain(node);
		}
		return `${'  '.repeat(node.depth)}${node.raw || node.nodeName}`;
	});
}

describe('what is between the tags is in one element that is not known', () => {
	test('markup, a text and a comment', () => {
		expect(read('<ul><%= f do %><p>a</p>b<!-- c --><% end %></ul>')).toStrictEqual([
			'<ul>',
			'  <%= f do %>',
			'  #unknown',
			'    <p>',
			'      a',
			'    </p>',
			'    b',
			'    <!-- c -->',
			'  <% end %>',
			'</ul>',
		]);
	});

	test('at the top, with the positions of the first node', () => {
		expect(nodeListToDebugMaps(parser.parse('<%= f do %>\n<p>a</p><% end %>').nodeList)).toStrictEqual([
			'[1:1]>[1:12](0,11)#ps:erb-ruby-expression: <%=␣f␣do␣%>',
			'[1:12]>[1:12](11,11)#unknown(👻): ',
			'[1:12]>[2:1](11,12)#text: ⏎',
			'[2:1]>[2:4](12,15)p: <p>',
			'[2:4]>[2:5](15,16)#text: a',
			'[2:5]>[2:9](16,20)p: </p>',
			'[2:9]>[2:18](20,29)#ps:erb-ruby-code: <%␣end␣%>',
		]);
	});

	test('one in another, which starts with it', () => {
		expect(read('<%= f do %><p></p><% end %><%= f do %> <%= g do %><p></p><% end %><% end %>')).toStrictEqual([
			'<%= f do %>',
			'#unknown',
			'  <p>',
			'  </p>',
			'<% end %>',
			'<%= f do %>',
			'#unknown',
			'   ',
			'  <%= g do %>',
			'  #unknown',
			'    <p>',
			'    </p>',
			'  <% end %>',
			'<% end %>',
		]);
	});

	test('two whose tags are in one block', () => {
		expect(read('<%= f do %><p></p><% end; g do %><b></b><% end %>')).toStrictEqual([
			'<%= f do %>',
			'#unknown',
			'  <p>',
			'  </p>',
			'<% end; g do %>',
			'#unknown',
			'  <b>',
			'  </b>',
			'<% end %>',
		]);
		expect(read('<% f do; g do %><p></p><% end %>a<% end %>')).toStrictEqual([
			'<% f do; g do %>',
			'#unknown',
			'  #unknown',
			'    <p>',
			'    </p>',
			'  <% end %>',
			'  a',
			'<% end %>',
		]);
	});

	test('the branches of a statement', () => {
		expect(read('<% f do %><% if a %><p></p><% else %><b></b><% end %><% end %>')).toStrictEqual([
			'<% f do %>',
			'#unknown',
			'  <% if a %>',
			'  <p>',
			'  </p>',
			'  <% else %>',
			'  <b>',
			'  </b>',
			'  <% end %>',
			'<% end %>',
		]);
	});

	test('a node that the HTML parser moves out of a table is in the same element as the table', () => {
		const { nodeList } = parser.parse('<%= f do %><table><p>a</p></table><% end %>');
		const nameOf = (uuid: string | null | undefined) => nodeList.find(node => node.uuid === uuid)?.nodeName;
		const p = nodeList.find(({ nodeName }) => nodeName === 'p');
		const table = nodeList.find(({ nodeName }) => nodeName === 'table');
		expect(nameOf(p?.parentNodeUuid)).toBe('#unknown');
		expect(p?.parentNodeUuid).toBe(table?.parentNodeUuid);
		expect(p).toMatchObject({ movedBeforeUuid: table?.uuid });
	});

	test('after a byte order mark', () => {
		const { nodeList } = parser.parse('\uFEFF<%= f do %><p></p><% end %>');
		expect(nodeList.map(({ nodeName, offset }) => [nodeName, offset])).toStrictEqual([
			['#text', 0],
			['#ps:erb-ruby-expression', 1],
			['#unknown', 12],
			['p', 12],
			['p', 15],
			['#ps:erb-ruby-code', 19],
		]);
	});

	test('the namespace is that of what is in the element around', () => {
		const { nodeList } = parser.parse('<svg><%= f do %><g></g><% end %></svg>');
		expect(nodeList.find(({ nodeName }) => nodeName === '#unknown')).toMatchObject({
			namespace: 'http://www.w3.org/2000/svg',
			elementType: 'authored',
			isGhost: true,
		});
	});
});

describe('nothing is put in', () => {
	test.each([
		['no content', '<%= f do %><% end %>'],
		['white space, a comment and a block alone', '<%= f do %> <!-- a --> <%= b %> <% end %>'],
		['tags that are in two elements', '<%= f do %><div><% end %></div>'],
		['tags in an attribute', '<p class="<%= f do %>a<% end %>"></p>'],
		['tags in a start tag', '<p <%= f do %>class="a"<% end %>></p>'],
		['an element whose content is text', '<title><%= f do %>a<% end %></title>'],
		['a script', '<script><%= f do %>a<% end %></script>'],
		['an element that a document has one of', '<html><%= f do %><head></head><% end %><body></body></html>'],
		['a doctype', '<%= f do %><!doctype html><html></html><% end %>'],
		['a code after the start that is not understood', '<%= f do %><p></p><% a "%>" %><% end %>'],
		['a method that is an expression', '<% def a(b) = b %><p></p>'],
	])('%s', (_, source) => {
		expect(parser.parse(source).nodeList.map(({ nodeName }) => nodeName)).not.toContain('#unknown');
	});
});

/** Whether what is in the block is given to code that is not known */
function isGiven(start: string, end = '<% end %>') {
	return parser.parse(`${start}<p></p>${end}`).nodeList.some(({ nodeName }) => nodeName === '#unknown');
}

describe('a block that is given to a method', () => {
	test.each([
		['<%= content_tag(:li) do %>'],
		['<%= content_tag :li, class: "a" do %>'],
		['<%= link_to a, class: "b" do |c| %>'],
		['<%= form_with model: @a do |f| %>'],
		['<%= f.label :a do %>'],
		['<%- f.a do -%>'],
		['<%= raw(link_to(a) do %>', '<% end) %>'],
		['<% a = b.c do |d| %>'],
		// A `do` is of the first method that has its arguments without parentheses
		['<%= list a.each do |b| %>'],
		['<%= list a.map(1), b.cache do |c| %>'],
		// What is kept for another place
		['<% content_for :a do %>'],
		['<% provide :a do %>'],
		['<% @a = capture do %>'],
		['<% def a %>'],
		['<% def a(b = 1) %>'],
		['<% def a b = 1 %>'],
		['<% def self.a(b) %>'],
		['<% def a=(b) %>'],
		['<% a = ->(b) do %>'],
		['<% a = ->(b) { %>', '<% } %>'],
		['<% a = -> { %>', '<% } %>'],
		['<%= tag.li { %>', '<% } %>'],
		['<%= tag.li(a) { |b| %>', '<% } %>'],
	])('%s', (start, end?: string) => {
		expect(isGiven(start, end)).toBe(true);
	});
});

describe('a block that is rendered in place', () => {
	test.each([
		['<% a.each do |b| %>'],
		['<% a.each { |b| %>', '<% } %>'],
		['<% a.each_slice 3 do |b| %>'],
		['<% a && a.each do |b| %>'],
		['<% a.b && a.b.each do |c| %>'],
		['<% a || b.each do |c| %>'],
		['<% a.each.with_index(1) do |b, c| %>'],
		['<% a.each.with_object({}) do |b, c| %>'],
		['<% a.each_index do |b| %>'],
		['<% a.each_line do |b| %>'],
		['<% a.each_child do |b| %>'],
		['<% a.filter_map do |b| %>'],
		['<% a.find_in_batches(batch_size: 10) do |b| %>'],
		['<% a.in_batches do |b| %>'],
		['<% a.cycle do |b| %>'],
		['<% a.tap do |b| %>'],
		['<% a.b.then do |c| %>'],
		['<% 1.upto 5 do |a| %>'],
		['<% (a - b).each_with_object [] do |c, d| %>'],
		['<% loop do %>'],
		['<% while a do %>'],
		['<% a.in_groups_of(3) do |b| %>'],
		['<% cache a do %>'],
		['<% cache [a, b.c], skip_digest: true do %>'],
		['<% cache_if(a?, b) do %>'],
		['<% cache_unless a?, b do %>'],
		['<%= f.fields_for :a do |g| %>'],
		['<%= fields model: @a do |f| %>'],
		['<%= link_to_if a, "b", c do %>'],
		['<%= link_to_unless_current("a", b) do %>'],
		["<% benchmark 'a' do %>"],
		['<% with_options a: 1 do |b| %>'],
		['<% if a %>'],
		['<% begin %>'],
		['<% a = { %>', '<% } %>'],
	])('%s', (start, end?: string) => {
		expect(isGiven(start, end)).toBe(false);
	});
});
