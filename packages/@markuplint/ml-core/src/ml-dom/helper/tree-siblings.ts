import type { MLChildNode } from '../node/child-node.js';
import type { MLElement } from '../node/element.js';
import type { PlainData, RuleConfigValue } from '@markuplint/ml-config';

import { elementsAsWritten } from './as-written.js';

/**
 * One of the nodes that have one parent in the tree, or an element that is written among them and is no node of the
 * output.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 */
export type SiblingEntry<T extends RuleConfigValue, O extends PlainData> = {
	readonly node: MLChildNode<T, O>;
	/**
	 * - `node`: it is one of the nodes
	 * - `component`: a component that stands for a fragment, or a fragment that a pretender declares. As it is written, a
	 *   component is one of the nodes, and what it renders is not
	 * - `template`: a `template` that a declarative shadow root may be made of. It is one of the nodes unless it is in no tree
	 *   (`MLElement#isInNoTree`)
	 * - `beside`: an element that is only written beside the nodes: a fragment, a `<template v-if>`, a light child of a
	 *   custom element that its component renders in another place
	 * - `apart`: an element that stands for what another part of an expression renders (`isRenderedByAnotherPart`). It is one
	 *   of the nodes for a reader that goes down the tree to what is in it, and a sibling of none
	 */
	readonly kind: 'node' | 'component' | 'template' | 'beside' | 'apart';
	/** What is in its place, or is rendered after it as a part of it (the fallback content of a `slot`) */
	readonly inner: readonly SiblingEntry<T, O>[];
};

/**
 * The nodes that have one parent in the tree, in the order of the tree, and the elements that are written among them.
 *
 * How the elements are read at the moment (`MLElement#readAsWritten`) decides whether some nodes are there
 * ({@link SiblingEntry.kind}). A selector that names a component (`Pass:has(~ Pass)`) reads each one in a long list as it is
 * written, and asks for what is beside every one of them. So this has all of the nodes, and tells which of them are there when
 * it is asked.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 */
export class TreeSiblings<T extends RuleConfigValue, O extends PlainData> {
	/** The nodes, each before what is in its place */
	readonly #nodes: MLChildNode<T, O>[] = [];
	/** Those that are not always there */
	readonly #kinds = new Map<MLChildNode<T, O>, Exclude<SiblingEntry<T, O>['kind'], 'node'>>();
	/** For each one that has something in its place, the place after the last one of it */
	readonly #ends = new Map<MLChildNode<T, O>, number>();
	#hasTemplate = false;
	/** The nodes that are there while no element is read in a way that changes it */
	#usual: readonly MLChildNode<T, O>[] | null = null;
	#hasApart = false;
	/** What {@link getSiblings} gave last, and for which nodes */
	#siblings: { readonly of: readonly MLChildNode<T, O>[]; readonly nodes: readonly MLChildNode<T, O>[] } | null =
		null;
	#places: ReadonlyMap<MLChildNode<T, O>, number> | null = null;

	/**
	 * @param entries - The nodes, and the elements that are written among them
	 */
	constructor(entries: readonly SiblingEntry<T, O>[]) {
		this.#add(entries);
	}

	/**
	 * @param node - A node
	 * @returns Whether it is one of the nodes or is written among them, there at the moment or not
	 */
	has(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		node: MLChildNode<T, O>,
	): boolean {
		return this.#getPlaces().has(node);
	}

	/** @returns The nodes that are there at the moment. They are one array, unless an element is read in a way that changes it */
	getNodes(): readonly MLChildNode<T, O>[] {
		const mayDiffer = elementsAsWritten.some(({ el }) => this.#hasTemplate || this.#kinds.has(el));
		if (mayDiffer) {
			return this.#readNodes();
		}
		this.#usual ??= this.#readNodes();
		return this.#usual;
	}

	/** @returns The nodes of {@link getNodes} that are beside each other */
	getSiblings(): readonly MLChildNode<T, O>[] {
		const nodes = this.getNodes();
		if (!this.#hasApart) {
			return nodes;
		}
		if (this.#siblings?.of !== nodes) {
			this.#siblings = { of: nodes, nodes: nodes.filter(node => this.#kinds.get(node) !== 'apart') };
		}
		return this.#siblings.nodes;
	}

	/**
	 * @returns The elements that are there at the moment, with those that are rendered away (`MLElement#isRenderedAway`),
	 *   each before what is in its place
	 */
	getElements(): readonly MLElement<T, O>[] {
		const isThere = this.#ignoreWhatIsInComponents();
		return this.#nodes.filter(
			(node, i): node is MLElement<T, O> =>
				node.is(node.ELEMENT_NODE) && !(this.#kinds.get(node) === 'template' && node.isInNoTree) && isThere(i),
		);
	}

	/**
	 * The elements on one side of an element, with those that the output does not have (`MLElement#isRenderedAway`,
	 * `MLElement#isInNoTree`). What an element holds is on no side of it, and neither is the element on a side of what it holds.
	 *
	 * @param el - An element that {@link has} tells to be here
	 * @param side - The side
	 * @yields The elements, the nearest first. One that the output does not have is as near as what is in its place
	 */
	*getElementsBeside(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		el: MLElement<T, O>,
		side: 'before' | 'after',
	): Generator<MLElement<T, O>, undefined> {
		const place = this.#getPlaces().get(el);
		if (place === undefined || this.#kinds.get(el) === 'apart') {
			return;
		}
		const isInPlace = this.#ignoreWhatIsInComponents();
		const isThere = (i: number) => isInPlace(i) && this.#kinds.get(this.#nodes[i]!) !== 'apart';
		if (side === 'after') {
			for (let i = this.#ends.get(el) ?? place + 1; i < this.#nodes.length; i++) {
				const node = this.#nodes[i]!;
				if (node.is(node.ELEMENT_NODE) && isThere(i)) {
					yield node;
				}
			}
			return;
		}
		for (let i = place - 1; i >= 0; i--) {
			const node = this.#nodes[i]!;
			const holdsElement = this.#ends.size > 0 && (this.#ends.get(node) ?? 0) > place;
			if (!holdsElement && node.is(node.ELEMENT_NODE) && isThere(i)) {
				yield node;
			}
		}
	}

	/** @returns Whether a node at a place is there, and not in a component that is read as it is written and holds it then */
	#ignoreWhatIsInComponents(): (place: number) => boolean {
		const components = elementsAsWritten
			.map(({ el }) => el)
			.filter(el => this.#kinds.get(el) === 'component')
			.map(el => [this.#getPlaces().get(el)!, this.#ends.get(el)!] as const);
		return place => components.every(([start, end]) => place <= start || end <= place);
	}

	#add(entries: readonly SiblingEntry<T, O>[]) {
		for (const { node, kind, inner } of entries) {
			this.#nodes.push(node);
			if (kind !== 'node') {
				this.#kinds.set(node, kind);
			}
			this.#hasTemplate ||= kind === 'template';
			this.#hasApart ||= kind === 'apart';
			if (inner.length > 0 || kind === 'component') {
				this.#add(inner);
				this.#ends.set(node, this.#nodes.length);
			}
		}
	}

	#readNodes(): readonly MLChildNode<T, O>[] {
		if (this.#kinds.size === 0) {
			return this.#nodes;
		}
		const nodes: MLChildNode<T, O>[] = [];
		for (let i = 0; i < this.#nodes.length; i++) {
			const node = this.#nodes[i]!;
			const kind = this.#kinds.get(node);
			if (this.#isThere(node, kind)) {
				nodes.push(node);
				if (kind === 'component') {
					i = this.#ends.get(node)! - 1;
				}
			}
		}
		return nodes;
	}

	#isThere(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		node: MLChildNode<T, O>,
		kind: SiblingEntry<T, O>['kind'] | undefined,
	): boolean {
		switch (kind) {
			case 'component': {
				return !standsForFragment(node);
			}
			case 'template': {
				return !(node.is(node.ELEMENT_NODE) && node.isInNoTree);
			}
			case 'beside': {
				return false;
			}
			default: {
				return true;
			}
		}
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
