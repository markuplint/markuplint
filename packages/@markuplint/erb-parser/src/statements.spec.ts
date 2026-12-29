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
		['<% if a %>1<% elsif b && c %>2<% else %>3<% end %>', [['if(a) 1', 'if:elseif(b && c) 2', 'if:else() 3']]],
		['<% unless a %>1<% end %>', [['if(!(a)) 1']]],
		['<%- if a -%>1<%- else -%>2<%- end -%>', [['if(a) 1', 'if:else() 2']]],
		['<% xs.each do |x| %>1<% end %>', [['each(xs) 1']]],
		['<% xs.each_with_index { |x, i| %>1<% } %>', [['each(xs) 1']]],
		['<% 3.times do %>1<% end %>', [['each(3) 1']]],
		['<% xs.each_slice(3) do |x| %>1<% end %>', [['each(xs) 1']]],
		['<% for a in b do %>1<% end %>', [['each(a in b) 1']]],
		['<% while a.b do %>1<% end %>', [['each(a.b) 1']]],
		[
			'<% case a %>\n<% when 1 %>1<% when 2, 3 then %>2<% else %>3<% end %>',
			[['switch:case(1) 1', 'switch:case(2, 3) 2', 'switch:default() 3']],
		],
		['<% case a %><% in {b: 1} %>1<% end %>', [['switch:case({b: 1}) 1']]],
	])('%s', (source, expected) => {
		expect(read(source)).toStrictEqual(expected);
	});
});

describe('a word that starts or ends nothing', () => {
	test.each([
		[
			'<% if a %><% next if b %>1<% x = c unless d %><% else %>2<% end %>',
			[['if(a) <% next if b %>1<% x = c unless d %>', 'if:else() 2']],
		],
		[
			'<% if a %><%= f b, if: :c, unless: x.end, class: "end" %><% else %>2<% end %>',
			[['if(a) <%= f b, if: :c, unless: x.end, class: "end" %>', 'if:else() 2']],
		],
		[
			'<% if a %><% b = :if; c = range.begin # do %><% else %>2<% end %>',
			[['if(a) <% b = :if; c = range.begin # do %>', 'if:else() 2']],
		],
		[
			`<% if a %><%= "#{b ? "end" : 'if'}" %><%= %w[if do].size / 2 %><% else %>2<% end %>`,
			[[`if(a) <%= "#{b ? "end" : 'if'}" %><%= %w[if do].size / 2 %>`, 'if:else() 2']],
		],
		[
			'<% if a %><% if b then c end %><% x = if d then 1 else 2 end %><% else %>2<% end %>',
			[['if(a) <% if b then c end %><% x = if d then 1 else 2 end %>', 'if:else() 2']],
		],
		['<% if a =~ /end/ %>1<% else %>2<% end %>', [['if(a =~ /end/) 1', 'if:else() 2']]],
	])('%s', (source, expected) => {
		expect(read(source)).toStrictEqual(expected);
	});
});

describe('a block whose content the helper renders', () => {
	test.each([
		[
			'<% if o %>1<% if i %><%= link_to a do %>t<% end %><% else %>2<% end %><% end %>',
			[
				['if(o) 1<% if i %><%= link_to a do %>t<% end %><% else %>2<% end %>'],
				['if(i) <%= link_to a do %>t<% end %>', 'if:else() 2'],
			],
		],
		['<%= form_with(model: @a) do |f| %>1<% end %>', []],
		['<% content_for :a do %>1<% end %>', []],
	])('%s', (source, expected) => {
		expect(read(source)).toStrictEqual(expected);
	});
});

describe('what is not read', () => {
	test.each([
		['<% if a %>1<% def b %>2<% end %><% else %>3<% end %>', [['if(a) 1<% def b %>2<% end %>', 'if:else() 3']]],
		['<% if a %>1<% b "%>" %>2<% else %>3<% end %>', []],
		['<% if a %>1<%= <<~A\nend\nA\n%><% else %>3<% end %>', []],
		['<% if a %>1', []],
		['<%# if a %>1<%# end %>', []],
	])('%s', (source, expected) => {
		expect(read(source)).toStrictEqual(expected);
	});
});

test.each([
	['<% a = 1 %>', true],
	['<%- @a ||= [1, 2] -%>', true],
	["<% provide :title, 'a' %>", true],
	["<% content_for(:title, 'a') %>", true],
	['<% content_for :title %>', false],
	["<% concat 'a' %>", false],
	['<% a = 1; concat a %>', false],
	['<% a = 1; b = 2 %>', true],
	['<% a = 1\nb = 2 %>', true],
	['<% a = [\n1,\n2\n] %>', true],
	['<% a = b +\nc %>', true],
	['<% a = b\n.c %>', true],
	["<% a = 'b; c' %>", true],
	['<% a = 1; render_x a %>', false],
	['<% a = 1\nrender_x a %>', false],
	['<% a = b or render_x a %>', false],
	['<% a == 1 %>', false],
])('whether a code renders nothing: %s', (code, expected) => {
	const block = parser.parse(code).nodeList[0];
	expect(
		block?.type === 'psblock' && [block.rendersNothing ?? false, block.renderedText?.length === 0],
	).toStrictEqual([expected, expected]);
});
