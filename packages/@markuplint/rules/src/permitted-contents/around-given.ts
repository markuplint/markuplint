import type { ChildNode, ContentModelResult, Element, Mode, Options, Specs, TagRule } from './types.js';
import type { ContentModel, PermittedContentPattern } from '@markuplint/ml-spec';
import type { ReadonlyDeep } from 'type-fest';

import { isUnknownWrapper } from '@markuplint/ml-core';

import { findTagRule, hasSpec, resolveAlternativeContentModels, resolveContentModel } from './content-model.js';
import { expandChildren, getContentOwner, getSlotContent } from './slot-content.js';
import { getDisallowedNodes, isChoice, isModel, isTransparent, normalizeModel, toModelSelector } from './utils.js';

/**
 * What the content model of an element says of a child: a selector, and whether the element is transparent for it.
 */
type Condition = {
	readonly query: string;
	readonly isTransparent: boolean;
};

/**
 * Validates what is given to a component against the elements that the component renders around it, where they are not
 * the parent of it: the one that wraps it is judged by `contentModel` with its children, and those above that one are
 * not in the markup, so that no other element is judged for them.
 *
 * Of an element above the parent, only what its content model says of every descendant holds (no interactive content in a
 * `button`), which is the part of the condition on a child that asks what the child has (`:has()`). So it does of the
 * parent, when the pretender does not tell which element that is (`isUnknownWrapper` of `@markuplint/ml-core`): what is
 * given to a slot that the pretender does not name is in the component, though its place there is not told.
 *
 * What the component renders by itself is not reported here: that is judged in the file of the component.
 *
 * Each of these elements is judged by the content model of the specification, and by the tag rule for its name.
 *
 * @param el - The element whose children are validated: a component, or an element that a component that stands for a
 *   fragment is written in
 * @param rules - The user's tag rules
 * @param options - Validation behavior options
 * @returns A result for each element that disallows something, with that element as its `owner`
 */
export function validateAroundGiven(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	rules: readonly TagRule[],
	options: Options,
): ContentModelResult[] {
	const results: ContentModelResult[] = [];
	for (const [child, parent, mode] of [...getChildrenAroundGiven(el, options)].flatMap(([child, parent]) =>
		getModes(parent, rules).map(mode => [child, parent, mode] as const),
	)) {
		const disallowed = findDisallowed(parent, child, rules, mode);
		// The component renders the others by itself
		const ignoresComponents = options.ignoreHasMutableChildren && mode === 'pretended';
		const not = disallowed?.nodes.find(
			node =>
				node !== child &&
				!isRenderedBy(node, el) &&
				!(ignoresComponents && node.is(node.ELEMENT_NODE) && node.isUnresolvedComponent()),
		);
		if (!disallowed || !not) {
			continue;
		}
		results.push({
			type: disallowed.isTransparent ? 'TRANSPARENT_MODEL_DISALLOWS' : 'UNEXPECTED_EXTRA_NODE',
			scope: not,
			query: disallowed.query,
			hint: { not, owner: parent, ...(disallowed.isTransparent ? { transparent: parent } : {}) },
		});
	}
	return results;
}

/** What an element is judged by: the specification, when it has the element, and the tag rule for the name of it */
function getModes(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	rules: readonly TagRule[],
): readonly Mode[] {
	return [...(hasSpec(el) ? ['pretended' as const] : []), ...(findTagRule(el, rules) ? ['tag-rule' as const] : [])];
}

/**
 * The elements that hold what is given to a component, each with the element that it is in, up to the one that the
 * component stands for. The parent of what is given is not among the first when it is told.
 */
function getChildrenAroundGiven(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	options: Options,
): ReadonlyMap<Element, Element> {
	const parents = new Map<Element, Element>();
	const owner = getContentOwner(el, 'pretended');
	const written = options.evaluateConditionalChildNodes ? el.conditionalChildNodes() : el.alternativeChildNodes();
	for (const child of written.flatMap(given => expandChildren(el, [...given], 'pretended'))) {
		if (child.is(child.ELEMENT_NODE) && isUnknownWrapper(child)) {
			parents.set(child, owner);
		}
	}
	const slotContent = getSlotContent(el, 'pretended');
	if (!slotContent) {
		return parents;
	}
	for (const holder of [slotContent.wrapper, ...slotContent.unknownWrappers.values()]) {
		let child = holder;
		while (child && isRenderedBy(child, el)) {
			// An element that is rendered away has no content model: the element around it is judged for what it holds
			const parent: Element | null = child.parentElement;
			if (parent && !parent.isRenderedAway) {
				parents.set(child, parent);
			}
			child = parent;
		}
	}
	return parents;
}

function isRenderedBy(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: ChildNode,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	component: Element,
): boolean {
	return (
		(node.is(node.ELEMENT_NODE) || node.is(node.TEXT_NODE)) &&
		node.pretenderContext?.type === 'origin' &&
		node.pretenderContext.origin === component
	);
}

/**
 * The descendants of a child that the content model of its parent disallows wherever they are in the parent.
 *
 * @returns The nodes with the condition that they do not meet, or `null` when there is none, or when another content
 *   model that the parent may have, as far as the markup tells, takes the child. Of those that some of these models
 *   disallow, the ones that all of them do are taken if there are any, as `contentModel` does
 */
function findDisallowed(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	parent: Element,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	child: Element,
	rules: readonly TagRule[],
	mode: Mode,
): (Condition & { readonly nodes: readonly ChildNode[] }) | null {
	const model = resolveContentModel(parent, rules, mode);
	const { specs } = parent.ownerMLDocument;
	const [first, ...others] = [model, ...resolveAlternativeContentModels(parent, rules, mode)].map(contents =>
		findDisallowedBy(contents, child, specs),
	);
	if (!first || others.includes(null)) {
		return null;
	}
	const common = first.nodes.filter(node => others.every(other => other?.nodes.includes(node)));
	return common.length > 0 ? { ...first, nodes: common } : first;
}

function findDisallowedBy(
	contents: ReadonlyDeep<ContentModel['contents']> | null,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	child: Element,
	specs: Specs,
): (Condition & { readonly nodes: readonly ChildNode[] }) | null {
	if (contents == null || typeof contents === 'boolean') {
		return null;
	}
	let disallowed: (Condition & { readonly nodes: readonly ChildNode[] }) | null = null;
	for (const condition of getConditions(contents)) {
		const nodes = getDisallowedNodes(condition.query, child, specs);
		if (!nodes) {
			return null;
		}
		if (nodes.length > 0) {
			disallowed ??= { ...condition, nodes };
		}
	}
	return disallowed;
}

/**
 * Every condition that a content model has for a child, whatever its place among the children is.
 */
function getConditions(contents: readonly ReadonlyDeep<PermittedContentPattern>[]): readonly Condition[] {
	return contents.flatMap<Condition>(pattern => {
		if (isTransparent(pattern)) {
			return [{ query: pattern.transparent, isTransparent: true }];
		}
		if (isChoice(pattern)) {
			return pattern.choice.flatMap(branch => getConditions(branch));
		}
		const { model } = normalizeModel(pattern);
		if (!isModel(model)) {
			return getConditions(model);
		}
		return [model].flat().flatMap(query => {
			const selector = toModelSelector(query);
			return selector == null ? [] : [{ query: selector, isTransparent: false }];
		});
	});
}
