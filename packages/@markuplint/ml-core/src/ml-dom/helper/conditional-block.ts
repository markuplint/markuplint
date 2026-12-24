import type { MLChildNode } from '../node/child-node.js';
import type { MLNode } from '../node/node.js';
import type { MLASTBlockBehaviorType } from '@markuplint/ml-ast';
import type { PlainData, RuleConfigValue } from '@markuplint/ml-config';

import { areInOneMarkupPiece } from './markup-piece.js';
import { getSlotWrapper, isRenderedByComponent, isUnknownWrapper } from './slot-content.js';
import { keepsLightChildren } from './tree-scope.js';

/**
 * Whether the node is a conditional block: a preprocessor block that has a `blockBehavior` other than
 * `each` and `end`. `MLNode#childNodes` keeps such a block as a node, of which at most one branch is
 * rendered, as against a loop body, which it flattens into the parent.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param node - The node to ask about
 * @returns `true` if the node is a conditional block
 */
export function isConditionalBlock<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLNode<T, O>,
): boolean {
	return (
		node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK) &&
		!!node.blockBehavior &&
		!['each', 'end'].includes(node.blockBehavior.type)
	);
}

/**
 * The nodes with every conditional block, and every `template` that the framework renders away, replaced by the nodes
 * of its branches or of its content, recursively, as if every branch were rendered at once. Which branch is
 * rendered is not known from the markup, so a caller that must not report on what it cannot know reads them
 * all. A `template` that is rendered away (`MLElement#isRenderedAway`, Vue's `<template v-if>`) is no element of the
 * output: its children are children of the element that holds it. A block that has no behavior stays: it is unknown by itself
 * (`MLElement#hasMutableChildren`).
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param nodes - The nodes to expand, such as `MLNode#childNodes`
 * @param childNodesOf - What reads the nodes of a branch, when `nodes` are not the ones of `MLNode#childNodes`
 * (`getChildNodesWithUnknownOutput`)
 * @returns The nodes of every branch, in the order they are written
 */
export function expandConditionalBlocks<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	nodes: Iterable<MLChildNode<T, O>>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	childNodesOf: (node: MLChildNode<T, O>) => Iterable<MLChildNode<T, O>> = node => node.childNodes,
): MLChildNode<T, O>[] {
	const expanded: MLChildNode<T, O>[] = [];
	for (const node of nodes) {
		if (
			isConditionalBlock(node) ||
			(node.is(node.ELEMENT_NODE) && node.localName === 'template' && node.isRenderedAway)
		) {
			expanded.push(...expandConditionalBlocks(childNodesOf(node), childNodesOf));
		} else {
			expanded.push(node);
		}
	}
	return expanded;
}

/**
 * Whether a conditional render may leave the node out: a block or an element that carries a
 * `blockBehavior` other than `end`. A loop (`each`) is one as well: it may render nothing, and
 * `MLNode#childNodes` flattens its body, so the body is in the parent as if it were always there.
 * An element carries a behavior when its language marks it by an attribute (`v-if` and `v-for` of Vue).
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param node - The node to ask about
 * @returns `true` if the node may not be rendered
 */
export function mayBeLeftOut<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLNode<T, O>,
): boolean {
	return (
		(node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK) || node.is(node.ELEMENT_NODE)) &&
		!!node.blockBehavior &&
		node.blockBehavior.type !== 'end'
	);
}

/**
 * Whether a node is rendered where another one is, as far as the markup tells: in every render that has the other one,
 * in none of them, or it may be left out of one.
 */
export type RenderedWith = 'always' | 'maybe' | 'never';

/**
 * Whether `node` is rendered where `other` is:
 *
 * - `never`: they are in different branches of one chain, such as an `if` and its `else`.
 * - `maybe`: a condition or a loop that does not hold `other` holds `node` ({@link mayBeLeftOut}), or code does whose
 *   effect the markup does not tell:
 *   - An expression that holds elements. It may render one of them, or none (`{a ? <b /> : <i />}`, `{a && <b />}`).
 *     Two that are in one element or fragment of the expression are rendered together, and so are two of which the
 *     parser says it (`MLBlock#rendersChildNodes`).
 *   - Two pieces of code that `node` is between, and `other` is not, in a template engine that does not read the tags:
 *     they may be a condition around it (`<% if (a) { %>` … `<% } %>`).
 *   - The code that the two are pieces of the markup of (`getMarkupPiece`): two components of one JSX file.
 *   - A component, which renders `other` by itself on a condition: what decides it is given where the component is used
 *     (`<Page noMain>`), so that there may be no render that has `other`.
 * - `always`: anything else. What is given to a component is taken as rendered, in the element that wraps it.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param node - The node to ask about
 * @param other - The node that is rendered
 * @returns Whether a render that has `other` has `node`
 */
export function isRenderedWith<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLNode<T, O>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	other: MLNode<T, O>,
): RenderedWith {
	const otherPath = getPathToRoot(other);
	if (otherPath.includes(node)) {
		return 'always';
	}
	let rendered: RenderedWith = mayBeLeftOutByComponent(other, node) ? 'maybe' : 'always';
	/** Whether `current` is what a component wraps `node` in, as it was given to the component */
	let wrapsNode = false;
	for (let current = node; ;) {
		const parent = getParent(current);
		if (!parent) {
			return rendered;
		}
		const parentInPath = otherPath.indexOf(parent);
		// The sibling that holds `other`, when the parent holds both
		const sibling = otherPath[parentInPath - 1];
		if (sibling && parent.is(parent.DOCUMENT_NODE) && !areInOneMarkupPiece(current, sibling)) {
			return 'maybe';
		}
		if (sibling && areBranchesOfOneChain(parent, current, sibling)) {
			return 'never';
		}
		if (
			(!wrapsNode && mayBeLeftOut(current)) ||
			isOnConditionOfCode(parent, sibling) ||
			isBetweenCode(parent, current, sibling)
		) {
			rendered = 'maybe';
		}
		if (parentInPath !== -1) {
			return rendered;
		}
		wrapsNode = isRenderedByComponent(parent) && (wrapsNode || !isRenderedByComponent(current));
		current = parent;
	}
}

/**
 * Whether a component renders `node` by itself on a condition that does not hold `other`.
 */
function mayBeLeftOutByComponent<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLNode<T, O>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	other: MLNode<T, O>,
): boolean {
	if (!isRenderedByComponent(node)) {
		return false;
	}
	const otherPath = getPathToRoot(other);
	for (
		let current: MLNode<T, O> | null = node;
		current && isRenderedByComponent(current) && !otherPath.includes(current);
		current = getParent(current)
	) {
		if (mayBeLeftOut(current)) {
			return true;
		}
	}
	return false;
}

/**
 * Whether `absent` may not be rendered while `rendered` is ({@link isRenderedWith}).
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param absent - The node that may be absent
 * @param rendered - The node that is rendered
 * @returns `true` if a render of `rendered` may leave `absent` out
 */
export function mayBeAbsentWith<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	absent: MLNode<T, O>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	rendered: MLNode<T, O>,
): boolean {
	return isRenderedWith(absent, rendered) !== 'always';
}

/**
 * Whether `repeated` may be rendered any number of times where `rendered` is rendered once: a loop holds it and not
 * `rendered`, or code does whose effect the markup does not tell and that may be one. The code is what
 * {@link isRenderedWith} takes for a condition that may leave a node out.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param repeated - The node that may be repeated
 * @param rendered - The node that is rendered
 * @returns `true` if how many times `repeated` is rendered is not told
 */
export function mayBeRepeatedWith<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	repeated: MLNode<T, O>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	rendered: MLNode<T, O>,
): boolean {
	const renderedPath = getPathToRoot(rendered);
	for (let current = repeated; !renderedPath.includes(current);) {
		const parent = getParent(current);
		if (!parent) {
			return false;
		}
		const parentInPath = renderedPath.indexOf(parent);
		const sibling = renderedPath[parentInPath - 1];
		if (
			getBehaviorType(current) === 'each' ||
			isOnConditionOfCode(parent, sibling) ||
			isBetweenCode(parent, current, sibling) ||
			(sibling && parent.is(parent.DOCUMENT_NODE) && !areInOneMarkupPiece(current, sibling))
		) {
			return true;
		}
		current = parent;
	}
	return false;
}

/** The node and what holds it, up to the document */
function getPathToRoot<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLNode<T, O>,
): readonly MLNode<T, O>[] {
	const path: MLNode<T, O>[] = [];
	for (let current: MLNode<T, O> | null = node; current; current = getParent(current)) {
		path.push(current);
	}
	return path;
}

/**
 * What holds a node: the code or the element that it is written in, or the element that a component wraps it in. It is
 * the component when which element that is is not told ({@link isUnknownWrapper}): two nodes that are given to slots of
 * their own may be branches of one chain (`<template v-if="a" #x>` and `<template v-else #y>` of Vue).
 */
function getParent<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLNode<T, O>,
): MLNode<T, O> | null {
	if (node.is(node.DOCUMENT_NODE)) {
		// It is its own `syntacticalParentNode`
		return null;
	}
	const parent = node.syntacticalParentNode;
	const wrapper =
		parent?.is(parent.ELEMENT_NODE) && !keepsLightChildren(parent) ? getSlotWrapper(node, parent) : null;
	return wrapper && !isUnknownWrapper(wrapper) ? wrapper : parent;
}

/**
 * Whether the two are branches of one chain, of which a render has at most one: `if` with the `else if` and `else` after
 * it, `await` with its `then` and `catch`, a loop with the clause for an empty list. White space and comments may be
 * between two elements of a chain (`v-if` and `v-else` of Vue).
 */
function areBranchesOfOneChain<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	parent: MLNode<T, O>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	one: MLNode<T, O>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	other: MLNode<T, O>,
): boolean {
	// Most nodes are no branch, and the parent may have many children: they are read only for two that may be
	if (!getBehaviorType(one) || !getBehaviorType(other)) {
		return false;
	}
	const { nodes, indexes } = getWrittenChildren(parent);
	const from = indexes.get(one);
	const to = indexes.get(other);
	if (from === undefined || to === undefined) {
		// An element that a pretender declares is no child that the markup writes
		return false;
	}
	const [first, ...rest] = nodes.slice(Math.min(from, to), Math.max(from, to) + 1);
	const family = first && getBehaviorType(first)?.split(':')[0];
	return (
		!!family &&
		rest.every(
			node =>
				getBehaviorType(node)?.startsWith(`${family}:`) ||
				node.is(node.COMMENT_NODE) ||
				(node.is(node.TEXT_NODE) && node.isWhitespace()),
		)
	);
}

/**
 * The type of the condition or the loop that a node is, or that an element carries by an attribute (`v-if` of Vue).
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param node - A node
 * @returns The type, or `undefined` for a node that is none
 */
export function getBehaviorType<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLNode<T, O>,
): MLASTBlockBehaviorType | undefined {
	return node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK) || node.is(node.ELEMENT_NODE)
		? node.blockBehavior?.type
		: undefined;
}

/**
 * Whether the code of a block may render a node in it without `other`, which is in the block too or is not, and the other
 * way round. A block with a behavior has such code as well when it is a fragment, in a language in which a block is an
 * expression (`{xs.map(x => (x ? <b /> : <i />))}`).
 */
function isOnConditionOfCode<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	block: MLNode<T, O>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	other: MLNode<T, O> | undefined,
): boolean {
	return (
		block.is(block.MARKUPLINT_PREPROCESSOR_BLOCK) &&
		(!block.blockBehavior || block.isFragment) &&
		block.rendersChildNodes !== 'always' &&
		!(other && block.rendersChildNodes === 'together')
	);
}

/**
 * Whether code is before and after the node, on its side of `other`, that may be the start and the end of a condition.
 * Only a template engine that gives a text (HTML) has such code: a language that builds elements nests its code with
 * the tags, as a block that is a fragment does. A block that is known to be an output or a comment is no condition.
 */
function isBetweenCode<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	parent: MLNode<T, O>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLNode<T, O>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	other: MLNode<T, O> | undefined,
): boolean {
	if (node.ownerMLDocument.attrNameRoute !== 'html-parser') {
		return false;
	}
	const { indexes, delimiters } = getWrittenChildren(parent);
	const at = indexes.get(node);
	if (at === undefined || delimiters.length < 2) {
		return false;
	}
	const otherAt = other && indexes.get(other);
	const start = otherAt !== undefined && otherAt < at ? otherAt : -1;
	const end = otherAt !== undefined && otherAt > at ? otherAt : Number.POSITIVE_INFINITY;
	return (
		delimiters.some(delimiter => start < delimiter && delimiter < at) &&
		delimiters.some(delimiter => at < delimiter && delimiter < end)
	);
}

type WrittenChildren = {
	readonly nodes: readonly MLNode<any, any>[];
	/** Where each of the nodes is */
	readonly indexes: ReadonlyMap<MLNode<any, any>, number>;
	/** Where code is that may delimit a condition */
	readonly delimiters: readonly number[];
};

const writtenChildrenOf = new WeakMap<MLNode<any, any>, WrittenChildren>();

/**
 * The child nodes of a node as they are written. They are kept, as whether a node is rendered with another one is asked
 * for every two of them.
 */
function getWrittenChildren<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	parent: MLNode<T, O>,
): WrittenChildren {
	const kept = writtenChildrenOf.get(parent);
	if (kept) {
		return kept;
	}
	const nodes = [...parent.getPureChildNodes()];
	const children: WrittenChildren = {
		nodes,
		indexes: new Map(nodes.map((node, i) => [node, i])),
		delimiters: nodes.flatMap((node, i) => (mayDelimitCondition(node) ? [i] : [])),
	};
	writtenChildrenOf.set(parent, children);
	return children;
}

function mayDelimitCondition<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLNode<T, O>,
): boolean {
	return (
		node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK) &&
		!node.isFragment &&
		!node.blockBehavior &&
		node.renderedText === undefined
	);
}
