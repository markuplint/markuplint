import type {
	ChildNode,
	ContentModelResult,
	Document,
	Element,
	EvaluationOptions,
	Mode,
	Options,
	Specs,
	TagRule,
} from './types.js';
import type { ContentModel } from '@markuplint/ml-spec';
import type { ReadonlyDeep } from 'type-fest';

import { isUnknownWrapper } from '@markuplint/ml-core';
import { isInterElementWhitespace } from '@markuplint/selector';

import {
	contentIsReplacedByAttr,
	getTextOfEveryRender,
	mayRenderUnknownChildren,
	isUnknownText,
	mayRenderUnknownElement,
} from '../helpers.js';
import {
	getKnownParts,
	getNodesOfLoops,
	getPureNodesOfBranches,
	getRenderPatterns,
	hasFlatConditional,
	mayBeApart,
	standsForBranch,
} from '../render-patterns.js';

import { resolveContentModel } from './content-model.js';
import { fits } from './fits.js';
import { acceptsText, isExcluded, matchesSelector } from './matches-selector.js';
import { order } from './order.js';
import {
	readTransparentModel,
	representTransparentNodes,
	withoutTransparentMode,
} from './represent-transparent-nodes.js';
import { expandChildren, getContentOwner, getSlotContent } from './slot-content.js';
import { getQueries, isNotRendered, isTextOnly, isTransparent, matches } from './utils.js';

/**
 * Entry point for validating an element's child nodes against a content model definition.
 * Handles the three forms of content model: `false` (no content allowed), `true` (any content
 * allowed), or an ordered pattern array. For pattern arrays, transparent content model nodes
 * are first resolved, then each resulting pattern of child nodes is validated via `order`.
 *
 * When `options.evaluateConditionalChildNodes` is enabled, all conditional branches
 * (e.g., from template directives) are evaluated independently. Otherwise the elements of a chain of
 * `v-if`, `v-else-if` and `v-else` are still a choice of one (`MLNode#alternativeChildNodes`), as the
 * elements of the chain are not siblings that are rendered together; the blocks stay opaque. An opaque block is
 * taken for one node that any entry of the model accepts, so a missing child may be in it, or the block is taken for one
 * that no branch has: a missing child is reported when, and only when, it is missing whichever branch is rendered. A loop
 * may render another branch each time it repeats, so what one of its branches has is not missing. Nor is a child missing
 * in an element that a branch cuts (`MLElement#isCutByBranch`), as what else it has is in the element of the other
 * branch. In the same way, a child that the model has no place for is kept only when a render has one ({@link fits}), and
 * one that is in an opaque block is reported when every render has such a child.
 *
 * A component that no pretender resolved (`MLElement#isUnresolvedComponent`) renders something that is
 * not known: it may be the element that the content model asks for, or stand for several. With
 * `ignoreUnresolvedComponents` the children are evaluated without such components, and only what holds
 * whatever they render is kept: not a missing child ({@link isMissing}). Without it they are evaluated as
 * written, by the name of the component (`isTreatedAsCustom` of `matches-selector.ts`).
 *
 * The element that stands for those that a pretender does not tell (`isUnknownWrapper` of `@markuplint/ml-core`) has no
 * name, and is always left out so. What it holds is judged by `validateAroundGiven`.
 *
 * A transparent element tells by itself which of its children it disallows (an `a` in an `a`), and nothing of it is
 * carried to the elements in it or around it: so it is reported once, at any depth, with the setting of the transparent
 * element, and not at all when another content model that the element may have allows it (`contentModel`).
 *
 * @param contents - The content model definition: `false` for empty, `true` for any, or an array of patterns.
 * @param el - The parent element whose children are being validated.
 * @param rules - User-defined tag rules.
 * @param specs - The resolved spec data for content model lookups.
 * @param givenOptions - Validation behavior options.
 * @param mode - Which identity to evaluate the element as.
 * @param ignoreUnresolvedComponents - Whether to evaluate the children without the components that no pretender resolved.
 * @returns An array of content model results describing any violations found.
 */
export function start(
	contents: ReadonlyDeep<ContentModel['contents']>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	rules: readonly TagRule[],
	specs: Specs,
	givenOptions: Options,
	mode: Mode,
	ignoreUnresolvedComponents = false,
): ContentModelResult[] {
	// A model that is `false` does not allow a component either: what it renders may be anything
	const ignoresComponents = ignoreUnresolvedComponents && contents !== false && contents !== true;
	const options: EvaluationOptions = { ...givenOptions, ignoresUnresolvedComponents: ignoresComponents };
	const givenPatterns = (
		options.evaluateConditionalChildNodes ? el.conditionalChildNodes() : el.alternativeChildNodes()
	).map(childNodes => [...childNodes]);
	const children = [...el.childNodes];
	const hasOpaqueBranches =
		!options.evaluateConditionalChildNodes &&
		(children.some(child => standsForBranch(child)) || hasFlatConditional(el));
	const hasUnknownCode = children.some(child => isUnknownCode(child));
	const isIgnoredComponent = (child: ChildNode) =>
		child.is(child.ELEMENT_NODE) &&
		((ignoresComponents && child.isUnresolvedComponent()) || (contents !== false && isUnknownWrapper(child)));

	const hasTextOnly = isTextOnly(contents);
	let nodesOfLoops: readonly ChildNode[] | null = null;
	let queries: readonly string[] | null = null;
	/** What {@link getDisallowed} found for each child, which may be in many patterns */
	const disallowedChildren = new Map<ChildNode, ContentModelResult | null>();
	/** What {@link isTaken} found for each child */
	const takenChildren = new Map<ChildNode, boolean>();

	if (contentIsReplacedByAttr(el)) {
		// An attribute gives other content in the place of the children: markup that is not known, or a text
		return contentIsReplacedByAttr(el, 'element') && options.ignoreHasMutableChildren
			? []
			: evaluatePatterns([[]], options).filter(result => !isMissing(result) || !acceptsText(result.query, specs));
	}

	let found = evaluatePatterns(givenPatterns, options).filter(
		result => !(el.isCutByBranch && isMissing(result)) && !mayBeApart(result.scope, el),
	);
	if ((hasOpaqueBranches || hasUnknownCode) && found.some(result => isExtra(result)) && !mayHaveExtraNode()) {
		found = found.filter(result => !isExtra(result));
	}
	if (hasOpaqueBranches && found.some(result => isMissing(result))) {
		const isMissingInEveryBranch = readEveryBranch();
		return found.filter(result => !isMissing(result) || isMissingInEveryBranch(result));
	}
	if (!options.evaluateConditionalChildNodes && !el.isCutByBranch && found.every(result => isMatched(result))) {
		const missing = hasOpaqueBranches ? findMissingInEveryBranch() : null;
		if (missing) {
			return [missing];
		}
		const extra = findExtraInEveryBranch();
		return extra.length > 0 ? extra : found;
	}
	return found;

	/**
	 * Whether a render has a child that the content model does not take, whatever the code renders whose output is not
	 * known ({@link fits}). With more branches than can be read in each way that they are rendered, they are not known.
	 */
	function mayHaveExtraNode(): boolean {
		if (typeof contents === 'boolean') {
			return !contents;
		}
		const patterns = hasOpaqueBranches ? (getRenderPatterns(el) ?? getKnownParts(el)) : givenPatterns;
		return withoutTransparentMode(() => patterns.some(pattern => !hasPlaceForAll(contents, pattern)));
	}

	/** Whether the content model has a place for every child that the markup tells of a render */
	function hasPlaceForAll(
		contents: Exclude<ReadonlyDeep<ContentModel['contents']>, boolean>,
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		pattern: readonly ChildNode[],
	): boolean {
		const nodes = expandChildren(el, [...pattern], mode).filter(
			child =>
				!isNotRendered(child) &&
				!isIgnoredComponent(child) &&
				!(child.is(child.MARKUPLINT_PREPROCESSOR_BLOCK) && getTextOfEveryRender(child) === null) &&
				!isBlankText(child),
		);
		return (
			representTransparentNodes(nodes, rules, specs, options, mode).every(represented =>
				fits(contents, represented, specs, mode, ignoresComponents),
			) && !nodes.some(child => hasExtraInEveryBranch(contents, child))
		);
	}

	/**
	 * Whether the content model has no place for what a transparent element puts in `el`, in any way that the branches in it
	 * are rendered: the two `div` of `<p><ins>{#if a}<div />{:else}<div />{/if}</ins></p>`.
	 */
	function hasExtraInEveryBranch(
		contents: Exclude<ReadonlyDeep<ContentModel['contents']>, boolean>,
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		child: ChildNode,
	): boolean {
		if (!child.is(child.ELEMENT_NODE) || getSlotContent(child, mode)) {
			return false;
		}
		const models = resolveContentModel(child, rules, specs, mode);
		if (!models || typeof models === 'boolean' || !models.some(model => isTransparent(model))) {
			return false;
		}
		const patterns = getRenderPatterns(child);
		if (!patterns) {
			return false;
		}
		// The element takes these itself: the `source` of a `video`
		const ownQueries = getQueries(models.filter(model => !isTransparent(model)));
		return !patterns.some(pattern =>
			hasPlaceForAll(
				contents,
				pattern.filter(
					node =>
						!ownQueries.some(query => matchesSelector(query, node, specs, 0, mode).matched.includes(node)),
				),
			),
		);
	}

	/**
	 * Reads the branches of the opaque blocks for the children that are missing.
	 *
	 * @returns Whether a missing child is missing whichever branch is rendered. With more branches than can be read in
	 *   each way that they are rendered, it is only when no branch has the child, in an element either
	 */
	function readEveryBranch(): (result: ContentModelResult) => boolean {
		const nodes = getPureNodesOfBranches(el);
		if (nodes.some(child => mayRenderUnknownElement(child))) {
			return () => false;
		}
		if (!getRenderPatterns(el)) {
			return result => !nodes.some(node => mayHaveMissingChild(node, result));
		}
		const isMissingInAll = findMissingInEveryBranch() !== null;
		return result => isMissingInAll && !nodes.some(node => mayRenderMissingText(node, result));
	}

	/**
	 * What the first of the ways lacks in which the branches are rendered, when each of them lacks a child. A child that has
	 * a place, but that is not allowed, lacks what has to be with it: the text in `<ruby>a<rt>b</rt>c</ruby>` an `rt`.
	 */
	function findMissingInEveryBranch(): ContentModelResult | null {
		const patterns = getRenderPatterns(el);
		const nodes = getPureNodesOfBranches(el);
		if (!patterns || nodes.some(child => mayRenderUnknownElement(child))) {
			return null;
		}
		return withoutTransparentMode(() => {
			let first: ContentModelResult | null = null;
			for (const pattern of patterns) {
				const results = evaluatePatterns(
					[[...pattern]],
					{ ...options, evaluateConditionalChildNodes: true },
					patterns.length,
				);
				const missing =
					results.find(result => isMissing(result)) ??
					(typeof contents !== 'boolean' &&
					results.some(result => isExtra(result)) &&
					hasPlaceForAll(contents, pattern)
						? results.find(result => isExtra(result))
						: undefined);
				if (!missing || nodes.some(node => mayRenderMissingText(node, missing))) {
					return null;
				}
				first ??= missing;
			}
			return first;
		});
	}

	/**
	 * The children that are not allowed, when each of the ways in which the branches are rendered has one, whatever the code
	 * renders whose output is not known: those that the content model has no place for (the two `p` of
	 * `<ul>{#if a}<p />{:else}<p />{/if}</ul>`), and those that a transparent element disallows (a `button` in an `a`).
	 */
	function findExtraInEveryBranch(): ContentModelResult[] {
		if (typeof contents === 'boolean' || !hasConditionalNode(el.ownerMLDocument)) {
			return [];
		}
		const patterns = getRenderPatterns(el)?.map(pattern => ({
			pattern,
			disallowed: getDisallowed(expandChildren(el, [...pattern], mode), options),
		}));
		if (
			!patterns ||
			withoutTransparentMode(() =>
				patterns.some(
					({ pattern, disallowed }) => disallowed.length === 0 && hasPlaceForAll(contents, pattern),
				),
			)
		) {
			return [];
		}
		return getFirstOfEachNode([
			...patterns.flatMap(({ disallowed }) => disallowed),
			...evaluatePatterns(
				patterns.map(({ pattern }) => [...pattern]),
				{ ...options, evaluateConditionalChildNodes: true },
			).filter(result => isExtra(result)),
		]);
	}

	/**
	 * What a pattern of the children has that `el` disallows as a transparent element. The components that are left out of
	 * the evaluation are asked too, for what is written in them.
	 */
	function getDisallowed(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		pattern: readonly ChildNode[],
		options: EvaluationOptions,
	): readonly ContentModelResult[] {
		if (typeof contents === 'boolean') {
			return [];
		}
		const children = pattern.filter(child => !isNotRendered(child) && !isBlankText(child));
		const left = readTransparentModel(contents, children, rules, specs, options, mode);
		if (!left) {
			return [];
		}
		const owner = getContentOwner(el, mode);
		return left.nodes.flatMap(child => {
			let result = disallowedChildren.get(child);
			if (result === undefined) {
				const { matched, not } =
					child.is(child.ELEMENT_NODE) && !isUnknownWrapper(child)
						? matches(left.condition, child, specs, mode, ignoresComponents)
						: { matched: true };
				result = matched
					? null
					: {
							type: 'TRANSPARENT_MODEL_DISALLOWS',
							scope: owner,
							query: left.condition,
							hint: { not: not ?? child, transparent: owner },
						};
				disallowedChildren.set(child, result);
			}
			return result ?? [];
		});
	}

	/** Whether a text that the node may render does for the missing child: the one that a `title` needs */
	function mayRenderMissingText(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		node: ChildNode,
		result: ContentModelResult,
	): boolean {
		return acceptsText(result.query, specs) && mayRenderUnknownChildren(node);
	}

	/** Whether the node, or one in it, is the missing child or may render it */
	function mayHaveMissingChild(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		node: ChildNode,
		result: ContentModelResult,
	): boolean {
		if (mayRenderUnknownElement(node) || mayRenderMissingText(node, result)) {
			return true;
		}
		return (
			!node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK) &&
			(matchesSelector(result.query, node, specs, 0, mode).matched.includes(node) ||
				(node.is(node.ELEMENT_NODE) &&
					getPureNodesOfBranches(node).some(child => mayHaveMissingChild(child, result))))
		);
	}

	function evaluatePatterns(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		given: readonly ChildNode[][],
		options: EvaluationOptions,
		evaluatedPatterns = given.length,
	): ContentModelResult[] {
		const expandedPatterns = given.map(children => expandChildren(el, children, mode));
		// Per pattern: a conditional branch without a component is evaluated as it is written
		const hasIgnoredComponents = expandedPatterns.map(expanded =>
			expanded.some(child => isIgnoredComponent(child)),
		);
		const childNodesPatterns = expandedPatterns.map(expanded => {
			const written = expanded
				.flatMap(child => [child, ...getExcludedNodes(child)])
				.filter(child => !isNotRendered(child) && !isIgnoredComponent(child));
			const children = hasTextOnly ? joinTexts(written) : written;
			return options.evaluateConditionalChildNodes
				? [...children]
				: children.filter(child => !isBlankText(child));
		});

		const evaluated: Evaluated = { nodes: new Set(), extra: new Set() };
		const results = childNodesPatterns.flatMap<ContentModelResult>((childNodes, index) => {
			const results = evaluate(childNodes, options, evaluatedPatterns, evaluated).filter(
				result =>
					// A text that is not told may be empty
					!(isExtra(result) && isUnknownText(result.scope)) &&
					(!isMissing(result) || !mayBeInAnotherRepetition(result, given[index] ?? [])),
			);
			// The components that are left out may render the child that is missing
			return hasIgnoredComponents[index] || !isMissingWithoutUnknownText(childNodes, options, evaluatedPatterns)
				? results.filter(result => !isMissing(result))
				: results;
		});
		return [
			...results,
			...getFirstOfEachNode(expandedPatterns.flatMap(expanded => getDisallowed(expanded, options))),
		];
	}

	/** Whether a child is missing as well when the texts that are not told are empty (`{a}` in `<details>{a}<summary>`) */
	function isMissingWithoutUnknownText(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		childNodes: readonly ChildNode[],
		options: EvaluationOptions,
		evaluatedPatterns: number,
	): boolean {
		const others = childNodes.filter(child => !isUnknownText(child));
		return (
			others.length === childNodes.length ||
			withoutTransparentMode(() => evaluate(others, options, evaluatedPatterns).some(result => isMissing(result)))
		);
	}

	/**
	 * What the content of a `<template v-if>` has that the model excludes at any depth: the `a` in
	 * `<button><template v-if="a"><a href="/">`. The rest of a branch is not read, but this has no place in any render that
	 * has the branch, so it is a child beside the `template`, which any entry accepts.
	 */
	function getExcludedNodes(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		child: ChildNode,
	): readonly ChildNode[] {
		if (typeof contents === 'boolean' || !child.is(child.ELEMENT_NODE) || !standsForBranch(child)) {
			return [];
		}
		queries ??= getQueries(contents);
		return [...child.childNodes].flatMap(node => {
			if (standsForBranch(node)) {
				return getExcludedNodes(node);
			}
			return node.is(node.ELEMENT_NODE) &&
				queries?.some(query => isExcluded(query, node, specs, mode, ignoresComponents))
				? [node]
				: [];
		});
	}

	/** Whether a loop has the missing child in a branch that the pattern does not have */
	function mayBeInAnotherRepetition(
		result: ContentModelResult,
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		pattern: readonly ChildNode[],
	): boolean {
		nodesOfLoops ??= getNodesOfLoops(el);
		const nodes = new Set(pattern);
		return nodesOfLoops.some(
			node => !nodes.has(node) && matchesSelector(result.query, node, specs, 0, mode).matched.includes(node),
		);
	}

	function evaluate(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		childNodes: readonly ChildNode[],
		options: EvaluationOptions,
		evaluatedPatterns: number,
		evaluated?: Evaluated,
	): ContentModelResult[] {
		if (contents === false) {
			if (childNodes.length > 0) {
				return [
					{
						type: 'NOTHING',
						scope: el,
						query: ':not(*)',
						hint: {},
					},
				];
			}
			return [
				{
					type: 'MATCHED',
					scope: el,
					query: '*',
					hint: {},
				},
			];
		}
		if (contents === true) {
			// Allows all elements
			return [
				{
					type: 'MATCHED',
					scope: el,
					query: '*',
					hint: {},
				},
			];
		}

		// A transparent entry takes the children whatever is in them. To look through them for it would read what is nested in
		// transparent elements once more for each of these
		const patterns = contents.some(entry => isTransparent(entry))
			? [childNodes]
			: representTransparentNodes(childNodes, rules, specs, options, mode, evaluatedPatterns);

		return patterns.map(nodes => {
			const result = evaluateModel(contents, nodes, options);
			const extra =
				evaluated && isExtra(result) && evaluated.extra.has(result.scope)
					? findExtraOfPattern(contents, nodes, options, evaluated)
					: result;
			if (evaluated) {
				if (extra && isExtra(extra)) {
					evaluated.extra.add(extra.scope);
				}
				for (const node of nodes) {
					evaluated.nodes.add(node);
				}
			}
			return extra ?? result;
		});
	}

	function evaluateModel(
		contents: Exclude<ReadonlyDeep<ContentModel['contents']>, boolean>,
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		nodes: readonly ChildNode[],
		options: EvaluationOptions,
	): ContentModelResult {
		const result = order(contents, nodes, rules, specs, options, 0, mode);
		return {
			type: result.type,
			scope:
				result.type === 'MISSING_NODE_REQUIRED' || result.type === 'MISSING_NODE_ONE_OR_MORE'
					? el
					: (result.unmatched[0] ?? el),
			query: result.query,
			hint: result.hint,
		};
	}

	/**
	 * What a pattern has no place for of its own, when the first such child of it is one of another pattern as well: only the
	 * first is told of each, which would hide the `summary` in `<div><li />{#if a}<b />{:else}<summary />{/if}</div>`. The
	 * children of the other patterns that no entry takes, with what they hold, are left out for it.
	 *
	 * @returns The result for a child that no other pattern has, or `null` when there is none
	 */
	function findExtraOfPattern(
		contents: Exclude<ReadonlyDeep<ContentModel['contents']>, boolean>,
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		nodes: readonly ChildNode[],
		options: EvaluationOptions,
		{ nodes: nodesOfOthers }: Evaluated,
	): ContentModelResult | null {
		const all = new Set(nodes);
		const left = new Set<ChildNode>();
		for (const node of nodes) {
			let parent = node.parentNode;
			while (parent && parent !== el && !all.has(parent as ChildNode)) {
				parent = parent.parentNode;
			}
			const isInLeftOut = parent && parent !== el && !left.has(parent as ChildNode);
			if (!isInLeftOut && !(nodesOfOthers.has(node) && !isTaken(contents, node))) {
				left.add(node);
			}
		}
		const result = evaluateModel(contents, [...left], options);
		return isExtra(result) && !nodesOfOthers.has(result.scope) ? result : null;
	}

	/** Whether an entry of the content model takes the child, wherever it is */
	function isTaken(
		contents: Exclude<ReadonlyDeep<ContentModel['contents']>, boolean>,
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		child: ChildNode,
	): boolean {
		let taken = takenChildren.get(child);
		if (taken === undefined) {
			queries ??= getQueries(contents);
			taken = queries.some(query =>
				matchesSelector(query, child, specs, 0, mode, ignoresComponents).matched.includes(child),
			);
			takenChildren.set(child, taken);
		}
		return taken;
	}
}

/** What the patterns of the children have that are evaluated before one */
type Evaluated = {
	readonly nodes: Set<ChildNode>;
	/** Those that have been told to have no place */
	readonly extra: Set<ChildNode>;
};

/** The results without those for a node that one before them is for: a node may be in several patterns of the children */
function getFirstOfEachNode(results: readonly ContentModelResult[]): ContentModelResult[] {
	const nodes = new Set<ChildNode>();
	return results.filter(({ hint, scope }) => {
		const node = hint.not ?? scope;
		const isFirst = !nodes.has(node);
		nodes.add(node);
		return isFirst;
	});
}

/** Whether the document has a conditional that {@link standsForBranch}, by the document. */
const conditionalNodes = new WeakMap<Document, boolean>();

/**
 * Whether a document has a conditional whose content is not among the children as they are written, so that most documents
 * are not read for one in every element.
 */
function hasConditionalNode(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	document: Document,
): boolean {
	let answer = conditionalNodes.get(document);
	if (answer === undefined) {
		answer = document.nodeList.some(
			node =>
				(node.is(node.ELEMENT_NODE) || node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK)) && standsForBranch(node),
		);
		conditionalNodes.set(document, answer);
	}
	return answer;
}

/**
 * Whether the violation is a child that is missing. It does not hold when something among the children may render that
 * child: a component that no pretender resolved, or a branch of a conditional block.
 *
 * An element that the content model does not take holds whatever a component renders (`<div>` in
 * `<ul><Item /><div></div></ul>`, the second `<title>` in `<head><Meta /><title /><title /></head>`): `order` reports it
 * only after it has consumed every entry that it can, and a component adds nodes without moving or removing the ones
 * that are written. The order is not reported either: when the elements are out of order the
 * entry that comes first is missing, which a component may render (`<dl><Term /><dd></dd></dl>`).
 */
function isMissing(result: ContentModelResult): boolean {
	return result.type === 'MISSING_NODE_REQUIRED' || result.type === 'MISSING_NODE_ONE_OR_MORE';
}

function isMatched(result: ContentModelResult): boolean {
	return result.type === 'MATCHED' || result.type === 'MATCHED_ZERO';
}

/** Whether the violation is a child that the content model has no place for. */
function isExtra(result: ContentModelResult): boolean {
	return result.type === 'UNEXPECTED_EXTRA_NODE';
}

/** Whether a child is a text of white space alone, which a content model does not see, or code that renders one (`{' '}`) */
function isBlankText(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	child: ChildNode,
): boolean {
	const text = getTextOfEveryRender(child);
	return text !== null && isInterElementWhitespace(text);
}

/** Whether a child is code whose output the markup does not tell (`{name}`, `<%= name %>`) */
function isUnknownCode(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	child: ChildNode,
): boolean {
	return child.is(child.MARKUPLINT_PREPROCESSOR_BLOCK) && child.isUnread && getTextOfEveryRender(child) === null;
}

/**
 * The children of an element that has text only, with each run of texts and code taken for one of them: what the code
 * renders there is text, which the DOM makes one text of with the text beside it. The code stands for the run, as its
 * text is not known.
 *
 * @see https://html.spec.whatwg.org/multipage/dom.html#text-content
 * > Text, in the context of content models, means either nothing, or Text nodes.
 */
function joinTexts(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	children: readonly ChildNode[],
): ChildNode[] {
	const joined: ChildNode[] = [];
	for (const child of children) {
		const previous = joined.at(-1);
		if (!previous || previous.is(previous.ELEMENT_NODE) || child.is(child.ELEMENT_NODE)) {
			joined.push(child);
		} else if (previous.is(previous.TEXT_NODE) && !child.is(child.TEXT_NODE)) {
			joined[joined.length - 1] = child;
		}
	}
	return joined;
}
