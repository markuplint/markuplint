import type { ChildNode } from '@markuplint/ml-core';
import type { PlainData, RuleConfigValue } from '@markuplint/ml-config';

import { isConditionalBlock, mayRepeat } from '@markuplint/ml-core';

/**
 * How many conditional nodes the children are read with at most. The conditionals of a parent multiply (`n` blocks of
 * `{#if}` without an `{:else}` make `2^n` patterns), and nothing limits the blocks in `MLNode#conditionalChildNodes`.
 */
const MAX_CONDITIONAL_NODES = 6;

/**
 * The children in each way that the conditionals among them are rendered (`MLNode#conditionalChildNodes`), for a rule
 * that reports only what holds in every one of them.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param parent - The node whose children are read
 * @returns The patterns, or `null` when the conditionals are too many to read: the caller does not know then
 */
export function getRenderPatterns<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	parent: ChildNode<T, O>,
): (readonly ChildNode<T, O>[])[] | null {
	return countConditionalNodes(parent.childNodes) > MAX_CONDITIONAL_NODES
		? null
		: parent.conditionalChildNodes().map(children => [...children]);
}

/**
 * Whether the node is a conditional whose content is not a child of its parent as it is written: a block (`{#if}`), or a
 * `<template v-if>`, which is rendered away.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param node - The node to ask about
 * @returns `true` if the node stands for the content of a branch
 */
export function standsForBranch<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: ChildNode<T, O>,
): boolean {
	return isConditionalBlock(node) || (node.is(node.ELEMENT_NODE) && node.isRenderedAway && !!node.blockBehavior);
}

/**
 * Whether the node is a loop, or a block that renders what is written in it (`{#key}` of Svelte, `case` of Pug), whose
 * content is read in its place. One that renders nothing (a comment, the end of a block) has none.
 */
function standsForContent<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: ChildNode<T, O>,
): boolean {
	return node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK)
		? !node.isUnread
		: node.is(node.ELEMENT_NODE) && node.isRenderedAway && node.blockBehavior?.type === 'each';
}

/**
 * The children as they are in the syntax tree, with each conditional replaced by the ones of its branches, and each loop
 * by its content, which may have conditionals.
 * `MLNode#childNodes` leaves out a block that is a fragment, such as `{@render cells()}`, so what renders something that
 * is not known (`mayRenderUnknownChildren`) is asked of these.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param parent - The node whose children are read
 * @returns The nodes, in the order they are written
 */
export function getPureNodesOfBranches<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	parent: ChildNode<T, O>,
): ChildNode<T, O>[] {
	return [...parent.getPureChildNodes()].flatMap(node =>
		standsForBranch(node) || standsForContent(node) ? getPureNodesOfBranches(node) : [node],
	);
}

/**
 * The elements and the texts that a loop among the children renders, those in every branch of a conditional in it: a
 * loop may render another branch each time it repeats, so that what a pattern of the children lacks
 * ({@link getRenderPatterns}) may be there all the same.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param parent - The node whose children are read
 * @param isInLoop - Whether the node is a loop or in one, so that all its children are read
 * @returns The nodes, in the order they are written
 */
export function getNodesOfLoops<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	parent: ChildNode<T, O>,
	isInLoop = false,
): ChildNode<T, O>[] {
	return [...parent.getPureChildNodes()].flatMap(node => {
		if (
			node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK) ||
			node.isFragment ||
			(node.is(node.ELEMENT_NODE) && node.isRenderedAway)
		) {
			return getNodesOfLoops(node, isInLoop || mayRepeat(node));
		}
		return isInLoop ? [node] : [];
	});
}

function countConditionalNodes<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	nodes: Iterable<ChildNode<T, O>>,
): number {
	let count = 0;
	for (const node of nodes) {
		if (standsForBranch(node)) {
			count += 1 + countConditionalNodes(node.childNodes);
		} else if (node.is(node.ELEMENT_NODE) && node.blockBehavior && node.blockBehavior.type !== 'each') {
			count++;
		}
	}
	return count;
}
