import type { Mode } from './types.js';
import type { PlainData } from '@markuplint/ml-config';
import type { ChildNode, Element, PretenderSlotContent, RuleConfigValue } from '@markuplint/ml-core';

import { mayRenderUnknownChildren } from '../helpers.js';

/**
 * Returns the slot-content description of a pretended component, which exists
 * only in `'pretended'` mode: the `'origin'` mode evaluates user tag rules keyed
 * on the component name against the children as written at the usage site.
 *
 * The helpers in this file are generic over the rule's value and options types
 * because `require-owned-elements` shares them, so that both rules read a
 * pretended component the same way.
 *
 * @see PretenderSlotContent in `@markuplint/ml-core`
 */
export function getSlotContent<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<T, O>,
	mode: Mode,
): PretenderSlotContent<Element<T, O>, T, O> | null {
	if (mode !== 'pretended') {
		return null;
	}
	const context = el.pretenderContext;
	return context?.type === 'pretender' ? (context.slotContent ?? null) : null;
}

/**
 * The element whose content model governs the children of `el`.
 * It is the slot wrapper element when the pretender declares exactly one, and
 * `el` itself otherwise (including the outermost virtual element, which `el`
 * already delegates its name and attributes to).
 */
export function getContentOwner<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<T, O>,
	mode: Mode,
): Element<T, O> {
	const wrapper = getSlotContent(el, mode)?.wrapper;
	const context = el.pretenderContext;
	if (wrapper && context?.type === 'pretender' && wrapper !== context.as) {
		return wrapper;
	}
	return el;
}

/**
 * Whether the framework moves `child` out of `parent`: the spec of the framework lists the elements
 * it places in the `<head>` wherever they are written (`movedToHead`), so what `parent` contains in
 * the DOM does not include them. The `<head>` itself keeps them: that is where they are placed.
 *
 * @see MLMLSpec.movedToHead in `@markuplint/ml-spec`
 */
function isMovedToHead<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	parent: Element<T, O>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	child: ChildNode<T, O>,
): boolean {
	const selectors = parent.ownerMLDocument.specs.movedToHead;
	if (!selectors || !child.is(child.ELEMENT_NODE) || parent.localName === 'head') {
		return false;
	}
	return selectors.some(selector => child.mayMatch(selector));
}

/**
 * The children of `el` to validate: the nodes given at the usage site, passed
 * through the pretender's `contents` when it declares any, with the children of
 * fragment pretenders (`element: '#fragment'`) expanded in place because such a
 * component contributes its contents directly to its parent. What the framework
 * moves to the `<head>` (`movedToHead` of the spec) is not a child of `el` in the DOM.
 */
export function expandChildren<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<T, O>,
	given: readonly ChildNode<T, O>[],
	mode: Mode,
): readonly ChildNode<T, O>[] {
	// Only here, not in the expansion of a fragment: what a fragment contributes belongs to `el`, so
	// it is `el` that decides whether it is moved (the `<head>` keeps it), not the fragment.
	return fillAndExpand(el, given, mode).filter(child => !isMovedToHead(el, child));
}

function fillAndExpand<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<T, O>,
	given: readonly ChildNode<T, O>[],
	mode: Mode,
): readonly ChildNode<T, O>[] {
	const slotContent = getSlotContent(el, mode);
	// What the component renders is what it is given, as the pretender says (`slots` or not)
	const passed = mode === 'pretended' && el.pretenderContext ? expandDefaultSlotTemplates(given) : given;
	const children = slotContent ? slotContent.fill(passed) : passed;
	return children.flatMap(child => expandFragment(child, mode));
}

/**
 * Replaces a `<template v-slot>` that passes its children to the default slot (`#default`, `v-slot`) with
 * those children. The component renders the children that it is given, and the `template` is not one of them:
 * Vue renders it away. A `template` for any other slot is placed where the component says, which is not known
 * from the markup, so it stays (`mayRenderUnknownChildren`); so does one that also has `v-if`, which is a
 * conditional branch.
 *
 * @see https://vuejs.org/guide/components/slots.html#named-slots
 */
function expandDefaultSlotTemplates<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	given: readonly ChildNode<T, O>[],
): readonly ChildNode<T, O>[] {
	return given.flatMap(child =>
		child.is(child.ELEMENT_NODE) && child.isRenderedAway && child.slotTarget === 'default' && !child.blockBehavior
			? expandDefaultSlotTemplates([...child.childNodes])
			: [child],
	);
}

/**
 * The nodes that a pretended component renders as the children of the element it stands for, when the pretender
 * declares what it renders around the children it is given (`contents`, `slots`): what `expandChildren` gives in
 * the `'pretended'` mode. `null` when it declares nothing, and the children given at the usage site are the whole
 * content (`PretenderContextPretender#slotContent` of `@markuplint/ml-core`).
 *
 * @param el - The element
 * @returns The nodes, or `null` when they are the children of `el`
 */
export function getDeclaredContent<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<T, O>,
): readonly ChildNode<T, O>[] | null {
	return getSlotContent(el, 'pretended') ? expandChildren(el, [...el.childNodes], 'pretended') : null;
}

/**
 * The elements among `nodes` and their descendants that match `selector`, in tree order.
 *
 * @param nodes - The nodes
 * @param selector - The selector
 * @returns The elements
 */
export function querySelectorAllOf<T extends RuleConfigValue, O extends PlainData>(
	nodes: readonly ChildNode<T, O>[],
	selector: string,
): Element<T, O>[] {
	return nodes.flatMap(node =>
		node.is(node.ELEMENT_NODE)
			? [
					...(node.matches(selector) ? [node] : []),
					...(node.querySelectorAll(selector) as Iterable<Element<T, O>>),
				]
			: [],
	);
}

/**
 * Whether a required child of `el` may be rendered by something the pretender
 * does not know: an unknown entry in its own `contents`, or in the `contents` of
 * a fragment pretender among its children (which stands in the parent).
 */
export function isContentMutable<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<T, O>,
	mode: Mode,
): boolean {
	if (getSlotContent(el, mode)?.mutable) {
		return true;
	}
	return [...el.childNodes].some(child => isFragmentPretender(child, mode) && isContentMutable(child, mode));
}

/**
 * Whether a child of `el` that the content model reads is a block of a preprocessor or a `slot`
 * (`mayRenderUnknownChildren`): a required child that is missing may be what it renders.
 * Only the children are looked at (the children of a fragment pretender included, as the content
 * model reads them): what a descendant renders is not a child of `el`.
 *
 * A component that no pretender resolved is not looked at here: `start` leaves it out of each
 * conditional branch that has one, and drops the missing children of that branch only.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param el - The element whose children are looked at
 * @param mode - Which identity of `el` the content model is read for
 * @returns True if a child may stand for children that are not known
 */
export function hasMutableChildNodes<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<T, O>,
	mode: Mode,
): boolean {
	return expandChildren(el, [...el.getPureChildNodes()], mode).some(child => mayRenderUnknownChildren(child, false));
}

function isFragmentPretender<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: ChildNode<T, O>,
	mode: Mode,
): node is Element<T, O> {
	return (
		mode === 'pretended' &&
		node.is(node.ELEMENT_NODE) &&
		node.pretenderContext?.type === 'pretender' &&
		node.localName === '#fragment'
	);
}

function expandFragment<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: ChildNode<T, O>,
	mode: Mode,
): readonly ChildNode<T, O>[] {
	return isFragmentPretender(node, mode) ? fillAndExpand(node, [...node.childNodes], mode) : [node];
}

/**
 * A violation on an element that only the pretender renders (`contents`) is reported
 * on the component that renders it: the element does not exist in the source.
 */
export function getReportScope<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: ChildNode<T, O>,
): ChildNode<T, O> {
	if (node.is(node.ELEMENT_NODE) && node.pretenderContext?.type === 'origin') {
		return node.pretenderContext.origin;
	}
	return node;
}
