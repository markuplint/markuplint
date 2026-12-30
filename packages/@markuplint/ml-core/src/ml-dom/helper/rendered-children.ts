import type { FlatBranch } from './flat-branches.js';
import type { MLBlock } from '../node/block.js';
import type { MLChildNode } from '../node/child-node.js';
import type { MLElement } from '../node/element.js';
import type { MLNode } from '../node/node.js';
import type { PretenderSlotContent } from '../node/types.js';
import type { MLASTBlockBehaviorType } from '@markuplint/ml-ast';
import type { PlainData, RuleConfigValue } from '@markuplint/ml-config';

import { isAsWritten, keepAsRead, readAsRendered } from './as-written.js';
import {
	getChildNodesWithUnknownOutput,
	isFlattened,
	isRenderedByAnotherPart,
	mayRenderMoreThan,
} from './child-nodes.js';
import {
	expandConditionalBlocks,
	getBehaviorType,
	getParentInRender,
	getValuesOfExpression,
	isConditionalBlock,
	isConditionInExpression,
	isTemplateRenderedAway,
	relateInTree,
} from './conditional-block.js';
import { getFlatBranches, groupByFlatStatement, rendersOneOf } from './flat-branches.js';
import type { ValueOfExpression } from './values-of-expression.js';
import { readValuesOfExpression } from './values-of-expression.js';
import { getGivenNodes, getNodesOfSameSlot, passesItsContent } from './given-slot.js';
import { areInOneMarkupPiece, getMarkupPiece } from './markup-piece.js';
import { getSlotWrapper, getUnknownWrapper, isRenderedByComponent, isUnknownWrapper } from './slot-content.js';
import { getElsewhereHolder, isRenderedAwayElement, keepsLightChildren } from './tree-scope.js';
import type { SiblingEntry } from './tree-siblings.js';
import { standsForFragment, TreeSiblings } from './tree-siblings.js';

/**
 * @module
 *
 * The tree as it is rendered, where `parentElement`, `childNodes` and `previousSibling` are the one that is written.
 * They differ in what the output has no element for (`MLElement#isRenderedAway`), whose children are those of the element
 * around it, and in a component, which renders the children given to it in an element of its own, next to other ones.
 *
 * The selector engine, `@markuplint/ml-spec` and the rules read the parent (`MLNode#treeParentElement`), the children and
 * the siblings that this module gives, so that they agree on one tree.
 */

/**
 * The element that a node is rendered in, which may be one that is rendered away itself. For a child given to a
 * component, it is the one that wraps it there, or one that stands for it when the pretender does not tell which one does
 * (`isUnknownWrapper`).
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param node - A node
 * @returns The element, or `null` for a node that has no parent element
 */
export function getHolder<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLNode<T, O>,
): MLElement<T, O> | null {
	const parent = node.parentElement;
	if (!parent || keepsLightChildren(parent)) {
		return parent;
	}
	return getSlotWrapper(node, parent) ?? parent;
}

/**
 * The child nodes of the element that `el` stands for, as they are rendered: for a pretended component, what its
 * pretender declares that it renders itself, with the children given at the usage site in the place where it renders
 * them, and none of them when it does not. The children of a component that stands for a fragment are in its place.
 *
 * What may render something that the markup does not tell, an expression or a `slot`, is one of them in every language
 * ({@link getChildNodesWithUnknownOutput}). Whether they are all of the children is another question (`tellsChildren`).
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param el - An element of the markup, or one that a pretender declares
 * @returns The child nodes
 */
export function getRenderedChildren<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: MLElement<T, O>,
): readonly MLChildNode<T, O>[] {
	return expandFragments(readRenderedChildren(el));
}

/** The nodes of {@link getRenderedChildren}, with a fragment among them as a node. */
function readRenderedChildren<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: MLElement<T, O>,
): readonly MLChildNode<T, O>[] {
	const context = el.pretenderContext;
	if (!context) {
		// A component that no pretender resolves renders what it is given, in elements that are not known
		return getChildNodesWithUnknownOutput(el).flatMap(child =>
			passesItsContent(child) ? getChildNodesWithUnknownOutput(child) : [child],
		);
	}
	const given = expandDefaultSlot(
		getChildNodesWithUnknownOutput(context.type === 'pretender' ? context.as : el),
		getChildNodesWithUnknownOutput,
	);
	return context.type === 'pretender' && context.slotContent
		? placeGivenChildren(context.slotContent, context.as, given)
		: given;
}

/**
 * The nodes of {@link getRenderedChildren}, with those of every branch of a conditional block in the place of the
 * block, as if every branch were rendered at once ({@link expandConditionalBlocks}).
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param el - An element of the markup, or one that a pretender declares
 * @returns The nodes, none of which is a conditional block
 */
export function getRenderedChildrenOfEveryBranch<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: MLElement<T, O>,
): readonly MLChildNode<T, O>[] {
	return expandBranches(getRenderedChildren(el));
}

/**
 * The branches of a conditional, of which a render has at most one.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 */
export type RenderedChoice<T extends RuleConfigValue, O extends PlainData = undefined> = {
	/** What each of them has. */
	readonly branches: readonly (readonly RenderedPart<T, O>[])[];
	/** Whether a render has one of them in any case: one is an `else`, or there is one for each state of a promise. */
	readonly isExhaustive: boolean;
};

/**
 * A part of what an element renders ({@link getRenderedParts}): a node, a text, or a choice between branches.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 */
export type RenderedPart<T extends RuleConfigValue, O extends PlainData = undefined> =
	| {
			readonly node: MLChildNode<T, O>;
			/**
			 * Whether the node is rendered, once, whenever the element is and the branches of the choices that the part is in are
			 * (`MLNode#isRenderedWith`). A loop or an expression may leave it out.
			 */
			readonly isAlwaysRendered: boolean;
	  }
	/** A text that an expression has as one of its values: `x` of `{a ? <b /> : 'x'}` */
	| { readonly text: string }
	| RenderedChoice<T, O>;

/**
 * The nodes of {@link getRenderedChildren}, with the branches of each conditional as one part, for a reader that
 * compares what they render. White space and comments between the branches are in none, and neither are the tags of a
 * conditional that are beside its content.
 *
 * An expression that renders what is written in it or nothing (`{a && <b />}` of JSX) is a choice as well
 * (`isConditionInExpression`), and so is one whose code tells the values that it chooses from (`{a ? <b /> : <i />}`,
 * {@link readValuesOfExpression}). What any other expression holds (`{a ? <b /> : c}`) is among the nodes, as the markup does
 * not tell its branches, and so is what a loop holds, as in `MLNode#childNodes`.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param node - An element of the markup, or one that a pretender declares. For a block, they are what is written in it
 * @returns The parts, in the order that they are rendered in
 */
export function getRenderedParts<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLElement<T, O> | MLBlock<T, O>,
): readonly RenderedPart<T, O>[] {
	const nodes = node.is(node.ELEMENT_NODE)
		? getRenderedChildren(node)
		: expandFragments(getChildNodesWithUnknownOutput(node));
	return groupStatements(nodes, { holder: node, chosen: getFlatBranches(node), passed: [] });
}

/** Where the nodes are that are read as parts */
type PlaceOfParts<T extends RuleConfigValue, O extends PlainData> = {
	/** The element, or the block that holds the branch */
	readonly holder: MLNode<T, O>;
	/** The branches with their tags beside their content that are known to be rendered */
	readonly chosen: readonly FlatBranch[];
	/** Those of loops, which are gone through and are no choice */
	readonly passed: readonly FlatBranch[];
	/** The expression whose nodes are read as a branch, when the nodes are in one ({@link findCondition}) */
	readonly expression?: MLBlock<T, O>;
};

/** Reads the conditionals whose tags are beside their content (`<% if (a) { %>`), and what is around them */
function groupStatements<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	nodes: readonly MLChildNode<T, O>[],
	place: PlaceOfParts<T, O>,
): readonly RenderedPart<T, O>[] {
	const parts: RenderedPart<T, O>[] = [];
	let beside: MLChildNode<T, O>[] = [];
	for (const part of groupByFlatStatement(nodes, [...place.chosen, ...place.passed])) {
		if (!part.statement) {
			const { node } = part;
			if (!node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK) || !node.rendersNothing) {
				beside.push(node);
			}
			continue;
		}
		parts.push(...groupBranches(beside, place));
		beside = [];
		const choice = { types: [] as MLASTBlockBehaviorType[], branches: [] as (readonly RenderedPart<T, O>[])[] };
		for (const [index, branch] of part.statement.entries()) {
			const nodesOfBranch = part.nodes[index]!;
			if (branch.type === 'each') {
				parts.push(...groupStatements(nodesOfBranch, { ...place, passed: [...place.passed, branch] }));
			} else {
				choice.types.push(branch.type);
				choice.branches.push(groupStatements(nodesOfBranch, { ...place, chosen: [...place.chosen, branch] }));
			}
		}
		if (choice.types.length > 0) {
			parts.push(toChoice(choice));
		}
	}
	return [...parts, ...groupBranches(beside, place)];
}

function groupBranches<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	nodes: readonly MLChildNode<T, O>[],
	place: PlaceOfParts<T, O>,
): readonly RenderedPart<T, O>[] {
	const parts: (RenderedPart<T, O> | BranchesOfChoice<T, O>)[] = [];
	let chain: BranchesOfChoice<T, O> | null = null;
	/** What is after the last branch: it is a part unless another branch follows */
	let after: RenderedPart<T, O>[] = [];
	for (const [i, node] of nodes.entries()) {
		const type = getBehaviorType(node);
		const expression = findCondition(node, place);
		if (expression) {
			if (i === 0 || findCondition(nodes[i - 1]!, place) !== expression) {
				const isInExpression = (other: MLChildNode<T, O>) => findCondition(other, place) === expression;
				chain = null;
				parts.push(...after, toChoiceOfValues(expression, nodes.filter(isInExpression), place));
				after = [];
			}
			continue;
		}
		if (!type || type === 'each' || type === 'end') {
			const part = { node, isAlwaysRendered: isAlwaysRenderedIn(node, place) };
			if (chain && (node.is(node.COMMENT_NODE) || (node.is(node.TEXT_NODE) && node.isWhitespace()))) {
				after.push(part);
			} else {
				chain = null;
				parts.push(...after, part);
				after = [];
			}
			continue;
		}
		if (!chain || !type.startsWith(`${chain.types[0]!.split(':')[0]}:`)) {
			chain = { types: [], branches: [] };
			parts.push(...after, chain);
		}
		after = [];
		const isElement = node.is(node.ELEMENT_NODE) && !node.isRenderedAway;
		chain.types.push(type);
		chain.branches.push(
			isElement
				? [{ node, isAlwaysRendered: true }]
				: groupStatements(expandFragments(getChildNodesWithUnknownOutput(node)), { ...place, holder: node }),
		);
	}
	return [...parts.map(part => ('types' in part ? toChoice(part) : part)), ...after];
}

/** @param nodes - The nodes that are in the expression, and the expression itself when it is one of the nodes */
function toChoiceOfValues<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	expression: MLBlock<T, O>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	nodes: readonly MLChildNode<T, O>[],
	place: PlaceOfParts<T, O>,
): RenderedChoice<T, O> {
	const inExpression = { ...place, expression };
	const values =
		readValuesOfExpression(expression) ?? (expression.rendersChildNodes === 'one' ? toValues(expression) : null);
	if (!values) {
		return { branches: [groupBranches(nodes, inExpression)], isExhaustive: false };
	}
	const branches = values
		.filter(value => value.nodes.length > 0 || value.text !== '')
		.map(value =>
			value.nodes.length === 0
				? [{ text: value.text }]
				: groupBranches(
						nodes.filter(
							node =>
								node !== expression &&
								(value.nodes as readonly MLNode<T, O>[]).includes(getPathIn(node, expression).at(-1)!),
						),
						inExpression,
					),
		);
	return { branches, isExhaustive: branches.length === values.length };
}

/** The values of a block of which the parser says that it renders one of its nodes at most: each of them, or nothing */
function toValues<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	block: MLBlock<T, O>,
): readonly ValueOfExpression<T, O>[] {
	return [...getValuesOfExpression(block).map(nodes => ({ nodes, text: '' })), { nodes: [], text: '' }];
}

type BranchesOfChoice<T extends RuleConfigValue, O extends PlainData> = {
	readonly types: MLASTBlockBehaviorType[];
	readonly branches: (readonly RenderedPart<T, O>[])[];
};

function toChoice<T extends RuleConfigValue, O extends PlainData>({
	types,
	branches,
}: BranchesOfChoice<T, O>): RenderedChoice<T, O> {
	// What a loop renders is not in the choice, so that of an empty list is alone in it
	return { branches, isExhaustive: rendersOneOf(types.filter(type => type !== 'each:empty')) };
}

function isAlwaysRenderedIn<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLChildNode<T, O>,
	{ holder, chosen, expression }: PlaceOfParts<T, O>,
): boolean {
	return (
		getFlatBranches(node).every(branch => chosen.includes(branch)) &&
		// The expression renders all that is written in it or nothing, so it is asked about what holds the node in it
		relateInTree(node, expression ? getPathIn(node, expression).at(-1)! : holder) === 'always'
	);
}

/** The outermost condition, or choice of values, that an expression in the place is, and that the node is written in or is */
function findCondition<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLChildNode<T, O>,
	{ holder, expression }: PlaceOfParts<T, O>,
): MLBlock<T, O> | undefined {
	// Most nodes are written in the element itself
	const outer =
		node.parentNode === holder && !node.syntacticalParentNode?.is(node.MARKUPLINT_PREPROCESSOR_BLOCK)
			? undefined
			: getPathIn(node, expression ?? holder)
					.slice(1)
					.findLast(parent => isChoiceOfValues(parent) || isConditionInExpression(parent));
	return outer ?? (node !== expression && isChoiceOfValues(node) ? node : undefined);
}

function isChoiceOfValues<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLNode<T, O>,
): node is MLBlock<T, O> {
	return (
		node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK) &&
		(node.rendersChildNodes === 'one' || readValuesOfExpression(node) !== null)
	);
}

/**
 * The node and what it is written in, up to the holder, which is not among them. It ends at an element that the output
 * has, too: what the element holds is not a child of the holder.
 */
function getPathIn<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLNode<T, O>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	holder: MLNode<T, O>,
): readonly MLNode<T, O>[] {
	const path = [node];
	for (let parent = getParentInRender(node); parent && parent !== holder; parent = getParentInRender(parent)) {
		if (parent.is(parent.ELEMENT_NODE) && !parent.isRenderedAway && parent.localName !== '#fragment') {
			break;
		}
		path.push(parent);
	}
	return path;
}

/**
 * The children that a component renders in the element that wraps those given at the usage site: the given ones, with
 * what the pretender declares around them there, and with the components that stand for a fragment expanded in place.
 *
 * Those that the component renders in an element that the pretender does not tell are not among them, but the element that
 * stands for that one is, when it is there (`isUnknownWrapper`). Those given to a component that does not render any
 * (`slots: null`) are after the others: they are written where they are judged as its children.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param el - An element of the markup
 * @param given - The children of the element, or those of one conditional branch of them
 * @returns The children
 */
export function wrapGivenChildren<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: MLElement<T, O>,
	given: readonly MLChildNode<T, O>[],
): readonly MLChildNode<T, O>[] {
	const context = el.pretenderContext;
	if (!context) {
		return expandFragments(given, true);
	}
	const slotContent = context.type === 'pretender' ? context.slotContent : undefined;
	const passed = expandDefaultSlot(
		given.filter(node => !getUnknownWrapper(node, el)),
		node => node.childNodes,
	);
	return expandFragments(slotContent ? slotContent.fill(passed) : passed, true);
}

/**
 * The child elements in the tree of an element, those of every branch of a condition included. A custom element has its
 * light children, whatever its component renders.
 *
 * What is given to a component, and is rendered in an element of it that its pretender does not tell, is in an element that
 * stands for that one (`isUnknownWrapper`): a reader that goes down the tree meets every element once.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param el - An element
 * @returns The elements, none of which is rendered away
 */
export function getTreeChildren<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: MLElement<T, O>,
): readonly MLElement<T, O>[] {
	return readChildren(el)
		.getNodes()
		.filter((node): node is MLElement<T, O> => node.is(node.ELEMENT_NODE) && !node.isRenderedAway);
}

function readChildren<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: MLElement<T, O>,
): TreeSiblings<T, O> {
	return readTree(el, keepsLightChildren(el) ? 'written' : 'rendered');
}

/**
 * The nodes that have the parent of an element in its tree, itself included, in the order that they are rendered in,
 * those of every branch of a condition included: which of them a render has with the element is
 * `MLNode#isRenderedWith`.
 *
 * What may render something that the markup does not tell is among them, as in {@link getRenderedChildren}: a block of
 * code, or a `slot` that the language renders away.
 *
 * At the top of a tree they are the nodes at the top: of the document, of the content of a `template` element, or of the
 * piece of markup in a file that is code (`getMarkupPiece`). What is rendered in another place (`getElsewhereHolder`) is
 * beside what is written next to it there, and not beside those.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param el - An element
 * @returns The nodes, or `undefined` for an element that the output does not have: it is rendered away, no tree has it,
 *   or its component does not render it
 */
export function getTreeSiblings<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: MLElement<T, O>,
): readonly MLChildNode<T, O>[] | undefined {
	const siblings = el.isRenderedAway ? [] : findSiblings(el).getSiblings();
	return siblings.includes(el) ? siblings : undefined;
}

/**
 * The elements on one side of an element in its place, with those that the output does not have
 * (`MLElement#isRenderedAway`, `MLElement#isInNoTree`). They are told for every element, and the two sides agree: an element
 * is after another one if and only if that one is before it.
 *
 * What is written in a component that is not known to render it is beside what is given to the same slot of the component,
 * and beside nothing of the output.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param el - An element
 * @param side - The side
 * @returns The elements, the nearest first
 */
export function getElementsBeside<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: MLElement<T, O>,
	side: 'before' | 'after',
): Iterable<MLElement<T, O>> {
	const siblings = findSiblings(el);
	return (siblings.has(el) ? siblings : readUnrendered(el)).getElementsBeside(el, side);
}

/**
 * The elements that a reader of what is written meets right in an element: {@link getTreeChildren}, those that are written
 * among them and are rendered away, at any depth, and those that are given to a component and that it is not known to render.
 * The component is the parent of the last ones (`MLNode#treeParentElement`), or is around it.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param el - An element
 * @returns The elements, one that is rendered away before what it holds
 */
export function getPlaceChildren<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: MLElement<T, O>,
): readonly MLElement<T, O>[] {
	const rendered = readChildren(el).getElements();
	if (el.pretenderContext?.type !== 'pretender' || keepsLightChildren(el)) {
		return rendered;
	}
	const slots = new Set(
		[...el.getPureChildNodes()]
			.filter(child => !isKnownToRender(el, child))
			.map(child => getNodesOfSameSlot(child, el)),
	);
	return [...rendered, ...[...slots].flatMap(nodes => readNodes(nodes, el).getElements())];
}

/** What is beside an element that the innermost component around it, of those that do not render it, is given */
function readUnrendered<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: MLElement<T, O>,
): TreeSiblings<T, O> {
	for (let node = el, parent = node.parentElement; parent; node = parent, parent = node.parentElement) {
		if (!isKnownToRender(parent, node)) {
			return readNodes(getNodesOfSameSlot(node, parent), parent);
		}
		if (!parent.isRenderedAway) {
			break;
		}
	}
	return new TreeSiblings([]);
}

/** Whether a component renders what it is given, as far as its pretender tells. What no pretender tells is taken to */
function isKnownToRender<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	component: MLElement<T, O>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	given: MLNode<T, O>,
): boolean {
	const context = component.pretenderContext;
	if (context?.type !== 'pretender' || keepsLightChildren(component)) {
		return true;
	}
	const wrapper = getUnknownWrapper(given, component);
	return wrapper ? !isUntold(wrapper) : context.as.getPureChildNodes().length > 0;
}

/** Whether an element stands for those that a component may render around what it is given, though it is not known to */
function isUntold<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	holder: MLElement<T, O>,
): boolean {
	return (
		isUnknownWrapper(holder) && holder.pretenderContext?.type === 'origin' && !holder.pretenderContext.knownChildren
	);
}

function findSiblings<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: MLElement<T, O>,
): TreeSiblings<T, O> {
	let node: MLElement<T, O> = el;
	for (let holder = getHolder(node); holder; holder = getHolder(node)) {
		if (isUntold(holder)) {
			// The component is not known to render it, nor to render it next to the others that it is given
			return new TreeSiblings([]);
		}
		if (!holder.isRenderedAway) {
			if (isRenderedByComponent(node)) {
				return readTree(holder, 'rendered');
			}
			return keepsLightChildren(holder) ? readTree(holder, 'written') : readSlot(node, holder);
		}
		node = holder;
	}
	return readTree(getElsewhereHolder(node) ?? getMarkupPiece(node), 'top');
}

/**
 * The children of the holder of a node that is written in it. Of a component that no pretender resolves, they are those
 * passed to the slot that the node is passed to: the component renders each of its slots in a place of its own.
 */
function readSlot<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLElement<T, O>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	holder: MLElement<T, O>,
): TreeSiblings<T, O> {
	const mayBeComponent = holder.elementType !== 'html' || holder.ownerMLDocument.componentNameVariants;
	if (!mayBeComponent || holder.pretenderContext || getGivenNodes(holder).toOtherSlots.length === 0) {
		return readTree(holder, 'rendered');
	}
	return readNodes(getNodesOfSameSlot(node, holder), holder);
}

/** The nodes that are passed to one slot of a component ({@link getNodesOfSameSlot}) */
function readNodes<T extends RuleConfigValue, O extends PlainData>(
	nodes: readonly MLChildNode<T, O>[],
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	component: MLElement<T, O>,
): TreeSiblings<T, O> {
	return keep(treesOfSlots, nodes, component, () => nodes);
}

/** What is read of a node: the children that it renders, those that are written in it, or the nodes at the top of its tree. */
type Reading = 'rendered' | 'written' | 'top';

type Trees = WeakMap<object, TreeSiblings<any, any>>;

const treesOfNodes: Record<Reading, Trees> = {
	rendered: new WeakMap(),
	written: new WeakMap(),
	top: new WeakMap(),
};

/** By the nodes that are passed to the slot ({@link getNodesOfSameSlot}). */
const treesOfSlots: Trees = new WeakMap();

function readTree<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLNode<T, O>,
	reading: Reading,
): TreeSiblings<T, O> {
	return keep(treesOfNodes[reading], node, node, () => readChildNodes(node, reading));
}

/**
 * What is read is kept, as a selector asks for the siblings of every node. It depends on how the node that has them is
 * read. What depends on how another one is read is told by {@link TreeSiblings}.
 *
 * @param trees - Where it is kept
 * @param key - What it is read of
 * @param node - The node that has them
 * @param read - Reads the nodes as they are written (`MLNode#getPureChildNodes`)
 */
function keep<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	trees: Trees,
	key: object,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLNode<T, O>,
	read: () => readonly MLChildNode<T, O>[],
): TreeSiblings<T, O> {
	const readNow = () => keepAsRead(trees, key, node.ownerMLDocument, () => new TreeSiblings(toEntries(read(), true)));
	return isAsWritten(node) ? readAsRendered(() => node.readAsWritten(readNow)) : readAsRendered(readNow);
}

/**
 * The nodes with those of every branch of a condition, and with what is rendered away, each before what is in its place.
 *
 * @param nodes - The nodes as they are written
 * @param isGiven - Whether they are right in the element that they are read of, which may be a component. What is in a
 *   condition there is not
 */
function toEntries<T extends RuleConfigValue, O extends PlainData>(
	nodes: Iterable<MLChildNode<T, O>>,
	isGiven: boolean,
): readonly SiblingEntry<T, O>[] {
	return [...nodes].flatMap((node): readonly SiblingEntry<T, O>[] => {
		const isElement = node.is(node.ELEMENT_NODE);
		if (isFlattened(node)) {
			const inner = toEntries(node.getPureChildNodes(), isGiven);
			const isThere = mayRenderMoreThan(node, getChildNodesWithUnknownOutput(node));
			if (isElement) {
				return [{ node, kind: isThere ? 'node' : 'beside', inner }];
			}
			return isThere ? [{ node, kind: 'node', inner: [] }, ...inner] : inner;
		}
		if (isConditionalBlock(node)) {
			return toEntries(node.getPureChildNodes(), false);
		}
		if (isTemplateRenderedAway(node)) {
			return [{ node, kind: 'beside', inner: toEntries(node.getPureChildNodes(), false) }];
		}
		if (isGiven && passesItsContent(node)) {
			return toEntries(node.getPureChildNodes(), true);
		}
		if (standsForFragment(node)) {
			return [{ node, kind: 'component', inner: readFragment(node) }];
		}
		if (isRenderedByAnotherPart(node)) {
			return [{ node, kind: 'apart', inner: [] }];
		}
		const kind =
			isElement && node.localName === 'template' && node.hasAttribute('shadowrootmode') ? 'template' : 'node';
		return [{ node, kind, inner: [] }];
	});
}

/**
 * What a component that stands for a fragment renders. A light child of a custom element, which its component may render in
 * another place, is a child of the element around all the same, so it is among them where it is written.
 */
function readFragment<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: MLElement<T, O>,
): readonly SiblingEntry<T, O>[] {
	const rendered = toEntries(readWrittenChildren(el), true);
	if (!keepsLightChildren(el)) {
		return rendered;
	}
	const light = toEntries(el.getPureChildNodes(), true);
	return placeLightChildren(rendered, light) ?? [...rendered, ...light.map(toBeside)];
}

/**
 * Puts all the light children where some of them are rendered, which may be in a fragment that the component renders.
 *
 * @param rendered - What a component renders
 * @param light - The light children
 * @returns The entries, or `null` when none of the light children is among them
 */
function placeLightChildren<T extends RuleConfigValue, O extends PlainData>(
	rendered: readonly SiblingEntry<T, O>[],
	light: readonly SiblingEntry<T, O>[],
): readonly SiblingEntry<T, O>[] | null {
	const lightNodes = new Set(light.map(({ node }) => node));
	const first = rendered.findIndex(({ node }) => lightNodes.has(node));
	if (first !== -1) {
		const entries = new Map(rendered.map(entry => [entry.node, entry]));
		return [
			...rendered.slice(0, first),
			...light.map(entry => entries.get(entry.node) ?? toBeside(entry)),
			...rendered.slice(first).filter(({ node }) => !lightNodes.has(node)),
		];
	}
	for (const [at, entry] of rendered.entries()) {
		const inner = placeLightChildren(entry.inner, light);
		if (inner) {
			return rendered.toSpliced(at, 1, { ...entry, inner });
		}
	}
	return null;
}

function toBeside<T extends RuleConfigValue, O extends PlainData>(entry: SiblingEntry<T, O>): SiblingEntry<T, O> {
	return { ...entry, kind: 'beside' };
}

function readChildNodes<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLNode<T, O>,
	reading: Reading,
): readonly MLChildNode<T, O>[] {
	if (reading === 'rendered' && node.is(node.ELEMENT_NODE)) {
		return readWrittenChildren(node);
	}
	const isElsewhere =
		(node.is(node.ELEMENT_NODE) && node.rendersContentElsewhere) ||
		(node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK) && node.rendersElsewhere);
	return reading === 'top' && !node.is(node.DOCUMENT_NODE) && !isElsewhere
		? [...node.ownerMLDocument.getPureChildNodes()].filter(other => areInOneMarkupPiece(node, other))
		: [...node.getPureChildNodes()];
}

/** The nodes of {@link getRenderedChildren}, as they are written: nothing among them is flattened */
function readWrittenChildren<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: MLElement<T, O>,
): readonly MLChildNode<T, O>[] {
	const context = el.pretenderContext;
	const given = [...(context?.type === 'pretender' ? context.as : el).getPureChildNodes()];
	return context?.type === 'pretender' && context.slotContent
		? placeGivenChildren(context.slotContent, context.as, given)
		: given;
}

function expandBranches<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	nodes: readonly MLChildNode<T, O>[],
): readonly MLChildNode<T, O>[] {
	return expandConditionalBlocks(nodes, getChildNodesWithUnknownOutput).flatMap(node =>
		standsForFragment(node) ? expandBranches(expandFragments([node])) : [node],
	);
}

/**
 * The children of the outermost element (`PretenderSlotContent#childNodes`) with other nodes for the ones given at the
 * usage site.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param slotContent - What the component renders
 * @param outermost - The element that the component stands for
 * @param given - The children of that element, read in another way than `childNodes`
 * @returns The nodes: those given are not among them when the component renders them in an element of its own
 */
export function placeGivenChildren<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	slotContent: PretenderSlotContent<MLElement<T, O>, T, O>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	outermost: MLElement<T, O>,
	given: readonly MLChildNode<T, O>[],
): readonly MLChildNode<T, O>[] {
	return slotContent.wrapper === outermost ? slotContent.fill(given) : slotContent.childNodes;
}

/**
 * Replaces what passes its content to the default slot of a component with that content: a `<template v-slot>` of Vue
 * (`#default`, `v-slot`), and `{#snippet children()}` of Svelte. The component renders the children that it is given, and
 * neither is one of them. A `template` that also has `v-if` stays: it is a conditional branch.
 *
 * @see https://vuejs.org/guide/components/slots.html#named-slots
 * @see https://svelte.dev/docs/svelte/snippet#Passing-snippets-to-components
 */
function expandDefaultSlot<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	given: readonly MLChildNode<T, O>[],
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	childNodesOf: (node: MLChildNode<T, O>) => Iterable<MLChildNode<T, O>>,
): readonly MLChildNode<T, O>[] {
	return given.flatMap(child => {
		const isPassed = child.is(child.ELEMENT_NODE)
			? child.slotTarget === 'default' && isRenderedAwayElement(child) && !child.blockBehavior
			: child.is(child.MARKUPLINT_PREPROCESSOR_BLOCK) &&
				child.slotTarget === 'default' &&
				passesItsContent(child);
		return isPassed ? expandDefaultSlot([...childNodesOf(child)], childNodesOf) : [child];
	});
}

/**
 * Replaces each component that stands for a fragment (`element: '#fragment'`), and a fragment that a pretender declares,
 * with the nodes that it renders. The children given to it are not among them when it renders them in an element of its
 * own.
 *
 * @param nodes - The nodes
 * @param withDropped - Whether the children given to a component that does not render any are after those that it renders
 *   (see {@link wrapGivenChildren})
 */
function expandFragments<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	nodes: readonly MLChildNode<T, O>[],
	withDropped = false,
): readonly MLChildNode<T, O>[] {
	return nodes.flatMap(node =>
		standsForFragment(node)
			? expandFragments(
					[...readRenderedChildren(node), ...(withDropped ? getDroppedChildren(node) : [])],
					withDropped,
				)
			: [node],
	);
}

/**
 * The children given to a component whose pretender says that it does not render any (`slots: null`), and tells all that it
 * renders.
 */
function getDroppedChildren<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: MLElement<T, O>,
): readonly MLChildNode<T, O>[] {
	const context = el.pretenderContext;
	if (context?.type !== 'pretender' || context.as.getPureChildNodes().length > 0) {
		return [];
	}
	return getChildNodesWithUnknownOutput(el).filter(node => !getUnknownWrapper(node, el));
}
