import type { MLDocument } from '../node/document.js';
import type { MLNode } from '../node/node.js';
import type { PlainData, RuleConfigValue } from '@markuplint/ml-config';

/**
 * @module
 *
 * The pieces of markup of a file that is code (`MLParser#markupInCode`: a JSX expression, a tagged template literal).
 *
 * The markup does not tell where the code puts each piece, nor whether a render has two of them. So what holds for the
 * elements of one tree (an id is unique, a heading follows another one, an element is beside its sibling) is asked of the
 * elements of one piece, as if every component of the file were in a file of its own.
 */

/**
 * The first node of the piece of each node at the top of the document.
 */
const piecesOfDocument = new WeakMap<MLDocument<any, any>, ReadonlyMap<MLNode<any, any>, MLNode<any, any>>>();

/**
 * The root of the tree that the markup tells the node to be in: the root of its tree (`MLNode#getRootNode`), or, in a
 * document that is code, the first node of its piece of markup. The pieces have nothing in the DOM that would be their
 * root, so `getRootNode()` gives the document for all of them.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param node - A node
 * @returns A node that is the same one for every node of the tree
 */
export function getMarkupPiece<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLNode<T, O>,
): MLNode<T, O> {
	const root = node.getRootNode();
	if (!root.is(root.DOCUMENT_NODE) || !root.markupInCode) {
		return root;
	}
	let current = node;
	for (;;) {
		const parent = current.syntacticalParentNode;
		if (!parent || parent.is(parent.DOCUMENT_NODE)) {
			return getPieces(root).get(current) ?? root;
		}
		current = parent;
	}
}

/**
 * Whether two nodes at the top of a document are of one piece of markup.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param one - A node at the top of a document
 * @param other - Another one of the same document
 * @returns `false` if code is between them
 */
export function areInOneMarkupPiece<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	one: MLNode<T, O>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	other: MLNode<T, O>,
): boolean {
	const document = one.ownerMLDocument;
	if (!document.markupInCode) {
		return true;
	}
	const pieces = getPieces(document);
	return pieces.get(one) === pieces.get(other);
}

function getPieces<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	document: MLDocument<T, O>,
): ReadonlyMap<MLNode<T, O>, MLNode<T, O>> {
	let pieces = piecesOfDocument.get(document);
	if (!pieces) {
		pieces = findPieces(document);
		piecesOfDocument.set(document, pieces);
	}
	return pieces;
}

/**
 * Two nodes at the top are of one piece when nothing is between them in the source: every character of a piece belongs
 * to a node, and code is between two pieces (two JSX expressions cannot adjoin). A piece in another one (the value of an
 * attribute of JSX) begins before the end of what is read so far.
 */
function findPieces<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	document: MLDocument<T, O>,
): ReadonlyMap<MLNode<T, O>, MLNode<T, O>> {
	const pieces = new Map<MLNode<T, O>, MLNode<T, O>>();
	let first: MLNode<T, O> | undefined;
	let end = 0;
	for (const node of document.nodeList) {
		const nodeEnd = node.is(node.ELEMENT_NODE) ? (node.closeTag?.endOffset ?? node.endOffset) : node.endOffset;
		if (node.syntacticalParentNode === document) {
			if (!first || node.startOffset !== end) {
				first = node;
				end = nodeEnd;
			}
			pieces.set(node, first);
		}
		end = Math.max(end, nodeEnd);
	}
	return pieces;
}
