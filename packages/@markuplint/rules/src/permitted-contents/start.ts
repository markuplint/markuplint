import type { ChildNode, ContentModelResult, Element, Mode, Options, Specs, TagRule } from './types.js';
import type { ContentModel } from '@markuplint/ml-spec';
import type { ReadonlyDeep } from 'type-fest';

import { isUnknownWrapper } from '@markuplint/ml-core';
import { isInterElementWhitespace } from '@markuplint/selector';

import { getKnownTextOfCode, mayRenderUnknownChildren } from '../helpers.js';
import {
	getKnownParts,
	getNodesOfLoops,
	getPureNodesOfBranches,
	getRenderPatterns,
	hasFlatConditional,
	mayBeApart,
	standsForBranch,
} from '../render-patterns.js';

import { fits } from './fits.js';
import { isExcluded, matchesSelector } from './matches-selector.js';
import { order } from './order.js';
import { representTransparentNodes, withoutTransparentMode } from './represent-transparent-nodes.js';
import { expandChildren } from './slot-content.js';
import { getQueries, isNotRendered, isTextOnly } from './utils.js';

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
 * branch. In the same way, a child that the model has no place for is kept only when a render has one ({@link fits}).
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
 * @param contents - The content model definition: `false` for empty, `true` for any, or an array of patterns.
 * @param el - The parent element whose children are being validated.
 * @param specs - The resolved spec data for content model lookups.
 * @param options - Validation behavior options.
 * @param ignoreUnresolvedComponents - Whether to evaluate the children without the components that no pretender resolved.
 * @returns An array of content model results describing any violations found.
 */
export function start(
	contents: ReadonlyDeep<ContentModel['contents']>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	rules: readonly TagRule[],
	specs: Specs,
	options: Options,
	mode: Mode,
	ignoreUnresolvedComponents = false,
): ContentModelResult[] {
	const givenPatterns = (
		options.evaluateConditionalChildNodes ? el.conditionalChildNodes() : el.alternativeChildNodes()
	).map(childNodes => [...childNodes]);
	const children = [...el.childNodes];
	const hasOpaqueBranches =
		!options.evaluateConditionalChildNodes &&
		(children.some(child => standsForBranch(child)) || hasFlatConditional(el));
	const hasUnknownCode = children.some(child => isUnknownCode(child));
	// A model that is `false` does not allow a component either: what it renders may be anything
	const ignoresComponents = ignoreUnresolvedComponents && contents !== false && contents !== true;
	const isIgnoredComponent = (child: ChildNode) =>
		child.is(child.ELEMENT_NODE) &&
		((ignoresComponents && child.isUnresolvedComponent()) || (contents !== false && isUnknownWrapper(child)));

	const hasTextOnly = isTextOnly(contents);
	let nodesOfLoops: readonly ChildNode[] | null = null;
	let queries: readonly string[] | null = null;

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
	if (hasOpaqueBranches && !el.isCutByBranch && found.every(result => isMatched(result))) {
		const missing = findMissingInEveryBranch();
		return missing ? [missing] : found;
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
				!child.is(child.MARKUPLINT_PREPROCESSOR_BLOCK) &&
				!(child.is(child.TEXT_NODE) && isInterElementWhitespace(child.data)),
		);
		return representTransparentNodes(nodes, rules, specs, options, mode).every(represented =>
			fits(contents, represented.nodes, specs, mode),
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
		if (nodes.some(child => mayRenderUnknownChildren(child))) {
			return () => false;
		}
		if (!getRenderPatterns(el)) {
			return result => !nodes.some(node => mayHaveMissingChild(node, result));
		}
		const isMissingInAll = findMissingInEveryBranch() !== null;
		return () => isMissingInAll;
	}

	/**
	 * What the first of the ways lacks in which the branches are rendered, when each of them lacks a child. A child that has
	 * a place, but that is not allowed, lacks what has to be with it: the text in `<ruby>a<rt>b</rt>c</ruby>` an `rt`.
	 */
	function findMissingInEveryBranch(): ContentModelResult | null {
		const patterns = getRenderPatterns(el);
		if (!patterns || getPureNodesOfBranches(el).some(child => mayRenderUnknownChildren(child))) {
			return null;
		}
		return withoutTransparentMode(() => {
			let first: ContentModelResult | null = null;
			for (const pattern of patterns) {
				const results = evaluatePatterns([[...pattern]], { ...options, evaluateConditionalChildNodes: true });
				const missing =
					results.find(result => isMissing(result)) ??
					(typeof contents !== 'boolean' &&
					results.some(result => isExtra(result)) &&
					hasPlaceForAll(contents, pattern)
						? results.find(result => isExtra(result))
						: undefined);
				if (!missing) {
					return null;
				}
				first ??= missing;
			}
			return first;
		});
	}

	/** Whether the node, or one in it, is the missing child or may render it */
	function mayHaveMissingChild(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		node: ChildNode,
		result: ContentModelResult,
	): boolean {
		if (mayRenderUnknownChildren(node)) {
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
		options: Options,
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
				: children.filter(child => !(child.is(child.TEXT_NODE) && isInterElementWhitespace(child.data)));
		});

		return childNodesPatterns.flatMap<ContentModelResult>((childNodes, index) => {
			const results = evaluate(childNodes, options).filter(
				result => !isMissing(result) || !mayBeInAnotherRepetition(result, given[index] ?? []),
			);
			// The components that are left out may render the child that is missing
			return hasIgnoredComponents[index] ? results.filter(result => !isMissing(result)) : results;
		});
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
			return node.is(node.ELEMENT_NODE) && queries?.some(query => isExcluded(query, node, specs, mode))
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
		return nodesOfLoops.some(
			node =>
				!pattern.includes(node) && matchesSelector(result.query, node, specs, 0, mode).matched.includes(node),
		);
	}

	function evaluate(childNodes: readonly ChildNode[], options: Options): ContentModelResult[] {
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

		const patterns = representTransparentNodes(childNodes, rules, specs, options, mode);

		return patterns.flatMap(({ nodes, errors }) => {
			const result = order(contents, nodes, rules, specs, options, 0, mode);

			return [
				{
					type: result.type,
					scope:
						result.type === 'MISSING_NODE_REQUIRED' || result.type === 'MISSING_NODE_ONE_OR_MORE'
							? el
							: (result.unmatched[0] ?? el),
					query: result.query,
					hint: result.hint,
				},
				...errors.map(error => ({
					type: error.type,
					scope: error.unmatched[0] ?? el,
					query: error.query,
					hint: error.hint,
				})),
			];
		});
	}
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

/** Whether a child is code whose output the markup does not tell (`{name}`, `<%= name %>`) */
function isUnknownCode(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	child: ChildNode,
): boolean {
	return child.is(child.MARKUPLINT_PREPROCESSOR_BLOCK) && child.isUnread && getKnownTextOfCode(child) === null;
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
