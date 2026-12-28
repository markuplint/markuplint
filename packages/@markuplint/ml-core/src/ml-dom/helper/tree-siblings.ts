import type { MLChildNode } from '../node/child-node.js';
import type { MLElement } from '../node/element.js';
import type { PlainData, RuleConfigValue } from '@markuplint/ml-config';

import { elementsAsWritten } from './as-written.js';

/**
 * The nodes that have one parent in the tree, in the order of the tree.
 *
 * How the elements are read at the moment (`MLElement#readAsWritten`) decides whether some nodes are there:
 *
 * - A component that stands for a fragment is rendered as other nodes in its place. As it is written, it is a node itself,
 *   and those are in it.
 * - A `template` element that a declarative shadow root is made of is in no tree (`MLElement#isInNoTree`). Which one that is
 *   depends on the element around them, and on what is before it.
 *
 * A selector that names a component (`Pass:has(~ Pass)`) reads each one in a long list as it is written, and asks for the
 * place of every two of them. So this has all of the nodes, and tells which of them are there when it is asked.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 */
export class TreeSiblings<T extends RuleConfigValue, O extends PlainData> {
	readonly #nodes: readonly MLChildNode<T, O>[];
	readonly #endsOfUncertain: ReadonlyMap<MLChildNode<T, O>, number>;
	readonly #hasTemplate: boolean;
	/** The nodes that are there while no element is read in a way that changes it */
	#usual: readonly MLChildNode<T, O>[] | null = null;
	#places: ReadonlyMap<MLChildNode<T, O>, number> | null = null;

	/**
	 * @param nodes - The nodes, with those that may not be there. A component that stands for a fragment is before those that
	 *   it renders
	 * @param endsOfUncertain - For each one that may not be there, the place after the last one of those that it renders, or
	 *   after itself
	 */
	constructor(nodes: readonly MLChildNode<T, O>[], endsOfUncertain: ReadonlyMap<MLChildNode<T, O>, number>) {
		this.#nodes = nodes;
		this.#endsOfUncertain = endsOfUncertain;
		this.#hasTemplate = [...endsOfUncertain.keys()].some(node => !standsForFragment(node));
	}

	/**
	 * @param node - A node
	 * @returns Whether it is one of the nodes, there at the moment or not
	 */
	has(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		node: MLChildNode<T, O>,
	): boolean {
		return this.#getPlaces().has(node);
	}

	/** @returns The nodes that are there at the moment. They are one array, unless an element is read in a way that changes it */
	getNodes(): readonly MLChildNode<T, O>[] {
		const mayDiffer = elementsAsWritten.some(({ el }) => this.#hasTemplate || this.#endsOfUncertain.has(el));
		if (mayDiffer) {
			return this.#readNodes();
		}
		this.#usual ??= this.#readNodes();
		return this.#usual;
	}

	/**
	 * @param node - A node
	 * @param other - Another one
	 * @returns Whether the other one is before the node in {@link getNodes}, or `undefined` if the node is not in them
	 */
	isAfter(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		node: MLChildNode<T, O>,
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		other: MLChildNode<T, O>,
	): boolean | undefined {
		const place = this.#getPlace(node);
		const placeOfOther = this.#getPlace(other);
		return place === undefined ? undefined : placeOfOther !== undefined && placeOfOther < place;
	}

	#readNodes(): readonly MLChildNode<T, O>[] {
		const nodes: MLChildNode<T, O>[] = [];
		for (let i = 0; i < this.#nodes.length; i++) {
			const node = this.#nodes[i]!;
			if (this.#isThere(node)) {
				nodes.push(node);
				i = (this.#endsOfUncertain.get(node) ?? i + 1) - 1;
			}
		}
		return nodes;
	}

	#getPlace(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		node: MLChildNode<T, O>,
	): number | undefined {
		const places = this.#getPlaces();
		const place = places.get(node);
		if (place === undefined || !this.#isThere(node)) {
			return undefined;
		}
		const isInAnother = elementsAsWritten.some(
			({ el }) => (places.get(el) ?? place) < place && place < (this.#endsOfUncertain.get(el) ?? 0),
		);
		return isInAnother ? undefined : place;
	}

	#isThere(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		node: MLChildNode<T, O>,
	): boolean {
		return (
			!this.#endsOfUncertain.has(node) ||
			!(standsForFragment(node) || (node.is(node.ELEMENT_NODE) && node.isInNoTree))
		);
	}

	#getPlaces(): ReadonlyMap<MLChildNode<T, O>, number> {
		this.#places ??= new Map(this.#nodes.map((node, place) => [node, place]));
		return this.#places;
	}
}

/**
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param node - A node
 * @returns Whether it is a component that stands for a fragment (`element: '#fragment'`), or a fragment that a pretender
 *   declares. As it is written, a component is none
 */
export function standsForFragment<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLChildNode<T, O>,
): node is MLElement<T, O> {
	return node.is(node.ELEMENT_NODE) && node.localName === '#fragment';
}
