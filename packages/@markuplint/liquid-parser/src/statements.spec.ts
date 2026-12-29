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
		['{% if a %}1{% elsif b %}2{% else %}3{% endif %}', [['if(a) 1', 'if:elseif(b) 2', 'if:else() 3']]],
		['{%- unless a -%}1{%- else -%}2{%- endunless -%}', [['if(!(a)) 1', 'if:else() 2']]],
		['{% for a in b limit: 2 %}1{% else %}2{% endfor %}', [['each(a in b limit: 2) 1', 'each:empty() 2']]],
		[
			'{% case a %}\n{% when 1 %}1{% when 2, 3 %}2{% else %}3{% endcase %}',
			[['switch:case(1) 1', 'switch:case(2, 3) 2', 'switch:default() 3']],
		],
	])('%s', (source, expected) => {
		expect(read(source)).toStrictEqual(expected);
	});
});

describe('a tag that is not known', () => {
	test.each([
		[
			'{% if a %}{% assign b = 1 %}{% render "c" %}1{% else %}2{% endif %}',
			[['if(a) {% assign b = 1 %}{% render "c" %}1', 'if:else() 2']],
		],
		['{% form "a" %}{% if a %}1{% endif %}{% endform %}', [['if(a) 1']]],
		['{% tablerow a in b %}1{% endtablerow %}', []],
	])('%s', (source, expected) => {
		expect(read(source)).toStrictEqual(expected);
	});
});

describe('a tag in a comment or a text', () => {
	test.each([
		[
			'{% if a %}{% comment %}{% else %}{% endcomment %}1{% else %}2{% endif %}',
			[['if(a) {% comment %}{% else %}{% endcomment %}1', 'if:else() 2']],
		],
		[
			'{% if a %}{% raw %}{% endif %}{% endraw %}1{% else %}2{% endif %}',
			[['if(a) {% raw %}{% endif %}{% endraw %}1', 'if:else() 2']],
		],
		['{% if a %}{% # else %}1{% else %}2{% endif %}', [['if(a) {% # else %}1', 'if:else() 2']]],
	])('%s', (source, expected) => {
		expect(read(source)).toStrictEqual(expected);
	});
});

describe('what is not read', () => {
	test.each([['{% if a %}1{% endunless %}2{% else %}3{% endif %}', []]])('%s', (source, expected) => {
		expect(read(source)).toStrictEqual(expected);
	});
});

test.each([
	['{% assign a = 1 %}', true],
	['{%- assign a = 1 -%}', true],
	["{% layout 'a' %}", true],
	['{% # a %}', true],
	["{% render 'a' %}", false],
	['{% increment a %}', false],
])('whether a code renders nothing: %s', (code, expected) => {
	const block = parser.parse(code).nodeList[0];
	expect(
		block?.type === 'psblock' && [block.rendersNothing ?? false, block.renderedText?.length === 0],
	).toStrictEqual([expected, expected]);
});

test.each([
	['{% capture a %}<p>a</p>{% endcapture %}', true],
	['{%- form "a" -%}<p>a</p>{%- endform -%}', true],
	['{% tablerow a in b %}<p>a</p>{% endtablerow %}', true],
	['{% highlight js %}<p>a</p>{% endhighlight %}', true],
	['{% paginate a by 5 %}<p>a</p>{% endpaginate %}', false],
	['{% ifchanged %}<p>a</p>{% endifchanged %}', false],
	['{% raw %}<p>a</p>{% endraw %}', false],
	['{% section "a" %}<p>a</p>', false],
	['{% for a in b %}<p>a</p>{% endfor %}', false],
	['{% case a %}{% when 1 %}<p>a</p>{% endcase %}', false],
])('whether what is in a tag is given to code: %s', (source, expected) => {
	expect(parser.parse(source).nodeList.some(({ nodeName }) => nodeName === '#unknown')).toBe(expected);
});
