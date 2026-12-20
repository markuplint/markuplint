/* eslint-disable @typescript-eslint/prefer-readonly-parameter-types -- these interfaces describe mutable DOM objects */

import type { AccnameElement } from '../algorithm/aria/accname/types.js';
import type { MatchState } from '../utils/match-state.js';

/**
 * An attribute as the algorithms of this package read it.
 */
export interface SpecAttr {
	readonly localName: string;
	/**
	 * `true` when the framework does not output the attribute (`disabled={false}`): a lookup by name
	 * does not find it, though it is still one of the element's `attributes`. Only MLDOM has it.
	 */
	readonly isAbsent?: boolean;
	/**
	 * `true` when the value is written in the syntax of the framework or the template engine, so the markup
	 * does not say what it is at run time. Only MLDOM has it.
	 */
	readonly isDynamicValue?: true;
	/**
	 * `true` when the component that a bare `as` attribute makes stand for the element may take the attribute for
	 * itself, so the element does not have it as written (`MLAttr#mayBeConsumed`). Only MLDOM has it.
	 */
	readonly mayBeConsumed?: boolean;
}

/**
 * The root of the tree of an element (a document, a document fragment, or a shadow root), as the
 * algorithms read it.
 */
export interface SpecRoot {
	readonly nodeType: number;
	readonly childElements: Iterable<SpecElement>;
	/**
	 * `true` for the document of a file that is a part of a page (`MLDocument#isFragment`), which another file
	 * completes (see `hasElementOfUnknownId`).
	 */
	readonly isFragment?: boolean;
	findElementById?(id: string): SpecElement | null;
	/**
	 * The descendant elements in tree order, with the elements that a pretender declares put in where the
	 * component renders them (`MLParentNode#elementsInTreeOrder`).
	 */
	elementsInTreeOrder(): Iterable<SpecElement>;
	/** The elements of this tree that the selector matches, not those in the content of a `template` element. */
	querySelectorAll(selectors: string): Iterable<SpecElement>;
}

/**
 * What the algorithms of this package (roles, ARIA properties, content models, the accessible name)
 * read of an element. `MLElement` of `@markuplint/ml-core` is the only implementation.
 */
export interface SpecElement extends AccnameElement {
	readonly nodeName: string;
	readonly attributes: Iterable<SpecAttr>;
	getAttrNode(name: string): SpecAttr | null;
	readonly parentElement: SpecElement | null;
	readonly childElements: Iterable<SpecElement>;
	matches(selectors: string): boolean;
	/**
	 * Whether the element matches the selector, does not, or the markup does not decide it (`MLElement#matchState`).
	 */
	matchState(selectors: string): MatchState;
	/**
	 * Whether code may set or override the attribute (`MLElement#mayHaveUnknownAttribute`).
	 */
	mayHaveUnknownAttribute(name: string): boolean;
	/**
	 * Whether code may set or override the attribute, so that what the markup tells of it is not what the element has:
	 * a spread attribute, or the element that a bare `as` attribute names (`MLElement#attributeMayBeSetByCode`).
	 * It is {@link SpecElement.mayHaveUnknownAttribute} without what the element renders that the markup does not show.
	 */
	attributeMayBeSetByCode(name: string): boolean;
	getRootNode(): SpecRoot;
	/**
	 * The slot that places the element in the flat tree: `null` for an element of a shadow host that no
	 * slot takes (not rendered), `undefined` for an element that is not one or whose assignment is not known.
	 */
	getFlatTreeSlot(): SpecElement | null | undefined;
	/**
	 * Whether the tree of the element may hold an element whose `id` the markup does not tell (see
	 * `hasElementOfUnknownId`).
	 */
	treeMayHoldUnknownId(): boolean;
	/**
	 * Whether the text that the element gives as the target of a reference (`aria-labelledby`) is not known
	 * from the markup (see `labelledbyMayReferToUnknownId`).
	 */
	referencedTextMayBeUnknown(): boolean;
}
