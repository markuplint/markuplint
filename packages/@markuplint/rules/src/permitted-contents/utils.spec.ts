import specs from '@markuplint/html-spec';
import type { ChildNode } from './types.js';

import { createTestDocument, createTestElement } from '@markuplint/ml-core';
import { describe, test, expect } from 'vitest';

import { Collection, matches } from './utils.js';

/**
 * Builds a document whose `<x-comp>` element pretends to be `<div>`, and
 * returns the `<x-comp>` element for direct inspection.
 */
function getPretendedElement() {
	const doc = createTestDocument<any, any>('<x-comp>x</x-comp>', {
		specs,
		pretenders: [{ selector: 'x-comp', as: 'div' }],
	});
	const el = doc.nodeList.find(node => node.is(node.ELEMENT_NODE) && node.rawName === 'x-comp');
	if (!el?.is(el.ELEMENT_NODE)) {
		throw new Error('Test fixture is broken: expected an x-comp element.');
	}
	return el;
}

test('matches() restores pretenderContext after the selector engine throws', () => {
	// An invalid combinator-leading selector (`> span`) forces
	// `createSelector(...).search(node)` to throw `InvalidSelectorError`.
	// The `matches()` helper temporarily nulls `pretenderContext` in `'origin'`
	// mode; if the `finally` branch failed to restore it, subsequent lookups
	// would see the element in its origin identity forever. This test pins the
	// restoration path so regressions in the try/finally are caught.
	const el = getPretendedElement();
	const savedCtx = el.pretenderContext;
	expect(savedCtx?.type).toBe('pretender');

	expect(() => matches('> span', el, specs, 'origin')).toThrow();

	// Critical assertion: pretenderContext must be the exact same reference
	// as before the throw, not null, not a rebuilt copy.
	expect(el.pretenderContext).toBe(savedCtx);
});

test('matches() leaves pretenderContext untouched in pretended mode', () => {
	// Pretended mode does not touch `pretenderContext` at all; guards against
	// an accidental future refactor that starts mutating the context for both
	// modes.
	const el = getPretendedElement();
	const savedCtx = el.pretenderContext;
	expect(savedCtx?.type).toBe('pretender');

	// A valid selector that matches the pretender target.
	const result = matches('div', el, specs, 'pretended');
	expect(result.matched).toBe(true);
	expect(el.pretenderContext).toBe(savedCtx);
});

describe('Collection', () => {
	const createNodes = (html: string): readonly ChildNode[] => [...createTestElement(`<div>${html}</div>`).childNodes];
	const namesOf = (nodes: readonly ChildNode[]) => nodes.map(node => node.nodeName.toLowerCase());
	const restOf = (collection: Collection) => namesOf(collection.rest.nodes.slice(collection.rest.start));
	const partOf = (collection: Collection) => {
		const result = collection.toResult({ type: 'MATCHED', zeroMatch: false, query: '', hint: {} });
		return { read: () => [namesOf(result.matched), namesOf(result.unmatched)] };
	};

	test('what is left is not copied while the first nodes are the matched ones', () => {
		const nodes = createNodes('<a></a><b></b><i></i>');
		const collection = new Collection(nodes);
		const { nodes: given } = collection.rest;
		collection.addMatched([nodes[0]!]);
		expect(collection.rest.nodes).toBe(given);
		expect(restOf(collection)).toStrictEqual(['b', 'i']);
		const inner = new Collection(collection.rest);
		expect(inner.first).toBe(nodes[1]);
		inner.addMatched([nodes[1]!]);
		expect(inner.rest.nodes).toBe(given);
		expect(restOf(inner)).toStrictEqual(['i']);
		expect(restOf(collection)).toStrictEqual(['b', 'i']);
	});

	test('a node before a matched one is left over', () => {
		const nodes = createNodes('<a></a><b></b><i></i>');
		const collection = new Collection(nodes);
		expect(collection.addMatched([nodes[1]!])).toBe(true);
		expect(collection.addMatched([nodes[1]!])).toBe(false);
		expect(collection.first).toBe(nodes[0]);
		expect(restOf(collection)).toStrictEqual(['a', 'i']);
		expect(partOf(collection).read()).toStrictEqual([['b'], ['a', 'i']]);
		collection.addMatched([nodes[0]!]);
		expect(collection.first).toBe(nodes[2]);
		expect(partOf(collection).read()).toStrictEqual([['b', 'a'], ['i']]);
		collection.addMatched([nodes[2]!]);
		expect(collection.hasUnmatched).toBe(false);
		expect(collection.first).toBeUndefined();
	});

	test('a result keeps what was matched when it was made, whatever is done before it is read', () => {
		const nodes = createNodes('<a></a><b></b><i></i>');
		const collection = new Collection(nodes);
		collection.addMatched([nodes[0]!]);
		const one = partOf(collection);
		collection.lock();
		collection.addMatched([nodes[1]!]);
		const two = partOf(collection);
		collection.back();
		const reverted = partOf(collection);
		collection.addMatched([nodes[2]!]);
		const other = partOf(collection);
		collection.max(1);
		collection.addMatched([nodes[1]!]);
		expect(one.read()).toStrictEqual([['a'], ['b', 'i']]);
		expect(two.read()).toStrictEqual([['a', 'b'], ['i']]);
		expect(reverted.read()).toStrictEqual([['a'], ['b', 'i']]);
		expect(other.read()).toStrictEqual([['a', 'i'], ['b']]);
		expect(partOf(collection).read()).toStrictEqual([['a', 'b'], ['i']]);
	});

	test('a node that is not given, or that is before the ones given, is refused', () => {
		const nodes = createNodes('<a></a><b></b>');
		const collection = new Collection(nodes);
		expect(() => collection.addMatched(createNodes('<a></a>'))).toThrow(ReferenceError);
		collection.addMatched([nodes[0]!]);
		expect(() => new Collection(collection.rest).addMatched([nodes[0]!])).toThrow(ReferenceError);
	});

	test('a node that is given twice counts once', () => {
		const [node] = createNodes('<a></a>');
		const collection = new Collection([node!, node!]);
		expect(partOf(collection).read()).toStrictEqual([[], ['a']]);
		collection.addMatched([node!]);
		expect(collection.matchedCount).toBe(1);
		expect(collection.hasUnmatched).toBe(false);
	});
});
