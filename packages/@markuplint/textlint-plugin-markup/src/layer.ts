/**
 * One of the things that a text is in, such as an emphasis or a list, together with the things around it.
 *
 * Two elements that say the same are two layers: a layer is the same as another one only when it is the same object.
 *
 * @template T - What a layer says of itself
 */
export type Layer<T> = T & {
	/** What the layer is in, or `null` for the outermost one */
	readonly outer: Layer<T> | null;
	/** How many layers there are up to this one: 1 for the outermost one */
	readonly depth: number;
};

/**
 * Puts a thing in the innermost of the layers around it.
 *
 * @template T - What a layer says of itself
 * @param thing - What the new layer is
 * @param outer - What it is in
 * @returns The new layer
 */
export function putIn<T extends object>(thing: T, outer: Layer<T> | null): Layer<T> {
	return { ...thing, outer, depth: (outer?.depth ?? 0) + 1 };
}

/**
 * Makes a tree of nodes that come one after another, each with the layer that it is in.
 *
 * A layer becomes a node when the first node that is not in it comes. Two nodes of one layer with a node between them
 * that is not in it are therefore in two nodes of the layer, as a tree in the order of the text cannot have them in one.
 *
 * @template T - What a layer says of itself
 * @template TreeNode - A node of the tree
 */
export class TreeBuilder<T extends object, TreeNode> {
	readonly #toNode: (layer: Layer<T>, children: readonly TreeNode[]) => TreeNode;
	readonly #top: TreeNode[] = [];
	/** The layers that are open. The index of one is its depth, less 1 */
	readonly #open: { readonly layer: Layer<T>; readonly children: TreeNode[] }[] = [];

	/**
	 * @param toNode - Makes the node of a layer, from what is in it: one node or more
	 */
	constructor(toNode: (layer: Layer<T>, children: readonly TreeNode[]) => TreeNode) {
		this.#toNode = toNode;
	}

	/**
	 * @param node - The node that comes next
	 * @param layer - The layer that it is in, or `null` for the top of the tree
	 */
	add(node: TreeNode, layer: Layer<T> | null) {
		const opening: Layer<T>[] = [];
		let common = layer;
		while (common && this.#open[common.depth - 1]?.layer !== common) {
			opening.push(common);
			common = common.outer;
		}
		this.#closeTo(common?.depth ?? 0);
		for (const inner of opening.toReversed()) {
			this.#open.push({ layer: inner, children: [] });
		}
		this.#currentChildren().push(node);
	}

	/**
	 * @returns The nodes at the top of the tree, when no other node comes
	 */
	end(): readonly TreeNode[] {
		this.#closeTo(0);
		return this.#top;
	}

	#closeTo(depth: number) {
		while (this.#open.length > depth) {
			const { layer, children } = this.#open.pop()!;
			this.#currentChildren().push(this.#toNode(layer, children));
		}
	}

	#currentChildren(): TreeNode[] {
		return this.#open.at(-1)?.children ?? this.#top;
	}
}
