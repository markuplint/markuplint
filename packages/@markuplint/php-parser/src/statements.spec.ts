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

describe('a statement with a colon', () => {
	test.each([
		[
			'<?php if ($a): ?>1<?php elseif ($b): ?>2<?php else: ?>3<?php endif; ?>',
			[['if($a) 1', 'if:elseif($b) 2', 'if:else() 3']],
		],
		['<?php foreach ($a as $b): ?>1<?php endforeach ?>', [['each($a as $b) 1']]],
		['<? if ($a): ?>1<? endif ?>', [['if($a) 1']]],
		[
			'<?php switch ($a): case 1: ?>1<?php break; case 2: ?>2<?php break; endswitch ?>',
			[['switch:case(1) 1', 'switch:case(2) 2']],
		],
		[
			'<?php switch ($a): case 1; ?>1<?php break; case 2 ?>2<?php break; default; ?>3<?php endswitch ?>',
			[['switch:case(1) 1', 'switch:case(2) 2', 'switch:default() 3']],
		],
		['<?php switch ($a): case 1: ?>1<?php case 2: ?>2<?php break; endswitch ?>', []],
	])('%s', (source, expected) => {
		expect(read(source)).toStrictEqual(expected);
	});
});

describe('a statement with braces', () => {
	test.each([
		['<?php if ($a) { ?>1<?php } else { ?>2<?php } ?>', [['if($a) 1', 'if:else() 2']]],
		['<?php while ($a) { ?>1<?php } ?>', [['each($a) 1']]],
	])('%s', (source, expected) => {
		expect(read(source)).toStrictEqual(expected);
	});
});

describe('one block has parts of two statements', () => {
	test.each([
		[
			'<?php if (have_posts()) : while (have_posts()) : the_post(); ?>1<?php endwhile; else : ?>2<?php endif; ?>',
			[['if(have_posts()) 1', 'if:else() 2'], ['each(have_posts()) 1']],
		],
		[
			'<?php if ($o): ?>1<?php $b = 1; if ($i): ?>2<?php else: ?>3<?php endif; ?><?php endif; ?>',
			[['if($o) 1<?php $b = 1; if ($i): ?>2<?php else: ?>3<?php endif; ?>'], ['if($i) 2', 'if:else() 3']],
		],
	])('%s', (source, expected) => {
		expect(read(source)).toStrictEqual(expected);
	});
});

describe('what is not read', () => {
	test.each([
		['<?php if ($a): ?>1', []],
		['<?php if ($a): ?>1<?php } ?>2<?php else: ?>3<?php endif ?>', []],
		['<?= $a ?>', []],
		['<?xml version="1.0"?><p>a</p>', []],
	])('%s', (source, expected) => {
		expect(read(source)).toStrictEqual(expected);
	});
});

test('the tags of a statement render nothing, unless their code renders something itself', () => {
	const blocks = parser
		.parse('<?php if ($a): ?><?php b(); ?><?php the_title(); else: ?><?= $c ?><?php endif; ?>')
		.nodeList.map(node => [node.raw, node.type === 'psblock' ? node.rendersNothing : null]);
	expect(blocks).toStrictEqual([
		['<?php if ($a): ?>', true],
		['<?php b(); ?>', undefined],
		['<?php the_title(); else: ?>', undefined],
		['<?= $c ?>', undefined],
		['<?php endif; ?>', true],
	]);
});

test.each([
	['<?php $a = 1; ?>', true],
	['<? $a = 1; $b = [1, 2]; ?>', true],
	['<?php // a ?>', true],
	['<?php the_title(); ?>', false],
	['<?php $a = 1; echo $a; ?>', false],
	["<?php require 'a.php'; ?>", false],
	['<?php exit; ?>', false],
])('whether a code renders nothing: %s', (code, expected) => {
	const block = parser.parse(code).nodeList[0];
	expect(
		block?.type === 'psblock' && [block.rendersNothing ?? false, block.renderedText?.length === 0],
	).toStrictEqual([expected, expected]);
});

test.each([
	['<?php item(function () { ?><p>a</p><?php }); ?>', true],
	['<? item(function () { ?><p>a</p><? }); ?>', true],
	['<?= item(function () { ?><p>a</p><?php }) ?>', true],
	['<?php function item() { ?><p>a</p><?php } ?>', true],
	['<?php if ($a): item(function () { ?><p>a</p><?php }); endif; ?>', true],
	['<?php array_map(function ($a) { ?><p>a</p><?php }, $b); ?>', false],
	['<?php foreach ($a as $b) { ?><p>a</p><?php } ?>', false],
	['<?php if ($a): ?><p>a</p><?php endif; ?>', false],
	['<?= item($a) ?><p>a</p>', false],
])('whether what is in a tag is given to code: %s', (source, expected) => {
	expect(parser.parse(source).nodeList.some(({ nodeName }) => nodeName === '#unknown')).toBe(expected);
});
