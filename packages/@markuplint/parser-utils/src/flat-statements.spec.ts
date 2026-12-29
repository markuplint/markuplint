import type { StatementEvent } from './types.js';

import { describe, expect, test } from 'vitest';

import { findFlatStatements } from './flat-statements.js';

/** The events of the tags of a small language: `[if a]`, `[else]`, `[/if]` */
const EVENTS: Readonly<Record<string, readonly StatementEvent[]>> = {
	'if a': [{ kind: 'open', name: 'if', type: 'if', expression: 'a' }],
	'elseif b': [{ kind: 'next', type: 'if:elseif', expression: 'b' }],
	else: [{ kind: 'next', type: 'else' }],
	'/if': [{ kind: 'close', name: 'if' }],
	'each a': [{ kind: 'open', name: 'each', type: 'each', expression: 'a' }],
	'/each': [{ kind: 'close', name: 'each' }],
	'/each else': [
		{ kind: 'close', name: 'each' },
		{ kind: 'next', type: 'else' },
	],
	'if a if b': [
		{ kind: 'open', name: 'if', type: 'if', expression: 'a' },
		{ kind: 'open', name: 'if', type: 'if', expression: 'b' },
	],
	'if a else': [
		{ kind: 'open', name: 'if', type: 'if', expression: 'a' },
		{ kind: 'next', type: 'else' },
	],
	'switch a': [{ kind: 'open', name: 'switch', type: 'switch' }],
	'case 1': [{ kind: 'next', type: 'switch:case', expression: '1' }],
	'case 2 falls': [{ kind: 'next', type: 'switch:case', expression: '2', mayFallInto: true }],
	break: [{ kind: 'leave' }],
	'/switch': [{ kind: 'close', name: 'switch' }],
	block: [{ kind: 'open', name: 'block' }],
	'helper a': [{ kind: 'open', name: 'helper', mayBranch: true, expression: 'helper a' }],
	'/helper': [{ kind: 'close', name: 'helper' }],
	'/block': [{ kind: 'close', name: 'block' }],
	set: [{ kind: 'open', name: 'set', mayHaveNoEnd: true }],
	'/set': [{ kind: 'close', name: 'set' }],
	call: [{ kind: 'open', name: 'call', mayHaveNoEnd: true, givesContent: true }],
	wrap: [{ kind: 'open', name: 'wrap', mayBranch: true, expression: 'wrap', givesContent: true }],
	'/call': [{ kind: 'close', name: 'call' }],
	'/wrap': [{ kind: 'close', name: 'wrap' }],
	raw: [{ kind: 'open', name: 'raw', isRaw: true, mayHaveNoEnd: true }],
	'/raw': [{ kind: 'close', name: 'raw' }],
	'#a': [{ kind: 'open', name: 'a', type: 'each', expression: 'a', pair: 'a' }],
	'^a': [{ kind: 'open', name: 'a', type: 'if', expression: '^a', pair: 'a' }],
	'/a': [{ kind: 'close', name: 'a' }],
	'^b': [{ kind: 'open', name: 'b', type: 'if', expression: '^b', pair: 'b' }],
	'/b': [{ kind: 'close', name: 'b' }],
	'?': [{ kind: 'unknown' }],
	'( each a': [
		{ kind: 'open', name: '(', isInCode: true },
		{ kind: 'open', name: 'each', type: 'each', expression: 'a' },
	],
	'/each )': [
		{ kind: 'close', name: 'each' },
		{ kind: 'close', name: '(' },
	],
	'(': [{ kind: 'open', name: '(', isInCode: true }],
	')': [{ kind: 'close', name: '(' }],
	'output if b': [{ kind: 'open', name: 'if', type: 'if', expression: 'b' }, { kind: 'output' }],
};

function find(source: string) {
	const blocks = [...source.matchAll(/\[([^\]]*)\]/g)].map(({ 0: raw, 1: code = '', index }) => ({
		startOffset: index,
		endOffset: index + raw.length,
		events: EVENTS[code] ?? [],
		isComment: code.startsWith('!'),
	}));
	return findFlatStatements(source, blocks);
}

/** The branches with their content in the place of the range */
function read(source: string) {
	return find(source).statements.map(({ branches }) =>
		branches.map(
			({ type, expression, startOffset, endOffset }) =>
				`${type}(${expression}) ${source.slice(startOffset, endOffset)}`,
		),
	);
}

describe('a statement', () => {
	test.each([
		['1[if a]2[/if]3', [['if(a) 2']]],
		['[if a]1[elseif b]2[else]3[/if]', [['if(a) 1', 'if:elseif(b) 2', 'if:else() 3']]],
		['[each a]1[/each]', [['each(a) 1']]],
		['[each a]1[else]2[/each]', [['each(a) 1', 'each:empty() 2']]],
		['[if a]1[/if][if a]2[/if]', [['if(a) 1'], ['if(a) 2']]],
		['[if a][else][/if]', [['if(a) ', 'if:else() ']]],
		['text', []],
	])('%s', (source, expected) => {
		expect(read(source)).toStrictEqual(expected);
	});
});

describe('a statement in another one comes after it', () => {
	test.each([
		['[if a]1[if a]2[/if]3[else]4[/if]', [['if(a) 1[if a]2[/if]3', 'if:else() 4'], ['if(a) 2']]],
		['[each a][if a]1[else]2[/if][/each]', [['each(a) [if a]1[else]2[/if]'], ['if(a) 1', 'if:else() 2']]],
	])('%s', (source, expected) => {
		expect(read(source)).toStrictEqual(expected);
	});
});

describe('one block has two parts of statements', () => {
	test.each([
		// `<?php endwhile; else : ?>`
		['[if a][each a]1[/each else]2[/if]', [['if(a) [each a]1', 'if:else() 2'], ['each(a) 1']]],
		['[if a if b]1[/if]2[/if]', [['if(a) 1[/if]2'], ['if(b) 1']]],
		// The first branch is in the code of the block
		['[if a else]1[/if]', [['if(a) ', 'if:else() 1']]],
	])('%s', (source, expected) => {
		expect(read(source)).toStrictEqual(expected);
	});
});

describe('the branches of a switch', () => {
	test.each([
		[
			'[switch a] [case 1]1[case 1]2[else]3[/switch]',
			[['switch:case(1) 1', 'switch:case(1) 2', 'switch:default() 3']],
		],
		['[switch a][case 1]1[break][case 2 falls]2[/switch]', [['switch:case(1) 1[break]', 'switch:case(2) 2']]],
		// The first one goes on in the second one
		['[switch a][case 1]1[case 2 falls]2[/switch]', []],
		['[switch a][case 1] [case 2 falls]2[/switch]', [['switch:case(1)  ', 'switch:case(2) 2']]],
		// The `break` is in an `if` of the case
		['[switch a][case 1]1[if a][break][/if][case 2 falls]2[/switch]', [['if(a) [break]']]],
		['[switch a][/switch]', []],
	])('%s', (source, expected) => {
		expect(read(source)).toStrictEqual(expected);
	});
});

describe('what is not known is not read', () => {
	test.each([
		// The statements that are open there
		['[if a]1[?]2[else]3[/if]', []],
		['[if a]1[/if][?][if a]2[/if]', [['if(a) 1'], ['if(a) 2']]],
		['[if a]1[?][if a]2[else]3[/if][/if]', [['if(a) 2', 'if:else() 3']]],
		// The `[else]` is one of the block
		['[if a][block]1[else]2[/block]3[/if]', [['if(a) [block]1[else]2[/block]3']]],
		// No end, no start, and ends in the wrong order
		['[if a]1[else]2', []],
		['1[else]2[/if]', []],
		['[if a][each a]1[/if]2[/each]', []],
		['[each a][if a]1[/each]2[else]3[/if]', []],
		['[if a]1[else]2[else]3[/if]', []],
		['[if a]1[case 1]2[/if]', []],
	])('%s', (source, expected) => {
		expect(read(source)).toStrictEqual(expected);
	});
});

describe('a tag that has an end only at times', () => {
	test.each([
		['[if a][set]1[else]2[/if]', [['if(a) [set]1', 'if:else() 2']]],
		['[if a][set]1[else]2[/set]3[/if]', [['if(a) [set]1[else]2[/set]3']]],
		['[set][if a][set]1[/set][else]2[/if]', [['if(a) [set]1[/set]', 'if:else() 2']]],
	])('%s', (source, expected) => {
		expect(read(source)).toStrictEqual(expected);
	});
});

describe('a statement that has branches only when it has a next one', () => {
	test.each([
		['[helper a]1[/helper]', []],
		['[helper a]1[else]2[/helper]', [['each(helper a) 1', 'each:empty() 2']]],
		['[helper a]1[elseif b]2[/helper]', [['if(helper a) 1', 'if:elseif(b) 2']]],
		['[helper a]1[elseif b]2[else]3[/helper]', [['if(helper a) 1', 'if:elseif(b) 2', 'if:else() 3']]],
		['[helper a]1[else]2[else]3[/helper]', []],
		['[helper a][if a]1[else]2[/if][/helper]', [['if(a) 1', 'if:else() 2']]],
		['[helper a][if a]1[/if]2[else]3[/helper]', [['each(helper a) [if a]1[/if]2', 'each:empty() 3'], ['if(a) 1']]],
	])('%s', (source, expected) => {
		expect(read(source)).toStrictEqual(expected);
	});
});

describe('what is in a raw block is no tag', () => {
	test.each([
		['[if a][raw][else][/if][/raw]1[else]2[/if]', [['if(a) [raw][else][/if][/raw]1', 'if:else() 2']]],
		['[raw][?][/raw][if a]1[/if]', [['if(a) 1']]],
		['[raw][if a]1[/if]', [['if(a) 1']]],
	])('%s', (source, expected) => {
		expect(read(source)).toStrictEqual(expected);
	});
});

describe('two sections, one of which is rendered', () => {
	test.each([
		['[#a]1[/a][^a]2[/a]', [['each(a) 1', 'each:empty(^a) 2']]],
		['[#a]1[/a] [! note]\n[^a]2[/a]', [['each(a) 1', 'each:empty(^a) 2']]],
		['[^a]1[/a][#a]2[/a]', [['each:empty(^a) 1', 'each(a) 2']]],
		['[#a]1[/a]-[^a]2[/a]', [['each(a) 1'], ['if(^a) 2']]],
		['[#a]1[/a][^b]2[/b]', [['each(a) 1'], ['if(^b) 2']]],
		['[#a]1[/a][#a]2[/a]', [['each(a) 1'], ['each(a) 2']]],
		['[#a]1[/a][^a]2[/a][#a]3[/a]', [['each(a) 1', 'each:empty(^a) 2'], ['each(a) 3']]],
		['[^a]1[/a]', [['if(^a) 1']]],
		// The `else` of one is rendered along with the other
		['[#a]1[else]2[/a][^a]3[/a]', [['each(a) 1', 'each:empty() 2'], ['if(^a) 3']]],
		['[#a]1[/a][^a]2[else]3[/a]', [['each(a) 1'], ['if(^a) 2', 'if:else() 3']]],
		['[#a]1[/a][^a]2[?][/a]', [['each(a) 1']]],
	])('%s', (source, expected) => {
		expect(read(source)).toStrictEqual(expected);
	});
});

/** The code of the block at each of the offsets */
function codesAt(source: string, offsets: ReadonlySet<number>) {
	return [...offsets].map(offset => source.slice(offset + 1, source.indexOf(']', offset)));
}

describe('the blocks that have nothing but tags of statements', () => {
	test.each([
		['[if a]1[elseif b]2[else]3[/if]', ['if a', 'elseif b', 'else', '/if']],
		['[switch a][case 1]1[break][else]2[/switch]', ['switch a', 'case 1', 'break', 'else', '/switch']],
		['[if a if b]1[/if]2[/if]', ['if a if b', '/if', '/if']],
		['[each a]1[else]2[/each]', ['each a', 'else', '/each']],
		['[if a][each a]1[/each else]2[/if]', ['if a', 'each a', '/each else', '/if']],
		['[#a]1[/a][^a]2[/a]', ['#a', '/a', '^a', '/a']],
		['[^b]1[/b]', ['^b', '/b']],
		['[#a]1[/a][^a]2[else]3[/a]', ['#a', '/a', '^a', 'else', '/a']],
		['[#a]1[/a][^a]2[else]3[else]4[/a]', ['#a', '/a']],
		// The code has a mark around the statement
		['[( each a]1[/each )]', ['( each a', '/each )']],
		['[(][if a]1[/if][)]', ['if a', '/if']],
		// The code gives a value beside the statement
		['[output if b]1[/if]', ['/if']],
		// The statement is not read
		['[if a]1[?]2[/if]', []],
		['[if a]1', []],
		['[block][else][/block]', []],
		['[set][if a]1[/if][value]', ['if a', '/if']],
		['[helper a]1[/helper]', []],
		['[helper a]1[else]2[/helper]', ['helper a', 'else', '/helper']],
	])('%s', (source, expected) => {
		expect(codesAt(source, find(source).tagsOfStatements)).toStrictEqual(expected);
	});
});

describe('the blocks that may be tags of a statement that is not understood', () => {
	test.each([
		['[value][if a]1[else]2[/if][value]', []],
		// The code gives a value beside the statement, which is read
		['[output if b]1[/if]', []],
		['[( each a]1[/each )]', []],
		['[(][if a]1[/if][)]', ['(', ')']],
		['[#a]1[/a][^a]2[/a]', []],
		['[if a]1', ['if a']],
		['1[/if]', ['/if']],
		['[if a]1[?]2[/if][value]', ['if a', '?', '/if']],
		['[if a][if a]1[/if][?][/if]', ['if a', '?', '/if']],
		['[block]1[/block]', ['block', '/block']],
		['[helper a]1[/helper]', ['helper a', '/helper']],
		// It is a tag without content
		['[set]1[value]', []],
		['[set]1[/set]', ['set', '/set']],
		// What is in it may not be rendered
		['[raw]1[if a]2[/raw][value]', ['raw', 'if a', '/raw']],
		['[raw]1', []],
	])('%s', (source, expected) => {
		expect(codesAt(source, find(source).undecidedBlocks)).toStrictEqual(expected);
	});
});

describe('the tags whose content is given to code', () => {
	test.each([
		['[call]1[/call]', [['call', '/call']]],
		[
			'[call][each a][call]1[/call][/each][/call]',
			[
				['call', '/call'],
				['call', '/call'],
			],
		],
		['[block]1[/block][each a]2[/each]', []],
		['[call]1[if a]2[/call]', []],
		['[call]1[?]2[/call]', []],
		['[raw][call]1[/raw][/call]', []],
		['[call]1', []],
		['[wrap]1[/wrap]', [['wrap', '/wrap']]],
		// It is a condition
		['[wrap]1[else]2[/wrap]', []],
	])('%s', (source, expected) => {
		const { given } = find(source);
		expect(
			given.map(({ startTagOffset, endTagOffset }) => codesAt(source, new Set([startTagOffset, endTagOffset]))),
		).toStrictEqual(expected);
	});
});
