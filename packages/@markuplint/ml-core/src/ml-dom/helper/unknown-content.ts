import type { MLElement } from '../node/element.js';
import type { PlainData, RuleConfigValue } from '@markuplint/ml-config';

import { hasUnrenderedChildren, isHiddenFromName, isInvisibleByStyle } from '@markuplint/ml-spec';

import { getRenderedChildNodes } from './accname.js';

/**
 * Whether an element renders content that the markup does not tell: an unknown entry (`{ dynamic: true }`) in the
 * `contents` of a pretended component, or of an element that its pretender declares, a `template` whose shadow root is
 * only maybe attached (its content is left out of the computed name, as the shadow root may replace it), or such an
 * element among the children that it renders. The children are those {@link getRenderedChildNodes} returns, with the
 * branches of the conditional blocks read as one (`everyBranch`): which branch is rendered is not known, so an
 * element in any of them may be the one whose content is unknown. A child that is hidden or closed is skipped because
 * the name computation never reads it, unless the element is hidden itself: then all of it is read. An element that
 * renders none of its children (`hasUnrenderedChildren` of `@markuplint/ml-spec`: `video`) has nothing unknown in it.
 *
 * Unknown `contents` of a pretended component count only when no declarative shadow root is attached to it: the
 * shadow root is rendered in their place.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param el - The element
 * @param rendered - The element that is taken as rendered (`isHiddenFromName` of `@markuplint/ml-spec`): the one that
 *   the content names, or null
 * @returns `true` if some of its content is not known
 */
export function hasUnknownContent<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: MLElement<T, O>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	rendered: MLElement<T, O> | null = el,
): boolean {
	const readsHidden = isHiddenFromName(el, rendered) || isInvisibleByStyle(el);
	return holdsUnknown(el, child => readsHidden || !isHiddenFromName(child, rendered));
}

function holdsUnknown<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: MLElement<T, O>,
	isRead: (child: MLElement<T, O>) => boolean,
): boolean {
	if (hasUnrenderedChildren(el)) {
		return false;
	}
	if (rendersUnknownNode(el)) {
		return true;
	}
	if (
		el.pretenderContext?.type !== 'pretender' &&
		el.isHTMLTemplateElement &&
		el.declarativeShadowRootAttachment === 'unknown'
	) {
		return true;
	}
	return [...getRenderedChildNodes(el, { everyBranch: true })].some(
		child => child.is(child.ELEMENT_NODE) && isRead(child) && holdsUnknown(child, isRead),
	);
}

/**
 * Whether a pretender says that something is rendered among the children of an element that is not known until it is
 * (`KnownChildren` is `'some'`): of a pretended component, or of an element that its pretender declares.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param el - The element
 * @returns `true` if it may have a child that the markup does not tell
 */
export function rendersUnknownNode<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: MLElement<T, O>,
): boolean {
	const context = el.pretenderContext;
	if (context?.type === 'pretender') {
		return context.slotContent?.knownChildren === 'some' && !el.declarativeShadowRoot;
	}
	return context?.knownChildren === 'some';
}

/**
 * Whether every child that an element renders is told, by the markup or by the pretender that renders it, so that the
 * lack of a child or of a text is one of the element: not when something that is not known is among them
 * ({@link rendersUnknownNode}), nor for an element that a pretender declares without what it holds. It says nothing of
 * what the children hold, nor of a block of template syntax, which is a child itself.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param el - The element
 * @returns `true` if its children are the ones that {@link getRenderedChildNodes} gives
 */
export function tellsChildren<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: MLElement<T, O>,
): boolean {
	const context = el.pretenderContext;
	const isDeclaredWithoutContent = context?.type === 'origin' && context.declared === true && !context.knownChildren;
	return !isDeclaredWithoutContent && !rendersUnknownNode(el);
}

/**
 * Whether the text that an element gives as the target of a reference (`aria-labelledby`) is not known from the
 * markup: it is one that a pretender declares without what it holds (a heading declared as `h2` renders its
 * text), or it has content that the markup does not tell ({@link hasUnknownContent}). One that renders none of its
 * children gives no text of them, whatever they are.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param el - The element that a reference refers to
 * @param referrer - The element that refers to it
 * @returns `true` if the text it gives is not known
 * @see https://w3c.github.io/accname/#comp_labelledby
 */
export function referencedTextMayBeUnknown<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: MLElement<T, O>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	referrer: MLElement<T, O> | null = null,
): boolean {
	return !hasUnrenderedChildren(el) && (!tellsChildren(el) || hasUnknownContent(el, referrer));
}
