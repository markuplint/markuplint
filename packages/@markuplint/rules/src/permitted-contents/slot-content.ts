import type { Mode, Unknown } from './types.js';
import type { PlainData } from '@markuplint/ml-config';
import type { ChildNode, Element, PretenderSlotContent, RuleConfigValue } from '@markuplint/ml-core';

import { wrapGivenChildren } from '@markuplint/ml-core';

import {
	contentIsGivenByAttr,
	contentIsReplacedByAttr,
	mayRenderUnknownChildren,
	mayRenderUnknownElement,
} from '../helpers.js';
import { hasUnknownFragment, withoutMovedToHead } from '../rendered-children.js';

import { acceptsText } from './matches-selector.js';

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
 * The children of {@link getContentOwner} to validate: the nodes given at the usage site, with what the
 * pretender declares that the component renders around them there (`wrapGivenChildren` of
 * `@markuplint/ml-core`). What the framework moves to the `<head>` is not a child of `el` in the DOM, and neither is any of
 * them when an attribute gives the content (`v-html`).
 */
export function expandChildren<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<T, O>,
	given: readonly ChildNode<T, O>[],
	mode: Mode,
): readonly ChildNode<T, O>[] {
	if (contentIsReplacedByAttr(el)) {
		return [];
	}
	return withoutMovedToHead(el, mode === 'pretended' ? wrapGivenChildren(el, given) : given);
}

/**
 * Whether a required child of {@link getContentOwner} may be rendered by something the pretender
 * does not know: an unknown entry beside the children given to it, or among the nodes that
 * a fragment pretender among them contributes.
 */
export function isContentMutable<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<T, O>,
	mode: Mode,
): boolean {
	return !!getSlotContent(el, mode)?.mutable || (mode === 'pretended' && hasUnknownFragment(el.childNodes));
}

/**
 * What children `el` may have that the markup does not tell, among or beside those that it does: the output of code that is not
 * among the nodes that a content model reads (`{a}` of JSX), or what a pretender does not tell.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param el - The element whose children are looked at
 * @param mode - Which identity of `el` the content model is read for
 * @returns What there may be beside the known ones
 */
export function getUnknownChildren<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<T, O>,
	mode: Mode,
): Unknown {
	const children = expandChildren(el, [...el.getPureChildNodes()], mode);
	// A component is a child that is written: whether it is known is asked of it, not here
	if (isContentMutable(el, mode) || children.some(child => mayRenderUnknownElement(child, false))) {
		return 'any';
	}
	return children.some(child => mayRenderUnknownChildren(child, false)) ? 'text' : 'none';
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
 * @param query - The query of the content model that asks for the missing child. Code that renders a text alone counts only
 *   when the query takes a text
 * @returns True if a child may stand for children that are not known
 */
export function hasMutableChildNodes<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<T, O>,
	mode: Mode,
	query: string,
): boolean {
	const mayRender = acceptsText(query, el.ownerMLDocument.specs) ? mayRenderUnknownChildren : mayRenderUnknownElement;
	return (
		contentIsGivenByAttr(el, 'element') ||
		expandChildren(el, [...el.getPureChildNodes()], mode).some(child => mayRender(child, false))
	);
}
