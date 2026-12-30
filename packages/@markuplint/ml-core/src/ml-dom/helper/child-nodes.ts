import type { MLChildNode } from '../node/child-node.js';
import type { MLNode } from '../node/node.js';
import type { PlainData, RuleConfigValue } from '@markuplint/ml-config';

import { UNKNOWN_ELEMENT_NAME } from '@markuplint/parser-utils';

import { isRenderedAwayElement } from './tree-scope.js';

/**
 * Whether a node stands for the elements that another part of an expression renders around what is in it, so that nothing of
 * it is where the expression is: `<b />` of Astro's `{a.map(({ b = <b /> }) => <li>{b}</li>)}` is in the `li`. No part of the
 * expression may render it at all, which is not told apart.
 *
 * It is one that a parser puts around an element that may not be rendered in place (`createUnknownElement` of
 * `@markuplint/parser-utils`), in an expression that is known to render no element but those that are written in it
 * (`MLBlock#rendersUnknownElement`). What goes up from the element in it reads it, as the elements around the expression are
 * around the element as well. What goes down for what is rendered leaves it out, and so does what reads the siblings of an
 * element: it would tell of an element that is not known there, where the expression tells all of them. What looks for an
 * element that is anywhere in another one goes through it (`MLElement#treeChildren`, for `ul:has(b)`).
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param node - A child node
 * @returns `true` if the node renders nothing where it is
 */
export function isRenderedByAnotherPart<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLChildNode<T, O>,
): boolean {
	if (!node.is(node.ELEMENT_NODE) || node.localName !== UNKNOWN_ELEMENT_NAME) {
		return false;
	}
	const parent = node.syntacticalParentNode;
	return !!parent?.is(parent.MARKUPLINT_PREPROCESSOR_BLOCK) && parent.rendersUnknownElement === false;
}

/**
 * Whether `MLNode#childNodes` lists what a node holds in the place of the node: a fragment, the body of a loop, and a
 * `template` that Vue renders away for `v-for`. The reason is told there.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param node - A child node
 * @returns `true` if the node itself is no child node of its parent
 */
export function isFlattened<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLChildNode<T, O>,
): boolean {
	return (
		node.isFragment ||
		(node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK) && ['each', 'end'].includes(node.blockBehavior?.type ?? '')) ||
		(node.is(node.ELEMENT_NODE) && node.blockBehavior?.type === 'each' && isRenderedAwayElement(node))
	);
}

/**
 * The nodes that `MLNode#childNodes` has for nodes as they are written.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param nodes - Nodes of `MLNode#getPureChildNodes`
 * @returns The nodes, in tree order, with what each flattened one ({@link isFlattened}) holds in its place
 */
export function toChildNodes<T extends RuleConfigValue, O extends PlainData>(
	nodes: Iterable<MLChildNode<T, O>>,
): MLChildNode<T, O>[] {
	return [...nodes].flatMap(node => (isFlattened(node) ? [...node.childNodes] : [node]));
}

/**
 * The child nodes of a node as they are written, but for a block that renders them in another place
 * (`MLBlock#rendersElsewhere`), which has none, and for what another part of an expression renders
 * ({@link isRenderedByAnotherPart}). What goes down from an element for what is rendered in it reads these.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param node - A node
 * @returns The nodes, in tree order
 */
export function getNodesInPlace<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLNode<T, O>,
): readonly MLChildNode<T, O>[] {
	return node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK) && node.rendersElsewhere
		? []
		: [...node.getPureChildNodes()].filter(child => !isRenderedByAnotherPart(child));
}

/**
 * The nodes of `MLNode#childNodes`, with each block that writes a text which is told (`{"OK"}` of JSX,
 * `MLBlock#textContent`) kept where it is written: `childNodes` does not list a block that is a fragment. What reads the
 * text of a node reads these nodes. The tags of a loop, which `childNodes` leaves out as well, are no fragments.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param node - A node
 * @returns The nodes, in tree order
 */
export function getChildNodesWithText<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLNode<T, O>,
): MLChildNode<T, O>[] {
	return [...node.getPureChildNodes()].flatMap(child =>
		isFlattened(child) &&
		!(child.isFragment && child.is(child.MARKUPLINT_PREPROCESSOR_BLOCK) && child.textContent !== null)
			? getChildNodesWithText(child)
			: [child],
	);
}

/**
 * Whether a node is code that writes a text that is told (`{"OK"}` of JSX, `MLBlock#textContent`), which is a text among
 * the children as a text node is.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param node - A child node
 * @returns `true` if the code writes a text, and `false` for code that writes nothing
 */
export function writesToldText<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLChildNode<T, O>,
): boolean {
	return node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK) && !!node.textContent;
}

/**
 * The nodes of `MLNode#childNodes`, with those that are not among them though they may render something else than the
 * nodes that they hold, which are after them:
 *
 * - An expression that holds no node (`{cells}` of JSX and Astro, `{@html cells}` of Svelte), which its parser makes a
 *   fragment, or that may render a text or an unknown element besides those that it holds (`{a ? <td /> : cells}`)
 * - A `slot` that the language renders away (Vue, Astro), which renders the nodes that it holds when it is given none
 *
 * What takes the lack of a child for one of the element reads these nodes: `childNodes` of `<tr>{cells}</tr>` is empty,
 * as the one of `<tr></tr>` is. What another part of an expression renders is not among them
 * ({@link isRenderedByAnotherPart}).
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param node - A node
 * @returns The nodes, in tree order
 */
export function getChildNodesWithUnknownOutput<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLNode<T, O>,
): MLChildNode<T, O>[] {
	return flattenChildNodes(node.getPureChildNodes());
}

/**
 * The nodes of {@link getChildNodesWithUnknownOutput}, for the child nodes as they are written.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param nodes - Nodes of `MLNode#getPureChildNodes`
 * @returns The nodes, in tree order
 */
export function flattenChildNodes<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	nodes: Iterable<MLChildNode<T, O>>,
): MLChildNode<T, O>[] {
	return [...nodes].flatMap(child => {
		if (!isFlattened(child)) {
			return isRenderedByAnotherPart(child) ? [] : [child];
		}
		const inner = getChildNodesWithUnknownOutput(child);
		return mayRenderMoreThan(child, inner) ? [child, ...inner] : inner;
	});
}

/**
 * Whether a node is something that the output has: no comment, no white space, and no code that is known to render
 * nothing.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param node - A child node
 * @returns `true` if it is an element, a text, or code that may render one
 */
export function rendersSomething<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLChildNode<T, O>,
): boolean {
	if (node.is(node.TEXT_NODE)) {
		return !node.isWhitespace();
	}
	return (
		!node.is(node.COMMENT_NODE) && !(node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK) && node.renderedText?.length === 0)
	);
}

/**
 * Whether a node that is flattened ({@link isFlattened}) may render something else than the nodes that it holds, so that it
 * is one of the nodes of {@link getChildNodesWithUnknownOutput} itself.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param node - The node
 * @param inner - What it holds, flattened
 * @returns `true` for one that may
 */
export function mayRenderMoreThan<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLChildNode<T, O>,
	inner: readonly MLChildNode<T, O>[],
): boolean {
	if (node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK)) {
		return (node.isUnread && inner.length === 0) || !!node.rendersUnknownElement || !!node.renderedText?.length;
	}
	return node.is(node.ELEMENT_NODE) && node.localName === 'slot';
}
