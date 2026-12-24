import { describe, expect, test } from 'vitest';

import { parser } from './parser.js';

function targetsOf(template: string) {
	return parser
		.parse(template)
		.nodeList.flatMap(node =>
			node.type === 'starttag' || node.type === 'psblock' ? [[node.nodeName, node.slotTarget]] : [],
		);
}

/**
 * @see https://svelte.dev/docs/svelte/legacy-slots
 * @see https://svelte.dev/docs/svelte/snippet#Passing-snippets-to-components
 */
describe('The slot of a component that a node written in it is passed to', () => {
	test.each([
		['an element', '<Card><p slot="footer">a</p></Card>', [['p', 'footer']]],
		['the default slot', '<Card><p slot="default">a</p></Card>', [['p', 'default']]],
		['a component', '<Card><Foot slot="footer" /></Card>', [['Foot', 'footer']]],
		[
			'svelte:fragment',
			'<Card><svelte:fragment slot="footer"><p>a</p></svelte:fragment></Card>',
			[
				['#ps:SvelteFragment', 'footer'],
				['p', undefined],
			],
		],
		[
			'svelte:element',
			'<Card><svelte:element this={a} slot="footer">a</svelte:element></Card>',
			[['svelte:element', 'footer']],
		],
		['a slot', '<Card><slot name="a" slot="footer" /></Card>', [['#ps:SlotElement', 'footer']]],
		[
			'a snippet',
			'<Card>{#snippet footer(a)}<p>{a}</p>{/snippet}</Card>',
			[
				['#ps:snippet', 'footer'],
				['p', undefined],
				['#ps:ExpressionTag', undefined],
				['#ps:/snippet', 'footer'],
			],
		],
		[
			'the snippet that is the children',
			'<Card>{#snippet children()}<p>a</p>{/snippet}</Card>',
			[
				['#ps:snippet', 'default'],
				['p', undefined],
				['#ps:/snippet', 'default'],
			],
		],
		['nothing that names one', '<Card><p>a</p></Card>', [['p', undefined]]],
	])('%s', (_, template, targets) => {
		expect(targetsOf(template)).toStrictEqual([['Card', undefined], ...targets]);
	});

	test.each([
		[
			'svelte:component',
			'<svelte:component this={A}><p slot="footer">a</p></svelte:component>',
			'svelte:component',
		],
		['svelte:self', '<svelte:self><p slot="footer">a</p></svelte:self>', 'svelte:self'],
	])('%s is a component', (_, template, name) => {
		expect(targetsOf(template)).toStrictEqual([
			[name, undefined],
			['p', 'footer'],
		]);
	});
});

describe('A slot attribute or a snippet that passes nothing to a component', () => {
	test.each([
		[
			'an element in one whose name is not known',
			'<svelte:element this={a}><p slot="footer">a</p></svelte:element>',
			[['svelte:element'], ['p']],
		],
		['a light child of a custom element', '<my-card><p slot="footer">a</p></my-card>', [['my-card'], ['p']]],
		['an element in another one', '<Card><div><p slot="footer">a</p></div></Card>', [['Card'], ['div'], ['p']]],
		[
			'a snippet that is declared to be rendered in the file',
			'<div>{#snippet footer()}<p>a</p>{/snippet}{@render footer()}</div>',
			[['div'], ['#ps:snippet'], ['p'], ['#ps:/snippet'], ['#ps:RenderTag']],
		],
		[
			'a snippet in a block',
			'<Card>{#if a}{#snippet footer()}<p>a</p>{/snippet}{/if}</Card>',
			[['Card'], ['#ps:if'], ['#ps:snippet'], ['p'], ['#ps:/snippet'], ['#ps:/if']],
		],
		['a snippet at the top', '{#snippet footer()}<p>a</p>{/snippet}', [['#ps:snippet'], ['p'], ['#ps:/snippet']]],
	])('%s', (_, template, nodes) => {
		expect(targetsOf(template)).toStrictEqual(nodes.map(([name]) => [name, undefined]));
	});
});
