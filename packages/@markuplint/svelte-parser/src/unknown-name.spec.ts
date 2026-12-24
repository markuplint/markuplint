import type { MLASTElement } from '@markuplint/ml-ast';

import { describe, expect, test } from 'vitest';

import { parser } from './parser.js';

function elements(code: string): readonly MLASTElement[] {
	return parser.parse(code).nodeList.filter(node => node.type === 'starttag');
}

/**
 * @see https://svelte.dev/docs/svelte/svelte-element
 * @see https://svelte.dev/docs/svelte/legacy-svelte-component
 * @see https://svelte.dev/docs/svelte/legacy-svelte-self
 */
describe('An element or a component that is written without its name', () => {
	test.each([
		// The element may be a heading, as one whose name a template language gives; a component is not one
		['svelte:element', '<svelte:element this={tag} id="a">b</svelte:element>', ''],
		['svelte:component', '<svelte:component this={Item} id="a">b</svelte:component>', undefined],
		['svelte:self', '<svelte:self id="a">b</svelte:self>', undefined],
	])('%s is an element of a name that is not known', (name, code, partialName) => {
		const [element] = elements(code);
		expect(element!.nodeName).toBe(name);
		expect(element!.elementType).toBe('authored');
		expect(element!.partialName).toBe(partialName);
		expect(element!.attributes.map(attr => attr.raw)).toContain('id="a"');
		expect(element!.childNodes.map(child => child.raw)).toStrictEqual(['b']);
		expect(parser.parse(code).nodeList.at(-1)?.raw).toBe(`</${name}>`);
	});

	test.each(['<svelte:element this={tag} />', '<svelte:component this={Item} />', '{#if a}<svelte:self />{/if}'])(
		'%s needs no end tag',
		code => {
			expect(elements(code).map(element => [element.pairNodeUuid, element.childNodes])).toStrictEqual([
				[null, []],
			]);
		},
	);

	test('it is in the namespace of what it is in', () => {
		expect(elements('<svg><svelte:element this={tag} /></svg>').map(({ namespace }) => namespace)).toStrictEqual([
			'http://www.w3.org/2000/svg',
			'http://www.w3.org/2000/svg',
		]);
	});
});
