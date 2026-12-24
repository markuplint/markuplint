// @ts-nocheck

import { nodeListToDebugMaps } from '@markuplint/parser-utils';
import { describe, test, expect } from 'vitest';

import { parser } from './parser.js';

const parse = parser.parse.bind(parser);

describe('Node list', () => {
	test('a code', () => {
		const doc = parse('<div>abc<%= efg %>hij</div>');
		expect(nodeListToDebugMaps(doc.nodeList)).toStrictEqual([
			'[1:1]>[1:6](0,5)div: <div>',
			'[1:6]>[1:9](5,8)#text: abc',
			'[1:9]>[1:19](8,18)#ps:erb-ruby-expression: <%=␣efg␣%>',
			'[1:19]>[1:22](18,21)#text: hij',
			'[1:22]>[1:28](21,27)div: </div>',
		]);
	});

	test('two codes', () => {
		const doc = parse('<div>abc<%= efg %>hij<%= klm %></div>');
		expect(nodeListToDebugMaps(doc.nodeList)).toStrictEqual([
			'[1:1]>[1:6](0,5)div: <div>',
			'[1:6]>[1:9](5,8)#text: abc',
			'[1:9]>[1:19](8,18)#ps:erb-ruby-expression: <%=␣efg␣%>',
			'[1:19]>[1:22](18,21)#text: hij',
			'[1:22]>[1:32](21,31)#ps:erb-ruby-expression: <%=␣klm␣%>',
			'[1:32]>[1:38](31,37)div: </div>',
		]);
	});

	test('two codes2', () => {
		const doc = parse('<div>abc<%= efg %>hij<%= klm %>nop</div>');
		expect(nodeListToDebugMaps(doc.nodeList)).toStrictEqual([
			'[1:1]>[1:6](0,5)div: <div>',
			'[1:6]>[1:9](5,8)#text: abc',
			'[1:9]>[1:19](8,18)#ps:erb-ruby-expression: <%=␣efg␣%>',
			'[1:19]>[1:22](18,21)#text: hij',
			'[1:22]>[1:32](21,31)#ps:erb-ruby-expression: <%=␣klm␣%>',
			'[1:32]>[1:35](31,34)#text: nop',
			'[1:35]>[1:41](34,40)div: </div>',
		]);
	});

	test('two codes2 on bare', () => {
		const doc = parse('abc<%= efg %>hij<%= klm %>nop');
		expect(nodeListToDebugMaps(doc.nodeList)).toStrictEqual([
			'[1:1]>[1:4](0,3)#text: abc',
			'[1:4]>[1:14](3,13)#ps:erb-ruby-expression: <%=␣efg␣%>',
			'[1:14]>[1:17](13,16)#text: hij',
			'[1:17]>[1:27](16,26)#ps:erb-ruby-expression: <%=␣klm␣%>',
			'[1:27]>[1:30](26,29)#text: nop',
		]);
	});

	test('nest block', () => {
		const doc = parse('<% if foo then %>abcdef<% end %>');
		expect(nodeListToDebugMaps(doc.nodeList)).toStrictEqual([
			'[1:1]>[1:18](0,17)#ps:erb-ruby-code: <%␣if␣foo␣then␣%>',
			'[1:18]>[1:24](17,23)#text: abcdef',
			'[1:24]>[1:33](23,32)#ps:erb-ruby-code: <%␣end␣%>',
		]);
	});

	test('nest block', () => {
		const doc = parse('<% if foo then %>abc<%= foo %>def<% end %>');
		expect(nodeListToDebugMaps(doc.nodeList)).toStrictEqual([
			'[1:1]>[1:18](0,17)#ps:erb-ruby-code: <%␣if␣foo␣then␣%>',
			'[1:18]>[1:21](17,20)#text: abc',
			'[1:21]>[1:31](20,30)#ps:erb-ruby-expression: <%=␣foo␣%>',
			'[1:31]>[1:34](30,33)#text: def',
			'[1:34]>[1:43](33,42)#ps:erb-ruby-code: <%␣end␣%>',
		]);
	});

	test('nest block', () => {
		const doc = parse(`<% if user then %>
<div><%= user.name %></div>
<% end %>
`);
		expect(nodeListToDebugMaps(doc.nodeList)).toStrictEqual([
			'[1:1]>[1:19](0,18)#ps:erb-ruby-code: <%␣if␣user␣then␣%>',
			'[1:19]>[2:1](18,19)#text: ⏎',
			'[2:1]>[2:6](19,24)div: <div>',
			'[2:6]>[2:22](24,40)#ps:erb-ruby-expression: <%=␣user.name␣%>',
			'[2:22]>[2:28](40,46)div: </div>',
			'[2:28]>[3:1](46,47)#text: ⏎',
			'[3:1]>[3:10](47,56)#ps:erb-ruby-code: <%␣end␣%>',
			'[3:10]>[4:1](56,57)#text: ⏎',
		]);

		const el = doc.nodeList[3];
		const parent = doc.nodeList.find(n => n.uuid === doc.nodeList[3].parentNodeUuid);
		const el2 = parent && 'childNodes' in parent ? parent.childNodes[0] : undefined;
		expect(el.nodeName).toBe(el2.nodeName);
		expect(el.uuid).toBe(el2.uuid);
	});
});

describe('Tags', () => {
	test('erb-ruby-expression', () => {
		expect(parse('<%= any %>').nodeList[0].nodeName).toBe('#ps:erb-ruby-expression');
	});

	test('erb-comment', () => {
		expect(parse('<%# any %>').nodeList[0].nodeName).toBe('#ps:erb-comment');
	});

	test('erb-ruby-code', () => {
		expect(parse('<% any %>').nodeList[0].nodeName).toBe('#ps:erb-ruby-code');
	});

	test('text node', () => {
		expect(parse('<%% any %>').nodeList[0].nodeName).toBe('#text');
	});
});

describe('blocks in a start tag', () => {
	test('a block with a `>` in it does not end the tag for a block of another pattern', () => {
		const attrs = parse('<input <% if x > 0 %>checked<% end %> <%= attrs %> type="text">').nodeList[0].attributes;
		expect(attrs.map(attr => [attr.type, attr.raw])).toStrictEqual([
			['spread', '<% if x > 0 %>checked<% end %>'],
			['spread', '<%= attrs %>'],
			['attr', 'type="text"'],
		]);
	});

	test('a comment is no attribute', () => {
		const attrs = parse('<div <%# note %> class="a"></div>').nodeList[0].attributes;
		expect(attrs.map(attr => [attr.type, attr.raw])).toStrictEqual([['attr', 'class="a"']]);
	});
});

test.each([
	['<%= a %>', [null]],
	['<%# a %>', []],
	['<% a %>', [null]],
	['<% if a %><% else %><% end %>', [], [], []],
	['<%= form_with do |f| %><% end %>', [null], undefined],
	['<% if a %>', undefined],
])('what the blocks render, as far as their code tells: %s', (code, ...renderedTexts) => {
	const blocks = parse(code).nodeList.map(node => (node.type === 'psblock' ? node.renderedText : node.raw));
	expect(blocks).toStrictEqual(renderedTexts);
});

test.each([
	['<%', [['psblock', 0, '<%']]],
	[
		'a<%',
		[
			['text', 0, 'a'],
			['psblock', 1, '<%'],
		],
	],
	[
		'<p><%',
		[
			['starttag', 0, '<p>'],
			['psblock', 3, '<%'],
		],
	],
	[
		'<p><%= a',
		[
			['starttag', 0, '<p>'],
			['psblock', 3, '<%= a'],
		],
	],
])('a block that the file ends in: %s', (code, expected) => {
	expect(parse(code).nodeList.map(({ type, offset, raw }) => [type, offset, raw])).toStrictEqual(expected);
});
