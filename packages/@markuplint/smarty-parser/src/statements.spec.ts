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
			'{if $a}1{elseif $b}2{else if $c}3{else}4{/if}',
			[['if($a) 1', 'if:elseif($b) 2', 'if:elseif($c) 3', 'if:else() 4']],
		],
		['{foreach $a as $b}1{foreachelse}2{/foreach}', [['each($a as $b) 1', 'each:empty() 2']]],
		['{for $a=1 to 3}1{forelse}2{/for}', [['each($a=1 to 3) 1', 'each:empty() 2']]],
		['{section name=a loop=$b}1{sectionelse}2{/section}', [['each(name=a loop=$b) 1', 'each:empty() 2']]],
		['{while $a}1{/while}', [['each($a) 1']]],
	])('%s', (source, expected) => {
		expect(read(source)).toStrictEqual(expected);
	});
});

describe('what is around a statement or in it', () => {
	test.each([
		['{if $a}{include file="a"}{$b}1{else}2{/if}', [['if($a) {include file="a"}{$b}1', 'if:else() 2']]],
		['{block name="a"}{if $a}1{/if}{/block}', [['if($a) 1']]],
		['{if $a}{literal}{/if}{/literal}1{else}2{/if}', [['if($a) {literal}{/if}{/literal}1', 'if:else() 2']]],
	])('%s', (source, expected) => {
		expect(read(source)).toStrictEqual(expected);
	});
});

describe('a brace of another language', () => {
	test.each([
		[
			'{if $a}<script>function f() { if (a) { b() } }</script>{else}2{/if}',
			[['if($a) <script>function f() { if (a) { b() } }</script>', 'if:else() 2']],
		],
	])('%s', (source, expected) => {
		expect(read(source)).toStrictEqual(expected);
	});
});

describe('what is not read', () => {
	test.each([
		['{if $a}1{/foreach}2{else}3{/if}', []],
		['{* {if $a} *}1{* {/if} *}', []],
	])('%s', (source, expected) => {
		expect(read(source)).toStrictEqual(expected);
	});
});
