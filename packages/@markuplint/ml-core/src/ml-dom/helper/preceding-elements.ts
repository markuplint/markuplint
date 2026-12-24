import type { MLElement } from '../node/element.js';
import type { MLNode } from '../node/node.js';
import type { PlainData, RuleConfigValue } from '@markuplint/ml-config';

import { getBehaviorType, getParentInRender, isRenderedWith } from './conditional-block.js';
import { getMarkupPiece } from './markup-piece.js';

/**
 * The elements that may be the last one before an element, of those that are looked for: which one it is depends on
 * the branch of a conditional that is rendered. For the `h3` of `<h1 />{#if a}<h2 />{/if}<h3 />` they are the `h2` and
 * the `h1`. An element in another branch than the element itself is never before it (`isRenderedWith`), and those that
 * every render has one of hide the ones before them.
 *
 * It looks within the tree of the element (`getMarkupPiece`): the content of an HTML `template` element is another tree.
 * What a component renders by itself is in it, where the component renders it.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param el - The element
 * @param target - The elements to look for: a selector, or a function that tells whether an element is one
 * @returns The elements, the nearest first; empty if there is none
 */
export function getPossiblePrecedingElements<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: MLElement<T, O>,
	target: string | ((el: MLElement<T, O>) => boolean),
): MLElement<T, O>[] {
	const isTarget = typeof target === 'string' ? (el: MLElement<T, O>) => el.matches(target) : target;
	const root = el.getRootNode();
	if (!root.is(root.DOCUMENT_NODE) && !root.is(root.DOCUMENT_FRAGMENT_NODE)) {
		return [];
	}
	const piece = getMarkupPiece(el);
	const elements = root.elementsInTreeOrder();
	const found: MLElement<T, O>[] = [];
	for (let index = elements.indexOf(el) - 1; index >= 0; index--) {
		const candidate = elements[index]!;
		if (
			!isTarget(candidate) ||
			getMarkupPiece(candidate) !== piece ||
			isRenderedWith(candidate, el) === 'never' ||
			everyRenderHasOne(found, candidate)
		) {
			continue;
		}
		found.push(candidate);
		if (everyRenderHasOne(found, el)) {
			break;
		}
	}
	return found;
}

/**
 * Whether every render that has a node has one of the elements: one of them is rendered wherever the node is, or each
 * branch of a conditional that always renders one has one of them.
 */
function everyRenderHasOne<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	elements: readonly MLElement<T, O>[],
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	rendered: MLNode<T, O>,
): boolean {
	/** The nodes that have one of the elements, or are one, whenever they are rendered */
	const having = new Set<MLNode<T, O>>();
	return elements.some(el => {
		/** What is rendered wherever `current` is */
		let inside: MLNode<T, O> = el;
		for (let current: MLNode<T, O> | null = el; current && !having.has(current);) {
			having.add(current);
			if (isRenderedWith(inside, rendered) === 'always') {
				return true;
			}
			const parent: MLNode<T, O> | null = getParentInRender(current);
			if (!parent) {
				return false;
			}
			if (isRenderedWith(inside, parent) !== 'always') {
				if (!isEveryBranchIn(current, parent, having)) {
					return false;
				}
				inside = parent;
			}
			current = parent;
		}
		return false;
	});
}

/**
 * Whether the conditional that a node is a branch of always renders one of its branches, and all of them are in a set.
 */
function isEveryBranchIn<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLNode<T, O>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	parent: MLNode<T, O>,
	having: ReadonlySet<MLNode<T, O>>,
): boolean {
	const siblings: readonly MLNode<T, O>[] = [...parent.getPureChildNodes()];
	const branches = getBranches(siblings, siblings.indexOf(node));
	return rendersOneOf(branches) && branches.every(branch => having.has(branch));
}

/**
 * The branches of the conditional that has the node at the index. It is empty when the node there is no branch.
 */
function getBranches<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	siblings: readonly MLNode<T, O>[],
	index: number,
): readonly MLNode<T, O>[] {
	const family = siblings[index] && getBehaviorType(siblings[index])?.split(':')[0];
	if (!family || family === 'end') {
		return [];
	}
	let branches: MLNode<T, O>[] = [];
	for (const [i, node] of siblings.entries()) {
		const type = getBehaviorType(node);
		if (type === undefined && !node.is(node.ELEMENT_NODE)) {
			// White space and comments between `v-if` and `v-else`
			continue;
		}
		if (type?.startsWith(`${family}:`) && branches.length > 0) {
			branches.push(node);
			continue;
		}
		if (i > index) {
			break;
		}
		branches = type === family ? [node] : [];
	}
	return branches;
}

/**
 * Whether a conditional always renders one of its branches: it has one for when no other is (`else`, `default`, the one
 * of an empty list), or one for each state of a promise.
 */
function rendersOneOf(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	branches: readonly MLNode<any, any>[],
): boolean {
	const types = new Set(branches.map(branch => getBehaviorType(branch)));
	return (
		types.has('if:else') ||
		types.has('switch:default') ||
		types.has('each:empty') ||
		(types.has('await') && types.has('await:then') && types.has('await:catch'))
	);
}
