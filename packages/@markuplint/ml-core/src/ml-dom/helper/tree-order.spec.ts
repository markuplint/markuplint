import type { MLNode } from '../node/node.js';

import { describe, expect, test } from 'vitest';

import { toTreeOrder } from './tree-order.js';

const order = (siblings: readonly (readonly [uuid: string, movedBeforeUuid?: string])[]) =>
	toTreeOrder(siblings.map(([uuid, movedBeforeUuid]) => ({ uuid, movedBeforeUuid }) as MLNode<any, any>)).map(
		({ uuid }) => uuid,
	);

describe('toTreeOrder', () => {
	test('those that name one node are before it, in the order of the source', () => {
		expect(order([['table'], ['a', 'table'], ['b', 'table'], ['c']])).toStrictEqual(['a', 'b', 'table', 'c']);
	});

	test('one that is named can be moved as well', () => {
		expect(order([['table'], ['a', 'table'], ['b', 'a']])).toStrictEqual(['b', 'a', 'table']);
	});

	test('one that names none of the siblings stays where it is', () => {
		expect(order([['a'], ['b', 'x'], ['c']])).toStrictEqual(['a', 'b', 'c']);
	});

	test('a long chain does not overflow the stack', () => {
		const names = Array.from({ length: 100_000 }, (_, i) => `${i}`);
		expect(order(names.map((name, i) => (i === 0 ? [name] : [name, names[i - 1]!])))).toStrictEqual(
			names.toReversed(),
		);
	});
});
