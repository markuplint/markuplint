import type { MLElement } from '../node/element.js';
import type { MLNode } from '../node/node.js';

/**
 * Puts siblings in the order of the tree: each node that is moved is before the one that it names, which can be moved as
 * well. Those that name one node are in the order of the source. A node that names none of the siblings stays where it
 * is: a parser can leave the other one out of the tree (the context that the content of `is:raw` of Astro is read in).
 *
 * @template N - The type of the nodes
 * @param siblings - The children of one node, in the order of the source
 * @returns The same array when none is moved
 */
export function toTreeOrder<N extends MLNode<any, any>>(siblings: readonly N[]): readonly N[] {
	if (siblings.every(node => node.movedBeforeUuid === undefined)) {
		return siblings;
	}
	const uuids = new Set(siblings.map(node => node.uuid));
	const before = new Map<string, N[]>();
	const rest: { readonly node: N; readonly isPlaced: boolean }[] = [];
	for (const node of siblings) {
		const target = node.movedBeforeUuid;
		if (target === undefined || !uuids.has(target)) {
			rest.push({ node, isPlaced: false });
			continue;
		}
		const nodes = before.get(target);
		if (nodes) {
			nodes.push(node);
		} else {
			before.set(target, [node]);
		}
	}

	const ordered: N[] = [];
	rest.reverse();
	for (let next = rest.pop(); next; next = rest.pop()) {
		const { node, isPlaced } = next;
		const moved = isPlaced ? undefined : before.get(node.uuid);
		if (!moved) {
			ordered.push(node);
			continue;
		}
		// After all that are before it
		rest.push({ node, isPlaced: true });
		for (const other of moved.toReversed()) {
			rest.push({ node: other, isPlaced: false });
		}
	}
	return ordered;
}

const indexes = new WeakMap<readonly MLElement<any, any>[], ReadonlyMap<MLElement<any, any>, number>>();

/**
 * Compares two elements by their place in the tree that both are in, with the elements that the pretenders declare in it
 * (`elementsInTreeOrder`). Those of two trees, and one that is in no tree, are compared by the source.
 *
 * @param a - An element
 * @param b - Another one
 * @returns A negative number when `a` comes first
 */
export function compareInTreeOrder(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	a: MLElement<any, any>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	b: MLElement<any, any>,
): number {
	const root = a.getRootNode();
	if (root === b.getRootNode() && (root.is(root.DOCUMENT_NODE) || root.is(root.DOCUMENT_FRAGMENT_NODE))) {
		const elements = root.elementsInTreeOrder();
		let places = indexes.get(elements);
		if (!places) {
			places = new Map(elements.map((el, index) => [el, index]));
			indexes.set(elements, places);
		}
		const [placeOfA, placeOfB] = [places.get(a), places.get(b)];
		if (placeOfA !== undefined && placeOfB !== undefined) {
			return placeOfA - placeOfB;
		}
	}
	return a.startOffset - b.startOffset;
}
