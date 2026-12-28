import type { Element, TagRule } from './types.js';

import { parser as ejsParser } from '@markuplint/ejs-parser';
import specs from '@markuplint/html-spec';
import { createTestElement } from '@markuplint/ml-core';
import { parser as svelteParser } from '@markuplint/svelte-parser';
import { parser as vueParser } from '@markuplint/vue-parser';
import { describe, expect, test } from 'vitest';

import { contentModel } from './content-model.js';
import { clearTransparentMode } from './represent-transparent-nodes.js';

type Collections = readonly unknown[] | ReadonlySet<unknown> | ReadonlyMap<unknown, unknown>;

/**
 * How many entries of arrays, sets and maps are read while a function runs. A time depends on the machine; this is the
 * same each time, and grows with the square of the number of the children when they are copied or searched for each child.
 * What a `for` loop reads by an index is not counted.
 */
function countReads(run: () => void): number {
	let count = 0;
	const sizeOf = (target: Collections) => ('size' in target ? target.size : target.length);
	const targets: [prototype: object, names: readonly PropertyKey[], isOfAll: boolean][] = [
		[
			Array.prototype,
			[
				Symbol.iterator,
				'concat',
				'entries',
				'every',
				'filter',
				'find',
				'findIndex',
				'findLast',
				'findLastIndex',
				'flat',
				'flatMap',
				'forEach',
				'includes',
				'indexOf',
				'join',
				'keys',
				'lastIndexOf',
				'map',
				'reduce',
				'slice',
				'some',
				'splice',
				'toSorted',
				'toSpliced',
				'values',
			],
			true,
		],
		[Set.prototype, [Symbol.iterator, 'forEach', 'keys', 'values'], true],
		[Map.prototype, [Symbol.iterator, 'entries', 'forEach', 'keys', 'values'], true],
		[Set.prototype, ['add', 'delete', 'has'], false],
		[Map.prototype, ['delete', 'get', 'has', 'set'], false],
	];
	const restores = targets.flatMap(([prototype, names, isOfAll]) =>
		names.map(name => {
			const descriptor = Object.getOwnPropertyDescriptor(prototype, name)!;
			const original = descriptor.value as (this: Collections, ...args: unknown[]) => unknown;
			Object.defineProperty(prototype, name, {
				...descriptor,
				value(this: Collections, ...args: unknown[]) {
					count += isOfAll ? sizeOf(this) : 1;
					return Reflect.apply(original, this, args);
				},
			});
			return () => Object.defineProperty(prototype, name, descriptor);
		}),
	);
	try {
		run();
	} finally {
		for (const restore of restores) {
			restore();
		}
	}
	return count;
}

/** The element and its descendants, in the order in which the rule evaluates them */
function inOrder(el: Element): readonly Element[] {
	return [el, ...[...el.children].flatMap(child => inOrder(child))];
}

type DocumentOptions = NonNullable<Parameters<typeof createTestElement>[1]>;

/** What is read in the first evaluation of a document, before anything of it is kept */
function countReadsOf(
	html: string,
	documentOptions: DocumentOptions = {},
	evaluateConditionalChildNodes = false,
): number {
	const elements = inOrder(createTestElement(html, { specs, ...documentOptions }));
	return countReads(() => {
		for (const el of elements) {
			contentModel(el, [], { ignoreHasMutableChildren: true, evaluateConditionalChildNodes }, 'pretended');
			clearTransparentMode();
		}
	});
}

/** The factor by which the work grows when there is twice as much is 2 when it is in proportion, and 4 with the square */
const GROWTH = { least: 1.5, most: 2.2 };

describe('the work grows in proportion to the number of the children', () => {
	test.each<[string, (count: number) => string, DocumentOptions?, boolean?]>([
		['<ul>', count => `<ul>${'<li>a</li>'.repeat(count)}</ul>`],
		['<ul>, with the branches evaluated', count => `<ul>${'<li>a</li>'.repeat(count)}</ul>`, undefined, true],
		[
			'<ul> with a branch',
			count => `<template><ul>${'<li>a</li>'.repeat(count)}<li v-if="a">a</li></ul></template>`,
			{ parser: vueParser },
		],
		['<dl>', count => `<dl>${'<dt>a</dt><dd>b</dd>'.repeat(count)}</dl>`],
		['<dl> with an extra', count => `<dl>${'<dt>a</dt><dd>b</dd>'.repeat(count)}<div>c</div></dl>`],
		[
			'<dl> with a loop',
			count => `<dl>{#each a as b}${'<dt>a</dt>'.repeat(count)}{/each}</dl>`,
			{ parser: svelteParser },
			true,
		],
		[
			'<hgroup> with branches that are too many to be read in each way',
			count =>
				`<hgroup>${'<% if (a) { %><p>a</p><% } else { %><p>b</p><% } %>'.repeat(count)}<h1>a</h1><h1>b</h1></hgroup>`,
			{ parser: ejsParser },
		],
		['<ruby>', count => `<ruby>${'a<rp>(</rp><rt>b</rt><rp>)</rp>'.repeat(count)}</ruby>`],
		['<table>', count => `<table><tbody>${'<tr><td>a</td></tr>'.repeat(count)}</tbody></table>`],
		['<select>', count => `<select>${'<option>a</option>'.repeat(count)}<optgroup label="b"></optgroup></select>`],
		['<a> that disallows each', count => `<a href="/">${'<button>a</button>'.repeat(count)}</a>`],
		['<a>', count => `<a href="/">${'<b>a</b>'.repeat(count)}</a>`],
		['<p> with <ins>', count => `<p>${'<ins><b>a</b></ins>'.repeat(count)}</p>`],
	])('%s', (_, create, documentOptions, evaluateConditionalChildNodes) => {
		const count = (size: number) => countReadsOf(create(size), documentOptions, evaluateConditionalChildNodes);
		const growth = count(600) / count(300);
		expect(growth).toBeGreaterThan(GROWTH.least);
		expect(growth).toBeLessThan(GROWTH.most);
	});

	test('branches in a transparent element beside branches, not with their product', () => {
		const branches = (count: number) => '{#if a}<b>1</b>{:else}<i>2</i>{/if}'.repeat(count);
		const count = (size: number) =>
			countReadsOf(`<p>${branches(size)}<ins>${branches(size)}</ins></p>`, { parser: svelteParser }, true);
		// 256 patterns of the children by 256 of the branches in the `ins`
		expect(count(8) / count(4)).toBeLessThan(20);
	});

	test.each([
		['nothing is wrong', '<ins>', '</ins>'],
		['each holds one that is', '<ins><video><audio></audio></video>', '</ins>'],
	])('elements that are nested, not with the square of the depth: %s', (_, start, end) => {
		const nest = (depth: number) => `<div>${start.repeat(depth)}a${end.repeat(depth)}</div>`;
		const growth = countReadsOf(nest(200)) / countReadsOf(nest(100));
		expect(growth).toBeGreaterThan(GROWTH.least);
		expect(growth).toBeLessThan(GROWTH.most);
	});

	describe('elements whose model is chosen among those of a `choice`', () => {
		const rules: TagRule[] = [
			{ tag: 'x-a', contents: [{ choice: [[{ oneOrMore: '#phrasing' }], [{ transparent: ':not(b)' }]] }] },
			{
				tag: 'x-b',
				contents: Array.from({ length: 6 }, () => ({
					choice: [[{ optional: 'i' }], [{ transparent: ':not(b)' }]],
				})),
			},
		];
		const countReadsByRules = (html: string, documentOptions: DocumentOptions = {}) => {
			const elements = inOrder(createTestElement(html, { specs, ...documentOptions }));
			return countReads(() => {
				for (const el of elements) {
					contentModel(
						el,
						rules,
						{ ignoreHasMutableChildren: true, evaluateConditionalChildNodes: false },
						'pretended',
					);
					clearTransparentMode();
				}
			});
		};

		test.each(['x-a', 'x-b'])('the children of <%s>', name => {
			const create = (size: number) => `<div><${name}>${'<u>a</u>'.repeat(size)}<div>b</div></${name}></div>`;
			const growth = countReadsByRules(create(600)) / countReadsByRules(create(300));
			expect(growth).toBeLessThan(GROWTH.most);
		});

		test('nested templates of Vue, not with the product of their branches', () => {
			const nest = (depth: number) => {
				const start = '<template v-if="a"><u v-if="b">a</u><i v-else>b</i>'.repeat(depth);
				return `<template><x-a>${start}${'</template>'.repeat(depth)}</x-a></template>`;
			};
			const count = (depth: number) => countReadsByRules(nest(depth), { parser: vueParser });
			expect(count(20) / count(10)).toBeLessThan(6);
		});

		test('nested ones, with the square of the depth at most: each reads what is looked through in it', () => {
			const nest = (depth: number) => `<div>${'<x-a>'.repeat(depth)}<div>a</div>${'</x-a>'.repeat(depth)}</div>`;
			expect(countReadsByRules(nest(80)) / countReadsByRules(nest(40))).toBeLessThan(4.5);
		});
	});
});
