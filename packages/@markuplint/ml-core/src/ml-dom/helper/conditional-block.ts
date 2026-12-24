import type { MLBlock } from '../node/block.js';
import type { MLChildNode } from '../node/child-node.js';
import type { MLNode } from '../node/node.js';
import type { MLASTBlockBehaviorType } from '@markuplint/ml-ast';
import type { PlainData, RuleConfigValue } from '@markuplint/ml-config';

import { areInOtherFlatBranches, getFlatBranches } from './flat-branches.js';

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
 * @returns The nodes of every branch, in the order they are written
 */
export function expandConditionalBlocks<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	nodes: Iterable<MLNode<T, O>>,
): MLNode<T, O>[] {
	const expanded: MLNode<T, O>[] = [];
	for (const node of nodes) {
		if (
			isConditionalBlock(node) ||
			(node.is(node.ELEMENT_NODE) && node.localName === 'template' && node.isRenderedAway)
		) {
			expanded.push(...expandConditionalBlocks(node.childNodes));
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
 * Whether `absent` may not be rendered while `rendered` is: it may be left out itself, or something it is
 * in may be left out and does not hold `rendered` (they are in different branches, or `rendered` is outside of it). A
 * branch whose tags are beside its content (`<% if (a) { %>`) is one of these as well.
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
	if (absent !== rendered && mayBeLeftOut(absent)) {
		return true;
	}
	const leftOutAboveRendered = new Set<object>([...leftOutAncestors(rendered), ...getFlatBranches(rendered)]);
	return [...leftOutAncestors(absent), ...getFlatBranches(absent)].some(
		ancestor => !leftOutAboveRendered.has(ancestor),
	);
}

function leftOutAncestors<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLNode<T, O>,
): MLNode<T, O>[] {
	const ancestors: MLNode<T, O>[] = [];
	let current: MLNode<T, O> | null = node;
	while (current && !current.is(current.DOCUMENT_NODE)) {
		const parent: MLNode<T, O> | null = current.syntacticalParentNode;
		if (!parent || parent === current) {
			break;
		}
		if (mayBeLeftOut(parent)) {
			ancestors.push(parent);
		}
		current = parent;
	}
	return ancestors;
}

/**
 * Whether some render may have both nodes, as far as the markup tells. It is `false` for two nodes that are never
 * rendered together:
 *
 * - they are in different branches of one conditional (`{#if}` and `{:else}` of Svelte, `v-if` and `v-else` of Vue,
 *   `<% if (a) { %>` and `<% } else { %>` of EJS), or
 * - they are different values of one expression whose code the parser does not read (`{a ? <h1 /> : <h1 />}` of JSX).
 *   Which of them it gives is not known, so they are not taken as rendered together. The items of an array are, as it is
 *   rendered as a whole.
 *
 * Two blocks that follow each other (`{#if a}…{/if}{#if b}…{/if}`) may both be rendered, whatever their conditions are.
 *
 * It is what a rule asks that compares elements with each other (a name that is used twice). {@link mayBeAbsentWith} is
 * another question: an element in an `if` without an `else` may be absent with the one after the block, and may be
 * rendered with it.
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
	if (areInOtherFlatBranches(a, b)) {
		return false;
	}
	const pathOfA = pathFromTop(a);
	const pathOfB = pathFromTop(b);
	const depth = pathOfA.findIndex((node, index) => node !== pathOfB[index]);
	const parent = pathOfA[depth - 1];
	const inA = pathOfA[depth];
	const inB = pathOfB[depth];
	if (!parent || !inA || !inB) {
		// They are the same node, or one holds the other
		return true;
	}
	// Only branches and the values of an expression are read further, which spares the others a look at every sibling
	const mayBeValues = isUnreadExpression(parent);
	if (!mayBeValues && !(getBehaviorType(inA) && getBehaviorType(inB))) {
		return true;
	}
	const siblings = [...parent.getPureChildNodes()];
	const [from, to] = [siblings.indexOf(inA as never), siblings.indexOf(inB as never)].toSorted((x, y) => x - y);
	if (from === undefined || to === undefined || from === -1) {
		return true;
	}
	const between = siblings.slice(from, to + 1);
	return mayBeValues ? !areValuesOfOneExpression(between) : !areBranchesOfOneConditional(between);
}

/**
 * @param siblings - The nodes from one node to another in the same parent, both included
 * @returns Whether the first and the last one are branches of the same conditional: no conditional ends, and none
 *   starts, after the first one
 */
function areBranchesOfOneConditional(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	siblings: readonly MLNode<any, any>[],
): boolean {
	const [first, ...rest] = siblings;
	const family = first && getBehaviorType(first)?.split(':')[0];
	const last = rest.at(-1);
	if (!family || !last || !getBehaviorType(last)) {
		return false;
	}
	return rest.every(node => {
		const type = getBehaviorType(node);
		return type === undefined || (type.startsWith(`${family}:`) && type !== family);
	});
}

/**
 * Whether the node is an expression in braces, which may give one of several nodes that are written in it, as its code
 * decides. A block of another syntax that has no behavior (`{#key}` of Svelte, `block` and `case` of Pug) gives all that is
 * written in it.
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
	return node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK) && isExpression(node.raw);
}

/**
 * Whether the code of a block is an expression in braces (`{xs.map(x => <a />)}` of JSX and Astro, which is a loop), as
 * against a block with a syntax of its own (`{#each}` of Svelte).
 */
function isExpression(raw: string): boolean {
	return /^\{(?![#:@/{%])/.test(raw);
}

/**
 * Whether two nodes in an expression are different values of it, read from the code between them: they are not when they
 * are items of one list, `[<a />, <b />]` or `f(<a />, <b />)`. A comma separates the items, at the level of brackets
 * that holds both nodes; the code beside it belongs to one of the items (`[<a />, c && <b />]`), except a statement
 * (`return <a />; const b = 1, c = 2; return <b />`).
 *
 * @param siblings - The nodes from one node to another in the expression, both included
 * @returns Whether the first and the last one are different values
 */
function areValuesOfOneExpression(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	siblings: readonly MLNode<any, any>[],
): boolean {
	const source = siblings[0]?.ownerMLDocument.raw ?? '';
	const code = joinCode(
		siblings
			.slice(1)
			.map((node, index) => source.slice(getEndOffsetWithCloseTag(siblings[index]!), node.startOffset)),
	);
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
	return shared.trim() !== '' && (!shared.includes(',') || /;|(?<![\w$.])return\b(?!\s*:)/.test(shared));
}

/**
 * @param parts - The code around the nodes in an expression
 * @returns The code as one, in which each node and each string is an operand (`_`), without the comments
 */
function joinCode(parts: readonly string[]): string {
	return (
		parts
			.join('_')
			// In one pass, as each may have the mark of the other in it (`"https://example.com/"`)
			.replaceAll(/(["'`])(?:\\[\s\S]|(?!\1)[^\\])*\1|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (_, quote) =>
				quote ? '_' : '',
			)
	);
}

/**
 * Whether what is in the node may be rendered more than once: a loop (`{#each}`, `<template v-for>`), or an expression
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
	if (!isUnreadExpression(node)) {
		return false;
	}
	const source = node.ownerMLDocument.raw;
	const parts: string[] = [];
	let offset = node.startOffset;
	for (const child of node.getPureChildNodes()) {
		parts.push(source.slice(offset, child.startOffset));
		offset = getEndOffsetWithCloseTag(child);
	}
	return /=>|\bfunction\b/.test(joinCode(parts));
}

/**
 * What is written in an expression whose code the parser does not read, in groups of what it gives together: `[a]` and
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
	const groups: MLChildNode<T, O>[][] = [];
	let previous: MLChildNode<T, O> | null = null;
	for (const node of block.getPureChildNodes()) {
		if (previous && !areValuesOfOneExpression([previous, node])) {
			groups.at(-1)!.push(node);
		} else {
			groups.push([node]);
		}
		previous = node;
	}
	return groups;
}

/**
 * @param node - A node
 * @returns The kind of the block behavior of the node (`if`, `if:else`), or `undefined` if it has none
 */
export function getBehaviorType(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLNode<any, any>,
): MLASTBlockBehaviorType | undefined {
	return node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK) || node.is(node.ELEMENT_NODE)
		? node.blockBehavior?.type
		: undefined;
}

function getEndOffsetWithCloseTag(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLNode<any, any>,
): number {
	return (node.is(node.ELEMENT_NODE) && node.closeTag?.endOffset) || node.endOffset;
}

/**
 * The node and what holds it in the syntax tree, from the document. An element that a pretender declares is not in the
 * source: it is where the component is written.
 */
function pathFromTop<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLNode<T, O>,
): MLNode<T, O>[] {
	const context = node.is(node.ELEMENT_NODE) ? node.pretenderContext : null;
	const path: MLNode<T, O>[] = [];
	let current: MLNode<T, O> | null = context?.type === 'origin' ? context.origin : node;
	while (current) {
		path.unshift(current);
		if (current.is(current.DOCUMENT_NODE)) {
			break;
		}
		const parent: MLNode<T, O> | null = current.syntacticalParentNode;
		current = parent === current ? null : parent;
	}
	return path;
}
