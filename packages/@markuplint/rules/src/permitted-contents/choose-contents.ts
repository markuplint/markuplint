import type { ChildNode, Contents, Element, EvaluationOptions, Mode, Specs, TagRule, Unknown } from './types.js';

import { isUnknownWrapper } from '@markuplint/ml-core';

import { getTextOfEveryRender, isUnknownText } from '../helpers.js';
import { standsForBranch } from '../render-patterns.js';

import { hasUserTagRule } from './content-model.js';
import { fits } from './fits.js';
import { flattenTransparent } from './flatten-transparent.js';
import { acceptsText } from './matches-selector.js';
import { order } from './order.js';
import { readTransparentModel } from './read-transparent-model.js';
import { representTransparentNodes } from './represent-transparent-nodes.js';
import { getUnknownChildren } from './slot-content.js';
import { isBlankText, isMatched, isNotRendered, isTextOnly, isTransparent, joinTexts, matches } from './utils.js';

/** The most ways that the content of the `<template v-if>` among the children is read in */
const MAX_SEQUENCES = 64;

/**
 * Chooses the content model that an element has for its children among those that its model stands for
 * ({@link flattenTransparent}): which branch of a `choice` applies, and so whether the element is transparent, is told by the
 * children.
 *
 * It is the first that takes all of them. One without a transparent entry comes before one with it, as the element around does
 * not judge what it takes: when a branch allows a `div`, the `div` is valid in an element that is in a `span`. For the same
 * reason it is enough that it takes them in one of the ways that the branches in a transparent child are rendered; the others
 * are asked for by {@link isTakenByAnyModel}.
 *
 * What the markup does not tell (code, a block, a component that is ignored) makes no model fail: the others only have to
 * {@link fits | fit} the model. Among those with a transparent entry it is the one that leaves the least to that entry (the
 * `source` of a `video` to an entry for `source`), as that is what the element around judges, and the first of those that
 * leave as many. When no model takes them, it is
 * the first with a transparent entry that lacks no child, which then tells which child it disallows.
 *
 * @param contents - The content model definition
 * @param el - The element. Code in it may render children that are not among those given
 * @param children - The children in one of the ways that they are rendered
 * @param rules - User-defined tag rules
 * @param specs - The resolved spec data for content model lookups
 * @param options - Validation behavior options
 * @param mode - Whether we are evaluating the element's `'origin'` or `'pretended'` identity
 * @param evaluatedPatterns - See `representTransparentNodes`
 * @returns The model, whose transparent entry is at its top
 */
export function chooseContents(
	contents: Contents,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	children: readonly ChildNode[],
	rules: readonly TagRule[],
	specs: Specs,
	options: EvaluationOptions,
	mode: Mode,
	evaluatedPatterns = 1,
): Contents {
	const models = flattenTransparent(contents);
	if (models.length === 1) {
		return models[0]!;
	}
	const { transparentModels, otherModels } = divide(models);
	const { sequences, takes, countLeftToTransparent, lacksChild } = readChildren(
		el,
		children,
		rules,
		specs,
		options,
		mode,
	);
	let isMerged = false;
	const patterns = sequences.flatMap(nodes =>
		representTransparentNodes(nodes, rules, specs, options, mode, evaluatedPatterns, () => {
			isMerged = true;
		}),
	);
	const leftToTransparent = transparentModels.map(model => countLeftToTransparent(model));
	const least = Math.min(...leftToTransparent);
	return (
		// Merged patterns have nodes that are not rendered together, so they tell of no model that it does not take them
		otherModels.find(model => isMerged || patterns.some(nodes => takes(model, nodes))) ??
		(Number.isFinite(least) ? transparentModels[leftToTransparent.indexOf(least)] : undefined) ??
		transparentModels.find(model => !lacksChild(model)) ??
		models[0]!
	);
}

/**
 * Whether one of the models that a content model stands for takes the children in one of the ways that the branches in the
 * transparent ones among them are rendered. The model that is chosen may be another one ({@link chooseContents}).
 *
 * @param contents - The content model definition
 * @param el - The element
 * @param children - The children as they are given to {@link chooseContents}
 * @param represented - One of the patterns that `representTransparentNodes` gives for them
 * @param rules - User-defined tag rules
 * @param specs - The resolved spec data for content model lookups
 * @param options - Validation behavior options
 * @param mode - Whether we are evaluating the element's `'origin'` or `'pretended'` identity
 * @returns `false` when the content model has no choice of this kind
 */
export function isTakenByAnyModel(
	contents: Contents,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	children: readonly ChildNode[],
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	represented: readonly ChildNode[],
	rules: readonly TagRule[],
	specs: Specs,
	options: EvaluationOptions,
	mode: Mode,
): boolean {
	const models = flattenTransparent(contents);
	if (models.length === 1) {
		return false;
	}
	const { transparentModels, otherModels } = divide(models);
	const { takes, countLeftToTransparent } = readChildren(el, children, rules, specs, options, mode);
	return (
		otherModels.some(model => takes(model, represented)) ||
		transparentModels.some(model => Number.isFinite(countLeftToTransparent(model)))
	);
}

function divide(models: readonly Contents[]) {
	const transparentModels = models.filter(model => model.some(entry => isTransparent(entry)));
	return { transparentModels, otherModels: models.filter(model => !transparentModels.includes(model)) };
}

function readChildren(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	children: readonly ChildNode[],
	rules: readonly TagRule[],
	specs: Specs,
	options: EvaluationOptions,
	mode: Mode,
) {
	// The components are known by their names when a tag rule is written for the element, whatever the one around it has
	const ignoresComponents = !!options.ignoresUnresolvedComponents && !hasUserTagRule(el, rules, mode);
	const knownSequences = new Map<ChildNode, readonly (readonly ChildNode[])[]>();
	const rendered = getRendered(children);
	let unknown: Unknown = options.ignoreHasMutableChildren ? getUnknownChildren(el, mode) : 'none';
	/**
	 * The nodes that are known, with what is in a `<template v-if>` in its place, in each way that its branches are rendered: an
	 * element is evaluated once for all that such a `template` renders, so a model that takes one of the ways is not ruled out
	 */
	const sequences = readSequences(rendered);

	return { sequences, takes, countLeftToTransparent, lacksChild };

	/** Whether a model without a transparent entry takes the nodes */
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	function takes(model: Contents, nodes: readonly ChildNode[]): boolean {
		const given = getRendered(nodes);
		return takesKnown(
			model,
			(isTextOnly(model) ? joinTexts(given) : given).filter(child => isKnown(child)),
			getMoreUnknown(unknown, getUnknownOf(given)),
		);
	}

	/**
	 * How many of the children a model leaves to its transparent entry; `Infinity` when it does not take them all, or when the
	 * entry disallows one of them
	 */
	function countLeftToTransparent(model: Contents): number {
		const counts = sequences.map(nodes => {
			if (!takesKnown(model, nodes, unknown)) {
				return Number.POSITIVE_INFINITY;
			}
			const left = readTransparentModel(model, nodes, rules, specs, options, mode);
			// Its condition is asked of a `<template v-if>` as well, for what it holds
			const templates = rendered.filter(child => child.is(child.ELEMENT_NODE) && standsForBranch(child));
			const isAllowed =
				!!left &&
				[...left.nodes, ...templates].every(
					child =>
						!child.is(child.ELEMENT_NODE) ||
						matches(left.conditionOf(child), child, specs, mode, ignoresComponents).matched,
				);
			return isAllowed ? left.nodes.length : Number.POSITIVE_INFINITY;
		});
		return Math.min(...counts);
	}

	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	function takesKnown(model: Contents, nodes: readonly ChildNode[], unknown: Unknown): boolean {
		return (
			fits(model, nodes, specs, mode, ignoresComponents, unknown) ||
			// Children that are all known are taken as they are by a model without a choice: `order` does not ask for a missing text
			(unknown === 'none' && isMatched(order(model, nodes, rules, specs, options, 0, mode)))
		);
	}

	function lacksChild(model: Contents): boolean {
		return sequences.every(nodes => {
			const { type, query } = order(model, nodes, rules, specs, options, 0, mode);
			return (
				(type === 'MISSING_NODE_REQUIRED' || type === 'MISSING_NODE_ONE_OR_MORE') &&
				(unknown === 'none' || (unknown === 'text' && !acceptsText(query, specs)))
			);
		});
	}

	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	function isKnown(child: ChildNode): boolean {
		return !(
			standsForBranch(child) ||
			isUnknownWrapper(child) ||
			(child.is(child.MARKUPLINT_PREPROCESSOR_BLOCK) && getTextOfEveryRender(child) === null) ||
			(ignoresComponents && child.is(child.ELEMENT_NODE) && child.isUnresolvedComponent())
		);
	}

	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	function getUnknownOf(nodes: readonly ChildNode[]): Unknown {
		const others = nodes.filter(node => !isKnown(node));
		if (others.length === 0) {
			return 'none';
		}
		return others.every(node => isUnknownText(node)) ? 'text' : 'any';
	}

	/**
	 * What is not known among the nodes is left out of them, and `unknown` tells that there is some.
	 *
	 * @returns The sequences of nodes; with too many of them the content of a `template` is not known
	 */
	function readSequences(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		nodes: readonly ChildNode[],
	): readonly (readonly ChildNode[])[] {
		let sequences: readonly (readonly ChildNode[])[] = [[]];
		let run: ChildNode[] = [];
		const append = (alternatives: readonly (readonly ChildNode[])[]) => {
			sequences = sequences.flatMap(sequence => alternatives.map(alternative => [...sequence, ...alternative]));
		};
		for (const chain of getChains(nodes)) {
			const [node] = chain;
			if (chain.length === 1 && node && isKnown(node)) {
				run.push(node);
				continue;
			}
			const alternatives = chain.flatMap(node => readBranch(node));
			if (alternatives.length > 0 && !hasElse(chain)) {
				alternatives.push([]);
			}
			if (alternatives.length > 0 && sequences.length * alternatives.length <= MAX_SEQUENCES) {
				append([run]);
				append(alternatives);
				run = [];
			} else if (alternatives.length > 0) {
				unknown = 'any';
			}
		}
		append([run]);
		return sequences;
	}

	/** What a node of a chain is when it is rendered: the content of a `template` in its place. Each `template` is read once. */
	function readBranch(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		node: ChildNode,
	): readonly (readonly ChildNode[])[] {
		if (isKnown(node)) {
			return [[node]];
		}
		if (!node.is(node.ELEMENT_NODE) || !standsForBranch(node)) {
			unknown = getMoreUnknown(unknown, getUnknownOf([node]));
			return [];
		}
		let branches = knownSequences.get(node);
		if (!branches) {
			branches = node.alternativeChildNodes().flatMap(pattern => readSequences(getRendered([...pattern])));
			knownSequences.set(node, branches);
		}
		return branches;
	}
}

/**
 * The nodes, with those of a chain of `v-if`, `v-else-if` and `v-else` together: one of them is rendered. The patterns of the
 * children have a chain of elements as a choice of one already, but not one with a `<template>` in it.
 */
function getChains(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	nodes: readonly ChildNode[],
): readonly (readonly ChildNode[])[] {
	const chains: ChildNode[][] = [];
	let isInChain = false;
	for (const node of nodes) {
		const type = node.is(node.ELEMENT_NODE) ? node.blockBehavior?.type : undefined;
		if (isInChain && (type === 'if:elseif' || type === 'if:else')) {
			chains.at(-1)?.push(node);
		} else {
			chains.push([node]);
		}
		isInChain = type === 'if' || (isInChain && type === 'if:elseif');
	}
	return chains;
}

/** Whether one of the nodes of a chain is rendered in any case */
// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
function hasElse(chain: readonly ChildNode[]): boolean {
	const last = chain.at(-1);
	return !!last?.is(last.ELEMENT_NODE) && last.blockBehavior?.type === 'if:else';
}

// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
function getRendered(nodes: readonly ChildNode[]): readonly ChildNode[] {
	return nodes.filter(node => !isNotRendered(node) && !isBlankText(node));
}

function getMoreUnknown(a: Unknown, b: Unknown): Unknown {
	return a === 'any' || b === 'none' ? a : b;
}
