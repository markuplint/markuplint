import type { MLASTChildNode, MLASTParentNode, MLASTToken } from '@markuplint/ml-ast';

import { sortNodes } from './sort-nodes.js';

type OwnedList = {
	readonly owner: MLASTParentNode;
	readonly nodes: MLASTChildNode[];
	readonly uuids: Set<string>;
};

/**
 * Appends children to the nodes of a tree, in the order of the source.
 *
 * A parser appends the start tag and the end tag of each child to the parent one by one. When each call copies and
 * sorts the children that the parent has, the time grows with the square of their number. Here a child is added to the
 * list in place, at the end in most cases. Only a list that this class made for that very parent is changed in place:
 *
 * - A list of another origin (the `childNodes: []` of a new node, one that a parser assigned) is copied first
 * - A list whose order may have changed ({@link ChildList.moved}) is copied and sorted again
 * - A list that a copy of the parent may share ({@link ChildList.close}) is copied first. A parser that overrides
 *   `visitElement` makes another node of what it returns (`{ ...startTag, type: 'psblock' }`), and a child that the
 *   start tag gets afterwards is no child of that node
 */
export class ChildList {
	readonly #owned = new WeakMap<readonly MLASTChildNode[], OwnedList>();

	/**
	 * Adds the children to the parent, each in the place of the child that has its uuid when the parent has one.
	 *
	 * @param parentNode - The parent
	 * @param children - The children to add; their parent is set
	 */
	append(parentNode: MLASTParentNode, children: readonly MLASTChildNode[]) {
		const owned = this.#getOwned(parentNode);
		const inPlace = owned && !children.some(child => owned.uuids.has(child.uuid));

		for (const child of children) {
			Object.assign(child, { parentNode, parentNodeUuid: parentNode.uuid });
		}

		if (inPlace) {
			for (const child of children) {
				insert(owned.nodes, child);
				owned.uuids.add(child.uuid);
			}
			return;
		}

		const nodes = replaceOrPush(parentNode.childNodes, children).toSorted(sortNodes);
		Object.assign(parentNode, { childNodes: nodes });
		this.#owned.set(nodes, { owner: parentNode, nodes, uuids: new Set(nodes.map(node => node.uuid)) });
	}

	/**
	 * Tells that the place of a node in the order of the source may have changed.
	 *
	 * @param node - The node whose offset or raw is changed
	 */
	moved(node: MLASTToken & { readonly parentNode?: MLASTParentNode | null }) {
		if (node.parentNode) {
			this.close(node.parentNode);
		}
	}

	/**
	 * Tells that the parent is handed over, so that its list is not changed in place from here on.
	 *
	 * @param parentNode - The parent
	 */
	close(parentNode: MLASTParentNode) {
		this.#owned.delete(parentNode.childNodes);
	}

	#getOwned(parentNode: MLASTParentNode) {
		const owned = this.#owned.get(parentNode.childNodes);
		return owned?.owner === parentNode ? owned : null;
	}
}

function replaceOrPush(current: readonly MLASTChildNode[], children: readonly MLASTChildNode[]) {
	const indexes = new Map<string, number>();
	for (const [index, node] of current.entries()) {
		if (!indexes.has(node.uuid)) {
			indexes.set(node.uuid, index);
		}
	}

	const nodes = [...current];
	for (const child of children) {
		const index = indexes.get(child.uuid);
		if (index === undefined) {
			nodes.push(child);
		} else {
			nodes[index] = child;
		}
	}
	return nodes;
}

/** Puts a node in a sorted list, after the nodes that are equal to it, as a stable sort does with the last one. */
function insert(nodes: MLASTChildNode[], node: MLASTChildNode) {
	let low = 0;
	let high = nodes.length;
	if (high > 0 && sortNodes(nodes[high - 1]!, node) <= 0) {
		low = high;
	}
	while (low < high) {
		const middle = Math.floor((low + high) / 2);
		if (sortNodes(nodes[middle]!, node) <= 0) {
			low = middle + 1;
		} else {
			high = middle;
		}
	}
	nodes.splice(low, 0, node);
}
