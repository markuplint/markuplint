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
		[
			'{% if a %}1{% elif b %}2{% elseif c %}3{% else %}4{% endif %}',
			[['if(a) 1', 'if:elseif(b) 2', 'if:elseif(c) 3', 'if:else() 4']],
		],
		['{%- if a -%}1{%- else -%}2{%- endif -%}', [['if(a) 1', 'if:else() 2']]],
		['{% ifAsync a %}1{% endif %}', [['if(a) 1']]],
		['{% for a in b %}1{% else %}2{% endfor %}', [['each(a in b) 1', 'each:empty() 2']]],
		['{% for a in b %}1{% empty %}2{% endfor %}', [['each(a in b) 1', 'each:empty() 2']]],
		[
			'{% asyncEach a in b %}1{% endeach %}{% asyncAll a in b %}2{% endall %}',
			[['each(a in b) 1'], ['each(a in b) 2']],
		],
		[
			'{% switch a %}{% case 1 %}1{% case 2 %}2{% default %}3{% endswitch %}',
			[['switch:case(1) 1', 'switch:case(2) 2', 'switch:default() 3']],
		],
	])('%s', (source, expected) => {
		expect(read(source)).toStrictEqual(expected);
	});
});

describe('a tag that is not known', () => {
	test.each([
		[
			'{% if a %}{% set b = 1 %}{% include "c" %}1{% else %}2{% endif %}',
			[['if(a) {% set b = 1 %}{% include "c" %}1', 'if:else() 2']],
		],
		[
			'{% if a %}{% set b %}1{% endset %}{% else %}2{% endif %}',
			[['if(a) {% set b %}1{% endset %}', 'if:else() 2']],
		],
		[
			'{% if a %}{% ifchanged b %}1{% else %}2{% endifchanged %}{% endif %}',
			[['if(a) {% ifchanged b %}1{% else %}2{% endifchanged %}']],
		],
		['{% block a %}{% if a %}1{% endif %}{% endblock a %}', [['if(a) 1']]],
	])('%s', (source, expected) => {
		expect(read(source)).toStrictEqual(expected);
	});
});

describe('a tag in a text', () => {
	test.each([
		[
			'{% if a %}{% raw %}{% else %}{% endraw %}1{% else %}2{% endif %}',
			[['if(a) {% raw %}{% else %}{% endraw %}1', 'if:else() 2']],
		],
		[
			'{% if a %}{% verbatim %}{% endif %}{% endverbatim %}1{% else %}2{% endif %}',
			[['if(a) {% verbatim %}{% endif %}{% endverbatim %}1', 'if:else() 2']],
		],
	])('%s', (source, expected) => {
		expect(read(source)).toStrictEqual(expected);
	});
});

describe('what is not read', () => {
	test.each([
		['{% if a %}1{% endfor %}2{% else %}3{% endif %}', []],
		['{# {% if a %} #}1', []],
	])('%s', (source, expected) => {
		expect(read(source)).toStrictEqual(expected);
	});
});

test.each([
	['{% set a = 1 %}', true],
	['{%- set a = 1 -%}', true],
	["{% import 'a' as a %}", true],
	["{% extends 'a' %}", true],
	['{% set a %}', false],
	["{% include 'a' %}", false],
])('whether a code renders nothing: %s', (code, expected) => {
	const block = parser.parse(code).nodeList[0];
	expect(
		block?.type === 'psblock' && [block.rendersNothing ?? false, block.renderedText?.length === 0],
	).toStrictEqual([expected, expected]);
});

test.each([
	['{% call item() %}<p></p>{% endcall %}', true],
	['{%- call(a) item() -%}<p></p>{%- endcall -%}', true],
	['{% macro item(a) %}<p></p>{% endmacro %}', true],
	['{% set a %}<p></p>{% endset %}', true],
	['{% set a | b(c="d") %}<p></p>{% endset %}', true],
	['{% capture a %}<p></p>{% endcapture %}', true],
	['{% set a %}<p></p>{% set b = 1 %}{% endset %}', true],
	['{% set a = 1 %}<p></p>{% set b %}c{% endset %}', true],
	['{% set a, b = 1, 2 %}<p></p>', false],
	['{% block a %}<p></p>{% endblock %}', false],
	['{% filter a %}<p></p>{% endfilter %}', false],
	['{% with a = 1 %}<p></p>{% endwith %}', false],
	['{% spaceless %}<p></p>{% endspaceless %}', false],
	['{% other %}<p></p>{% endother %}', true],
	['{% other %}<p></p>', false],
	['{% if a %}<p></p>{% endif %}', false],
	['{% for a in b %}<p></p>{% endfor %}', false],
])('whether what is in a tag is given to code: %s', (source, expected) => {
	expect(parser.parse(source).nodeList.some(({ nodeName }) => nodeName === '#unknown')).toBe(expected);
});
