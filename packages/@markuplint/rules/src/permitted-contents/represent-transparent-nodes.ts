import type { ChildNode, Element, Mode, Options, Result, Specs, TagRule } from './types.js';

import { isUnknownWrapper } from '@markuplint/ml-core';
import { isInterElementWhitespace } from '@markuplint/selector';

import { standsForBranch } from '../render-patterns.js';

import { resolveContentModel } from './content-model.js';
import { cmLog } from './debug.js';
import { order } from './order.js';
import { expandChildren, getContentOwner, getSlotContent } from './slot-content.js';
import { Collection, isNotRendered, isTransparent, matches } from './utils.js';

/**
 * The children of the transparent elements that have been looked through: they are judged as children of the element around.
 * Each of them counts once, and the messages and the debug output tell them from the children that the element around has
 * itself.
 */
export const transparentMode = new Map<ChildNode, true>();

/**
 * The transparent elements whose children are all in {@link transparentMode}. A child counts once, so to look through
 * the element again gives nothing. The patterns of an element, and of each transparent element in it, multiply, and
 * each of them would look again.
 */
const lookedThrough = new Set<ChildNode>();

/** Forgets the nodes that are tracked, before another element is evaluated. */
export function clearTransparentMode(): void {
	transparentMode.clear();
	lookedThrough.clear();
}

/**
 * Evaluates children that have been evaluated already, in another pattern: without the nodes that were tracked before
 * it ({@link transparentMode} makes a node of a transparent element count only once), and leaving them as they were.
 *
 * @param evaluate - What evaluates them
 * @returns What `evaluate` returns
 */
export function withoutTransparentMode<R>(evaluate: () => R): R {
	const tracked = [...transparentMode.keys()];
	const looked = [...lookedThrough];
	clearTransparentMode();
	try {
		return evaluate();
	} finally {
		clearTransparentMode();
		track(tracked, looked);
	}
}

function track(tracked: readonly ChildNode[], looked: readonly ChildNode[]): void {
	for (const node of tracked) {
		transparentMode.set(node, true);
	}
	for (const node of looked) {
		lookedThrough.add(node);
	}
}

/**
 * Represents a possible resolution of transparent content model nodes,
 * containing the flattened list of child nodes to validate and any
 * errors detected during transparent model resolution.
 */
type TransparentNode = {
	nodes: ChildNode[];
	errors: Result[];
};

/**
 * What {@link getParentErrors} has found for an element, with what decides it besides the element. The tag rules are not
 * among that: `cachedSpecs` of `content-model.ts` gives one `specs` for each content of the rules. Nor is
 * `ignoreHasMutableChildren`, which is not read here.
 */
type ParentErrors = {
	readonly mode: Mode;
	readonly specs: Specs;
	readonly evaluateConditionalChildNodes: boolean;
	readonly errors: readonly Result[];
	/** The nodes that {@link transparentMode} had once the errors were found */
	readonly tracked: readonly ChildNode[];
	/** The elements that {@link lookedThrough} had then */
	readonly looked: readonly ChildNode[];
};

/**
 * What is wrong in the elements of a document, for {@link withTransparentCache}. It is for one run of the rule only: the
 * rules are run twice on a document that has an undecided selector in its configuration, each time with other settings
 * of its nodes.
 */
export type TransparentCache = WeakMap<Element, ParentErrors[]>;

let currentCache: TransparentCache | null = null;

/**
 * Keeps what is wrong in a parent while `evaluate` runs, and takes it from what was kept before in the same cache.
 *
 * Each element takes over the errors of its parent, and so on up to the root. Without the cache they are found again for
 * every element, and the condition of `a`, `audio`, `canvas` and `video` looks at all descendants (`:has()`), so the time
 * grows with the cube of the depth.
 *
 * `evaluate` is not async: the cache is that of one document, and the evaluation of another one may come between.
 *
 * @template R - What `evaluate` returns
 * @param cache - The cache of the document in this run of the rule
 * @param evaluate - What evaluates an element of the document
 * @returns What `evaluate` returns
 */
export function withTransparentCache<R>(cache: TransparentCache, evaluate: () => R): R {
	const previous = currentCache;
	currentCache = cache;
	try {
		return evaluate();
	} finally {
		currentCache = previous;
	}
}

/**
 * The errors of the transparent elements from the root to `parentElement`, and of those that they are looked through to.
 *
 * They do not depend on which child asks, but on the nodes that are tracked already ({@link transparentMode} and
 * {@link lookedThrough}), so they are kept only when there are none at the start. To find them also tracks nodes, the same
 * for every child, which has to be done when they are taken from the cache too. Otherwise the elements are looked through
 * again for the child: the errors of its ancestors are added once more on each level, and are given again where the
 * children are evaluated for another content model that the element may have (`contentModel`), which takes them for what
 * both models disallow.
 *
 * The elements are evaluated in a loop, the outermost first. If the evaluation of each one called that of its parent, the
 * stack would run out in a document that is nested deeply but that the parser can read, and the `RangeError` ends the run
 * for every file (`isFatalError`).
 */
function getParentErrors(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	parentElement: Element,
	rules: readonly TagRule[],
	specs: Specs,
	options: Options,
	mode: Mode,
): readonly Result[] {
	const { evaluateConditionalChildNodes } = options;
	const cache = transparentMode.size > 0 || lookedThrough.size > 0 ? null : currentCache;

	const elements: Element[] = [];
	let errors: readonly Result[] = [];
	for (let el: Element | null = parentElement; el; el = getParent(el, mode)) {
		const known = cache
			?.get(el)
			?.find(
				entry =>
					entry.mode === mode &&
					entry.specs === specs &&
					entry.evaluateConditionalChildNodes === evaluateConditionalChildNodes,
			);
		if (known) {
			track(known.tracked, known.looked);
			errors = known.errors;
			break;
		}
		elements.push(el);
	}

	for (const el of elements.toReversed()) {
		errors = representInParent([el], errors, rules, specs, options, mode).flatMap(node => node.errors);
		if (cache) {
			const entries = cache.get(el) ?? [];
			entries.push({
				mode,
				specs,
				evaluateConditionalChildNodes,
				errors,
				tracked: [...transparentMode.keys()],
				looked: [...lookedThrough],
			});
			cache.set(el, entries);
		}
	}
	return errors;
}

/**
 * The element whose content model a node is validated against. In the mode `origin`, it is the parent as it is written. In
 * the mode `pretended`, it is the parent in the output (`MLNode#treeParentElement`): for a child of a component, the
 * element that the component renders it in. What is at the top of a `template` has none there, and is validated against
 * the `template`.
 */
function getParent(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: ChildNode,
	mode: Mode,
): Element | null {
	return (mode === 'pretended' ? node.treeParentElement : null) ?? node.parentElement;
}

/**
 * Maximum number of patterns to generate before falling back to a
 * conservative all-children-merged approach. Prevents exponential
 * blowup when many conditional transparent elements are siblings.
 *
 * ### Rationale
 *
 * When N transparent elements each have K conditional branches (e.g.,
 * `{#if}`/`{:else}`), the exact cross-product yields K^N patterns.
 * With K=2 and N=10, this is 2^10 = 1024 — still manageable.
 * At N=11 (2^11 = 2048) the cap triggers, switching to a
 * conservative fallback that merges all branch children into every
 * pattern. This keeps runtime linear while covering most real-world
 * conditional structures.
 *
 * ### Fallback precision
 *
 * When the cap is exceeded, the fallback produces an
 * **over-approximation**: all children from all branches are included
 * in every pattern. This may cause false negatives (valid violations
 * go undetected because the merged pattern appears to satisfy the
 * content model) but will never cause false positives (spurious
 * violations are not introduced). In practice, HTML documents rarely
 * exceed 10 conditional transparent siblings, so the cap is
 * transparent to most users.
 *
 * @see https://github.com/markuplint/markuplint/issues/3249
 */
const MAX_PATTERNS = 1024;

/**
 * Resolves transparent content model elements by replacing them with their
 * children for validation purposes. In HTML, elements like `<a>`, `<ins>`, and `<del>`
 * have transparent content models, meaning their children must be valid in the
 * parent's content model as if the transparent element were not present.
 *
 * What is wrong in the ancestors is wrong for the children too. It is found first ({@link getParentErrors}), as that also
 * tracks the children that are looked through with the parent.
 *
 * @param childNodes - The child nodes of the element being validated, some of which may be transparent.
 * @param rules - User-defined tag rules.
 * @param specs - The resolved spec data for content model lookups.
 * @param options - Validation behavior options.
 * @param mode - Whether we are evaluating the elements' `'origin'` or `'pretended'` identity.
 * @returns An array of possible transparent node resolutions, each with flattened nodes and accumulated errors.
 */
export function representTransparentNodes(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	childNodes: readonly ChildNode[],
	rules: readonly TagRule[],
	specs: Specs,
	options: Options,
	mode: Mode,
): TransparentNode[] {
	const [first] = childNodes;
	const parentElement = first ? getParent(first, mode) : null;
	const parentErrors = parentElement ? getParentErrors(parentElement, rules, specs, options, mode) : [];
	return representInParent(childNodes, parentErrors, rules, specs, options, mode);
}

/**
 * {@link representTransparentNodes} for the children of a parent whose errors are known.
 *
 * This function:
 * 1. Identifies child elements with transparent content models.
 * 2. Filters out children that match non-transparent parts of the element's content model.
 * 3. Replaces the transparent element with its remaining (unmatched) children.
 * 4. Validates that each remaining child satisfies the transparent model's condition selector.
 * 5. Builds patterns incrementally, capping cross-products to avoid exponential blowup.
 *
 * ### Algorithm — incremental pattern building
 *
 * Patterns are built incrementally as each child node is visited:
 *
 * - **Non-transparent child**: appended to every existing pattern.
 *   Pattern count stays the same.
 * - **Single-branch transparent child** (non-conditional, or
 *   `evaluateConditionalChildNodes` disabled): all unmatched children
 *   are spread into every pattern. Pattern count stays the same.
 * - **Multi-branch transparent child** (conditional, e.g. `v-if`/`v-else`):
 *   a cross-product of existing patterns × branch groups is computed,
 *   capped at {@link MAX_PATTERNS}. If the cap would be exceeded, a
 *   conservative fallback merges all branch children into every pattern.
 *
 * ### Complexity
 *
 * O(N × K × min(|patterns|, MAX_PATTERNS)) time, where N = number of
 * transparent elements, K = average branch count per element;
 * O(MAX_PATTERNS × P) space where P = average pattern length. Without the
 * cap, the Cartesian product of the branches takes O(K^N) of both: 12
 * elements of 2 branches each give 4096 patterns.
 *
 * @param parentErrors - What {@link getParentErrors} gives for the parent. An error may be in it more than once.
 */
function representInParent(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	childNodes: readonly ChildNode[],
	parentErrors: readonly Result[],
	rules: readonly TagRule[],
	specs: Specs,
	options: Options,
	mode: Mode,
): TransparentNode[] {
	// Each is wrong in every pattern of the children, and is in it once
	const uniqueParentErrors = new Set(parentErrors);

	let patterns: (ChildNode | Result)[][] = [[]];

	for (const childNode of childNodes) {
		if (!childNode.is(childNode.ELEMENT_NODE)) {
			for (const p of patterns) {
				p.push(childNode);
			}
			continue;
		}

		const branchGroups = transparentBranchGroups(childNode, rules, specs, options, mode);

		if (branchGroups == null) {
			for (const p of patterns) {
				p.push(childNode);
			}
			continue;
		}

		// The transparent element itself is still a child of the current parent
		// and must be evaluated against the parent's own content model (e.g., a
		// `<button>` must reject an `<a href>` descendant even though `<a>`'s
		// children are also transparently checked). It is pushed exactly once
		// per resulting pattern below — never once per branch group — so
		// conditional (`v-if`/`v-else`) branches don't multiply it.
		// See https://github.com/markuplint/markuplint/issues/3928
		if (branchGroups.length === 1) {
			const singleGroup = branchGroups[0]!;
			for (const p of patterns) {
				p.push(childNode, ...singleGroup);
			}
		} else if (patterns.length * branchGroups.length <= MAX_PATTERNS) {
			const newPatterns: (ChildNode | Result)[][] = [];
			for (const p of patterns) {
				for (const group of branchGroups) {
					newPatterns.push([...p, childNode, ...group]);
				}
			}
			patterns = newPatterns;
		} else {
			// Cap exceeded (#3895): fall back to the conservative
			// over-approximation documented on MAX_PATTERNS. False negatives
			// are possible beyond this point, so leave a debug trace.
			if (cmLog.enabled) {
				cmLog(
					'Transparent pattern cap exceeded on <%s> (%d patterns x %d branches > %d): merging all branch children into every pattern; false negatives are possible',
					childNode.nodeName,
					patterns.length,
					branchGroups.length,
					MAX_PATTERNS,
				);
			}
			const allChildren = branchGroups.flat();
			for (const p of patterns) {
				p.push(childNode, ...allChildren);
			}
		}
	}

	return patterns.map<TransparentNode>(pattern => ({
		nodes: pattern.filter((node): node is ChildNode => 'nodeName' in node),
		errors: [...uniqueParentErrors, ...pattern.filter((node): node is Result => 'type' in node)],
	}));
}

/**
 * The children that a transparent element stands for in its parent, one group per
 * conditional branch, or `null` when the element is not looked through (its content
 * model has no transparent part, or it is a component whose children belong to an
 * inner wrapper).
 *
 * A child that is itself a transparent element is followed by the children it
 * stands for, so that `<span><ins><ins><div>` puts the `<div>` in the `<span>`: the
 * HTML Standard derives the content model of a transparent element from its parent
 * again for each transparent element in which the content finds itself.
 *
 * > In some cases, where transparent elements are nested in each other, the process
 * > has to be applied iteratively.
 *
 * @see https://html.spec.whatwg.org/multipage/dom.html#transparent-content-models
 *
 * The branches of a nested transparent element are merged into each branch of the
 * outer one, the same over-approximation as the fallback documented on
 * {@link MAX_PATTERNS}.
 */
function transparentBranchGroups(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	childNode: Element,
	rules: readonly TagRule[],
	specs: Specs,
	options: Options,
	mode: Mode,
): (ChildNode | Result)[][] | null {
	// A component whose children sit inside an inner wrapper element (or one of
	// several) cannot be looked through as transparent content: the children
	// belong to the wrapper, not to the outermost element that is being matched.
	const childSlot = getSlotContent(childNode, mode);
	if (childSlot && (!childSlot.wrapper || getContentOwner(childNode, mode) !== childNode)) {
		return null;
	}

	const models = resolveContentModel(childNode, rules, specs, mode);

	if (models == null || typeof models === 'boolean') {
		return null;
	}

	const noTransparentModels = models.filter(m => !isTransparent(m));

	if (noTransparentModels.length === models.length) {
		return null;
	}

	if (lookedThrough.has(childNode)) {
		return [[]];
	}
	lookedThrough.add(childNode);

	const childNodesPatterns = options.evaluateConditionalChildNodes
		? childNode
				.conditionalChildNodes()
				.map(childNodes =>
					[...expandChildren(childNode, [...childNodes], mode)].filter(child => !isNotRendered(child)),
				)
		: childNode
				.alternativeChildNodes()
				.map(childNodes =>
					[...expandChildren(childNode, [...childNodes], mode)].filter(
						child =>
							!isNotRendered(child) &&
							!(child.is(child.TEXT_NODE) && isInterElementWhitespace(child.data)),
					),
				);

	const branchGroups: (ChildNode | Result)[][] = [];

	for (const branchChildNodes of childNodesPatterns) {
		const collection = new Collection([...branchChildNodes]);

		let unmatched: ChildNode[];

		const transparent = models.find(m => isTransparent(m));

		if (!transparent || !isTransparent(transparent)) {
			throw new Error('Unreachable code');
		}

		if (noTransparentModels.length > 0) {
			const result = order(
				noTransparentModels,
				collection.unmatched,
				rules,
				specs,
				options,
				Number.POSITIVE_INFINITY,
				mode,
			);
			// Any entry accepts a `<template v-if>`, but none takes what the transparent one excludes at any depth, such as
			// the `audio` in `<video><template v-if="a"><audio>`
			unmatched = [
				...result.unmatched,
				...branchChildNodes.filter(
					child =>
						child.is(child.ELEMENT_NODE) &&
						standsForBranch(child) &&
						!result.unmatched.includes(child) &&
						!matches(transparent.transparent, child, specs, mode).matched,
				),
			];
		} else {
			unmatched = collection.unmatched;
		}

		const branchChildren: (ChildNode | Result)[] = [];

		for (const _child of unmatched) {
			const child: ChildNode = _child;

			// It has no name to judge it by, and `validateAroundGiven` judges what it holds
			if (transparentMode.has(child) || isUnknownWrapper(child)) {
				continue;
			}

			transparentMode.set(child, true);

			if (child.is(child.ELEMENT_NODE)) {
				const transparentCondMatched = matches(transparent.transparent, child, specs, mode);

				if (!transparentCondMatched.matched) {
					branchChildren.push({
						type: 'TRANSPARENT_MODEL_DISALLOWS',
						matched: [],
						unmatched: [childNode],
						zeroMatch: false,
						query: transparent.transparent,
						hint: {
							not: transparentCondMatched.not,
							transparent: childNode,
						},
					});
					continue;
				}

				branchChildren.push(child);
				const nested = transparentBranchGroups(child, rules, specs, options, mode);
				if (nested != null) {
					branchChildren.push(...nested.flat());
				}
				continue;
			}

			branchChildren.push(child);
		}

		branchGroups.push(branchChildren);
	}

	return branchGroups;
}
