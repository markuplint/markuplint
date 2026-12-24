import { expect, test } from 'vitest';

import { parser } from './parser.js';

test.each([
	['{#key a}<b/>{/key}', 'always'],
	['<svelte:boundary><b/></svelte:boundary>', 'always'],
	['<svelte:element this={a}><b/></svelte:element>', 'always'],
	['<svelte:component this={A}><b/></svelte:component>', 'always'],
	['<svelte:self><b/></svelte:self>', 'always'],
	['<svelte:head><title>a</title></svelte:head>', 'always'],
	['{#snippet a()}<b/>{/snippet}', 'together'],
	['<slot><b/></slot>', 'together'],
	// The condition or the loop that a block is tells it (`blockBehavior`)
	['{#if a}<b/>{/if}', undefined],
	['{#each a as b}<b/>{/each}', undefined],
	['{a}', undefined],
])('%s', (code, rendersChildNodes) => {
	const [block] = parser.parse(code).nodeList;
	expect(block?.type === 'psblock' && [block.rendersChildNodes]).toStrictEqual([rendersChildNodes]);
});

test('the end of a block says it as its start does', () => {
	const said = ['{#key a}<b/>{/key}', '{#snippet a()}<b/>{/snippet}'].map(code =>
		parser.parse(code).nodeList.flatMap(node => (node.type === 'psblock' ? [node.rendersChildNodes] : [])),
	);
	expect(said).toStrictEqual([
		['always', 'always'],
		['together', 'together'],
	]);
});
