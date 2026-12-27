/* eslint-disable @typescript-eslint/prefer-readonly-parameter-types -- AccnameElement wraps mutable DOM types */

import type { AccnameComputeFn, AccnameElement, AccnameResolver, AccnameResult, AccnameVisited } from './types.js';

import { ELEMENT_NODE, TEXT_NODE } from '../../../const/index.js';
import {
	descendantText,
	embeddedControlText,
	getChildNodes,
	hidesOwnText,
	isSvgDescriptiveElement,
	resolveLabel,
	resolverOfReferenced,
	visitedInside,
} from './helpers.js';
import { flattenText, makeResult } from './result.js';

/**
 * Part of AccName 1.2 §4.3.2 Step 2E — for labelable elements, the HTML label
 * association is checked before other element-specific rules.
 *
 * A `label` whose text is being collected is not read again: two controls, each in the `label` of the other, would
 * name each other without end.
 *
 * @see https://w3c.github.io/accname/#computation-steps — AccName 1.2 §4.3.2 Step 2E
 * @see https://w3c.github.io/html-aam/#accessible-name-and-description-computation
 *
 * > if more than one label is associated; concatenate their subtrees by DOM order, delimited by spaces.
 */
export function resolveLabelText(
	el: AccnameElement,
	resolver: AccnameResolver,
	visited: AccnameVisited,
	computeFn: AccnameComputeFn,
	inLabelledbyTraversal: boolean,
): AccnameResult | null {
	const labels = resolveLabel(el, resolver);
	if (labels.length === 0) {
		return null;
	}

	const parts: string[] = [];
	for (const label of labels) {
		if (visited.has(label)) {
			continue;
		}
		const text = collectLabelText(
			label,
			el,
			resolverOfReferenced(label, resolver),
			new Set([...visited, label]),
			computeFn,
			inLabelledbyTraversal,
		);
		if (text) {
			parts.push(text);
		}
	}

	const name = flattenText(parts.join(' '));
	if (name) {
		return makeResult(name, 'label');
	}
	return null;
}

/**
 * Excludes the labeled element itself to prevent circular inclusion. Parts are
 * joined with a space separator, matching the AccName 1.2 concatenation
 * behavior for label text.
 *
 * The children are treated as name-from-content recursion treats them
 * (`resolveNameFromContent`): a hidden one and an SVG `title` or `desc`
 * contribute nothing, and an embedded control contributes its value.
 */
function collectLabelText(
	label: AccnameElement,
	labeledElement: AccnameElement,
	resolver: AccnameResolver,
	visited: AccnameVisited,
	computeFn: AccnameComputeFn,
	inLabelledbyTraversal: boolean,
): string {
	const inside = visitedInside(label, visited);
	const readsText = !hidesOwnText(label, resolver);
	const parts: string[] = [];
	for (const child of getChildNodes(label, resolver)) {
		if (child.nodeType === TEXT_NODE) {
			parts.push(readsText ? (child.textContent ?? '') : '');
		} else if (child.nodeType === ELEMENT_NODE) {
			const childEl = child as AccnameElement;
			if (childEl === labeledElement || isSvgDescriptiveElement(childEl)) {
				continue;
			}
			if (resolver.isEmbeddedControl(childEl)) {
				parts.push(embeddedControlText(childEl, resolver, inside, computeFn, inLabelledbyTraversal));
				continue;
			}
			const result = computeFn(childEl, resolver, inLabelledbyTraversal, inside);
			// The same order as `resolveNameFromContent`: the name, then the content, then the tooltip
			parts.push(
				descendantText(childEl, result, () =>
					resolver.isHidden(childEl)
						? ''
						: collectLabelText(childEl, labeledElement, resolver, inside, computeFn, inLabelledbyTraversal),
				),
			);
		}
	}
	return parts.join(' ');
}
