/**
 * How the engine goes from an element to the elements around it. Each function reads what the host says of the tree of
 * the element (`SelectorElement#treeParentElement`, `treeChildren`, `treeSiblings`), and the property of the DOM for a
 * host that has no tree of its own to tell. What a combinator finds along them is for `combinator.ts` to say.
 *
 * @module
 */

import type { SelectorElement, SelectorNode } from './types.js';

import { isElement } from './is.js';

/** On which side of an element its siblings are */
export type Side = 'before' | 'after';

/**
 * @param el - An element
 * @returns The parent element in the tree of the element
 */
export function getParentElement(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
): SelectorElement | null {
	return el.treeParentElement === undefined ? el.parentElement : el.treeParentElement;
}

/**
 * @param el - An element
 * @returns The child elements in the tree of the element
 */
export function getChildElements(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
): readonly SelectorElement[] {
	return [...(el.treeChildren ?? el.childElementsOfEveryBranch ?? el.children)];
}

/**
 * The siblings of an element in its tree, those of every branch of a condition included. What the output does not have
 * (a `<template v-if>`, a `<template>` that a declarative shadow root is attached to) still has the siblings of its place
 * in the markup.
 *
 * @param el - An element
 * @param side - Which of the siblings
 * @yields The siblings, the nearest first
 */
export function* getSiblingElements(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
	side: Side,
): Generator<SelectorElement, undefined> {
	if (!el.treeSiblings) {
		const next = side === 'before' ? 'previousElementSibling' : 'nextElementSibling';
		for (let sibling = el[next]; sibling; sibling = sibling[next]) {
			yield sibling;
		}
		return;
	}
	for (const sibling of walk(el.treeSiblings, el, side)) {
		if (isElement(sibling) && !sibling.isRenderedAway) {
			yield sibling;
		}
	}
}

/**
 * The nodes before an element in its tree, a text included.
 *
 * @param el - An element
 * @yields The nodes, the nearest first
 */
export function* getPrecedingNodes(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
): Generator<SelectorNode, undefined> {
	if (el.treeSiblings) {
		for (const sibling of walk(el.treeSiblings, el, 'before')) {
			if (!isElement(sibling) || !sibling.isRenderedAway) {
				yield sibling;
			}
		}
		return;
	}
	for (let sibling = el.previousSibling; sibling; sibling = sibling.previousSibling) {
		yield sibling;
	}
}

/**
 * The siblings that an element is written with, which its tree may not have.
 *
 * @param el - An element
 * @param side - Which of the siblings
 * @yields The siblings, the nearest first
 */
export function* getWrittenSiblingElements(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
	side: Side,
): Generator<SelectorElement, undefined> {
	// A host may look for the place of an element among its siblings each time that it is asked for the next one
	const holder: SelectorNode | null = el.parentElement ?? el.getRootNode?.() ?? null;
	const siblings = holder && 'children' in holder ? toArray(holder.children as Iterable<SelectorElement>) : [];
	if (siblings.includes(el)) {
		yield* walk(siblings, el, side);
		return;
	}
	const next = side === 'before' ? 'previousElementSibling' : 'nextElementSibling';
	for (let sibling = el[next]; sibling; sibling = sibling[next]) {
		yield sibling;
	}
}

function* walk<N extends SelectorNode>(
	siblings: Iterable<N>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	from: N,
	side: Side,
): Generator<N, undefined> {
	const nodes = toArray(siblings);
	const step = side === 'before' ? -1 : 1;
	const start = nodes.indexOf(from);
	if (start === -1) {
		return;
	}
	for (let node = nodes[start + step], i = start + step; node; i += step, node = nodes[i]) {
		yield node;
	}
}

function toArray<N>(nodes: Iterable<N>): readonly N[] {
	return Array.isArray(nodes) ? nodes : [...nodes];
}
