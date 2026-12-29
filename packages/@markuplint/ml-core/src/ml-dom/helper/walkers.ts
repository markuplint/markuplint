import type { MLBlock } from '../node/block.js';
import type { MLChildNode } from '../node/child-node.js';
import type { MLElement } from '../node/element.js';
import type { MLNode } from '../node/node.js';
import type { PlainData, RuleConfigValue } from '@markuplint/ml-config';

import { isFlattened, toChildNodes } from './child-nodes.js';

export type Walker<T extends RuleConfigValue, O extends PlainData = undefined, N = MLNode<T, O>> = (
	node: N,
) => void | Promise<void> | Promise<void>[];

export type SyncWalker<T extends RuleConfigValue, O extends PlainData = undefined, N = MLNode<T, O>> = (
	node: N,
) => void;

export function syncWalk<T extends RuleConfigValue, O extends PlainData = undefined>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	nodeList: ReadonlyArray<MLNode<T, O>>,
	walker: SyncWalker<T, O>,
) {
	for (const node of nodeList) {
		if (node.is(node.ELEMENT_NODE) || node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK)) {
			syncWalk(getChildNodesToWalk(node), walker);
		}
		walker(node);
	}
}

/**
 * How far a walk goes:
 *
 * - `element`: what is in an element. It does not go into what the framework renders in another place
 *   (`MLElement#rendersContentElsewhere`, `MLBlock#rendersElsewhere`), which is not in the element.
 * - `tree`: what is in a tree. What is rendered in another place is in it, in the place where it is written, as the place
 *   where it is rendered is not told.
 * - `every-tree`: every tree that is written there.
 */
export type WalkReach = 'element' | 'tree' | 'every-tree';

/** `MLNode#childNodes`, with those of a block that renders them in another place, which has none */
function getChildNodesToWalk<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLElement<T, O> | MLBlock<T, O>,
): MLChildNode<T, O>[] {
	return toChildNodes(node.getPureChildNodes());
}

/**
 * @param node - An element or a block
 * @param reach - How far the walk goes
 * @returns Whether it goes into the node
 */
function goesInto<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLElement<T, O> | MLBlock<T, O>,
	reach: WalkReach,
): boolean {
	if (reach === 'every-tree') {
		return true;
	}
	const isElsewhere = node.is(node.ELEMENT_NODE) ? node.rendersContentElsewhere : node.rendersElsewhere;
	return isElsewhere ? reach === 'tree' : !(node.is(node.ELEMENT_NODE) && node.isHTMLTemplateElement);
}

/**
 * Walks the nodes in tree order (a node before its descendants), within one tree.
 *
 * Within one tree means it does not go into the children of an HTML `template` element, which
 * are a tree of their own (see `tree-scope.ts`), and it does not report a `template` element that is
 * in no tree (a declarative shadow root is attached to its parent, or whether it is cannot be told).
 * With `every-tree`, it goes into every tree and reports every node, a tree in the place of the element that holds it.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param nodeList - The nodes to start with: the children of the root of the tree
 * @param walker - Called with each node
 * @param reach - How far to go
 */
export function walkTree<T extends RuleConfigValue, O extends PlainData = undefined>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	nodeList: ReadonlyArray<MLNode<T, O>>,
	walker: SyncWalker<T, O>,
	reach: WalkReach,
) {
	for (const node of nodeList) {
		if (reach === 'every-tree' || !(node.is(node.ELEMENT_NODE) && node.isInNoTree)) {
			walker(node);
		}
		if ((node.is(node.ELEMENT_NODE) || node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK)) && goesInto(node, reach)) {
			walkTree(getChildNodesToWalk(node), walker, reach);
		}
	}
}

/**
 * Walks the nodes of {@link walkTree}, and those that are not among them as `MLNode#childNodes` lists what they hold in
 * their place (a fragment, the `slot` of Vue), each before what it holds.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param nodes - The nodes to start with, as they are written (`MLNode#getPureChildNodes`)
 * @param walker - Called with each node, and whether it is not one of {@link walkTree}
 * @param reach - How far to go
 */
export function walkWrittenTree<T extends RuleConfigValue, O extends PlainData = undefined>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	nodes: Iterable<MLChildNode<T, O>>,
	walker: (
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		node: MLChildNode<T, O>,
		flattened: boolean,
	) => void,
	reach: WalkReach,
) {
	for (const node of nodes) {
		if (reach === 'every-tree' || !(node.is(node.ELEMENT_NODE) && node.isInNoTree)) {
			walker(node, isFlattened(node));
		}
		if ((node.is(node.ELEMENT_NODE) || node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK)) && goesInto(node, reach)) {
			walkWrittenTree(node.getPureChildNodes(), walker, reach);
		}
	}
}

export function sequentialWalker<T extends RuleConfigValue, O extends PlainData = undefined, N = MLNode<T, O>>(
	list: ReadonlyArray<N>,
	walker: Walker<T, O, N>,
) {
	if (list.length === 0) {
		return Promise.resolve();
	}

	/**
	 * The following pattern is used to ensure that all rules run sequentially,
	 * no matter it runs asynchronously or synchronously.
	 */
	let _resolve: () => void;
	let _reject: (reason: unknown) => void;

	const promise = new Promise<void>((resolve, reject) => {
		_resolve = resolve;
		_reject = reject;
	});

	const loop = (index = 0) => {
		while (true) {
			if (index >= list.length) {
				_resolve();
				return;
			}

			const node = list[index];
			if (node == null) {
				_resolve();
				return;
			}

			const result = walker(node);
			if (result instanceof Promise) {
				result.then(() => loop(index + 1)).catch(_reject);
				return;
			} else {
				index = index + 1;
			}
		}
	};

	loop();

	return promise;
}
