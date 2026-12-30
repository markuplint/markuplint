import type { MLDocumentFragment } from '../node/document-fragment.js';
import type { MLDocument } from '../node/document.js';
import type { MLElement } from '../node/element.js';
import type { MLNode } from '../node/node.js';
import type { PlainData, RuleConfigValue } from '@markuplint/ml-config';

import { mayBeSameText } from '@markuplint/shared';

import { keepAsRead } from './as-written.js';
import { getMarkupPiece } from './markup-piece.js';
import { compareInTreeOrder } from './tree-order.js';
import { getDOMValue } from './tree-scope.js';

/**
 * @module
 *
 * Which element an id refers to when it is written on an element (`for`, `aria-labelledby`, `form`), and which labels
 * refer to an element.
 *
 * An id is looked up in the tree of the element that refers (`MLNode#getRootNode`): the first element in tree order that
 * has it is the one. A DOM is one render, and the markup tells several, so two things come before that order:
 *
 * - An element of a branch that is never rendered with the one that refers (`MLElement#isRenderedWith`) is not referred
 *   to.
 * - Of a file that is code, the piece of markup of the element that refers is asked first (`getMarkupPiece`): two
 *   components of one file may have the same id, and each refers to its own. Code may put two pieces in one page, so an
 *   id that the piece does not have is looked up in the others.
 */

type Tree = MLDocument<any, any> | MLDocumentFragment<any, any>;

/**
 * The elements of a tree by an id, and those that have or refer to one id by the piece of markup that they are in, in
 * tree order.
 */
type Lookup = ReadonlyMap<string, ReadonlyMap<MLNode<any, any>, readonly MLElement<any, any>[]>>;

/** A form looks up an id for every control and every label that it has, and the tree does not change while it is linted */
const elementsOfTree = new WeakMap<Tree, Lookup>();
const labelsOfTree = new WeakMap<Tree, Lookup>();
const textsOfLabelsOfTree = new WeakMap<Tree, readonly (readonly [MLElement<any, any>, readonly string[]])[]>();

/**
 * The element that an id refers to when it is written on an element (see the module comment).
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param el - The element that refers
 * @param id - The id, as the DOM has it (with the character references decoded)
 * @returns The element, which may be `el` itself, or `null` when the id refers to none, or `el` is in no tree
 * @see https://html.spec.whatwg.org/multipage/dom.html#the-id-attribute
 */
export function getReferencedElement<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: MLElement<T, O>,
	id: string,
): MLElement<T, O> | null {
	const tree = getTree(el);
	const byPiece = tree && getElements(tree).get(id);
	if (!byPiece) {
		return null;
	}
	const ofPiece = byPiece.get(getMarkupPiece(el));
	for (const elements of ofPiece ? [ofPiece] : byPiece.values()) {
		for (const element of elements) {
			if (element.isRenderedWith(el) !== 'never') {
				return element;
			}
		}
	}
	return null;
}

/**
 * The elements that have an id and come before an element that has it too: a reference to the id is one to the first that
 * is rendered.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param el - The element that has the id
 * @param id - The id, as the DOM has it
 * @returns The elements of the tree, those of another piece of markup included
 */
export function getPrecedingElementsOfId<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: MLElement<T, O>,
	id: string,
): readonly MLElement<T, O>[] {
	const tree = getTree(el);
	const byPiece = (tree && getElements(tree).get(id)) ?? new Map<MLNode<T, O>, readonly MLElement<T, O>[]>();
	return [...byPiece.values()].flatMap(elements => {
		const index = elements.indexOf(el);
		return index === -1
			? elements.filter(element => compareInTreeOrder(element, el) < 0)
			: elements.slice(0, index);
	});
}

/**
 * The labels whose `for` refers to an element with the id where the element is. Whether the element is the first one that
 * has the id is not asked ({@link getPrecedingElementsOfId}).
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param el - The element that has the id
 * @param id - The id, as the DOM has it
 * @returns The labels of the tree in tree order
 */
export function getLabelsForId<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: MLElement<T, O>,
	id: string,
): readonly MLElement<T, O>[] {
	const tree = getTree(el);
	const byPiece = tree && getLabels(tree).get(id);
	if (!byPiece) {
		return [];
	}
	const piece = getMarkupPiece(el);
	const elements = getElements(tree).get(id);
	return [...byPiece].flatMap(([pieceOfLabels, labels]) =>
		// The label of another piece that has the id refers to the element there
		pieceOfLabels === piece || !elements?.has(pieceOfLabels)
			? labels.filter(label => label.isRenderedWith(el) !== 'never')
			: [],
	);
}

/**
 * The labels whose `for` may be the id of an element, of which only some texts are known (`MLAttr#knownTexts`): `a-1` and
 * `a-{c}` for `a-{b}`. A `for` of which nothing is known may be any id, so it is not one of them.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param el - The element that has the id
 * @param texts - The texts of the id
 * @returns The labels of the tree in tree order
 */
export function getLabelsForIdOfTexts<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: MLElement<T, O>,
	texts: readonly string[],
): readonly MLElement<T, O>[] {
	const tree = getTree(el);
	if (!tree) {
		return [];
	}
	return keepAsRead(textsOfLabelsOfTree, tree, tree.ownerMLDocument, () =>
		[...tree.elementsInTreeOrder()].flatMap(label => {
			const attr = label.matches('label[for]') ? label.getAttributeNode('for') : null;
			const id = getDOMValue(attr);
			const textsOfFor = attr?.knownTexts ?? (id ? [id] : null);
			return textsOfFor ? [[label, textsOfFor] as const] : [];
		}),
	)
		.filter(([label, textsOfFor]) => mayBeSameText(textsOfFor, texts) && label.isRenderedWith(el) !== 'never')
		.map(([label]) => label);
}

function getTree(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: MLElement<any, any>,
): Tree | null {
	const root = el.getRootNode();
	return root.is(root.DOCUMENT_NODE) || root.is(root.DOCUMENT_FRAGMENT_NODE) ? root : null;
}

function getElements(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	tree: Tree,
): Lookup {
	return lookUp(elementsOfTree, tree, el => getDOMValue(el.getAttributeNode('id')));
}

function getLabels(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	tree: Tree,
): Lookup {
	return lookUp(labelsOfTree, tree, el =>
		el.matches('label[for]') ? getDOMValue(el.getAttributeNode('for')) : null,
	);
}

function lookUp(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	cache: WeakMap<Tree, Lookup>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	tree: Tree,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	getId: (el: MLElement<any, any>) => string | null,
): Lookup {
	return keepAsRead(cache, tree, tree.ownerMLDocument, () => {
		const lookup = new Map<string, Map<MLNode<any, any>, MLElement<any, any>[]>>();
		for (const el of tree.elementsInTreeOrder()) {
			const id = getId(el);
			if (!id) {
				continue;
			}
			const byPiece = lookup.get(id) ?? new Map<MLNode<any, any>, MLElement<any, any>[]>();
			lookup.set(id, byPiece);
			const piece = getMarkupPiece(el);
			const elements = byPiece.get(piece) ?? [];
			byPiece.set(piece, elements);
			elements.push(el);
		}
		return lookup;
	});
}
