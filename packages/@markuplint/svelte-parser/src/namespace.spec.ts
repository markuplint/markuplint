import { expect, test } from 'vitest';

import { parser } from './parser.js';

/** The elements with the last part of their namespace */
function namespaces(code: string) {
	const { nodeList } = parser.parse(code);
	return nodeList.flatMap(node =>
		node.type === 'starttag' && !node.isFragment
			? [
					`${node.nodeName}:${node.namespace.split('/').at(-1)?.replace('xhtml', 'html').replace('MathML', 'mathml')}`,
				]
			: [],
	);
}

test.each([
	['a style in SVG', '<g><style>a{}</style><path /></g>', ['g:svg', 'style:svg', 'path:svg']],
	['blocks', '{#if x}<g />{:else}<path />{/if}', ['g:svg', 'path:svg']],
	['a block beside HTML is read by itself', '<div></div>{#if x}<g />{/if}', ['div:html', 'g:svg']],
	['a snippet', '<div></div>{#snippet s()}<path />{/snippet}', ['div:html', 'path:svg']],
	['a name that a string gives is of HTML', '<svelte:element this="g" />', ['g:html']],
	['the option svg', '<svelte:options namespace="svg" /><svelte:element this="g" />', ['g:svg']],
	['the option svg beside HTML', '<svelte:options namespace="svg" /><a href="/">x</a>', ['a:html']],
	['the option mathml', '<svelte:options namespace="mathml" /><mi>x</mi>', ['mi:mathml']],
	['the option html says nothing', '<svelte:options namespace="html" /><g />', ['g:svg']],
	['a head is of HTML', '<svelte:head><link /></svelte:head><g />', ['link:html', 'g:svg']],
	['what is in a slot is read by itself', '<div><slot><g /></slot></div>', ['div:html', 'g:svg']],
	[
		'what a fragment gives to a component',
		'<div></div><Foo><svelte:fragment slot="a"><g /></svelte:fragment></Foo>',
		['div:html', 'Foo:html', 'g:svg'],
	],
	[
		'an a in a slot of an element of HTML',
		'<div><slot><a><path /></a></slot></div>',
		['div:html', 'a:html', 'path:html'],
	],
	['what is in a block of a block', '{#if a}<g />{#if b}<div></div>{/if}{/if}', ['g:svg', 'div:html']],
	['what is in a block at the root counts', '<g />{#if b}<div></div>{/if}', ['g:html', 'div:html']],
	['each, with else', '{#each x as y}<g />{:else}<path />{/each}', ['g:svg', 'path:svg']],
	['await', '{#await x}<g />{:then y}<path />{:catch z}<rect />{/await}', ['g:svg', 'path:svg', 'rect:svg']],
	['key', '{#key x}<g />{/key}', ['g:svg']],
	[
		'the option mathml with SVG after it',
		'<svelte:options namespace="mathml" /><mi>x</mi><g />',
		['mi:mathml', 'g:mathml'],
	],
	[
		'what is in an element whose name is not known',
		'<svelte:element this={x}><g /></svelte:element>',
		['svelte:element:html', 'g:html'],
	],
	[
		'an xmlns',
		'<svelte:element this="a" xmlns="http://www.w3.org/2000/svg"><path /></svelte:element>',
		['a:svg', 'path:svg'],
	],
	[
		'an xmlns of an element whose name is not known',
		'<svelte:element this={x} xmlns="http://www.w3.org/2000/svg"><path /></svelte:element>',
		['svelte:element:svg', 'path:svg'],
	],
	['an xmlns that code gives', '<svelte:element this="a" xmlns={x}></svelte:element>', ['svelte:element:html']],
	['a name that a string gives in SVG', '<svg><svelte:element this="g" /></svg>', ['svg:svg', 'g:svg']],
])('%s', (_, code, expected) => {
	expect(namespaces(code)).toStrictEqual(expected);
});
