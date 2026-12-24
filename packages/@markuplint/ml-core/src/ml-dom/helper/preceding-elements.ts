import type { MLElement } from '../node/element.js';
import type { MLNode } from '../node/node.js';
import type { PlainData, RuleConfigValue } from '@markuplint/ml-config';

import {
	getBehaviorType,
	getParentInRender,
	getWrittenChildren,
	isRenderedWith,
	mayBeLeftOut,
} from './conditional-block.js';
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
	const renders = new RendersThatHaveOne(el);
	for (let index = elements.indexOf(el) - 1; index >= 0; index--) {
		const candidate = elements[index]!;
		if (
			!isTarget(candidate) ||
			getMarkupPiece(candidate) !== piece ||
			isRenderedWith(candidate, el) === 'never' ||
			renders.haveOneWith(candidate)
		) {
			continue;
		}
		found.push(candidate);
		renders.add(candidate);
		if (renders.haveOneWithTheElement) {
			break;
		}
	}
	return found;
}

/**
 * The renders that have one of the elements that are found: one of them is rendered wherever a node is, or each branch of
 * a conditional that always renders one has one of them.
 *
 * It keeps what the elements before told, as a document may have a lot of headings in conditions, each of which has all
 * those before it to look at.
 */
class RendersThatHaveOne<T extends RuleConfigValue, O extends PlainData> {
	/** Whether every render that has the element that is asked about has one of those that are added */
	haveOneWithTheElement = false;
	readonly #el: MLElement<T, O>;
	/** The nodes that have one of the elements, or are one, whenever they are rendered */
	readonly #having = new Set<MLNode<T, O>>();
	/**
	 * Those that code may leave out of what holds them, by what holds them, in the order they are added. What is
	 * rendered with one of them is told by what is between the two. One that a block leaves out is not here: nothing
	 * outside the block is known to be rendered with it.
	 */
	readonly #onCode = new Map<MLNode<T, O>, MLNode<T, O>[]>();

	constructor(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		el: MLElement<T, O>,
	) {
		this.#el = el;
	}

	/**
	 * @param found - An element that is before all those that are added
	 */
	add(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		found: MLElement<T, O>,
	) {
		/** What is rendered wherever `current` is */
		let inside: MLNode<T, O> = found;
		this.haveOneWithTheElement ||= isRenderedWith(inside, this.#el) === 'always';
		for (let current: MLNode<T, O> = found; !this.#having.has(current);) {
			this.#having.add(current);
			const parent: MLNode<T, O> | null = getParentInRender(current);
			if (!parent) {
				return;
			}
			if (isRenderedWith(inside, parent) !== 'always') {
				if (!isEveryBranchIn(current, parent, this.#having)) {
					if (!mayBeLeftOut(current)) {
						const others = this.#onCode.get(parent) ?? [];
						others.push(inside);
						this.#onCode.set(parent, others);
					}
					return;
				}
				inside = parent;
				this.haveOneWithTheElement ||= isRenderedWith(inside, this.#el) === 'always';
			}
			current = parent;
		}
	}

	/**
	 * @param candidate - An element that is before all those that are added
	 * @returns Whether every render that has the candidate has one of those that are added
	 */
	haveOneWith(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		candidate: MLElement<T, O>,
	): boolean {
		for (let current: MLNode<T, O> | null = candidate; current; current = getParentInRender(current)) {
			if (this.#having.has(current)) {
				return true;
			}
			const others = this.#onCode.get(current) ?? [];
			// In an expression each value is on its own. Of the nodes between the code of a template engine, the nearest
			// one tells for all: the code that is before it is before the others too
			const told = current.is(current.MARKUPLINT_PREPROCESSOR_BLOCK) ? others : others.slice(-1);
			if (told.some(other => isRenderedWith(other, candidate) === 'always')) {
				return true;
			}
		}
		return false;
	}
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
	const branches = getBranches(node, parent);
	return rendersOneOf(branches) && branches.every(branch => having.has(branch));
}

/**
 * The branches of the conditional that a node is a branch of, in the order they are written. It is empty when the node
 * is no branch.
 */
function getBranches<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLNode<T, O>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	parent: MLNode<T, O>,
): readonly MLNode<T, O>[] {
	const family = getBehaviorType(node)?.split(':')[0];
	const { nodes, indexes } = getWrittenChildren(parent);
	const at = indexes.get(node);
	if (!family || family === 'end' || at === undefined) {
		return [];
	}
	const isFirst = (index: number) => getBehaviorType(nodes[index]!) === family;
	let start = at;
	while (!isFirst(start) && nodes[start - 1] && (isFirst(start - 1) || mayContinue(nodes[start - 1]!, family))) {
		start--;
	}
	// No branch of a `switch` is one that the others have to follow
	if (family !== 'switch' && !isFirst(start)) {
		return [];
	}
	const branches: MLNode<T, O>[] = [];
	for (let index = start; nodes[index] && (index === start || mayContinue(nodes[index]!, family)); index++) {
		if (getBehaviorType(nodes[index]!)) {
			branches.push(nodes[index]!);
		}
	}
	return branches;
}

/**
 * Whether the conditional of a family goes on at a node: it is another branch, or white space or a comment between
 * `v-if` and `v-else`. Another block ends it: that of `case` in Pug is before its branches, and has no family.
 */
function mayContinue(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLNode<any, any>,
	family: string,
): boolean {
	return (
		getBehaviorType(node)?.startsWith(`${family}:`) ??
		(node.is(node.COMMENT_NODE) || (node.is(node.TEXT_NODE) && node.isWhitespace()))
	);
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
