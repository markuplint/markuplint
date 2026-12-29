import type { ChildNode, Contents, Element, EvaluationOptions, Mode, Specs, TagRule } from './types.js';

import { isUnknownWrapper } from '@markuplint/ml-core';
import { isInterElementWhitespace } from '@markuplint/selector';

import { chooseContents } from './choose-contents.js';
import { getModeOfChild, resolveContentModelsOfChild } from './content-model.js';
import { cmLog } from './debug.js';
import { flattenTransparent } from './flatten-transparent.js';
import { readTransparentModel } from './read-transparent-model.js';
import { expandChildren, getContentOwner, getSlotContent } from './slot-content.js';
import { isNotRendered, isShadowTree, isTransparent, matches } from './utils.js';

/** The nodes of {@link transparentMode}: a set that is replaced, not copied, by {@link withoutTransparentMode} */
let tracked = new Set<ChildNode>();

/**
 * The children of the transparent elements that have been looked through: they are judged as children of the element around.
 * The messages and the debug output tell them from the children that the element around has itself.
 */
export const transparentMode = {
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	add(node: ChildNode): void {
		tracked.add(node);
	},
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	has(node: ChildNode): boolean {
		return tracked.has(node);
	},
};

/**
 * What {@link readBranches} gave for each transparent element, by the mode and by whether its branches are evaluated: an
 * element is in many patterns of the elements around it, and each of them asks again.
 */
let lookedThrough = new Map<`${Mode} ${'evaluated' | 'opaque'}`, Map<Element, LookedThrough>>();

/** Forgets the nodes that are tracked, before another element is evaluated. */
export function clearTransparentMode(): void {
	tracked = new Set();
	lookedThrough = new Map();
}

/**
 * Evaluates children that have been evaluated already, in another pattern or for another content model: without the nodes
 * that were tracked before it, and leaving them as they were.
 *
 * @template R - What `evaluate` returns
 * @param evaluate - What evaluates them
 * @returns What `evaluate` returns
 */
export function withoutTransparentMode<R>(evaluate: () => R): R {
	const trackedBefore = tracked;
	const lookedThroughBefore = lookedThrough;
	clearTransparentMode();
	try {
		return evaluate();
	} finally {
		tracked = trackedBefore;
		lookedThrough = lookedThroughBefore;
	}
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
 * A child that the transparent element disallows is left out: that is reported once, by the evaluation of the
 * transparent element itself (`start`), with its setting and for each content model that it may have.
 *
 * This function:
 * 1. Identifies child elements with transparent content models.
 * 2. Filters out children that match non-transparent parts of the element's content model.
 * 3. Replaces the transparent element with its remaining (unmatched) children.
 * 4. Leaves out those that do not satisfy the transparent model's condition selector.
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
 * What a transparent element holds is added in the same way, with its share of the cap when it is in a branch, so that a
 * node is added once to each pattern however deep it is nested.
 *
 * ### Complexity
 *
 * O(N × K × min(|patterns|, MAX_PATTERNS)) time, where N = number of
 * transparent elements, K = average branch count per element;
 * O(MAX_PATTERNS × P) space where P = average pattern length. Without the
 * cap, the Cartesian product of the branches takes O(K^N) of both: 12
 * elements of 2 branches each give 4096 patterns.
 *
 * @param childNodes - The child nodes of the element being validated, some of which may be transparent.
 * @param rules - User-defined tag rules.
 * @param specs - The resolved spec data for content model lookups.
 * @param options - Validation behavior options.
 * @param mode - Which identity we are evaluating (see `Mode`).
 * @param evaluatedPatterns - How many patterns of the children of the element are evaluated in all, this one included: each
 *   is multiplied by those of the transparent elements, so that they share the cap.
 * @param onMerged - Called when there are more patterns than the cap, so that nodes that are not rendered together are in one
 * @returns The patterns: the children with those of the transparent ones, in each way that their branches are rendered.
 */
export function representTransparentNodes(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	childNodes: readonly ChildNode[],
	rules: readonly TagRule[],
	specs: Specs,
	options: EvaluationOptions,
	mode: Mode,
	evaluatedPatterns = 1,
	onMerged?: () => void,
): ChildNode[][] {
	return addNodes([[]], childNodes, Math.max(1, Math.floor(MAX_PATTERNS / evaluatedPatterns)));

	/**
	 * @param patterns - What the nodes are added to, which is changed
	 * @param nodes - The nodes, some of which may be transparent
	 * @param max - The most patterns that may be made
	 * @returns The patterns with the nodes and what the transparent ones stand for
	 */
	function addNodes(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		patterns: ChildNode[][],
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		nodes: readonly ChildNode[],
		max: number,
	): ChildNode[][] {
		for (const node of nodes) {
			// The transparent element itself is still a child of the current parent
			// and must be evaluated against the parent's own content model (e.g., a
			// `<button>` must reject an `<a href>` descendant even though `<a>`'s
			// children are also transparently checked). It is pushed exactly once
			// per resulting pattern — never once per branch — so
			// conditional (`v-if`/`v-else`) branches don't multiply it.
			// See https://github.com/markuplint/markuplint/issues/3928
			// A component that is left out is not one: only what a tag rule makes it pass is.
			if (!(options.ignoresUnresolvedComponents && node.is(node.ELEMENT_NODE) && node.isUnresolvedComponent())) {
				for (const pattern of patterns) {
					pattern.push(node);
				}
			}

			const branches = node.is(node.ELEMENT_NODE) ? readBranches(node, rules, specs, options, mode) : null;
			if (branches == null) {
				continue;
			}

			const count = patterns.length * branches.length;
			if (branches.length === 1) {
				patterns = addNodes(patterns, branches[0]!, max);
			} else if (count <= max) {
				patterns = patterns.flatMap(pattern =>
					branches.flatMap(branch => addNodes([[...pattern]], branch, Math.floor(max / count))),
				);
			} else {
				// Cap exceeded (#3895): fall back to the conservative
				// over-approximation documented on MAX_PATTERNS. False negatives
				// are possible beyond this point, so leave a debug trace.
				onMerged?.();
				if (cmLog.enabled) {
					cmLog(
						'Transparent pattern cap exceeded on <%s> (%d patterns x %d branches > %d): merging all branch children into every pattern; false negatives are possible',
						node.nodeName,
						patterns.length,
						branches.length,
						max,
					);
				}
				patterns = addNodes(patterns, [...new Set(branches.flat())], max);
			}
		}
		return patterns;
	}
}

/** The children that a transparent element stands for in its parent, in each of its conditional branches */
type Branches = readonly (readonly ChildNode[])[];

type LookedThrough = {
	readonly branches: Branches;
	/** How many content models the element may have, as far as the markup tells */
	readonly countOfModels: number;
};

/**
 * Reads what a transparent element stands for in its parent.
 *
 * A child that is itself a transparent element is looked through in turn ({@link representTransparentNodes}), so that
 * `<span><ins><ins><div>` puts the `<div>` in the `<span>`: the HTML Standard derives the content model of a transparent
 * element from its parent again for each transparent element in which the content finds itself.
 *
 * > In some cases, where transparent elements are nested in each other, the process
 * > has to be applied iteratively.
 *
 * @see https://html.spec.whatwg.org/multipage/dom.html#transparent-content-models
 *
 * @param el - The element
 * @param rules - User-defined tag rules
 * @param specs - The resolved spec data for content model lookups
 * @param options - Validation behavior options
 * @param modeOfParent - The mode that the element around it is evaluated in
 * @returns The children in each branch. A branch in which the element takes them itself, by another branch of a `choice`, has
 *   none. It is `null` when the element is not looked through: no content model that it has for the children has a transparent
 *   entry, or it is a component whose children belong to an inner wrapper
 */
function readBranches(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	rules: readonly TagRule[],
	specs: Specs,
	options: EvaluationOptions,
	modeOfParent: Mode,
): Branches | null {
	const mode = getModeOfChild(el, rules, modeOfParent);
	const kind = `${mode} ${options.evaluateConditionalChildNodes ? 'evaluated' : 'opaque'}` as const;
	const known = lookedThrough.get(kind) ?? new Map<Element, LookedThrough>();
	lookedThrough.set(kind, known);
	const found = known.get(el);
	if (found) {
		tellUndecided(found.countOfModels);
		return found.branches;
	}

	// A component whose children sit inside an inner wrapper element (or one of
	// several) cannot be looked through as transparent content: the children
	// belong to the wrapper, not to the outermost element that is being matched.
	const slot = getSlotContent(el, mode);
	if (slot && (!slot.wrapper || getContentOwner(el, mode) !== el)) {
		return null;
	}

	const models = resolveContentModelsOfChild(el, rules, mode);
	if (models.some(model => typeof model !== 'boolean' && mayBeTransparent(model))) {
		tellUndecided(models.length);
	}
	const contents = models[Math.min(options.modelOfChild ?? 0, models.length - 1)];
	if (contents == null || typeof contents === 'boolean' || !mayBeTransparent(contents)) {
		return null;
	}

	const patterns = options.evaluateConditionalChildNodes ? el.conditionalChildNodes() : el.alternativeChildNodes();
	const chosen = getChosenContents(el, rules, options, mode);
	let isTransparentInAny = false;
	const branches: ChildNode[][] = [];
	for (const [i, pattern] of patterns.entries()) {
		const children = withContentOfTemplates(expandChildren(el, [...pattern], mode)).filter(
			child =>
				!isNotRendered(child) &&
				!isShadowTree(child) &&
				(options.evaluateConditionalChildNodes ||
					!(child.is(child.TEXT_NODE) && isInterElementWhitespace(child.data))),
		);
		const model = (chosen[i] ??= chooseContents(
			contents,
			el,
			children,
			rules,
			specs,
			options,
			mode,
			patterns.length,
		));
		const left = readTransparentModel(model, children, rules, specs, options, mode);
		if (!left) {
			// The element takes them itself when they are rendered so
			branches.push([]);
			continue;
		}
		isTransparentInAny = true;
		// The element of an unknown name has none to judge it by, and `validateAroundGiven` judges what it holds
		const nodes = left.nodes.filter(child => !isUnknownWrapper(child));
		for (const node of nodes) {
			transparentMode.add(node);
		}
		branches.push(
			nodes.filter(
				node =>
					!node.is(node.ELEMENT_NODE) ||
					matches(left.conditionOf(node), node, specs, mode, options.ignoresUnresolvedComponents).matched,
			),
		);
	}

	if (!isTransparentInAny) {
		return null;
	}
	known.set(el, { branches, countOfModels: models.length });
	return branches;

	function tellUndecided(countOfModels: number): void {
		if (countOfModels > 1) {
			options.undecided?.set(el, countOfModels);
		}
	}
}

/**
 * Replaces each `template` that the framework renders away with what is in it: that is what the `<template #a>` of Vue passes
 * to a component. One that stands for a branch (`v-if`) stays.
 */
// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
function withContentOfTemplates(nodes: readonly ChildNode[]): readonly ChildNode[] {
	return nodes.flatMap(node =>
		node.is(node.ELEMENT_NODE) && node.slotTarget !== undefined && node.isRenderedAway && !node.blockBehavior
			? withContentOfTemplates([...node.childNodes])
			: [node],
	);
}

/**
 * Whether an element of the content model may be transparent: whether one of the models that it stands for has a transparent
 * entry. Which of them the element has is told by its children (`chooseContents`).
 *
 * @param contents - The content model definition
 * @returns `true` if the element may be looked through
 */
export function mayBeTransparent(contents: Contents): boolean {
	return flattenTransparent(contents).some(model => model.some(entry => isTransparent(entry)));
}

/** @see {@link getChosenContents} */
const chosenContents = new WeakMap<readonly TagRule[], WeakMap<Element, Map<string, Contents[]>>>();

/**
 * What was chosen for each pattern of the children of an element that may be transparent. It is kept while the document is, and
 * not only for one element that is evaluated as {@link lookedThrough} is: to choose reads what is looked through in the
 * element, and each element around it asks again. The tag rules differ by the element whose setting they are, and
 * `normalizeTagRules` gives the same object for the same rules.
 */
function getChosenContents(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	rules: readonly TagRule[],
	options: EvaluationOptions,
	mode: Mode,
): Contents[] {
	let byElement = chosenContents.get(rules);
	if (!byElement) {
		byElement = new WeakMap();
		chosenContents.set(rules, byElement);
	}
	let byOptions = byElement.get(el);
	if (!byOptions) {
		byOptions = new Map();
		byElement.set(el, byOptions);
	}
	const key = [
		mode,
		!!options.evaluateConditionalChildNodes,
		!!options.ignoresUnresolvedComponents,
		!!options.ignoreHasMutableChildren,
		options.modelOfChild ?? 0,
	].join(' ');
	let chosen = byOptions.get(key);
	if (!chosen) {
		chosen = [];
		byOptions.set(key, chosen);
	}
	return chosen;
}
