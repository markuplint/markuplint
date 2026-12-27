import type { ChildNode, Mode, Specs } from './types.js';
import type { Model, PermittedContentPattern } from '@markuplint/ml-spec';
import type { ReadonlyDeep } from 'type-fest';

import { matchesSelector } from './matches-selector.js';
import { isChoice, isModel, isTransparent, normalizeModel } from './utils.js';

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
 * @returns `false` when no content that the model takes has them all in that order
 */
export function fits(
	contents: ReadonlyDeep<PermittedContentPattern[]>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	nodes: readonly ChildNode[],
	specs: Specs,
	mode: Mode,
	ignoresUnresolvedComponents = false,
): boolean {
	return readSequence(contents, new Set([0])).has(nodes.length);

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
			return new Set([...from, nodes.length]);
		}
		if (isChoice(entry)) {
			return new Set(entry.choice.flatMap(entries => [...readSequence(entries, from)]));
		}
		const { model, max } = normalizeModel(entry);
		// An entry that takes none of the nodes may have taken one that is not told
		const taken = new Set(from);
		// Only what the last repetition added is read on from: the rest has been, and reading it again makes the cost the
		// square of the number of nodes
		let added = from;
		for (let i = 0; i < max && added.size > 0; i++) {
			const next = isModel(model) ? readOne(model, added) : readSequence(model, added);
			added = new Set([...next].filter(index => !taken.has(index)));
			for (const index of added) {
				taken.add(index);
			}
		}
		return taken;
	}

	function readOne(model: ReadonlyDeep<Model>, from: ReadonlySet<number>): readonly number[] {
		const queries = typeof model === 'string' ? [model] : model;
		return [...from].flatMap(index => {
			const node = nodes[index];
			const isTaken =
				node &&
				queries.some(query =>
					matchesSelector(query, node, specs, 0, mode, ignoresUnresolvedComponents).matched.includes(node),
				);
			return isTaken ? [index + 1] : [];
		});
	}
}
