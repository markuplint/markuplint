/* eslint-disable @typescript-eslint/prefer-readonly-parameter-types -- AccnameElement wraps mutable DOM types */

import type { AccnameComputeFn, AccnameElement, AccnameResolver, AccnameResult, AccnameVisited } from './types.js';

import { hasText, splitOnAsciiWhitespace } from '@markuplint/shared';

import { XHTML_NAMESPACE } from '../../../const/index.js';

import { flattenText, makeResult } from './result.js';

/**
 * Implements AccName 1.2 §4.3.2 Step 2B:
 *
 * > Otherwise, if the current node has an aria-labelledby attribute that contains at least one valid IDREF,
 * > and the current node is not already part of an ongoing aria-labelledby or aria-describedby traversal,
 * > process its IDREFs in the order they occur:
 *
 * **Self-reference handling** (spec-defined, not a custom extension):
 * An element may reference its own ID in `aria-labelledby` to include its
 * own content alongside other referenced elements. This is explicitly
 * permitted by the spec (AccName 1.2 §4.3.2 Example 2):
 *   `<h2 id="h" aria-labelledby="h foo">Meeting</h2>`
 * Infinite recursion is prevented by `inLabelledbyTraversal`, not by the
 * visited set — `computeFn` is called with `inLabelledbyTraversal=true`,
 * which causes `compute.ts` to skip Step 2B on the referenced element.
 *
 * @see https://w3c.github.io/accname/#comp_labelledby_traversal — AccName 1.2 §4.3.2 Step 2B
 */
export function resolveAriaLabelledby(
	el: AccnameElement,
	resolver: AccnameResolver,
	visited: AccnameVisited,
	computeFn: AccnameComputeFn,
): AccnameResult | null {
	const labelledbyAttr = el.getAttribute('aria-labelledby');
	const ids = splitOnAsciiWhitespace(labelledbyAttr ?? '');
	if (ids.length === 0) {
		return null;
	}
	const parts: string[] = [];
	const newVisited = new Set(visited);

	// Mark the current element as visited to prevent other elements from
	// circling back to it (e.g., A → B → A).
	if (el.id) {
		newVisited.add(el.id);
	}

	for (const id of ids) {
		// Skip IDs already visited — but allow self-references (id === el.id).
		// The spec requires that an element CAN reference itself in
		// aria-labelledby to include its own content alongside other IDs.
		// Example (AccName 1.2 §4.3.2 Example 2):
		//   <h2 id="h" aria-labelledby="h foo">Meeting</h2>
		// Here "h" references itself, contributing "Meeting" to the result.
		//
		// Infinite recursion is prevented not by the visited set, but by
		// inLabelledbyTraversal: computeFn is called with true below,
		// which causes compute.ts to skip Step 2B (aria-labelledby) on
		// the referenced element, so it never re-enters this function.
		if (newVisited.has(id) && id !== el.id) {
			continue;
		}

		const referenced = resolver.getElementById(id, el);
		if (!referenced) {
			continue;
		}

		// Each branch gets its own visited set so that one IDREF's
		// traversal doesn't block resolution of a later IDREF.
		const innerVisited = new Set([...newVisited, id]);

		const result = computeReferenced(referenced, resolver, innerVisited, computeFn);
		if (result.name) {
			parts.push(result.name);
		}
	}

	const name = flattenText(parts.join(' '));
	if (name) {
		return makeResult(name, 'aria-labelledby');
	}
	return null;
}

/**
 * Computes the text alternative of a node directly referenced by
 * `aria-labelledby` (Step 2B, LabelledBy Traversal).
 *
 * Step 2A is skipped for the whole subtree only when the referenced node is
 * hidden; otherwise its hidden descendants contribute nothing.
 *
 * @see https://w3c.github.io/accname/#comp_hidden_not_referenced
 *
 * > If the current node is hidden and is: Not part of an aria-labelledby or aria-describedby traversal, where the node directly referenced by that relation was hidden.
 */
export function computeReferenced(
	referenced: AccnameElement,
	resolver: AccnameResolver,
	visited: AccnameVisited,
	computeFn: AccnameComputeFn,
): AccnameResult {
	const traversalResolver: AccnameResolver = resolver.isHidden(referenced)
		? {
				...resolver,
				isHidden: () => false,
			}
		: resolver;
	return computeFn(referenced, traversalResolver, true, visited);
}

/**
 * Implements AccName 1.2 §4.3.2 Step 2D:
 *
 * > Otherwise, if the current node is not a slot element and has an aria-label attribute whose value is not undefined,
 * > not the empty string, nor, when trimmed of whitespace, is not the empty string:
 *
 * The `slot` element is the HTML one (the XHTML namespace): the `aria-label` on it is skipped and the
 * computation goes on to the following steps. A `slot` of another namespace is not the HTML `slot` element.
 *
 * @see https://w3c.github.io/accname/#computation-steps — AccName 1.2 §4.3.2 Step 2D
 */
export function resolveAriaLabel(el: AccnameElement): AccnameResult | null {
	if (el.localName === 'slot' && el.namespaceURI === XHTML_NAMESPACE) {
		return null;
	}
	const label = el.getAttribute('aria-label');
	if (label != null && hasText(label)) {
		return makeResult(label, 'aria-label');
	}
	return null;
}
