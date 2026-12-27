import type { ChildNode, Contents, EvaluationOptions, Mode, Specs, TagRule } from './types.js';

import { standsForBranch } from '../render-patterns.js';

import { createEntryReader } from './fits.js';
import { order } from './order.js';
import { isTransparent, isUnknownCode, matches } from './utils.js';

/**
 * What a content model that has a transparent entry leaves to that entry.
 */
export type TransparentModel = {
	/** The children that no other entry takes */
	readonly nodes: readonly ChildNode[];
	/** The selector that a child has to match, which is that of the entry that takes it when the model has several */
	readonly conditionOf: (node: ChildNode) => string;
};

/** A way in which the nodes before a place are taken by the entries before one */
type Way = {
	/** How many nodes are left to a transparent entry that disallows them */
	readonly disallowed: number;
	/** How many nodes are left to a transparent entry. A block that is passed is not counted */
	readonly left: number;
	readonly last: Part | null;
};

/** The nodes that one transparent entry takes in a {@link Way} */
type Part = { readonly from: number; readonly to: number; readonly condition: string; readonly before: Part | null };

/**
 * Reads the transparent entry of a content model for the children of an element. The other entries take theirs first: the
 * `source` of a `video`. So of the ways in which the model takes the children, it is the one that leaves the fewest of them to
 * a transparent entry, after the fewest that such an entry disallows. A block may render nothing, so an entry does not have to
 * take it: it is then left as well.
 *
 * @param contents - The entries of the content model of the element
 * @param children - The children
 * @param rules - User-defined tag rules
 * @param specs - The resolved spec data for content model lookups
 * @param options - Validation behavior options
 * @param mode - Whether we are evaluating the element's `'origin'` or `'pretended'` identity
 * @returns The children that are left to the entry and its condition, or `null` when no entry is transparent
 */
export function readTransparentModel(
	contents: Contents,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	children: readonly ChildNode[],
	rules: readonly TagRule[],
	specs: Specs,
	options: EvaluationOptions,
	mode: Mode,
): TransparentModel | null {
	const conditions = contents.flatMap(entry => (isTransparent(entry) ? [entry.transparent] : []));
	if (conditions.length === 0) {
		return null;
	}
	const anyCondition = conditions.join(', ');
	if (conditions.length === contents.length) {
		return { nodes: children, conditionOf: () => anyCondition };
	}
	const isAllowed = (condition: string, child: ChildNode) =>
		!child.is(child.ELEMENT_NODE) ||
		matches(condition, child, specs, mode, options.ignoresUnresolvedComponents).matched;
	const conditionOf = readBestWay(contents, children, specs, options, mode, conditions.length > 1 ? isAllowed : null);
	const left = conditionOf
		? children.filter(child => conditionOf.has(child))
		: // The model does not take the children: what the other entries do not take as far as they go
			order(
				contents.filter(entry => !isTransparent(entry)),
				children,
				rules,
				specs,
				options,
				Number.POSITIVE_INFINITY,
				mode,
			).unmatched;
	// Any entry accepts a `<template v-if>`, but none takes what the transparent one excludes at any depth, such as
	// the `audio` in `<video><template v-if="a"><audio>`
	const nodes = new Set(left);
	const excluded = children.filter(
		child => standsForBranch(child) && !nodes.has(child) && !isAllowed(anyCondition, child),
	);
	return { nodes: [...nodes, ...excluded], conditionOf: child => conditionOf?.get(child) ?? anyCondition };
}

/**
 * @param isAllowed - Whether a condition allows a node. It is asked only for a model with several transparent entries: with one
 *   of them, what the entries before and after it take is all that decides what is left to it
 * @returns The condition for each node that is left to a transparent entry, or `null` when the model does not take the nodes
 */
function readBestWay(
	contents: Contents,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	nodes: readonly ChildNode[],
	specs: Specs,
	options: EvaluationOptions,
	mode: Mode,
	isAllowed: ((condition: string, node: ChildNode) => boolean) | null,
): ReadonlyMap<ChildNode, string> | null {
	const mayBeNothing = (index: number) => {
		const node = nodes[index];
		return !!node && (standsForBranch(node) || isUnknownCode(node));
	};
	const { readEntry } = createEntryReader(nodes, specs, mode, !!options.ignoresUnresolvedComponents, 'none');
	const anyCondition = contents.flatMap(entry => (isTransparent(entry) ? [entry.transparent] : [])).join(', ');
	let ways = passBlocks(new Map([[0, { disallowed: 0, left: 0, last: null }]]));
	for (const entry of contents) {
		ways = passBlocks(isTransparent(entry) ? readTransparent(entry.transparent, ways) : readOther(entry, ways));
	}

	const way = ways.get(nodes.length);
	if (!way) {
		return null;
	}
	const conditionOf = new Map<ChildNode, string>();
	for (let part = way.last; part; part = part.before) {
		for (const node of nodes.slice(part.from, part.to)) {
			conditionOf.set(node, part.condition);
		}
	}
	return conditionOf;

	/** From each place, the blocks that follow it may be passed */
	function passBlocks(ways: Map<number, Way>): Map<number, Way> {
		for (let index = 0; index < nodes.length; index++) {
			const way = ways.get(index);
			if (way && mayBeNothing(index) && isBetter(way, ways.get(index + 1))) {
				const last = { from: index, to: index + 1, condition: anyCondition, before: way.last };
				ways.set(index + 1, { ...way, last });
			}
		}
		return ways;
	}

	/** The entry takes any number of nodes from each place */
	function readTransparent(condition: string, before: ReadonlyMap<number, Way>): Map<number, Way> {
		const after = new Map<number, Way>();
		let best: Way | undefined;
		let from = 0;
		for (let index = 0; index <= nodes.length; index++) {
			if (best) {
				const isDisallowed = isAllowed?.(condition, nodes[index - 1]!) === false;
				best = {
					...best,
					disallowed: best.disallowed + (isDisallowed ? 1 : 0),
					left: best.left + 1,
				};
			}
			const starting = before.get(index);
			if (starting && isBetter(starting, best)) {
				best = starting;
				from = index;
			}
			if (best) {
				const last = from === index ? best.last : { from, to: index, condition, before: best.last };
				after.set(index, { ...best, last });
			}
		}
		return after;
	}

	function readOther(entry: Contents[number], before: ReadonlyMap<number, Way>): Map<number, Way> {
		const after = new Map<number, Way>();
		// The places that are reached in one way are read at once: all of them, before the first transparent entry
		const places = Map.groupBy(before.keys(), index => before.get(index)!.last);
		for (const from of places.values()) {
			const way = before.get(from[0]!)!;
			for (const index of readEntry(entry, new Set(from))) {
				if (isBetter(way, after.get(index))) {
					after.set(index, way);
				}
			}
		}
		return after;
	}
}

function isBetter(way: Way, than: Way | undefined): boolean {
	return !than || way.disallowed < than.disallowed || (way.disallowed === than.disallowed && way.left < than.left);
}
