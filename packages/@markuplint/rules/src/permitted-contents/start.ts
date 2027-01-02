import type {
	ChildNode,
	ContentModelResult,
	Contents,
	Document,
	Element,
	EvaluationOptions,
	Mode,
	Specs,
	TagRule,
} from './types.js';
import type { ContentModel } from '@markuplint/ml-spec';
import type { ReadonlyDeep } from 'type-fest';

import { getRenderedParts, isUnknownWrapper } from '@markuplint/ml-core';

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

import { chooseContents, isTakenByAnyModel } from './choose-contents.js';
import { findTagRule, getModeOfChild, resolveContentModelsOfChild } from './content-model.js';
import { createEntryReader, fits } from './fits.js';
import { acceptsText, isExcluded, matchesSelector } from './matches-selector.js';
import { order } from './order.js';
import { readTransparentModel } from './read-transparent-model.js';
import { getRenders, getRepetitions } from './repetitions.js';
import { mayBeTransparent, representTransparentNodes, withoutTransparentMode } from './represent-transparent-nodes.js';
import { expandChildren, getContentOwner, getSlotContent } from './slot-content.js';
import {
	getQueries,
	isBlankText,
	isMatched,
	isNotRendered,
	isTextOnly,
	isShadowTree,
	isTransparent,
	isUnknownCode,
	joinTexts,
	matches,
} from './utils.js';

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
 * A content model that has a transparent entry in a `choice` stands for several, and the children tell which of them the element
 * has: so each pattern of the children is evaluated by the one that is chosen for it (`chooseContents`).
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
	givenOptions: EvaluationOptions,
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

	let nodesOfLoops: readonly ChildNode[] | null = null;
	const readModels = new Map<Contents, ReadModel>();

	if (contentIsReplacedByAttr(el)) {
		// An attribute gives other content in the place of the children: markup that is not known, or a text
		return contentIsReplacedByAttr(el, 'element') && options.ignoreHasMutableChildren
			? []
			: evaluatePatterns([[]], options).filter(result => !isMissing(result) || !acceptsText(result.query, specs));
	}

	let found = evaluatePatterns(givenPatterns, options).filter(
		result =>
			!(el.isCutByBranch && isMissing(result)) && !mayBeApart(result.scope, el, ({ localName }) => localName),
	);
	if (hasOpaqueBranches || hasUnknownCode) {
		for (const isInBranch of [true, false]) {
			const isAsked = (result: ContentModelResult) =>
				isExtra(result) && isInOpaqueBranch(result.hint.not ?? result.scope) === isInBranch;
			if (found.some(result => isAsked(result)) && !mayHaveExtraNode(isInBranch)) {
				found = found.filter(result => !isAsked(result));
			}
		}
	}
	if (hasOpaqueBranches && found.some(result => isMissing(result))) {
		const isMissingInEveryBranch = readEveryBranch();
		found = found.filter(result => !isMissing(result) || isMissingInEveryBranch(result));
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
	 *
	 * One render with a child too many is enough (`<h1 />{#if a}<h1 />{/if}` where one `h1` is allowed). But what a branch has
	 * that has no place even by itself is told only when every render has such a child. Otherwise it is left out here, as the
	 * children beside it are right: the `h1` of `{#if a}<p />{/if}<h1 />`, and of `{#if a}<h1 />{:else}<p />{/if}`, whose
	 * second block is left over because each branch counts for a node.
	 *
	 * @param isInBranch - Whether the child is one in an element that stands for a branch (`<template v-if>`), which is found
	 *   only when the element disallows it at any depth: such a child is told when one render has it
	 */
	function mayHaveExtraNode(isInBranch: boolean): boolean {
		if (typeof contents === 'boolean') {
			return !contents;
		}
		const patterns = hasOpaqueBranches ? (getRenderPatterns(el) ?? getKnownParts(el)) : givenPatterns;
		const written = new Set(children);
		const hasPlace = (pattern: readonly ChildNode[]) =>
			hasPlaceForAll(choose(contents, readChildren(pattern), options), pattern);
		return withoutTransparentMode(() => {
			const extra = patterns.filter(pattern => !hasPlace(pattern));
			return (
				extra.length > 0 &&
				(isInBranch ||
					extra.length === patterns.length ||
					extra.some(pattern => {
						const others = pattern.filter(node => written.has(node) || hasPlace([node]));
						return others.length === pattern.length || !hasPlace(others);
					}))
			);
		});
	}

	/**
	 * Whether a component that is left out ({@link isIgnoredComponent}) has a tag rule, which may make it transparent: then
	 * what it has is a child of `el` (`representTransparentNodes`).
	 */
	function mayPassItsContent(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		child: ChildNode,
	): boolean {
		return child.is(child.ELEMENT_NODE) && !isUnknownWrapper(child) && !!findTagRule(child, rules);
	}

	/** Whether the node is in an element that stands for a branch, in `el` */
	function isInOpaqueBranch(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		node: ChildNode,
	): boolean {
		for (let parent = node.parentElement; parent && parent !== el; parent = parent.parentElement) {
			if (standsForBranch(parent)) {
				return true;
			}
		}
		return false;
	}

	/** The model that `el` has when a pattern of its children is rendered, which is given as `expandChildren` gives it */
	function choose(
		contents: Contents,
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		expanded: readonly ChildNode[],
		options: EvaluationOptions,
		evaluatedPatterns = 1,
	): Contents {
		return chooseContents(contents, el, expanded, rules, specs, options, mode, evaluatedPatterns);
	}

	/**
	 * The children of a pattern as they are in the output. A `template` that is the shadow tree of the element is one only for a
	 * content model that names it (`template[shadowrootmode]`), as it is no child in the DOM.
	 */
	function readChildren(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		pattern: readonly ChildNode[],
	): readonly ChildNode[] {
		const nodes = expandChildren(el, [...pattern], mode);
		if (!nodes.some(node => isShadowTree(node))) {
			return nodes;
		}
		const isNamed =
			typeof contents !== 'boolean' && getQueries(contents).some(query => /\btemplate\b/iu.test(query));
		return isNamed ? nodes : nodes.filter(node => !isShadowTree(node));
	}

	/** What is read once of a model for all the patterns of the children */
	function getReadModel(model: Contents): ReadModel {
		let read = readModels.get(model);
		if (!read) {
			read = {
				hasTextOnly: isTextOnly(model),
				queries: getQueries(model),
				disallowedChildren: new Map(),
				takenChildren: new Map(),
			};
			readModels.set(model, read);
		}
		return read;
	}

	/** Whether the content model has a place for every child that the markup tells of a render */
	function hasPlaceForAll(
		model: Contents,
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		pattern: readonly ChildNode[],
	): boolean {
		const nodes = readChildren(pattern).filter(
			child =>
				!isNotRendered(child) &&
				(!isIgnoredComponent(child) || mayPassItsContent(child)) &&
				!(child.is(child.MARKUPLINT_PREPROCESSOR_BLOCK) && getTextOfEveryRender(child) === null) &&
				!isBlankText(child),
		);
		return (
			representTransparentNodes(nodes, rules, specs, options, mode).every(represented =>
				fits(model, represented, specs, mode, ignoresComponents),
			) && !nodes.some(child => hasExtraInEveryBranch(model, child))
		);
	}

	/**
	 * Whether the content model has no place for what a transparent element puts in `el`, in any way that the branches in it
	 * are rendered: the two `div` of `<p><ins>{#if a}<div />{:else}<div />{/if}</ins></p>`.
	 */
	function hasExtraInEveryBranch(
		model: Contents,
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		child: ChildNode,
	): boolean {
		if (!child.is(child.ELEMENT_NODE) || getSlotContent(child, mode)) {
			return false;
		}
		const modeOfChild = getModeOfChild(child, rules, mode);
		const models = resolveContentModelsOfChild(child, rules, modeOfChild);
		const contentsOfChild = models[Math.min(options.modelOfChild ?? 0, models.length - 1)];
		if (!contentsOfChild || typeof contentsOfChild === 'boolean' || !mayBeTransparent(contentsOfChild)) {
			return false;
		}
		const patterns = getRenderPatterns(child);
		if (!patterns) {
			return false;
		}
		return !patterns.some(pattern => {
			const modelOfChild = chooseContents(
				contentsOfChild,
				child,
				pattern,
				rules,
				specs,
				options,
				modeOfChild,
				patterns.length,
			);
			if (!modelOfChild.some(entry => isTransparent(entry))) {
				return true;
			}
			// The element takes these itself: the `source` of a `video`
			const { queries } = getReadModel(modelOfChild);
			return hasPlaceForAll(
				model,
				pattern.filter(
					node =>
						!queries.some(query =>
							matchesSelector(query, node, specs, 0, modeOfChild).matched.includes(node),
						),
				),
			);
		});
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
					hasPlaceForAll(choose(contents, readChildren(pattern), options), pattern)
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
		const patterns = getRenderPatterns(el)?.map((pattern, _, { length }) => {
			const expanded = readChildren(pattern);
			const model = choose(contents, expanded, options, length);
			return {
				pattern,
				model,
				disallowed: getDisallowed(model, expanded, options),
			};
		});
		if (
			!patterns ||
			withoutTransparentMode(() =>
				patterns.some(
					({ pattern, model, disallowed }) => disallowed.length === 0 && hasPlaceForAll(model, pattern),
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
		model: Contents,
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		pattern: readonly ChildNode[],
		options: EvaluationOptions,
	): readonly ContentModelResult[] {
		const children = pattern.filter(child => !isNotRendered(child) && !isBlankText(child));
		const left = readTransparentModel(model, children, rules, specs, options, mode);
		if (!left) {
			return [];
		}
		const owner = getContentOwner(el, mode);
		const { disallowedChildren } = getReadModel(model);
		return left.nodes.flatMap(child => {
			let result = disallowedChildren.get(child);
			if (result === undefined) {
				const condition = left.conditionOf(child);
				const { matched, not } =
					child.is(child.ELEMENT_NODE) && !isUnknownWrapper(child)
						? matches(condition, child, specs, mode, ignoresComponents)
						: { matched: true };
				result = matched
					? null
					: {
							type: 'TRANSPARENT_MODEL_DISALLOWS',
							scope: owner,
							query: condition,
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
		given: readonly (readonly ChildNode[])[],
		options: EvaluationOptions,
		evaluatedPatterns = given.length,
	): ContentModelResult[] {
		const expandedPatterns = given.map(children => readChildren(children));
		// Per pattern: a conditional branch without a component is evaluated as it is written
		const hasIgnoredComponents = expandedPatterns.map(expanded =>
			expanded.some(child => isIgnoredComponent(child)),
		);
		const models = expandedPatterns.map(expanded =>
			typeof contents === 'boolean' ? contents : choose(contents, expanded, options, evaluatedPatterns),
		);
		const childNodesPatterns = expandedPatterns.map((expanded, index) =>
			getEvaluatedNodes(models[index]!, expanded, options),
		);

		const evaluated: Evaluated = { nodes: new Set(), extra: new Set() };
		const results = childNodesPatterns.flatMap<ContentModelResult>((childNodes, index) => {
			const results = evaluate(
				models[index]!,
				expandedPatterns[index]!,
				childNodes,
				options,
				evaluatedPatterns,
				evaluated,
			).filter(
				result =>
					// A text that is not told may be empty
					!(isExtra(result) && isUnknownText(result.scope)) &&
					(!isMissing(result) || !mayBeInAnotherRepetition(result, given[index] ?? [])),
			);
			// The components that are left out may render the child that is missing
			return hasIgnoredComponents[index] ||
				!isMissingWithoutUnknownText(expandedPatterns[index]!, options, evaluatedPatterns)
				? results.filter(result => !isMissing(result))
				: results;
		});
		return [
			...results,
			...getFirstOfEachNode(
				expandedPatterns.flatMap((expanded, index) => {
					const model = models[index]!;
					return typeof model === 'boolean' ? [] : getDisallowed(model, expanded, options);
				}),
			),
		];
	}

	/** The nodes of a pattern of the children that a model is evaluated for */
	function getEvaluatedNodes(
		model: Contents | boolean,
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		expanded: readonly ChildNode[],
		options: EvaluationOptions,
	): readonly ChildNode[] {
		const hasTextOnly = typeof model !== 'boolean' && getReadModel(model).hasTextOnly;
		// What a transparent entry takes is not looked through, and the texts of an element are read as one
		const isLookedThrough =
			typeof model !== 'boolean' && !hasTextOnly && !model.some(entry => isTransparent(entry));
		const written = expanded
			.flatMap(child => [child, ...getExcludedNodes(model, child)])
			.filter(
				child =>
					!isNotRendered(child) &&
					(!isIgnoredComponent(child) || (isLookedThrough && mayPassItsContent(child))),
			);
		const children = hasTextOnly ? joinTexts(written) : written;
		return options.evaluateConditionalChildNodes ? children : children.filter(child => !isBlankText(child));
	}

	/** Whether a child is missing as well when the texts that are not told are empty (`{a}` in `<details>{a}<summary>`) */
	function isMissingWithoutUnknownText(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		expanded: readonly ChildNode[],
		options: EvaluationOptions,
		evaluatedPatterns: number,
	): boolean {
		const others = expanded.filter(child => !isUnknownText(child));
		return (
			others.length === expanded.length ||
			withoutTransparentMode(() => {
				const model =
					typeof contents === 'boolean' ? contents : choose(contents, others, options, evaluatedPatterns);
				const nodes = getEvaluatedNodes(model, others, options);
				return evaluate(model, others, nodes, options, evaluatedPatterns).some(result => isMissing(result));
			})
		);
	}

	/**
	 * What the content of a `<template v-if>` has that the model excludes at any depth: the `a` in
	 * `<button><template v-if="a"><a href="/">`. The rest of a branch is not read, but this has no place in any render that
	 * has the branch, so it is a child beside the `template`, which any entry accepts.
	 */
	function getExcludedNodes(
		model: Contents | boolean,
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		child: ChildNode,
	): readonly ChildNode[] {
		if (typeof model === 'boolean' || !child.is(child.ELEMENT_NODE) || !standsForBranch(child)) {
			return [];
		}
		const { queries } = getReadModel(model);
		return [...child.childNodes].flatMap(node => {
			if (standsForBranch(node)) {
				return getExcludedNodes(model, node);
			}
			return node.is(node.ELEMENT_NODE) &&
				queries.some(query => isExcluded(query, node, specs, mode, ignoresComponents))
				? [node]
				: [];
		});
	}

	/**
	 * Whether another render of the element than the one that is written has what the content model takes. The one `mn`
	 * that a `map` renders in `mmultiscripts` is a pair of scripts, and the one of `{a && <mn />}` may not be there.
	 *
	 * The conditions are read only for a child that is missing from a model that repeats a group: elsewhere a child that
	 * is not there lacks nothing more. One that is left over is told when one way has it, and with
	 * `evaluateConditionalChildNodes` one that is missing as well, so only the loops count for those.
	 */
	function isTakenByAnotherRender(
		model: Contents,
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		nodes: readonly ChildNode[],
		result: ContentModelResult,
		options: EvaluationOptions,
	): boolean {
		const readsConditions =
			!options.evaluateConditionalChildNodes && isMissing(result) && model.some(entry => isRepeatedGroup(entry));
		if (!readsConditions && !getRepetitions(nodes, el)) {
			return false;
		}
		const renders = readsConditions ? getRenders(getRenderedParts(el), el) : [nodes];
		// The ways that are too many to read may have one that is right
		if (!renders) {
			return true;
		}
		return renders.some(render => {
			const written = (render === nodes ? nodes : getEvaluatedNodes(model, render, options)).filter(
				node => !isBlankText(node),
			);
			const repetitions = getRepetitions(written, el) ?? [];
			const { readSequence, reach } = createEntryReader(
				written,
				specs,
				mode,
				ignoresComponents,
				'none',
				repetitions,
			);
			return readSequence(model, reach([0])).has(written.length);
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

	/**
	 * @param model - The model that is chosen for the pattern
	 * @param expanded - A pattern of the children, as `expandChildren` gives it
	 * @param childNodes - The nodes of it that the model is evaluated for (`getEvaluatedNodes`)
	 */
	function evaluate(
		model: Contents | boolean,
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		expanded: readonly ChildNode[],
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		childNodes: readonly ChildNode[],
		options: EvaluationOptions,
		evaluatedPatterns: number,
		evaluated?: Evaluated,
	): ContentModelResult[] {
		if (model === false) {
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
		if (model === true) {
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
		let isMerged = false;
		const patterns = model.some(entry => isTransparent(entry))
			? [childNodes]
			: representTransparentNodes(childNodes, rules, specs, options, mode, evaluatedPatterns, () => {
					isMerged = true;
				});

		return patterns.map(nodes => {
			const found = evaluateModel(model, nodes, options);
			const result = isMerged
				? keepWhatMergedNodesTell(model, nodes, found)
				: tellWhatHasNoPlace(model, nodes, found);
			if (
				!isMatched(result) &&
				typeof contents !== 'boolean' &&
				(isTakenByAnotherBranch(model, nodes) ||
					// What a transparent entry disallows is about what a child holds, which no repetition changes
					(result.type !== 'TRANSPARENT_MODEL_DISALLOWS' &&
						isTakenByAnotherRender(model, nodes, result, options)) ||
					isTakenByAnyModel(contents, el, expanded, nodes, rules, specs, options, mode))
			) {
				return { type: 'MATCHED', scope: el, query: result.query, hint: {} };
			}
			const extra =
				evaluated && isExtra(result) && evaluated.extra.has(result.scope)
					? findExtraOfPattern(model, nodes, options, evaluated)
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

	/**
	 * Whether the model takes all the nodes by another branch of a `choice` than `order` goes on with: the first that takes
	 * some of them. A block is not asked for here, as {@link fits} gives it to any entry.
	 */
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	function isTakenByAnotherBranch(model: Contents, nodes: readonly ChildNode[]): boolean {
		return (
			!nodes.some(node => standsForBranch(node) || isUnknownCode(node)) &&
			fits(model, nodes, specs, mode, ignoresComponents, 'none')
		);
	}

	/**
	 * What holds of a pattern that has nodes that are not rendered together: a node that no entry takes has no place in any
	 * render, but one that is left over, or one that is missing between two others, may only be so because of the merge.
	 */
	function keepWhatMergedNodesTell(
		model: Contents,
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		nodes: readonly ChildNode[],
		result: ContentModelResult,
	): ContentModelResult {
		const extra = isExtra(result) ? nodes.find(node => !isTaken(model, node)) : undefined;
		if (extra) {
			return extra === result.scope ? result : { ...result, scope: extra, hint: {} };
		}
		return isMatched(result) ? result : { type: 'MATCHED', scope: el, query: result.query, hint: {} };
	}

	/**
	 * What `order` says of a model that repeats a group (a pair of scripts), when a node has no place in it: it says that
	 * the group lacks a node, for a `button` as for a script without its partner, as it tries to read the group from
	 * there. The node that the model cannot take, whatever else is rendered, is the one to tell of.
	 */
	function tellWhatHasNoPlace(
		model: Contents,
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		nodes: readonly ChildNode[],
		result: ContentModelResult,
	): ContentModelResult {
		if (!isMissing(result) || !model.some(entry => isRepeatedGroup(entry))) {
			return result;
		}
		const written = nodes.filter(node => !isBlankText(node));
		// Once the nodes up to one do not fit, no longer run of them does, so it is looked for by halves: each try reads
		// the nodes anew
		let fitting = 0;
		let end = written.length + 1;
		while (fitting + 1 < end) {
			const middle = Math.floor((fitting + end) / 2);
			if (fits(model, written.slice(0, middle), specs, mode, ignoresComponents)) {
				fitting = middle;
			} else {
				end = middle;
			}
		}
		const extra = written[fitting];
		return extra ? { type: 'UNEXPECTED_EXTRA_NODE', scope: extra, query: result.query, hint: {} } : result;
	}

	function evaluateModel(
		model: Contents,
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		nodes: readonly ChildNode[],
		options: EvaluationOptions,
	): ContentModelResult {
		const result = order(model, nodes, rules, specs, options, 0, mode);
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
		model: Contents,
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
			if (!isInLeftOut && !(nodesOfOthers.has(node) && !isTaken(model, node))) {
				left.add(node);
			}
		}
		const result = tellWhatHasNoPlace(model, [...left], evaluateModel(model, [...left], options));
		return isExtra(result) && !nodesOfOthers.has(result.scope) ? result : null;
	}

	/** Whether an entry of the content model takes the child, wherever it is */
	function isTaken(
		model: Contents,
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		child: ChildNode,
	): boolean {
		const { queries, takenChildren } = getReadModel(model);
		let taken = takenChildren.get(child);
		if (taken === undefined) {
			taken = queries.some(query =>
				matchesSelector(query, child, specs, 0, mode, ignoresComponents).matched.includes(child),
			);
			takenChildren.set(child, taken);
		}
		return taken;
	}
}

/** Whether the entry repeats a group of nodes that are all required in it */
function isRepeatedGroup(entry: Contents[number]): boolean {
	return (
		'zeroOrMore' in entry &&
		Array.isArray(entry.zeroOrMore) &&
		entry.zeroOrMore.every(part => typeof part === 'object' && 'require' in part)
	);
}

/** What is read of a content model, and of the children by it */
type ReadModel = {
	readonly hasTextOnly: boolean;
	readonly queries: readonly string[];
	/** What `getDisallowed` found for each child, which may be in many patterns */
	readonly disallowedChildren: Map<ChildNode, ContentModelResult | null>;
	/** What `isTaken` found for each child */
	readonly takenChildren: Map<ChildNode, boolean>;
};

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

/** Whether the violation is a child that the content model has no place for. */
function isExtra(result: ContentModelResult): boolean {
	return result.type === 'UNEXPECTED_EXTRA_NODE';
}
