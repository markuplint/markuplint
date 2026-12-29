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

describe('a statement of Handlebars', () => {
	test.each([
		['{{#if a}}1{{else if b}}2{{else}}3{{/if}}', [['if(a) 1', 'if:elseif(b) 2', 'if:else() 3']]],
		['{{#unless a}}1{{^}}2{{/unless}}', [['if(!(a)) 1', 'if:else() 2']]],
		['{{#if a}}1{{else unless b}}2{{/if}}', [['if(a) 1', 'if:elseif(!(b)) 2']]],
		['{{#each a as |b|}}1{{else}}2{{/each}}', [['each(a as |b|) 1', 'each:empty() 2']]],
		['{{~#if a~}}1{{~else~}}2{{~/if~}}', [['if(a) 1', 'if:else() 2']]],
		['{{#with a.b}}1{{/with}}', [['if(a.b) 1']]],
		['{{#if a}}1{{else foo b}}2{{/if}}', [['if(a) 1', 'if:elseif(foo b) 2']]],
	])('%s', (source, expected) => {
		expect(read(source)).toStrictEqual(expected);
	});
});

describe('a helper of the project', () => {
	test.each([
		['{{#foo a}}1{{else}}2{{/foo}}', [['each(foo a) 1', 'each:empty() 2']]],
		['{{#foo a}}1{{else foo b}}2{{else}}3{{/foo}}', [['if(foo a) 1', 'if:elseif(foo b) 2', 'if:else() 3']]],
		['{{#foo a}}1{{/foo}}', []],
	])('%s', (source, expected) => {
		expect(read(source)).toStrictEqual(expected);
	});
});

describe('a section of Mustache', () => {
	test.each([
		['{{#a}}1{{/a}}', [['each(a) 1']]],
		['{{^a}}1{{/a}}', [['if(^a) 1']]],
		['{{# a.b }}1{{/ a.b }}\n{{! c }}\n{{^ a.b }}2{{/ a.b }}', [['each(a.b) 1', 'each:empty(^a.b) 2']]],
		['{{^a}}1{{/a}}{{#a}}2{{/a}}', [['each:empty(^a) 1', 'each(a) 2']]],
		['{{#a}}1{{/a}}<hr>{{^a}}2{{/a}}', [['each(a) 1'], ['if(^a) 2']]],
		// The `else` and the second section are rendered together
		['{{#a}}1{{else}}2{{/a}}{{^a}}3{{/a}}', [['each(a) 1', 'each:empty() 2'], ['if(^a) 3']]],
		['{{#a}}1{{/a}}{{^a}}2{{else}}3{{/a}}', [['each(a) 1'], ['if(^a) 2', 'if:else() 3']]],
	])('%s', (source, expected) => {
		expect(read(source)).toStrictEqual(expected);
	});
});

describe('what is around a statement or in it', () => {
	test.each([
		['{{#> layout}}{{#if a}}1{{/if}}{{/layout}}', [['if(a) 1']]],
		['{{#*inline "a"}}{{#if a}}1{{/if}}{{/inline}}', [['if(a) 1']]],
		[
			'{{#if a}}{{#link-to "b"}}1{{/link-to}}{{else}}2{{/if}}',
			[['if(a) {{#link-to "b"}}1{{/link-to}}', 'if:else() 2']],
		],
		['{{<parent}}{{$title}}1{{/title}}{{/parent}}', []],
		['{{#if a}}{{> b}}{{{c}}}{{else}}2{{/if}}', [['if(a) {{> b}}{{{c}}}', 'if:else() 2']]],
	])('%s', (source, expected) => {
		expect(read(source)).toStrictEqual(expected);
	});
});

describe('a comment that has a tag in it', () => {
	test.each([
		[
			'{{#if a}}1{{!-- {{else}} {{/if}} --}}{{else}}2{{/if}}',
			[['if(a) 1{{!-- {{else}} {{/if}} --}}', 'if:else() 2']],
		],
	])('%s', (source, expected) => {
		expect(read(source)).toStrictEqual(expected);
	});
});

describe('what is not read', () => {
	test.each([
		['{{#if a}}1{{else each b}}2{{/if}}', []],
		['{{#if a}}1{{/unless}}2{{else}}3{{/if}}', []],
		['{{else}}1{{/if}}', []],
	])('%s', (source, expected) => {
		expect(read(source)).toStrictEqual(expected);
	});
});

test.each([
	['{{#> layout}}<p>a</p>{{/layout}}', true],
	['{{~#>layout a=b~}}<p>a</p>{{~/layout~}}', true],
	['{{#*inline "a"}}<p>a</p>{{/inline}}', true],
	['{{<a}}{{$b}}<p>a</p>{{/b}}{{/a}}', true],
	['{{#link-to "a"}}<p>a</p>{{/link-to}}', true],
	['{{#equalizer a}}<p>a</p>{{/equalizer}}', true],
	['{{$a}}<p>a</p>{{/a}}', false],
	['{{#a}}<p>a</p>{{/a}}', false],
	['{{^a}}<p>a</p>{{/a}}', false],
	['{{#each a}}<p>a</p>{{/each}}', false],
	['{{#with a}}<p>a</p>{{/with}}', false],
	['{{#foo a}}<p>a</p>{{else}}<p>b</p>{{/foo}}', false],
	['{{#ifEquals a b}}<p>a</p>{{/ifEquals}}', false],
	['{{#each-in a as |b c|}}<p>a</p>{{/each-in}}', false],
	['{{#eq a b}}<p>a</p>{{/eq}}', false],
])('whether what is in a tag is given to code: %s', (source, expected) => {
	expect(parser.parse(source).nodeList.some(({ nodeName }) => nodeName === '#unknown')).toBe(expected);
});
