import type { Result } from './types.js';
import type { GivenNodes } from './utils.js';

import { cmLog } from './debug.js';
import { Collection } from './utils.js';

const transparentLog = cmLog.extend('transparent');

/**
 * Handles the transparent content model pattern by passing all child nodes
 * through as matched. In HTML, a transparent element inherits the content model
 * of its parent, so its children are validated against the parent's model instead.
 *
 * @param childNodes - The child nodes to evaluate under the transparent model.
 * @returns A result indicating all children are matched (validation deferred to parent).
 */
export function transparent(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	childNodes: GivenNodes,
): Result {
	const collection = new Collection(childNodes);
	const { first, rest } = collection;
	if (transparentLog.enabled) {
		transparentLog('Skipped');
	}
	collection.addMatched(rest.nodes.slice(rest.start));
	return collection.toResult({
		type: first ? 'MATCHED' : 'MATCHED_ZERO',
		zeroMatch: !first,
		query: 'transparent',
		hint: {},
	});
}
