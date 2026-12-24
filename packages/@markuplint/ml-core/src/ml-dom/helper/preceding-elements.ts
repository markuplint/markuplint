import type { MLElement } from '../node/element.js';
import type { MLNode } from '../node/node.js';
import type { PlainData, RuleConfigValue } from '@markuplint/ml-config';

import { getBehaviorType, mayBeRenderedTogether } from './conditional-block.js';

/**
 * The elements that may be the last one before an element, of those that are looked for: which one it is depends on
 * the branch of a conditional that is rendered. For the `h3` of `<h1 />{#if a}<h2 />{/if}<h3 />` they are the `h2` and
 * the `h1`. An element in another branch than the element itself is never before it (`mayBeRenderedTogether`), and one
 * that is always rendered hides those before it.
 *
 * It looks within the tree of the element: the content of an HTML `template` element is another tree.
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
	const found: MLElement<T, O>[] = [];
	let current: MLNode<T, O> = el;
	while (!current.is(current.DOCUMENT_NODE)) {
		const parent: MLNode<T, O> | null = current.syntacticalParentNode;
		if (!parent) {
			break;
		}
		const siblings: readonly MLNode<T, O>[] = [...parent.getPureChildNodes()];
		const before = siblings.slice(0, siblings.indexOf(current));
		const node = current;
		const isAlternative = getBehaviorType(node) !== undefined || isUnknownBlock(parent);
		if (
			collectLast(
				isAlternative ? before.filter(sibling => mayBeRenderedTogether(sibling, node)) : before,
				parent,
				isTarget,
				found,
			)
		) {
			break;
		}
		if (parent.is(parent.ELEMENT_NODE)) {
			if (parent.isHTMLTemplateElement) {
				break;
			}
			if (isTarget(parent)) {
				found.push(parent);
				break;
			}
		}
		current = parent;
	}
	return found;
}

/**
 * Adds the elements that may be the last one of the siblings.
 *
 * @returns Whether every render of the siblings has one of them, so that what is before the siblings is not looked at
 */
function collectLast<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	siblings: readonly MLNode<T, O>[],
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	parent: MLNode<T, O>,
	isTarget: (el: MLElement<T, O>) => boolean,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	found: MLElement<T, O>[],
): boolean {
	if (isUnknownBlock(parent)) {
		// Its nodes may be values of one expression (`a ? <h1 /> : <h2 />`), and it may render none of them
		const last: MLNode<T, O>[] = [];
		for (const node of siblings.toReversed()) {
			if (!last.some(after => mayBeRenderedTogether(node, after)) && collectLastIn(node, isTarget, found)) {
				last.push(node);
			}
		}
		return false;
	}
	for (let index = siblings.length - 1; index >= 0; index--) {
		const branches = getBranchesUpTo(siblings, index);
		if (branches.length === 0) {
			if (collectLastIn(siblings[index]!, isTarget, found)) {
				return true;
			}
			continue;
		}
		const everyBranchHasOne = branches.map(branch => collectLastIn(branch, isTarget, found)).every(Boolean);
		if (everyBranchHasOne && rendersOneOf(branches)) {
			return true;
		}
		index = siblings.indexOf(branches.at(-1)!);
	}
	return false;
}

/**
 * Adds the elements that may be the last one of the node and what it holds.
 */
function collectLastIn<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLNode<T, O>,
	isTarget: (el: MLElement<T, O>) => boolean,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	found: MLElement<T, O>[],
): boolean {
	const isElement = node.is(node.ELEMENT_NODE);
	const holdsOtherTree = isElement && node.isHTMLTemplateElement;
	if (!holdsOtherTree && collectLast([...node.getPureChildNodes()], node, isTarget, found)) {
		return true;
	}
	if (isElement && isTarget(node)) {
		found.push(node);
		return true;
	}
	return false;
}

/**
 * The branches of the conditional whose last branch is at the index, the last first. It is empty when the node there is
 * no branch.
 */
function getBranchesUpTo<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	siblings: readonly MLNode<T, O>[],
	index: number,
): MLNode<T, O>[] {
	const branches: MLNode<T, O>[] = [];
	const family = getBehaviorType(siblings[index]!)?.split(':')[0];
	if (!family || family === 'end') {
		return branches;
	}
	for (const node of siblings.slice(0, index + 1).toReversed()) {
		const type = getBehaviorType(node);
		if (type === undefined && !node.is(node.ELEMENT_NODE)) {
			// White space and comments between `v-if` and `v-else`
			continue;
		}
		if (type?.split(':')[0] !== family) {
			break;
		}
		branches.push(node);
		if (type === family) {
			break;
		}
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

/**
 * Whether the node is a block whose code the parser does not read (`{a && <h1 />}` of JSX).
 */
function isUnknownBlock(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLNode<any, any>,
): boolean {
	return node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK) && node.isUnread;
}
