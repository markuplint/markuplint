import type { MLBlock } from '../node/block.js';
import type { MLChildNode } from '../node/child-node.js';
import type { MLNode } from '../node/node.js';
import type { MLASTBlockBehaviorType } from '@markuplint/ml-ast';
import type { PlainData, RuleConfigValue } from '@markuplint/ml-config';
import type { RenderedWith } from '@markuplint/selector';

import { areInOtherFlatBranches, getFlatBranchesIn } from './flat-branches.js';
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
 * @returns The nodes of every branch, in the order of the nodes given
 */
export function expandConditionalBlocks<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	nodes: Iterable<MLChildNode<T, O>>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	childNodesOf: (node: MLChildNode<T, O>) => Iterable<MLChildNode<T, O>> = node => node.childNodes,
): MLChildNode<T, O>[] {
	const expanded: MLChildNode<T, O>[] = [];
	for (const node of nodes) {
		if (isConditionalBlock(node) || isTemplateRenderedAway(node)) {
			expanded.push(...expandConditionalBlocks(childNodesOf(node), childNodesOf));
		} else {
			expanded.push(node);
		}
	}
	return expanded;
}

/**
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param node - A node
 * @returns Whether it is a `template` that the framework renders away (`<template v-if>` of Vue)
 */
export function isTemplateRenderedAway<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLNode<T, O>,
): boolean {
	return node.is(node.ELEMENT_NODE) && node.localName === 'template' && node.isRenderedAway;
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
 * Whether `node` is rendered where `other` is. A rule that reports when two nodes are there together asks
 * {@link areRenderedTogether}, and one that reports when a node is not there asks {@link mayBeAbsentWith}. The answers
 * are:
 *
 * - `never`: they are in different branches of one chain, such as an `if` and its `else`, or are different values of one
 *   expression ({@link relateValues}). A loop is read as rendered once: that the items of a list may be
 *   rendered in different branches is another question ({@link mayRepeat}).
 * - `maybe`: a condition or a loop that does not hold `other` holds `node` ({@link mayBeLeftOut}), or code does whose
 *   effect the markup does not tell:
 *   - An expression that holds elements. It may render none of them (`{a && <b />}`), or one of a list
 *     (`{[a && <b />, <i />]}`). Two that are in one element or fragment of the expression are rendered together, and so
 *     are two of which the parser says it (`MLBlock#rendersChildNodes`).
 *   - Two pieces of code that `node` is between, and `other` is not, in a template engine, when it is not understood what
 *     they do: they may be a condition around it.
 *   - The code that the two are pieces of the markup of (`getMarkupPiece`): two components of one JSX file.
 *   - A component, which renders `other` by itself on a condition: what decides it is given where the component is used
 *     (`<Page noMain>`), so that there may be no render that has `other`.
 * - `always`: anything else. What is given to a component is taken as rendered, in the element that wraps it.
 *
 * A condition or a loop whose tags are beside its content (`<% if (a) { %>` … `<% } %>`) is read as one that holds it
 * (`flat-branches.ts`): the nodes that are written in it, whatever the element that they are in is.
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
	const relation = relateToRendered(node, other);
	return relation === 'on-block' || relation === 'on-code' ? 'maybe' : relation;
}

/**
 * Whether a rule may count two nodes together, as far as the markup tells ({@link isRenderedWith}). It is the question of
 * a rule that reports the two: {@link mayBeRenderedTogether} is `true` as well when the code may choose one of them, which
 * is no evidence against either.
 *
 * It is `true` when one of them is always rendered where the other is, or each is in a block of its own
 * (`{#if a}…{/if}{#if b}…{/if}`). The conditions of two blocks are taken as independent of each other: a language that has
 * a block for a condition has an `else` for the ones that are not.
 *
 * Two that are on code each may be a choice of one, as in `{a ? <input /> : null}{!a && <textarea />}`, and so may be
 * what a component renders by itself on a condition: they are not known to be rendered together.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param one - A node
 * @param other - Another node
 * @returns `true` if a rule may count them together
 */
export function areRenderedTogether<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	one: MLNode<T, O>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	other: MLNode<T, O>,
): boolean {
	const relation = relateToRendered(one, other);
	if (relation === 'always' || relation === 'never') {
		return relation === 'always';
	}
	const reverse = relateToRendered(other, one);
	return reverse === 'always' || (relation === 'on-block' && reverse === 'on-block');
}

/**
 * What {@link isRenderedWith} says, with what may leave the node out: only blocks that the markup has (`on-block`), or
 * code whose effect the markup does not tell or the condition of a component (`on-code`).
 */
function relateToRendered<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLNode<T, O>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	other: MLNode<T, O>,
): 'always' | 'on-block' | 'on-code' | 'never' {
	if (areInOtherFlatBranches(node, other)) {
		return 'never';
	}
	const relation = relateInTree(node, other);
	return relation === 'always' && getFlatBranchesIn(node, other).length > 0 ? 'on-block' : relation;
}

/**
 * What {@link isRenderedWith} says by what holds the two nodes, without the branches that are read by the place in the
 * source (`getFlatBranches`).
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param node - The node to ask about
 * @param other - The node that is rendered
 * @returns Whether a render that has `other` has `node`, and what may leave it out
 */
export function relateInTree<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLNode<T, O>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	other: MLNode<T, O>,
): 'always' | 'on-block' | 'on-code' | 'never' {
	const otherPath = getPathToRoot(other);
	if (otherPath.includes(node)) {
		return 'always';
	}
	let rendered: 'always' | 'on-block' | 'on-code' = mayBeLeftOutByComponent(other, node) ? 'on-code' : 'always';
	/** Whether `current` is what a component wraps `node` in, as it was given to the component */
	let wrapsNode = false;
	for (let current = node; ;) {
		const parent = getParentInRender(current);
		if (!parent) {
			return rendered;
		}
		const parentInPath = otherPath.indexOf(parent);
		// The sibling that holds `other`, when the parent holds both
		const sibling = otherPath[parentInPath - 1];
		if (sibling && parent.is(parent.DOCUMENT_NODE) && !areInOneMarkupPiece(current, sibling)) {
			return 'on-code';
		}
		const relation = sibling && relateSiblings(parent, current, sibling);
		if (relation === 'alternatives') {
			return 'never';
		}
		const isLeftOut = !wrapsNode && mayBeLeftOut(current);
		if (
			(isLeftOut && isRenderedByComponent(current)) ||
			(relation !== 'together' && isOnConditionOfCode(parent, sibling)) ||
			isBetweenCode(parent, current, sibling)
		) {
			rendered = 'on-code';
		} else if (isLeftOut && rendered === 'always') {
			rendered = 'on-block';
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
		current = getParentInRender(current)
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
 * Whether some render may have both nodes, as far as the markup tells ({@link isRenderedWith}). A `false` tells that the
 * two have nothing to do with each other; a `true` is not enough to report them together, for which a rule asks
 * {@link areRenderedTogether}. {@link mayBeAbsentWith} is another question: an element in an `if` without an `else` may
 * be absent with the one after the block, and may be rendered with it.
 *
 * Two blocks that follow each other (`{#if a}…{/if}{#if b}…{/if}`) may both be rendered, whatever their conditions are.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param a - A node. It may be an attribute, which can be in a branch too (`<p <% if (a) { %>id="b"<% } %>>`)
 * @param b - Another node
 * @returns `false` if no render has both
 * @see https://svelte.dev/docs/svelte/if
 * @see https://vuejs.org/guide/essentials/conditional.html
 */
export function mayBeRenderedTogether<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	a: MLNode<T, O>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	b: MLNode<T, O>,
): boolean {
	return isRenderedWith(a, b) !== 'never';
}

/**
 * Whether `repeated` may be rendered any number of times where `rendered` is rendered once: a loop holds it and not
 * `rendered`, or code does whose effect the markup does not tell and that may be one. The code is what
 * {@link isRenderedWith} takes for a condition that may leave a node out, except an expression that neither calls a
 * function with the node nor has one around it (`{a && <i />}`).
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
	if (getFlatBranchesIn(repeated, rendered).some(({ type }) => type === 'each')) {
		return true;
	}
	const renderedPath = getPathToRoot(rendered);
	for (let current = repeated; !renderedPath.includes(current);) {
		const parent = getParentInRender(current);
		if (!parent) {
			return false;
		}
		const parentInPath = renderedPath.indexOf(parent);
		const sibling = renderedPath[parentInPath - 1];
		if (
			getBehaviorType(current) === 'each' ||
			(isOnConditionOfCode(parent, sibling) &&
				!(sibling && relateSiblings(parent, current, sibling) === 'together') &&
				(!isUnreadExpression(parent) || CALL.test(getCodeAroundNodes(parent)))) ||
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
	for (let current: MLNode<T, O> | null = node; current; current = getParentInRender(current)) {
		path.push(current);
	}
	return path;
}

/**
 * What holds a node: the code or the element that it is written in, or the element that a component wraps it in. It is
 * the component when which element that is is not told ({@link isUnknownWrapper}): two nodes that are given to slots of
 * their own may be branches of one chain (`<template v-if="a" #x>` and `<template v-else #y>` of Vue).
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param node - A node
 * @returns The parent, or `null` for a document
 */
export function getParentInRender<T extends RuleConfigValue, O extends PlainData>(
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
 * What the markup tells of two nodes that have the same parent by what is between them:
 *
 * - `alternatives`: a render has at most one of them. They are branches of one chain (`if` with the `else if` and `else`
 *   after it, `await` with its `then` and `catch`, a loop with the clause for an empty list), or different values of an
 *   expression.
 * - `together`: a render has both or none, as they are in one value of an expression.
 * - `undefined`: neither is told.
 */
function relateSiblings<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	parent: MLNode<T, O>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	one: MLNode<T, O>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	other: MLNode<T, O>,
): 'alternatives' | 'together' | undefined {
	if (parent.is(parent.MARKUPLINT_PREPROCESSOR_BLOCK) && parent.rendersChildNodes === 'one') {
		return 'alternatives';
	}
	// Most nodes are neither, and the parent may have many children: they are read only for two that may be
	const mayBeValues = isUnreadExpression(parent) && !parent.rendersChildNodes;
	if (!mayBeValues && !(getBehaviorType(one) && getBehaviorType(other))) {
		return undefined;
	}
	const { nodes, indexes } = getWrittenChildren(parent);
	const from = indexes.get(one);
	const to = indexes.get(other);
	if (from === undefined || to === undefined) {
		// An element that a pretender declares is no child that the markup writes
		return undefined;
	}
	const between = nodes.slice(Math.min(from, to), Math.max(from, to) + 1);
	if (mayBeValues) {
		return relateValues(between);
	}
	return areBranchesOfOneChain(between) ? 'alternatives' : undefined;
}

/**
 * @param siblings - The nodes from one node to another in the same parent, both included
 * @returns Whether the first and the last one are branches of the same chain: no chain ends, and none starts, after the
 *   first one
 */
function areBranchesOfOneChain(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	siblings: readonly MLNode<any, any>[],
): boolean {
	const [first, ...rest] = siblings;
	const family = first && getBehaviorType(first)?.split(':')[0];
	return (
		!!family &&
		rest.every(node => {
			const type = getBehaviorType(node);
			return type === undefined || type.startsWith(`${family}:`);
		})
	);
}

/**
 * Whether the node is an expression in braces, which may give one of several nodes that are written in it, as its code
 * decides. A block of another syntax that has no behavior (`{#key}` of Svelte, `block` of Pug) gives all that is written
 * in it, or its parser tells what it gives (`case` of Pug, `MLBlock#rendersChildNodes`).
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param node - The node to ask about
 * @returns `true` for an expression of JSX or Astro
 */
export function isUnreadExpression<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLNode<T, O>,
): node is MLBlock<T, O> {
	return node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK) && (isExpression(node.raw) || !!node.rendersElsewhere);
}

/**
 * Whether the node is an expression that renders all of the nodes that are written in it, once, or nothing
 * (`{a && <td />}`), as an `if` without an `else` does. An expression that calls a function is not one, as the
 * function may be a loop (`{a && xs.map(x => <td />)}`). The code after the nodes is a block of its own in Astro, which tells what it renders.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param node - The node to ask about
 * @returns `true` if the expression is such a condition
 */
export function isConditionInExpression<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLNode<T, O>,
): node is MLBlock<T, O> {
	return (
		isUnreadExpression(node) &&
		!node.blockBehavior &&
		node.rendersChildNodes === 'together' &&
		!node.rendersUnknownElement &&
		!node.renderedText?.length &&
		!CALL.test(getCodeAroundNodes(node))
	);
}

/**
 * Whether the code of a block is an expression in braces (`{xs.map(x => <a />)}` of JSX and Astro, which is a loop), as
 * against a block with a syntax of its own (`{#each}` of Svelte).
 */
function isExpression(raw: string): boolean {
	return /^\{(?![#:@/{%])/.test(raw);
}

/**
 * What two nodes in an expression are to each other ({@link relateSiblings}), read from the code between them:
 *
 * - There is none: Astro takes nodes side by side for one template (`{a ? <a /><b /> : <c />}`), so they are rendered
 *   together.
 * - They are items of one list, `[<a />, <b />]` or `f(<a />, <b />)`: a comma separates the items, at the level of
 *   brackets that holds both nodes. The code beside it belongs to one of the items (`[<a />, c && <b />]`), except a
 *   statement (`return <a />; const b = 1, c = 2; return <b />`). Whether both are rendered is not told.
 * - They are different values of it otherwise.
 *
 * @param siblings - The nodes from one node to another in the expression, both included
 */
function relateValues(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	siblings: readonly MLNode<any, any>[],
): 'alternatives' | 'together' | undefined {
	const source = siblings[0]?.ownerMLDocument.raw ?? '';
	const parts = [''];
	for (const [index, node] of siblings.slice(1).entries()) {
		parts.push(parts.pop()! + source.slice(getEndOffsetWithCloseTag(siblings[index]!), node.startOffset));
		if (!node.is(node.TEXT_NODE) && !node.is(node.COMMENT_NODE)) {
			parts.push('');
		}
	}
	const code = joinCode(parts.slice(0, -1));
	let level = 0;
	let lowest = 0;
	let shared = '';
	for (const char of code) {
		if (/[([{]/.test(char)) {
			level++;
		} else if (/[)\]}]/.test(char)) {
			level--;
			if (level < lowest) {
				lowest = level;
				shared = '';
			}
		} else if (level === lowest) {
			shared += char;
		}
	}
	if (!/[^_\s]/.test(shared)) {
		// A list may end between two nodes that no code separates otherwise: `f(<a />)(<b />)`
		return lowest === 0 && level === 0 ? 'together' : undefined;
	}
	return !shared.includes(',') || /;|(?<![\w$.])return\b(?!\s*:)/.test(shared) ? 'alternatives' : undefined;
}

/**
 * @param parts - The code around the nodes in an expression
 * @param operand - What stands for a node
 * @returns The code as one, in which each node and each string is an operand (`_`), without the comments
 */
function joinCode(parts: readonly string[], operand = '_'): string {
	return (
		parts
			.join(operand)
			// In one pass, as each may have the mark of the other in it (`"https://example.com/"`)
			.replaceAll(/(["'`])(?:\\[\s\S]|(?!\1)[^\\])*\1|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (_, quote) =>
				quote ? '_' : '',
			)
	);
}

/**
 * Whether what is in the node may be rendered more than once ({@link mayBeRepeatedWith} asks it of a node, against
 * another one that is rendered once): a loop (`{#each}`, `<template v-for>`), or an expression
 * that has a function around the nodes in it, which may be called any number of times (`{xs.map(x => <a />)}`). Each time,
 * another branch of a conditional in it may be rendered.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param node - The node to ask about
 * @returns `true` if the node may repeat what is in it
 */
export function mayRepeat<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLNode<T, O>,
): boolean {
	if (getBehaviorType(node) === 'each') {
		return true;
	}
	return isUnreadExpression(node) && FUNCTION.test(getCodeAroundNodes(node));
}

/** A function that has a node in it, in what {@link getCodeAroundNodes} gives */
const FUNCTION = /=>|\bfunction\b/;

/** A function that has a node in it, or that takes one (`Array(3).fill(<td />)`), in what {@link getCodeAroundNodes} gives */
const CALL = /=>|\bfunction\b|[\w$\])]\s*(?:\?\.\s*)?\(/;

/**
 * The code of an expression without what is in parentheses that hold no node: `xs.some(x => x) && <a />` calls nothing
 * for the node.
 */
function getCodeAroundNodes(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	block: MLBlock<any, any>,
): string {
	const source = block.ownerMLDocument.raw;
	const parts: string[] = [];
	let offset = block.startOffset;
	for (const child of block.getPureChildNodes()) {
		parts.push(source.slice(offset, child.startOffset));
		offset = getEndOffsetWithCloseTag(child);
	}
	let code = joinCode([...parts, ''], NODE);
	for (let inner = ''; inner !== code;) {
		inner = code;
		code = inner.replaceAll(/\([^()\0]*\)/g, '');
	}
	return code;
}

/** What stands for a node in code: no code has it */
const NODE = '\0';

/**
 * What is written in an expression whose code the parser does not read, or in a block of which the parser says that it
 * renders one of its nodes (`MLBlock#rendersChildNodes`), in groups of what it gives together: `[a]` and
 * `[b, c]` of `{x ? <a /> : [<b />, <c />]}`. It is one group when the expression has one value, and there is none for a
 * block that has nothing in it (`{@render a()}`).
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param block - The block of the expression
 * @returns The groups, in the order they are written
 */
export function getValuesOfExpression<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	block: MLBlock<T, O>,
): MLChildNode<T, O>[][] {
	if (block.rendersChildNodes === 'one') {
		return [...block.getPureChildNodes()].map(node => [node]);
	}
	const groups: MLChildNode<T, O>[][] = [];
	let previous: MLChildNode<T, O> | null = null;
	for (const node of block.getPureChildNodes()) {
		if (previous && relateValues([previous, node]) !== 'alternatives') {
			groups.at(-1)!.push(node);
		} else {
			groups.push([node]);
		}
		previous = node;
	}
	return groups;
}

/**
 * Where the source of a node ends, with its end tag. An element that is not written has no source of its own, but what is in
 * it does (an unknown one around `<p />` of `{wrap(<p />)}`).
 *
 * @param node - A node
 * @returns The offset
 */
export function getEndOffsetWithCloseTag(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLNode<any, any>,
): number {
	if (!node.is(node.ELEMENT_NODE)) {
		return node.endOffset;
	}
	const last = node.isOmitted && !node.closeTag ? [...node.getPureChildNodes()].at(-1) : undefined;
	return last ? getEndOffsetWithCloseTag(last) : (node.closeTag?.endOffset ?? node.endOffset);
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
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param parent - The node that holds them
 * @returns The nodes, with where each of them is
 */
export function getWrittenChildren<T extends RuleConfigValue, O extends PlainData>(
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
