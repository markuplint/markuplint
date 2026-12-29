import type { MLElement } from './element.js';
import type { MLASTNode } from '@markuplint/ml-ast';
import type { PlainData, RuleConfigValue } from '@markuplint/ml-config';

import { keepAsRead, keepIfSettled, readAsRendered } from '../helper/as-written.js';
import { getPretenderDeclaredElements, withPretenderDeclaredElements } from '../helper/declared-elements.js';
import { isUnknownWrapper } from '../helper/slot-content.js';
import { getDOMValue } from '../helper/tree-scope.js';
import type { WalkReach } from '../helper/walkers.js';
import { walkTree, walkWrittenTree } from '../helper/walkers.js';
import { getChildren } from '../manipulations/get-children.js';

import { toNodeList } from './node-list.js';
import { MLNode } from './node.js';
import { createSelector } from '@markuplint/selector';
import { UnexpectedCallError } from '@markuplint/shared';

/**
 *
 * @see https://dom.spec.whatwg.org/#interface-parentnode
 */
export abstract class MLParentNode<
	T extends RuleConfigValue,
	O extends PlainData = undefined,
	A extends MLASTNode = MLASTNode,
>
	extends MLNode<T, O, A>
	implements ParentNode
{
	#children: HTMLCollectionOf<MLElement<T, O>> | undefined;

	#selectedElements = new Map<string, NodeListOf<MLElement<T, O>>>();

	#deepSelectedElements = new Map<string, readonly MLElement<T, O>[]>();

	#idMap: Map<string, MLElement<T, O>> | undefined;

	#elementsInTreeOrder: readonly MLElement<T, O>[] | undefined;

	/**
	 * @implements DOM API: `Element`, `Document`, `DocumentFragment`
	 * @see https://dom.spec.whatwg.org/#dom-parentnode-childelementcount
	 */
	get childElementCount() {
		return this.children.length;
	}

	/**
	 * @implements DOM API: `Element`, `Document`, `DocumentFragment`
	 * @see https://dom.spec.whatwg.org/#dom-parentnode-children
	 */
	get children(): HTMLCollectionOf<MLElement<T, O>> {
		// They are the same ones while a component among them is read as it is written, so those that are kept are given: a
		// selector that names a component asks for the siblings of each one in a long list
		return readAsRendered(() => this.#readChildren());
	}

	#readChildren(): HTMLCollectionOf<MLElement<T, O>> {
		return keepIfSettled(
			this.ownerMLDocument,
			this.#children,
			() => getChildren(this),
			children => (this.#children = children),
		);
	}

	/**
	 * @implements DOM API: `Element`, `Document`, `DocumentFragment`
	 * @see https://dom.spec.whatwg.org/#dom-parentnode-firstelementchild
	 */
	get firstElementChild() {
		return this.children.item(0);
	}

	/**
	 * @implements DOM API: `Element`, `Document`, `DocumentFragment`
	 * @see https://dom.spec.whatwg.org/#dom-parentnode-lastelementchild
	 */
	get lastElementChild() {
		return this.children.item(this.children.length - 1);
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Element`, `Document`, `DocumentFragment`
	 * @see https://dom.spec.whatwg.org/#dom-parentnode-append
	 */
	append(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		...nodes: (string | Node)[]
	): void {
		throw new UnexpectedCallError('Not supported "append" method');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Element`, `Document`, `DocumentFragment`
	 * @see https://dom.spec.whatwg.org/#dom-parentnode-prepend
	 */
	prepend(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		...nodes: (string | Node)[]
	): void {
		throw new UnexpectedCallError('Not supported "prepend" method');
	}

	/**
	 * @implements DOM API: `Element`, `Document`, `DocumentFragment`
	 * @see https://dom.spec.whatwg.org/#dom-parentnode-queryselector
	 */
	querySelector(selectors: string): MLElement<T, O> | null {
		const selected = this.querySelectorAll(selectors);
		return selected[0] ?? null;
	}

	/**
	 * Selects the descendants in the tree order, within the tree of this node: not the elements in
	 * the content of an HTML `template` element, which belong to a tree of their own.
	 *
	 * What the framework renders in another place (`MLNode#isRenderedElsewhere`) is selected from the root of the tree, and
	 * not from an element that it is written in, as it is in the document and not in the element.
	 *
	 * What the output has no element for (a fragment, the `slot` of Vue) is no element of the tree, so `*` does not select
	 * it. A selector that names it does, as a combinator finds it by its name (`combinator.ts` of `@markuplint/selector`).
	 *
	 * @implements DOM API: `Element`, `Document`, `DocumentFragment`
	 * @see https://dom.spec.whatwg.org/#dom-parentnode-queryselectorall
	 */
	querySelectorAll(selectors: string): NodeListOf<MLElement<T, O>> {
		return keepAsRead(this.#selectedElements, selectors, this.ownerMLDocument, () => {
			const isTemplate = this.is(this.ELEMENT_NODE) && this.isHTMLTemplateElement;
			return toNodeList(isTemplate ? [] : this.#select(selectors, this.#reach));
		});
	}

	/**
	 * Selects the descendants in every tree under this node: the content of an HTML `template`
	 * element (and a declarative shadow root) at any depth as well, and a `template` element that is in
	 * no tree. A selector is matched in the tree of each element, so `section p` does not match a `p`
	 * in the content of a `template` that is in a `section`.
	 *
	 * It is for a rule that must look at every element whatever tree it is in (a restricted element,
	 * a table, a line break), where `querySelectorAll` would leave the content of a `template`
	 * unchecked.
	 *
	 * @implements `@markuplint/ml-core` API: `MLParentNode`
	 * @param selectors - A selector
	 * @returns The matched elements in tree order, the content of a `template` in the place of the element
	 */
	deepQuerySelectorAll(selectors: string): readonly MLElement<T, O>[] {
		return keepAsRead(this.#deepSelectedElements, selectors, this.ownerMLDocument, () =>
			Object.freeze(this.#select(selectors, 'every-tree')),
		);
	}

	#select(selectors: string, reach: WalkReach): MLElement<T, O>[] {
		const elements: MLElement<T, O>[] = [];
		walkWrittenTree(
			this.getPureChildNodes(),
			(node, flattened) => {
				if (!node.is(node.ELEMENT_NODE) || isUnknownWrapper(node)) {
					return;
				}
				const isFound = flattened
					? createSelector(selectors, this.ownerMLDocument.specs).findsRenderedAway(node, this)
					: node.matches(selectors, this);
				if (isFound) {
					elements.push(node);
				}
			},
			reach,
		);
		return elements;
	}

	/**
	 * The descendant elements in tree order, within the tree of this node, with the elements that a pretender
	 * declares put in where the component renders them (`withPretenderDeclaredElements`), those of this node too: what
	 * an algorithm that looks the tree up by an id reads (`getElementById`, the ownership of `aria-owns` of
	 * `@markuplint/ml-spec`), and one that looks for a control in a label.
	 * They are kept, as the tree does not change while it is linted.
	 *
	 * @implements `@markuplint/ml-core` API: `MLParentNode`
	 * @returns The elements
	 */
	elementsInTreeOrder(): readonly MLElement<T, O>[] {
		return keepIfSettled(
			this.ownerMLDocument,
			this.#elementsInTreeOrder,
			() => this.#readElementsInTreeOrder(),
			elements => (this.#elementsInTreeOrder = elements),
		);
	}

	#readElementsInTreeOrder(): readonly MLElement<T, O>[] {
		const descendants = this._descendantsToArray<MLElement<T, O>>(node => {
			if (node.is(node.ELEMENT_NODE)) {
				return node;
			}
		});
		const declared = this.is(this.ELEMENT_NODE) ? getPretenderDeclaredElements(this) : null;
		return Object.freeze([
			...(declared?.before ?? []),
			...withPretenderDeclaredElements(descendants),
			...(declared?.after ?? []),
		]);
	}

	/**
	 * The first element of the tree whose `id` is `elementId` (the string that the DOM has, with
	 * character references resolved), found through a map that is kept: a rule resolves one
	 * reference per attribute.
	 *
	 * @param elementId - The id
	 * @returns The element, or `null`
	 */
	protected _getElementById(elementId: string): MLElement<T, O> | null {
		const elements = keepIfSettled(
			this.ownerMLDocument,
			this.#idMap,
			() => this.#readIdMap(),
			idMap => (this.#idMap = idMap),
		);
		return elements.get(elementId) ?? null;
	}

	#readIdMap(): Map<string, MLElement<T, O>> {
		const idMap = new Map<string, MLElement<T, O>>();
		for (const el of this.elementsInTreeOrder()) {
			const id = getDOMValue(el.getAttributeNode('id'));
			if (id != null && id !== '' && !idMap.has(id)) {
				idMap.set(id, el);
			}
		}
		return idMap;
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Element`, `Document`, `DocumentFragment`
	 * @see https://dom.spec.whatwg.org/#dom-parentnode-replacechildren
	 */
	replaceChildren(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		...nodes: (string | Node)[]
	): void {
		throw new UnexpectedCallError('Not supported "replaceChildren" method');
	}

	/**
	 * The descendants in the tree order, within the tree of this node (see {@link walkTree}). An
	 * HTML `template` element has none: what it holds is its `content`, a tree of its own.
	 */
	protected _descendantsToArray<N extends MLNode<T, O>>(
		filter?: (
			// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
			node: MLNode<T, O>,
		) => N | null | void,
	): ReadonlyArray<N> {
		if (this.is(this.ELEMENT_NODE) && this.isHTMLTemplateElement) {
			return Object.freeze([]);
		}
		const nodeList: N[] = [];
		walkTree(
			[...this.childNodes],
			node => {
				if (filter) {
					const filtered = filter(node);
					if (filtered) {
						nodeList.push(filtered);
					}
					return;
				}
				return node;
			},
			this.#reach,
		);
		return Object.freeze(nodeList);
	}

	/** How far a walk for the descendants of this node goes */
	get #reach(): WalkReach {
		return this.is(this.ELEMENT_NODE) ? 'element' : 'tree';
	}
}
