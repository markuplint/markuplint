/**
 * @module
 *
 * What an id reference may refer to when the markup does not tell the id.
 *
 * An element whose `id` is not known until it is rendered (`<h2 id={x}>`), an element whose spread
 * attribute may carry one (`<h2 {...props}>`), a component that no pretender resolved, content that is
 * not known (`{children}`, a pretender whose `contents` has an unknown entry), and an element that a
 * pretender declares (a slot wrapper, an entry of `contents`) that is one of those (an `id` that is
 * `{ dynamic: true }`, a spread taken over from the usage site, a component name), may be the element that a
 * reference refers to. A rule that reports a reference to nothing, or an algorithm that decides from the
 * element that a reference finds, takes the tree to be undecidable instead (`no-refer-to-non-existent-id`
 * does the same). For an `aria-labelledby`, {@link labelledbyMayReferToUnknownId} below is the one reader
 * of the criterion: `isValidLandmarkRole` of `get-explicit-role.ts` in this package,
 * `MLElement#mayHaveAccessibleName` of `@markuplint/ml-core` (so `:aria(has name)` and
 * `require-accessible-name`), the `:aria()` selector of `@markuplint/selector` and
 * `accnameMayComeFromUnknownContent` of `@markuplint/rules` ask it, so a change to the criterion belongs
 * here.
 *
 * `isRoleUnknown` of this package rests on the same premise for a `role` that code gives, with a
 * criterion of its own. `MLElement#mayHaveUnknownAttribute` of `@markuplint/ml-core` asks it of any attribute (the
 * spread attribute, the component that no pretender resolved) for the heading offset: a change to what counts as
 * a spread or a component belongs to both. What counts here, and why, is in the module comment of
 * `helper/unknown-id.ts` of `@markuplint/ml-core`, which `MLElement#treeMayHoldUnknownId` answers from.
 *
 * An `aria-labelledby` token that does find an element is undecidable too when the text of that element is not
 * known (`MLElement#referencedTextMayBeUnknown` of `@markuplint/ml-core`: an element that a pretender declares
 * without what it holds, or one whose content is not known); {@link labelledbyMayReferToUnknownId} reads both.
 *
 * That is a decision of markuplint, as it does not decide what it cannot know, and not text of a
 * specification: the specifications define an id and an id reference, and not an id that is not
 * known yet. Nor do they say anything of a source file: a file that is a part of a page (a component of a
 * framework, a partial: `MLDocument#isFragment` of `@markuplint/ml-core`, which a parser gives, an HTML file
 * without a document type and an `html` element, or any file in `parserOptions.documentMode: 'fragment'`) is
 * completed by another file, which may hold the id, so its document is a tree that may hold it. A file that is
 * the whole document (`<!doctype html><html>`, or `documentMode: 'document'`) is decided by its markup.
 *
 * `treeMayHoldUnknownId` and `isDynamicValue` are read from what `@markuplint/ml-core` hands over; a DOM
 * has neither, so the scan that stands for them finds nothing in a tree of a real DOM. An
 * attribute that the framework does not output (`id={undefined}`) is not returned by `getAttributeNode` of
 * `@markuplint/ml-core`, so it is not counted either.
 *
 * @see https://html.spec.whatwg.org/multipage/dom.html#the-id-attribute
 */

import { splitOnAsciiWhitespace } from '@markuplint/shared';

import { getReferencedElement } from '../aria/id-reference.js';

/**
 * The attribute as `@markuplint/ml-core` hands it over: `isDynamicValue` is true for a value that is not
 * known until it is rendered, and `mayBeConsumed` for a prop that the component that a bare `as` attribute makes
 * stand for the element may take for itself (`MLAttr#mayBeConsumed`). `isAbsent` is true for one that the framework does
 * not output, `togglesDisplay` for one that shows and hides the element (`v-show`, `x-show`), and `isNamedBy` tells
 * whether a name is that of the attribute (`:style` of Vue is a `style`). `isPrefixedBy` tells what the
 * name starts with, as written too, and `equal`, `startQuote` and `valueNode` are
 * tokens of the source.
 */
export type MLAttrLike = Attr & {
	readonly isDynamicValue?: boolean;
	readonly mayBeConsumed?: boolean;
	readonly isAbsent?: true;
	readonly isAlwaysOutput?: boolean;
	readonly togglesDisplay?: true;
	readonly isNamedBy?: (name: string) => boolean;
	readonly isPrefixedBy?: (prefix: string) => boolean;
	readonly equal?: { readonly raw: string } | null;
	readonly startQuote?: { readonly raw: string } | null;
	readonly valueNode?: { readonly raw: string } | null;
};

/**
 * The element as `@markuplint/ml-core` hands it over: `treeMayHoldUnknownId` is the answer of its own
 * tree, `referencedTextMayBeUnknown` whether the text it gives as the target of a reference is not known
 * (an element that a pretender declares, or one with content the markup does not tell), and
 * `attributeMayBeSetByCode` whether code may set or override an attribute (a spread attribute, or the element that
 * a bare `as` attribute names). A DOM has none of them.
 */
type MLElementLike = Element & {
	readonly treeMayHoldUnknownId?: () => boolean;
	readonly referencedTextMayBeUnknown?: (referrer?: Element) => boolean;
	readonly attributeMayBeSetByCode?: (name: string) => boolean;
};

/**
 * Whether the value of the attribute is not known until it is rendered (`aria-labelledby={id}`).
 *
 * @param attr - The attribute that `getAttributeNode` returns, or `null` for an element that has none
 * @returns `true` if the attribute is there and its value is not known
 */
export function isUnknownValueAttr(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	attr: Attr | null,
): boolean {
	return !!(attr as MLAttrLike | null)?.isDynamicValue;
}

/**
 * Whether the markup does not tell what the element has for an attribute that is written on it: its value is not
 * known until it is rendered (`aria-owns={ids}`), the component that a bare `as` attribute makes stand for the element
 * may take it for itself, or a spread attribute after it may override it. An attribute that is not written is
 * `false` here: whether code may set it is {@link mayAttrBeSetByCode}.
 *
 * @param el - The element
 * @param name - The name of the attribute
 * @returns `true` if the attribute is written and what the element has for it is not known
 */
export function isWrittenAttrUnknown(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	name: string,
): boolean {
	const attr = el.getAttributeNode(name) as MLAttrLike | null;
	if (!attr) {
		return false;
	}
	return !!attr.isDynamicValue || !!attr.mayBeConsumed || mayAttrBeSetByCode(el, name);
}

/**
 * Whether code may set or override the attribute of the element (`MLElement#attributeMayBeSetByCode` of
 * `@markuplint/ml-core`): a spread attribute, or the element that a bare `as` attribute names. A DOM has no code.
 *
 * @param el - The element
 * @param name - The name of the attribute
 * @returns `true` if code may set or override it
 */
export function mayAttrBeSetByCode(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	name: string,
): boolean {
	return (el as MLElementLike).attributeMayBeSetByCode?.(name) === true;
}

/**
 * Whether the `aria-labelledby` of the element may refer to an element that gives a name, as far as the
 * markup tells: its value is not known until it is rendered (`aria-labelledby={id}`), a token refers
 * to no element of the tree while the tree may have an element whose `id` is not known
 * ({@link hasElementOfUnknownId}: `<p id={id}>`), or a token refers to an element whose text is not known
 * (`MLElement#referencedTextMayBeUnknown` of `@markuplint/ml-core`: an element that a pretender declares,
 * which declares no content). Such a reference is not known to give nothing, and markuplint does not decide
 * what it cannot know.
 *
 * `isValidLandmarkRole` of `get-explicit-role.ts`, `MLElement#mayHaveAccessibleName` of
 * `@markuplint/ml-core` and `:aria(has name)` of `@markuplint/selector` read it, so the criterion is in one
 * place. An attribute that the framework does not output (`aria-labelledby={undefined}`) is not returned by
 * `getAttributeNode` of `@markuplint/ml-core`, so it refers to nothing. A value of nothing but white space
 * has no token.
 *
 * @param el - The element that has the `aria-labelledby`
 * @returns `true` if the reference may be to an element that gives a name
 * @see https://w3c.github.io/accname/#comp_labelledby
 */
export function labelledbyMayReferToUnknownId(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
): boolean {
	if (isUnknownValueAttr(el.getAttributeNode('aria-labelledby'))) {
		return true;
	}
	const resolved = resolveLabelledby(el);
	if (!resolved) {
		return false;
	}
	if (resolved.some(target => target && (target as MLElementLike).referencedTextMayBeUnknown?.(el) === true)) {
		return true;
	}
	return resolved.some(target => !target) && hasElementOfUnknownId(el);
}

/**
 * Whether a token of the `aria-labelledby` of the element refers to an element of the tree it is in.
 * The tokens of a value that is not known until it is rendered are not known, so it refers to none.
 *
 * @param el - The element that has the `aria-labelledby`
 * @returns `true` if at least one token refers to an element
 */
export function labelledbyRefersToElement(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
): boolean {
	return !!resolveLabelledby(el)?.some(target => !!target);
}

/**
 * Looks each token of the `aria-labelledby` of the element up in the tree it is in, which is the document,
 * the content of a `template` element or a shadow root, each a tree of its own. The value is the one the DOM has
 * (the markuplint DOM decodes the character references of a value written in the markup), as the ids are.
 *
 * @param el - The element that has the `aria-labelledby`
 * @returns The element each token refers to (`null` for none), or `null` for an element that is in no tree,
 * has no `aria-labelledby`, has a value that is not known until it is rendered (its tokens are not known),
 * or has a value of nothing but white space, which has no token
 */
function resolveLabelledby(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
): (Element | null)[] | null {
	const attr = el.getAttributeNode('aria-labelledby');
	const root = el.getRootNode();
	if (!attr || isUnknownValueAttr(attr) || (root.nodeType !== 9 && root.nodeType !== 11)) {
		return null;
	}
	const ids = splitOnAsciiWhitespace(attr.value);
	if (ids.length === 0) {
		return null;
	}
	return ids.map(id => getReferencedElement(el, id));
}

/**
 * The answer for each tree. A tree does not change while a document is verified, as the map of ids that
 * `MLElement#getReferencedElement` of `@markuplint/ml-core` builds once does not.
 */
const cache = new WeakMap<object, boolean>();

/**
 * Whether the tree that `el` is in (its `getRootNode()`: the document, the content of a `template`
 * element or a shadow root, each a tree of its own) may have an element whose `id` the markup does not
 * tell, or is the document of a file that is a part of a page (`MLDocument#isFragment`, see the module comment).
 * `@markuplint/ml-core` answers for its own tree (`MLElement#treeMayHoldUnknownId`); the tree of a
 * DOM is scanned for an `id` that is not known until it is rendered. The answer is the same for every
 * element of the tree, so it is computed once for the tree: call it on a tree that is not changed after
 * the first call, such as the document of `@markuplint/ml-core`.
 *
 * @param el - An element of the tree
 * @returns `true` if such an element is in the tree; `false` if it is in no tree
 * @see https://html.spec.whatwg.org/multipage/dom.html#the-id-attribute
 */
export function hasElementOfUnknownId(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
): boolean {
	const root = el.getRootNode();
	if (root.nodeType !== 9 && root.nodeType !== 11) {
		return false;
	}
	// The document of a file that is a part of a page (see the module comment); a DOM has no such property
	if ((root as Node & { readonly isFragment?: boolean }).isFragment === true) {
		return true;
	}
	const treeMayHoldUnknownId = (el as MLElementLike).treeMayHoldUnknownId;
	if (typeof treeMayHoldUnknownId === 'function') {
		return treeMayHoldUnknownId.call(el);
	}
	let result = cache.get(root);
	if (result === undefined) {
		result = false;
		for (const e of (root as Document).querySelectorAll('[id]')) {
			if (isUnknownValueAttr(e.getAttributeNode('id'))) {
				result = true;
				break;
			}
		}
		cache.set(root, result);
	}
	return result;
}
