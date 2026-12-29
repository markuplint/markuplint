/**
 * How the engine goes from an element to the elements around it. Each function reads what the host says of the tree of
 * the element (`SelectorElement#treeParentElement`, `treeChildren`, `getElementsBeside`), and the property of the DOM for a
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
 * @returns The child elements in the tree of the element, with what is written among them and the output does not have
 *   ({@link isAway})
 */
export function getChildElements(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
): readonly SelectorElement[] {
	return [...(el.placeChildren ?? el.treeChildren ?? el.children)];
}

/**
 * @param el - An element
 * @returns Whether the output does not have the element, so that it is found only by its name
 */
export function isAway(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
): boolean {
	return !!el.isRenderedAway || !!el.isInNoTree;
}

/**
 * The elements on one side of an element in its place, those of every branch of a condition included. What the output does
 * not have ({@link isAway}) is among them, and has the elements of its place in the markup itself.
 *
 * @param el - An element
 * @param side - The side
 * @returns The elements, the nearest first
 */
export function getElementsBeside(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
	side: Side,
): Iterable<SelectorElement> {
	return el.getElementsBeside?.(side) ?? walkSiblings(el, side);
}

function* walkSiblings(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
	side: Side,
): Generator<SelectorElement, undefined> {
	if (!el.treeSiblings) {
		yield* walkElements(el, side);
		return;
	}
	for (const sibling of walk(el.treeSiblings, el, side)) {
		if (isElement(sibling)) {
			yield sibling;
		}
	}
}

function* walkElements(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
	side: Side,
): Generator<SelectorElement, undefined> {
	const next = side === 'before' ? 'previousElementSibling' : 'nextElementSibling';
	for (let sibling = el[next]; sibling; sibling = sibling[next]) {
		yield sibling;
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
 * @param el - An element
 * @returns What the element is written in
 */
export function getWrittenHolder(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
): SelectorNode | null {
	return el.parentElement ?? el.getRootNode?.() ?? null;
}

/**
 * @param holder - What an element is written in ({@link getWrittenHolder})
 * @returns The child elements of it. They may lack the element, when it is in a condition
 */
export function getHeldElements(holder: SelectorNode | null): readonly SelectorElement[] {
	return holder && 'children' in holder ? toArray(holder.children as Iterable<SelectorElement>) : [];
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
	const siblings = getHeldElements(getWrittenHolder(el));
	if (siblings.includes(el)) {
		yield* walk(siblings, el, side);
		return;
	}
	yield* walkElements(el, side);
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
