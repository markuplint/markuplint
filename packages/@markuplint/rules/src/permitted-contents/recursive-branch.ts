import type { SelectorResult } from './matches-selector.js';
import type { EvaluationOptions, Mode, Specs, TagRule } from './types.js';
import type { GivenNodes } from './utils.js';
import type { PermittedContentPattern, Model } from '@markuplint/ml-spec';
import type { ReadonlyDeep } from 'type-fest';

import { matchesSelector } from './matches-selector.js';
import { order } from './order.js';
import { Collection, isModel } from './utils.js';

/**
 * Evaluates a model or nested pattern array against child nodes at the leaf level
 * of the content model tree. If the input is a nested pattern array (not a terminal model),
 * it recurses back into `order` for sequential evaluation. If it is a terminal model
 * (a single selector string or an array of selector strings representing alternatives),
 * it tests the first unmatched child node against each selector via `matchesSelector`.
 *
 * For array-of-selectors models, the selectors act as alternatives (logical OR): the first
 * selector to match the child node produces the result.
 *
 * @param model - Either a terminal model (selector string or array of selector strings) or a nested pattern array.
 * @param childNodes - The child nodes to validate against the model.
 * @param rules - User-defined tag rules. Threaded through for transparent-model recursion;
 *                not consulted here directly. See `order` for the rationale.
 * @param specs - The resolved spec data for content model lookups.
 * @param options - Validation behavior options.
 * @param depth - The current recursion depth, used for debug logging and nested evaluation.
 * @param mode - Which identity we are evaluating (see `Mode`).
 * @returns A selector result indicating whether the first unmatched child node matches the model.
 */
export function recursiveBranch(
	model: ReadonlyDeep<Model | PermittedContentPattern[]>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	childNodes: GivenNodes,
	rules: readonly TagRule[],
	specs: Specs,
	options: EvaluationOptions,
	depth: number,
	mode: Mode,
): SelectorResult {
	if (!isModel(model)) {
		return order(model, childNodes, rules, specs, options, depth + 1, mode);
	}

	const collection = new Collection(childNodes);

	if (typeof model === 'string') {
		return matchesSelector(model, collection.first, specs, depth, mode, options.ignoresUnresolvedComponents);
	}

	let lastUnmatched: SelectorResult | null = null;
	for (const query of model) {
		const result = matchesSelector(
			query,
			collection.first,
			specs,
			depth,
			mode,
			options.ignoresUnresolvedComponents,
		);
		collection.addMatched(result.matched);

		if (result.type === 'MATCHED' || result.type === 'MATCHED_ZERO') {
			return collection.toResult({
				type: result.type,
				zeroMatch: result.zeroMatch,
				query: result.query,
				hint: result.hint,
			});
		}
		lastUnmatched = collection.toResult({
			type: result.type,
			zeroMatch: result.zeroMatch,
			query: result.query,
			// Any of them would have done, so a report names them all. `query` stays one selector, as it is matched again
			hint: { ...result.hint, alternatives: model },
		});
	}

	if (!lastUnmatched) {
		throw new Error('Unreachable code');
	}

	return lastUnmatched;
}
