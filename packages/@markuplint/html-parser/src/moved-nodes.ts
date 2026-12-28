import type { MLASTNodeTreeItem } from '@markuplint/ml-ast';
import type { Node, SourceRange } from './types.js';

type Source = {
	/** The root node of parse5: a document or a fragment */
	readonly root: Node;
	/** The node of the AST that an element of parse5 is made into */
	readonly getNode: (element: Node) => MLASTNodeTreeItem | undefined;
	/** The parts of the source that a text of parse5 has */
	readonly getTextRanges: (text: Node) => readonly SourceRange[];
};

/** A node with its place in the order of the source */
type Placed = {
	readonly node: MLASTNodeTreeItem;
	readonly index: number;
};

/**
 * Sets `movedBeforeUuid` on the nodes that the tree construction puts before a sibling that is earlier in the source.
 *
 * It reads the order of parse5, not the names of the elements of a table: the adoption agency algorithm moves nodes
 * without a table as well.
 *
 * @param nodeList - The flat list of the nodes, in the order of the source
 * @param source - The tree of parse5
 */
export function markMovedNodes(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	nodeList: readonly MLASTNodeTreeItem[],
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	source: Source,
) {
	let siblingsOf: ReadonlyMap<string | null, readonly Placed[]> | null = null;

	const parents: Node[] = [source.root];
	for (let parent = parents.pop(); parent; parent = parents.pop()) {
		const children = getChildren(parent);
		for (const child of children) {
			parents.push(child);
		}
		if (isInOrderOfSource(children, source)) {
			continue;
		}
		siblingsOf ??= groupByParent(nodeList);
		const uuid = parent === source.root ? null : source.getNode(parent)?.uuid;
		const siblings = (uuid !== undefined && siblingsOf.get(uuid)) || [];
		markSiblings(toPlaced(children, siblings, source));
	}
}

function getChildren(node: Node): readonly Node[] {
	return 'content' in node && node.content
		? node.content.childNodes
		: 'childNodes' in node
			? (node.childNodes as readonly Node[])
			: [];
}

/** Whether the start of each child is after that of the one before. Most parents are, and need nothing more. */
function isInOrderOfSource(children: readonly Node[], source: Source) {
	let last = -1;
	for (const child of children) {
		const starts =
			child.nodeName === '#text'
				? source.getTextRanges(child).map(range => range.startOffset)
				: [source.getNode(child)?.offset ?? child.sourceCodeLocation?.startOffset ?? last + 1];
		for (const start of starts) {
			// Two elements at one offset are in the order of the tree in the list as well
			if (start < last) {
				return false;
			}
			last = start;
		}
	}
	return true;
}

function groupByParent(nodeList: readonly MLASTNodeTreeItem[]) {
	const groups = new Map<string | null, Placed[]>();
	for (const [index, node] of nodeList.entries()) {
		const siblings = groups.get(node.parentNodeUuid);
		if (siblings) {
			siblings.push({ node, index });
		} else {
			groups.set(node.parentNodeUuid, [{ node, index }]);
		}
	}
	return groups;
}

/**
 * @param children - The children of a node of parse5, in the order of the tree
 * @param siblings - The children of the node that it is made into, in the order of the source
 * @returns The nodes that the children are made into, in the order of the tree
 */
function toPlaced(children: readonly Node[], siblings: readonly Placed[], source: Source): readonly Placed[] {
	const elements = new Map(siblings.map(placed => [placed.node.uuid, placed]));
	// A block of a template language that is in a text is a node beside the texts
	const others = siblings.filter(({ node }) => node.type !== 'starttag' && node.type !== 'endtag');
	const placed = new Set<Placed>();
	for (const child of children) {
		const node = source.getNode(child);
		if (node) {
			const element = elements.get(node.uuid);
			if (element) {
				placed.add(element);
			}
			continue;
		}
		const ranges = child.nodeName === '#text' ? source.getTextRanges(child) : [child.sourceCodeLocation];
		for (const range of ranges) {
			if (!range) {
				continue;
			}
			for (let i = findFirstEndingAfter(others, range.startOffset); i < others.length; i++) {
				const other = others[i]!;
				if (other.node.offset >= range.endOffset) {
					break;
				}
				placed.add(other);
			}
		}
	}
	return [...placed];
}

function findFirstEndingAfter(nodes: readonly Placed[], offset: number) {
	let low = 0;
	let high = nodes.length;
	while (low < high) {
		const middle = Math.floor((low + high) / 2);
		const { node } = nodes[middle]!;
		if (node.offset + node.raw.length <= offset) {
			low = middle + 1;
		} else {
			high = middle;
		}
	}
	return low;
}

/** Each node names the nearest one after it in the tree that is before it in the source */
function markSiblings(siblings: readonly Placed[]) {
	const after: Placed[] = [];
	for (const placed of siblings.toReversed()) {
		while (after.length > 0 && after.at(-1)!.index > placed.index) {
			after.pop();
		}
		const target = after.at(-1);
		if (target) {
			Object.assign(placed.node, { movedBeforeUuid: target.node.uuid });
		}
		after.push(placed);
	}
}
