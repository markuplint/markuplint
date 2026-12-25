import type { Layer } from './layer.js';

import { describe, expect, test } from 'vitest';

import { TreeBuilder, putIn } from './layer.js';

type Named = { readonly name: string };
type Tree = string | readonly Tree[];

const treeOf = (...nodes: readonly (readonly [text: string, layer: Layer<Named> | null])[]) => {
	const builder = new TreeBuilder<Named, Tree>(({ name }, children) => [name, ...children]);
	for (const [text, layer] of nodes) {
		builder.add(text, layer);
	}
	return builder.end();
};

const a = putIn<Named>({ name: 'a' }, null);
const b = putIn<Named>({ name: 'b' }, a);
const c = putIn<Named>({ name: 'c' }, b);

test('a layer knows how deep it is', () => {
	expect([a.depth, b.depth, c.depth]).toStrictEqual([1, 2, 3]);
	expect(c.outer).toBe(b);
});

describe('a tree', () => {
	test('of nothing has nothing', () => {
		expect(treeOf()).toStrictEqual([]);
	});

	test('has the nodes of one layer in one node', () => {
		expect(treeOf(['1', a], ['2', a], ['3', null])).toStrictEqual([['a', '1', '2'], '3']);
	});

	test('opens and closes several layers at once', () => {
		expect(treeOf(['1', c], ['2', a], ['3', c], ['4', null])).toStrictEqual([
			['a', ['b', ['c', '1']], '2', ['b', ['c', '3']]],
			'4',
		]);
	});

	test('keeps two layers apart that say the same', () => {
		const other = putIn<Named>({ name: 'a' }, null);
		expect(treeOf(['1', a], ['2', other])).toStrictEqual([
			['a', '1'],
			['a', '2'],
		]);
		const inOther = putIn<Named>({ name: 'b' }, other);
		expect(treeOf(['1', b], ['2', inOther])).toStrictEqual([
			['a', ['b', '1']],
			['a', ['b', '2']],
		]);
	});

	test('has a layer twice that another node divides', () => {
		expect(treeOf(['1', a], ['2', null], ['3', a])).toStrictEqual([['a', '1'], '2', ['a', '3']]);
	});
});

test('the time for a deep tree grows with its depth', () => {
	// Each node is one layer deeper than the one before it, and then one less deep. If every node was compared with all
	// the layers that it is in, this would take minutes
	const layers: Layer<Named>[] = [];
	for (let i = 0; i < 100_000; i++) {
		layers.push(putIn<Named>({ name: '' }, layers.at(-1) ?? null));
	}
	let count = 0;
	const builder = new TreeBuilder<Named, number>((_, children) => {
		count += children.length;
		return 0;
	});
	for (const layer of [...layers, ...layers.toReversed()]) {
		builder.add(1, layer);
	}
	expect(builder.end()).toStrictEqual([0]);
	// Two nodes in each layer, and the layer in it
	expect(count).toBe(layers.length * 3 - 1);
});
