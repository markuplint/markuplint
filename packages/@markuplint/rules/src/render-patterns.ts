import type { ChildNode, Document, Element, FlatBranch } from '@markuplint/ml-core';
import type { PlainData, RuleConfigValue } from '@markuplint/ml-config';

import { getFlatBranchesIn, getNodesInPlace, isConditionalBlock, mayRepeat, rendersOneOf } from '@markuplint/ml-core';

/**
 * In how many ways the children are read at most. The conditionals of a parent multiply (`n` blocks of `{#if}` without an
 * `{:else}` make `2^n` patterns), and nothing limits the blocks in `MLNode#conditionalChildNodes`.
 */
const MAX_RENDER_PATTERNS = 64;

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
	return countRenderPatterns(parent) > MAX_RENDER_PATTERNS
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
 * Whether a child of the node is in a branch whose tags are beside its content (`<% if (a) { %>…<% } else { %>…<% } %>`),
 * so that it may not be rendered with the node. A loop alone is not one: its content is read in its place.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param parent - The node whose children are read
 * @returns `true` if a conditional is beside the children
 */
export function hasFlatConditional<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	parent: ChildNode<T, O>,
): boolean {
	return getFlatConditionalStatements(parent).size > 0;
}

/** The statements whose tags are beside the children, each as its branches */
function getFlatConditionalStatements<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	parent: ChildNode<T, O>,
): ReadonlySet<FlatBranch['statement']> {
	return new Set(
		[...parent.childNodes].flatMap(child =>
			getFlatBranchesIn(child, parent)
				.filter(branch => isConditionalBranch(branch))
				.map(({ statement }) => statement),
		),
	);
}

/** Whether the branch is one of a statement that may not render it, and no loop alone */
function isConditionalBranch({ statement }: FlatBranch): boolean {
	return statement.length > 1 || statement[0]!.type !== 'each';
}

/**
 * The children that are known to be rendered together, for the conditionals that are too many to read
 * ({@link getRenderPatterns}): those that no conditional has, alone and with what one of the branches has whose tags are
 * beside its content. A render has each of them, among others that are not told.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param parent - The node whose children are read
 * @returns The children of each part
 */
export function getKnownParts<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	parent: ChildNode<T, O>,
): (readonly ChildNode<T, O>[])[] {
	const children = [...parent.childNodes]
		.filter(
			node =>
				!standsForBranch(node) &&
				// The tags of the branches, which would be in each of the parts
				!(node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK) && node.rendersNothing),
		)
		.map(node => ({
			node,
			branches: getFlatBranchesIn(node, parent).filter(branch => isConditionalBranch(branch)),
		}));
	// By the innermost branch, so that not all the children are read again for each of the branches
	const byBranch = Map.groupBy(
		children.map((child, index) => ({ ...child, index })),
		child => child.branches.at(-1),
	);
	return [...new Set([undefined, ...byBranch.keys()])].map(chosen => {
		const around = byBranch.get(chosen)?.[0]?.branches ?? [];
		return [...new Set([undefined, ...around])]
			.flatMap(branch => byBranch.get(branch) ?? [])
			.toSorted((a, b) => a.index - b.index)
			.map(({ node }) => node);
	});
}

type AnyNode<T extends RuleConfigValue, O extends PlainData> = Document<T, O>['nodeList'][number];

/**
 * Whether the source has a node in an element that it may not be in on the page, as each is in a branch that the other
 * is not in: the `tr` of
 * `<% if (a) { %><table><% } else { %><ul><% } %><% if (a) { %><tr><% } %>` is in the `ul` in the source, and in the `table`
 * on the page. The conditions, which are not read, decide whether a render has both.
 *
 * It is not so when every branch of the statement has a start tag of the same name in the place of the element
 * (`<% if (a) { %><ul class="a"><% } else { %><ul><% } %>`).
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param node - A node
 * @param around - What the node is in in the source, or a tag before it that decides what it is in
 * @param getName - Reads the name of an element: `localName` when the question is what is rendered, and that of `writtenTag`
 *   when it is how the parser reads the tags
 * @returns `true` if nothing is to be told of the node being in it
 */
export function mayBeApart<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: AnyNode<T, O>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	around: AnyNode<T, O>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	getName: (el: Element<T, O>) => string,
): boolean {
	return (
		getFlatBranchesIn(node, around).some(({ type }) => type !== 'each') &&
		getFlatBranchesIn(around, node).some(branch => !isInEveryBranch(around, branch, getName))
	);
}

function isInEveryBranch<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: AnyNode<T, O>,
	branch: FlatBranch,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	getName: (el: Element<T, O>) => string,
): boolean {
	const document = el.ownerMLDocument;
	return (
		el.is(el.ELEMENT_NODE) &&
		rendersOneOf(branch.statement.map(({ type }) => type)) &&
		branch.statement.every(
			other =>
				other === branch ||
				document.nodeList.some(
					node =>
						node.is(node.ELEMENT_NODE) &&
						node.isCutByBranch &&
						getName(node) === getName(el) &&
						getFlatBranchesIn(node, document).includes(other),
				),
		)
	);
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
 * @returns The nodes, in tree order
 */
export function getPureNodesOfBranches<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	parent: ChildNode<T, O>,
): ChildNode<T, O>[] {
	return getNodesInPlace(parent).flatMap(node =>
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
 * @returns The nodes, in tree order
 */
export function getNodesOfLoops<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	parent: ChildNode<T, O>,
	isInLoop = false,
): ChildNode<T, O>[] {
	return getNodesInPlace(parent).flatMap(node => {
		if (
			node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK) ||
			node.isFragment ||
			(node.is(node.ELEMENT_NODE) && node.isRenderedAway)
		) {
			return getNodesOfLoops(node, isInLoop || mayRepeat(node));
		}
		return isInLoop || getFlatBranchesIn(node, parent).some(({ type }) => type === 'each') ? [node] : [];
	});
}

/**
 * In how many ways the conditionals among the children are rendered at most: each chain has one of its branches or none, and
 * the chains multiply.
 */
function countRenderPatterns<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	parent: ChildNode<T, O>,
): number {
	let count = 1;
	for (const { length } of getFlatConditionalStatements(parent)) {
		count *= length + 1;
	}
	let family = '';
	let ofChain = 0;
	for (const node of parent.childNodes) {
		const type =
			node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK) || node.is(node.ELEMENT_NODE)
				? node.blockBehavior?.type
				: undefined;
		if (!type || type === 'each' || type === 'end') {
			continue;
		}
		const ofBranch = standsForBranch(node) ? countRenderPatterns(node) : 1;
		if (family !== '' && type.startsWith(`${family}:`)) {
			ofChain += ofBranch;
		} else {
			count *= ofChain + 1;
			family = type.split(':')[0]!;
			ofChain = ofBranch;
		}
	}
	return count * (ofChain + 1);
}
