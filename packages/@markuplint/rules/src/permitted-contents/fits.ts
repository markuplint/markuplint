import type { ChildNode, Mode, Specs, Unknown } from './types.js';
import type { Model, PermittedContentPattern } from '@markuplint/ml-spec';
import type { ReadonlyDeep } from 'type-fest';

import { acceptsText, matchesSelector } from './matches-selector.js';
import { isChoice, isModel, isTransparent, normalizeModel } from './utils.js';

/**
 * Where a render may have the nodes more times than they are written: each loop as the positions of its first node and
 * of what follows its last, as it renders them one or more times. A position is the number of nodes that have been read.
 */
export type Repetitions = readonly (readonly [start: number, end: number])[];

/**
 * Whether the nodes fit a content model, with others that are not told before, between and after them: whether they are
 * a subsequence of a sequence that the model takes.
 *
 * `order` tells what is wrong with nodes that are all known. It takes a block of template syntax for one node that any
 * entry accepts, and does not go back when a later node then has no place: the block takes the only entry for flow
 * content of `figure`, and the `figcaption` after it is left over. What the block renders may be one node, several or
 * none, so a node that is left over is a violation only when it does not fit whatever the block renders.
 *
 * @param contents - The content model definition
 * @param nodes - The child nodes that are known, in their order
 * @param specs - The resolved spec data for content model lookups
 * @param mode - The identity of the elements to evaluate
 * @param ignoresUnresolvedComponents - See `EvaluationOptions`
 * @param unknown - What the others may be: when they are texts, an entry that takes no text has to take one of the nodes
 * @returns `false` when no content that the model takes has them all in that order
 */
export function fits(
	contents: ReadonlyDeep<PermittedContentPattern[]>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	nodes: readonly ChildNode[],
	specs: Specs,
	mode: Mode,
	ignoresUnresolvedComponents = false,
	unknown: Unknown = 'any',
): boolean {
	const { readSequence } = createEntryReader(nodes, specs, mode, ignoresUnresolvedComponents, unknown);
	return readSequence(contents, new Set([0])).has(nodes.length);
}

/**
 * Reads the entries of a content model for the nodes, in the way that {@link fits} says.
 *
 * @param repetitions - The loops of the nodes, which are read as many times as the entries take them
 * @returns `readSequence` and `readEntry`, which give the positions that may be reached after entries from those
 *   before them, and `reach`, which adds to positions those that a loop leads back to: the start of a reading goes
 *   through it. The other parameters are those of {@link fits}
 */
export function createEntryReader(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	nodes: readonly ChildNode[],
	specs: Specs,
	mode: Mode,
	ignoresUnresolvedComponents: boolean,
	unknown: Unknown,
	repetitions: Repetitions = [],
) {
	const taking = new Map<string, Map<number, boolean>>();
	// The starts of the loops by where they end, as a position is asked for each node
	const startsByEnd = Map.groupBy(repetitions, ([, end]) => end);

	return { readSequence, readEntry, reach };

	/** The positions that are reached from these without reading an entry: back to the start of a loop */
	function reach(positions: Iterable<number>): ReadonlySet<number> {
		const reached = new Set(positions);
		// A set gives what is added to it while it is read
		for (const position of reached) {
			for (const [start] of startsByEnd.get(position) ?? []) {
				reached.add(start);
			}
		}
		return reached;
	}

	/** How many of the nodes may have been taken after the entries, from how many may have been before them */
	function readSequence(
		entries: ReadonlyDeep<PermittedContentPattern[]>,
		from: ReadonlySet<number>,
	): ReadonlySet<number> {
		let taken = from;
		for (const entry of entries) {
			taken = readEntry(entry, taken);
		}
		return taken;
	}

	function readEntry(entry: ReadonlyDeep<PermittedContentPattern>, from: ReadonlySet<number>): ReadonlySet<number> {
		if (isTransparent(entry)) {
			// It takes any number of nodes, so that an entry after it may take the rest
			const taken = new Set<number>();
			for (let index = Math.min(...from); index <= nodes.length; index++) {
				taken.add(index);
			}
			return taken;
		}
		if (isChoice(entry)) {
			return new Set(entry.choice.flatMap(entries => [...readSequence(entries, from)]));
		}
		const { model, min, max } = normalizeModel(entry);
		const readOnce = (before: ReadonlySet<number>) =>
			isModel(model)
				? // An entry that takes none of the nodes may have taken one that is not told
					new Set([...(mayTakeUnknown(model) ? before : []), ...readOne(model, before)])
				: readSequence(model, before);
		let required = from;
		for (let i = 0; i < min; i++) {
			required = readOnce(required);
		}
		const taken = new Set(required);
		// Only what the last repetition added is read on from: the rest has been, and reading it again makes the cost the
		// square of the number of nodes
		let added = required;
		for (let i = min; i < max && added.size > 0; i++) {
			const next = readOnce(added);
			added = new Set([...next].filter(index => !taken.has(index)));
			for (const index of added) {
				taken.add(index);
			}
		}
		return taken;
	}

	function mayTakeUnknown(model: ReadonlyDeep<Model>): boolean {
		return unknown === 'any' || (unknown === 'text' && [model].flat().some(query => acceptsText(query, specs)));
	}

	function readOne(model: ReadonlyDeep<Model>, from: ReadonlySet<number>): ReadonlySet<number> {
		const queries = typeof model === 'string' ? [model] : model;
		return reach(
			[...from].flatMap(index => {
				return index < nodes.length && queries.some(query => takes(query, index)) ? [index + 1] : [];
			}),
		);
	}

	/** An entry after a transparent one is asked for a node from each place that the transparent one may end at */
	function takes(query: string, index: number): boolean {
		let known = taking.get(query);
		if (!known) {
			known = new Map();
			taking.set(query, known);
		}
		let isTaken = known.get(index);
		if (isTaken === undefined) {
			const node = nodes[index]!;
			isTaken = matchesSelector(query, node, specs, 0, mode, ignoresUnresolvedComponents).matched.includes(node);
			known.set(index, isTaken);
		}
		return isTaken;
	}
}
