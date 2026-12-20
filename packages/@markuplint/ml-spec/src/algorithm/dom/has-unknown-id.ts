import type { SpecAttr, SpecElement } from '../../types/spec-element.js';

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
 * `isRoleUnknown` of `@markuplint/rules` rests on the same premise for a `role` that code gives, with a
 * criterion of its own. `MLElement#mayHaveUnknownAttribute` of `@markuplint/ml-core` asks it of any attribute (the
 * spread attribute, the component that no pretender resolved) for the heading offset: a change to what counts as
 * a spread or a component belongs to both. What counts here, and why, is in the module comment of
 * `helper/unknown-id.ts` of `@markuplint/ml-core`, which `MLElement#treeMayHoldUnknownId` answers from.
 *
 * An `aria-labelledby` token that does find an element is undecidable too when the text of that element is not
 * known (`MLElement#referencedTextMayBeUnknown` of `@markuplint/ml-core`: an element that a pretender declares,
 * or one whose content is not known); {@link labelledbyMayReferToUnknownId} reads both.
 *
 * That is a decision of markuplint, as it does not decide what it cannot know, and not text of a
 * specification: the specifications define an id and an id reference, and not an id that is not
 * known yet. Nor do they say anything of a source file: a file that is a part of a page (a component of a
 * framework, a partial: `MLDocument#isFragment` of `@markuplint/ml-core`, which a parser gives, an HTML file
 * without a document type and an `html` element, or any file in `parserOptions.documentMode: 'fragment'`) is
 * completed by another file, which may hold the id, so its document is a tree that may hold it. A file that is
 * the whole document (`<!doctype html><html>`, or `documentMode: 'document'`) is decided by its markup.
 *
 * `isDynamicValue` is read from the attribute that `@markuplint/ml-core` hands over. An attribute that
 * the framework does not output (`id={undefined}`) is not returned by `getAttrNode` of
 * `@markuplint/ml-core`, so it is not counted either. The Rust engine follows the same criterion
 * (`tree_may_hold_unknown_id` of `crates/markuplint-rules`).
 *
 * @see https://html.spec.whatwg.org/multipage/dom.html#the-id-attribute
 */

import { splitOnAsciiWhitespace } from '@markuplint/shared';

/**
 * Whether the value of the attribute is not known until it is rendered (`aria-labelledby={id}`).
 *
 * @param attr - The attribute that `getAttrNode` returns, or `null` for an element that has none
 * @returns `true` if the attribute is there and its value is not known
 */
export function isUnknownValueAttr(attr: SpecAttr | null): boolean {
	return !!attr?.isDynamicValue;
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
export function isWrittenAttrUnknown(el: SpecElement, name: string): boolean {
	const attr = el.getAttrNode(name);
	if (!attr) {
		return false;
	}
	return !!attr.isDynamicValue || !!attr.mayBeConsumed || mayAttrBeSetByCode(el, name);
}

/**
 * Whether code may set or override the attribute of the element (`MLElement#attributeMayBeSetByCode` of
 * `@markuplint/ml-core`): a spread attribute, or the element that a bare `as` attribute names.
 *
 * @param el - The element
 * @param name - The name of the attribute
 * @returns `true` if code may set or override it
 */
export function mayAttrBeSetByCode(el: SpecElement, name: string): boolean {
	return el.attributeMayBeSetByCode(name);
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
 * `getAttrNode` of `@markuplint/ml-core`, so it refers to nothing. A value of nothing but white space
 * has no token.
 *
 * @param el - The element that has the `aria-labelledby`
 * @returns `true` if the reference may be to an element that gives a name
 * @see https://w3c.github.io/accname/#comp_labelledby
 */
export function labelledbyMayReferToUnknownId(el: SpecElement): boolean {
	if (isUnknownValueAttr(el.getAttrNode('aria-labelledby'))) {
		return true;
	}
	const resolved = resolveLabelledby(el);
	if (!resolved) {
		return false;
	}
	if (resolved.some(target => target?.referencedTextMayBeUnknown() === true)) {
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
export function labelledbyRefersToElement(el: SpecElement): boolean {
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
function resolveLabelledby(el: SpecElement): (SpecElement | null)[] | null {
	const attr = el.getAttrNode('aria-labelledby');
	const root = el.getRootNode();
	if (!attr || isUnknownValueAttr(attr) || (root.nodeType !== 9 && root.nodeType !== 11)) {
		return null;
	}
	const ids = splitOnAsciiWhitespace(el.getAttrValue('aria-labelledby') ?? '');
	if (ids.length === 0) {
		return null;
	}
	return ids.map(id => root.findElementById?.(id) ?? null);
}

/**
 * Whether the tree that `el` is in (its `getRootNode()`: the document, the content of a `template`
 * element or a shadow root, each a tree of its own) may have an element whose `id` the markup does not
 * tell, or is the document of a file that is a part of a page (`MLDocument#isFragment`, see the module comment).
 * `@markuplint/ml-core` answers for its own tree (`MLElement#treeMayHoldUnknownId`).
 *
 * @param el - An element of the tree
 * @returns `true` if the tree may hold such an element; `false` if it is in no tree
 * @see https://html.spec.whatwg.org/multipage/dom.html#the-id-attribute
 */
export function hasElementOfUnknownId(el: SpecElement): boolean {
	const root = el.getRootNode();
	if (root.nodeType !== 9 && root.nodeType !== 11) {
		return false;
	}
	// The document of a file that is a part of a page (see the module comment)
	if (root.isFragment === true) {
		return true;
	}
	return el.treeMayHoldUnknownId();
}
