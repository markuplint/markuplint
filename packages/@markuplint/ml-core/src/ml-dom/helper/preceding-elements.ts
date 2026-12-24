import type { FlatBranch } from './flat-branches.js';
import type { MLElement } from '../node/element.js';
import type { MLNode } from '../node/node.js';
import type { PlainData, RuleConfigValue } from '@markuplint/ml-config';

import { getBehaviorType, mayBeRenderedTogether } from './conditional-block.js';
import { getFlatBranches, haveOtherBranches, rendersOneOf } from './flat-branches.js';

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
 * @param node - The element, or another node
 * @param target - The elements to look for: a selector, or a function that tells whether an element is one
 * @returns The elements, the nearest first; empty if there is none
 */
export function getPossiblePrecedingElements<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLNode<T, O>,
	target: string | ((el: MLElement<T, O>) => boolean),
): MLElement<T, O>[] {
	return [...findPossiblePrecedingElements(node, target)];
}

/**
 * {@link getPossiblePrecedingElements} one by one. Every element in a conditional without an `else` is followed by those
 * before it, up to the start of the document, so a caller that needs no more than some of them stops at the one that
 * decides.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param node - The element, or another node
 * @param target - The elements to look for: a selector, or a function that tells whether an element is one
 * @yields Each element, the nearest first
 */
export function* findPossiblePrecedingElements<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLNode<T, O>,
	target: string | ((el: MLElement<T, O>) => boolean),
): Generator<MLElement<T, O>, void> {
	const isTarget = typeof target === 'string' ? (el: MLElement<T, O>) => el.matches(target) : target;
	// Those of the element, and not of what holds it: the start tag of its parent may be in a branch that it is not in
	const around = getFlatBranches(node);
	let current = node;
	while (!current.is(current.DOCUMENT_NODE)) {
		const parent: MLNode<T, O> | null = current.syntacticalParentNode;
		if (!parent) {
			break;
		}
		const siblings: readonly MLNode<T, O>[] = [...parent.getPureChildNodes()];
		const before = siblings.slice(0, siblings.indexOf(current));
		const child = current;
		const isAlternative = getBehaviorType(child) !== undefined || isUnknownBlock(parent);
		const isFound = yield* findLast(
			isAlternative ? before.filter(sibling => mayBeRenderedTogether(sibling, child)) : before,
			parent,
			isTarget,
			around,
		);
		if (isFound) {
			break;
		}
		if (parent.is(parent.ELEMENT_NODE)) {
			if (parent.isHTMLTemplateElement) {
				break;
			}
			if (isTarget(parent)) {
				yield parent;
				break;
			}
		}
		current = parent;
	}
}

/**
 * Finds the elements that may be the last one of the siblings.
 *
 * @param around - The branches with their tags beside the content (`<% if (a) { %>`) that are known to be rendered
 * @yields Each element, the nearest first
 * @returns Whether every render of the siblings has one of them, so that what is before the siblings is not looked at
 */
function* findLast<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	siblings: readonly MLNode<T, O>[],
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	parent: MLNode<T, O>,
	isTarget: (el: MLElement<T, O>) => boolean,
	around: readonly FlatBranch[],
): Generator<MLElement<T, O>, boolean> {
	if (isUnknownBlock(parent)) {
		// Its nodes may be values of one expression (`a ? <h1 /> : <h2 />`), and it may render none of them
		const last: MLNode<T, O>[] = [];
		for (const node of siblings.toReversed()) {
			if (
				!last.some(after => mayBeRenderedTogether(node, after)) &&
				(yield* findLastIn(node, isTarget, around))
			) {
				last.push(node);
			}
		}
		return false;
	}
	// From the last one, and no further than needed: this is asked for each of the headings of a document
	for (let index = siblings.length - 1; index >= 0; index--) {
		const node = siblings[index]!;
		const branchesOfNode = getFlatBranches(node);
		if (haveOtherBranches(branchesOfNode, around)) {
			continue;
		}
		const statement = branchesOfNode.find(branch => !around.includes(branch))?.statement;
		if (statement) {
			const last = index;
			while (index > 0 && siblings[index - 1]!.startOffset >= statement[0]!.startOffset) {
				index--;
			}
			if (yield* findLastOfStatement(siblings.slice(index, last + 1), statement, parent, isTarget, around)) {
				return true;
			}
			continue;
		}
		const branches = getBranchesUpTo(siblings, index);
		if (branches.length === 0) {
			if (yield* findLastIn(node, isTarget, around)) {
				return true;
			}
			continue;
		}
		let everyBranchHasOne = true;
		for (const branch of branches) {
			everyBranchHasOne = (yield* findLastIn(branch, isTarget, around)) && everyBranchHasOne;
		}
		if (everyBranchHasOne && rendersOneOf(branches.map(branch => getBehaviorType(branch)))) {
			return true;
		}
		index = siblings.indexOf(branches.at(-1)!);
	}
	return false;
}

/**
 * {@link findLast} of the siblings from the first to the last one that are in a statement whose tags are beside its
 * content. An element among them whose start tag is omitted (`tbody`) may have what is in several of the branches, so its
 * children are read in its place.
 */
function* findLastOfStatement<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	siblings: readonly MLNode<T, O>[],
	statement: readonly FlatBranch[],
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	parent: MLNode<T, O>,
	isTarget: (el: MLElement<T, O>) => boolean,
	around: readonly FlatBranch[],
): Generator<MLElement<T, O>, boolean> {
	const nodes = siblings.flatMap(node =>
		node.is(node.ELEMENT_NODE) && node.isOmitted ? [...node.getPureChildNodes()] : [node],
	);
	let everyBranchHasOne = true;
	for (const branch of statement) {
		const nodesInBranch = nodes.filter(node => getFlatBranches(node).includes(branch));
		const isFound = yield* findLast(nodesInBranch, parent, isTarget, [...around, branch]);
		everyBranchHasOne = isFound && everyBranchHasOne;
	}
	return everyBranchHasOne && rendersOneOf(statement.map(({ type }) => type));
}

/**
 * Finds the elements that may be the last one of the node and what it holds.
 */
function* findLastIn<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLNode<T, O>,
	isTarget: (el: MLElement<T, O>) => boolean,
	around: readonly FlatBranch[],
): Generator<MLElement<T, O>, boolean> {
	const isElement = node.is(node.ELEMENT_NODE);
	const holdsOtherTree = isElement && node.isHTMLTemplateElement;
	if (
		!holdsOtherTree &&
		(yield* findLast([...node.getPureChildNodes()], node, isTarget, [...around, ...getFlatBranches(node)]))
	) {
		return true;
	}
	if (isElement && isTarget(node)) {
		yield node;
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
 * Whether the node is a block whose code the parser does not read (`{a && <h1 />}` of JSX).
 */
function isUnknownBlock(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLNode<any, any>,
): boolean {
	return node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK) && node.isUnread;
}
