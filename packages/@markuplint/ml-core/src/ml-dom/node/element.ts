/* global StylePropertyMap, StylePropertyMapReadOnly */

import type { LabelOfControl } from '../helper/labels.js';
import type { DeclarativeShadowRootAttachment } from '../helper/tree-scope.js';
import type { MLBlock } from './block.js';
import type { MLChildNode } from './child-node.js';
import type { MLDocument } from './document.js';
import type { MLNamedNodeMap } from './named-node-map.js';
import type { MLNode } from './node.js';
import type { ElementNodeType, KnownChildren, PretenderContext, PretenderSlotContent, WrittenTag } from './types.js';
import type {
	ElementType,
	MLASTAttr,
	MLASTBlockBehavior,
	MLASTElement,
	MLASTElementCloseTag,
	MLASTSpreadAttr,
	NamespaceURI,
	MLASTExpressionRange,
} from '@markuplint/ml-ast';
import type {
	OriginalNode,
	PlainData,
	Pretender,
	PretenderARIA,
	PretenderAttr,
	RegexSelector,
	RuleConfigValue,
	RuleInfo,
} from '@markuplint/ml-config';
import type { AccnameResult, AccnameSource, AccnameVisit, ARIAVersion, MatchState } from '@markuplint/ml-spec';

import { getLabelableState, getSpecByTagName, labelledbyMayReferToUnknownId, memoizeAnswer } from '@markuplint/ml-spec';
import { pretenderNamespaceToURI } from '@markuplint/ml-config';
import {
	ConfigParserError,
	getChildNamespace,
	inferFragmentNamespace,
	UNKNOWN_ELEMENT_NAME,
} from '@markuplint/parser-utils';
import type { SelectorMatches } from '@markuplint/selector';
import {
	InvalidSelectorError,
	createSelector,
	matchSelector,
	typeNameMatches,
	withOutputOnly,
	withUnknownTop,
} from '@markuplint/selector';

import {
	getAccnameOfEveryBranch,
	getAccnameResult,
	getAccnameVisits,
	getHostLanguageLabelSource,
	getNamingFigcaption,
	getReferencedTextAlternative,
} from '../helper/accname.js';
import { adjustForeignTagName } from '../helper/foreign-tag-names.js';
import { getLabels } from '../helper/labels.js';
import { literalToExpression } from '../helper/literal-values.js';
import type { PretenderFinder } from '../helper/pretender-finder.js';
import type { DeclaredElement } from '../helper/slot-content.js';
import { elementsAsWritten, isSettled, keepIfSettled, readAsRendered } from '../helper/as-written.js';
import { getChildNodesWithText, getNodesInPlace } from '../helper/child-nodes.js';
import { getReferencedElement } from '../helper/id-reference.js';
import { markPretendedAttr } from '../helper/pretended-attrs.js';
import {
	getAssignedNodes,
	getAssignedSlot,
	getFlatTreeSlot,
	getFlattenedSlottables,
} from '../helper/slot-assignment.js';
import { isConditionInExpression } from '../helper/conditional-block.js';
import { getElementsBeside, getPlaceChildren, getTreeChildren, getTreeSiblings } from '../helper/rendered-children.js';
import { readValuesOfExpression, rendersNodesAlone } from '../helper/values-of-expression.js';
import { createSlotContent, getSlotWrapper, isRenderedByComponent, isUnknownWrapper } from '../helper/slot-content.js';
import {
	getDeclarativeShadowRootAttachment,
	getDeclarativeShadowRootMode,
	getShadowRootTemplate,
	isHTMLTemplateElement,
	isRenderedAwayElement,
	rendersContentElsewhere,
	keepsLightChildren,
} from '../helper/tree-scope.js';
import { referencedTextMayBeUnknown } from '../helper/unknown-content.js';
import { treeMayHoldUnknownId } from '../helper/unknown-id.js';
import {
	after,
	before,
	nextElementSibling,
	previousElementSibling,
	remove,
	replaceWith,
} from '../manipulations/child-node-methods.js';
import { MLAttr } from './attr.js';
import { MLDocumentFragment } from './document-fragment.js';
import { MLDomTokenList } from './dom-token-list.js';
import { MLElementCloseTag } from './element-close-tag.js';
import { findDecidingAttr, toNamedNodeMap } from './named-node-map.js';
import { toHTMLCollection, toNodeList } from './node-list.js';
import { MLParentNode } from './parent-node.js';
import { MLShadowRoot } from './shadow-root.js';
import { MLText } from './text.js';
import { UnexpectedCallError, asciiLowerCase, hasText, isFatalError, vuePropKey } from '@markuplint/shared';

const HTML_NAMESPACE = 'http://www.w3.org/1999/xhtml';

/** Whether what is in an element tells the namespace in its place, as in {@link inferFragmentNamespace} */
function isLookedInto(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	element: MLElement<any, any>,
): boolean {
	return (
		element.isFragment ||
		element.renderedAway === true ||
		(element.localName === 'slot' && element.ownerMLDocument.slotElement === 'framework') ||
		(element.elementType !== 'authored' && element.localName === 'a')
	);
}

/**
 * The names of the elements that are rendered side by side in an element, with those in an `a` in its place, as
 * {@link inferFragmentNamespace} takes them.
 */
function* getNamesIn(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	parent: MLNode<any, any>,
): Generator<string, void> {
	for (const child of parent.childNodes) {
		if (!child.is(child.ELEMENT_NODE) || isLookedInto(child)) {
			yield* getNamesIn(child);
		} else if (child.elementType !== 'authored') {
			yield child.localName;
		}
	}
}

/**
 * Represents a DOM Element node wrapper in the markuplint DOM tree.
 * Provides access to element attributes, tag names, namespace, ARIA properties,
 * accessibility information, pretender context, and CSS selector matching.
 * This is the primary class used for linting HTML elements.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 */
export class MLElement<T extends RuleConfigValue, O extends PlainData = undefined>
	extends MLParentNode<T, O, MLASTElement>
	implements Element, HTMLOrSVGElement, HTMLElement
{
	#attributes: MLAttr<T, O>[];

	/**
	 * The closing tag for this element, or null if the element has none in the source (self-closing, void, or
	 * closed by the end of its parent or of the file). An element whose start tag is omitted ({@link isOmitted})
	 * has one when the source writes its end tag.
	 */
	readonly closeTag: MLElementCloseTag<T, O> | null;

	/**
	 * The end tags of the element that other branches have than the one with {@link closeTag}: the first `</div>` of
	 * `<% if (a) { %></div><% } else { %></div><% } %>`. A render has one of them.
	 *
	 * @implements `@markuplint/ml-core` API: `MLElement`
	 */
	readonly otherCloseTags: readonly MLElementCloseTag<T, O>[];

	/**
	 * Element type
	 *
	 * - `html`: From native HTML Standard
	 * - `web-component`: As the Web Component according to HTML Standard
	 * - `authored`:  Authored element (JSX Element etc.) through the view framework or the template engine.
	 */
	readonly elementType: ElementType;

	/**
	 * What the name of the element starts with, in lower case, when code gives the rest of it: `h` of
	 * `<h<%= level %>>`, and an empty string of `<<%= tag %>>` and `<svelte:element this={tag}>`. What the element is is
	 * not known (`elementType` is `'authored'`), but a rule can tell what it cannot be. `undefined` when the source has
	 * the name.
	 */
	readonly partialName: string | undefined;
	#getChildElementsAndTextNodeWithoutWhitespacesCache: (MLElement<T, O> | MLText<T, O>)[] | undefined;
	/**
	 * Whether this element belongs to a non-HTML namespace (e.g., SVG or MathML).
	 *
	 * Unlike {@link namespaceURI}, it does not follow the pretender of the element: the tag of
	 * a component is not that of the element it renders. It does follow the pretender of what
	 * the element is in, as an element given to a component as a child ends up inside what the
	 * component renders: whether the case of the name is kept there, and whether `/>` closes the
	 * element, as in `<my:icon><path /></my:icon>` of a template language, whose page has the
	 * `path` in an `svg`. How the tag is read in the source alone is told by {@link writtenTag}.
	 */
	get isForeignElement(): boolean {
		return this.#namespaceURI !== HTML_NAMESPACE;
	}

	/**
	 * Whether the tag of this element is read by the HTML parser, which lower-cases the name of the
	 * tag: the element is not a component, the language does not keep the case of a tag name, and
	 * its elements are not set through the DOM API (see {@link MLDocument.attrNameRoute}).
	 */
	get #isNamedByHTMLParser(): boolean {
		const document = this.ownerMLDocument;
		return (
			this.elementType === 'html' && !document.tagNameCaseSensitive && document.attrNameRoute === 'html-parser'
		);
	}

	/**
	 * The local name as the tag, or the string that names the element ({@link isNamedByValue}), gives it, before the case of it is folded. Only what makes an element of SVG or
	 * MathML through the DOM API (`createElementNS` of JSX and Vue) takes a prefix off: `<svg:rect />` in an `<svg>`
	 * is a `rect`. To the HTML parser, and to `createElement`, `foo:div` is the name as a whole.
	 *
	 * @see https://dom.spec.whatwg.org/#validate-and-extract
	 * @see https://html.spec.whatwg.org/multipage/parsing.html#create-an-element-for-the-token
	 */
	get #localName(): string {
		return this.#getLocalNameIn(this.#namespaceURI);
	}

	#getLocalNameIn(namespace: NamespaceURI): string {
		const { nodeName, renamedFrom } = this._astToken;
		// The parser changes the name only in HTML: an `image` in a component that renders an `svg` is one of SVG
		const name = namespace === HTML_NAMESPACE ? nodeName : (renamedFrom ?? nodeName);
		return namespace !== HTML_NAMESPACE && this.ownerMLDocument.attrNameRoute === 'dom-api'
			? name.split(':')[1] || name
			: name;
	}

	/**
	 * Whether two names would be one attribute on this element, for names that no attribute of the
	 * element stands behind (the names of a spec, of an option or of a rule value, where the
	 * attribute may be missing). It is {@link MLAttr.isNamedBy} without an attribute, so it does not know the
	 * name that a directive is written with.
	 *
	 * The HTML syntax folds the ASCII case. A name that code sets through the DOM API is folded
	 * only on an element of the HTML namespace: on an SVG or MathML element it keeps its spelling,
	 * and a name with a capital letter is a prop of the framework. The props of a component are
	 * not folded, except that Vue camelizes them.
	 *
	 * With no attribute, whether the name is set through the DOM API is up to the parser alone: the
	 * attribute is not dynamic, so Svelte's name is read as the HTML parser reads it.
	 *
	 * @see https://dom.spec.whatwg.org/#dom-element-setattribute
	 * @see https://html.spec.whatwg.org/multipage/parsing.html#attribute-name-state
	 *
	 * @param a - A name
	 * @param b - The other name
	 * @returns `true` if both names are one attribute on this element
	 */
	isSameAttrName(a: string, b: string): boolean {
		if (a === b) {
			return true;
		}
		if (this.elementType === 'authored') {
			return this.ownerMLDocument.componentNameVariants && vuePropKey(a) === vuePropKey(b);
		}
		if (this.ownerMLDocument.attrNameRoute === 'dom-api' && (this.isForeignElement || /[A-Z]/.test(a + b))) {
			return false;
		}
		return asciiLowerCase(a) === asciiLowerCase(b);
	}

	/**
	 * Whether the `#custom` entry of a content model category (`:model(flow)` etc.) covers this element.
	 *
	 * Anything that is not a native HTML element counts, an authored component (`<Foo />`)
	 * as well as an autonomous custom element (`<x-foo>`). Keep it in step with `isTreatedAsCustom`
	 * of `permitted-contents` (any mode but `'origin'`), which applies the same criterion to `#custom`;
	 * they are separate on purpose, as `isTreatedAsCustom` also serves the `'origin'` mode.
	 *
	 * Like {@link localName}, it follows the pretender, since a selector sees the element
	 * the component renders. A pretender target is created with `elementType: 'html'`, so it
	 * is a custom element when its own name has a hyphen. A target whose name is a component
	 * (`Tabs.Root`; the rule is the parser's, see {@link MLDocument.isComponentName}) is created as
	 * `'authored'` and counts like one written directly: the scanners of `pretenders.auto` end a chain at such a name when
	 * they cannot resolve it, and what that component renders is not known.
	 *
	 * Known limitation: the hyphen test is only the hyphen. A pretender target named after a reserved
	 * hyphenated name (`annotation-xml`, `font-face`, ...) counts as custom here, whereas the same
	 * element written directly does not. `isTreatedAsCustom` shares the limitation.
	 */
	get isCustomElement(): boolean {
		if (this.pretenderContext?.type === 'pretender') {
			const { as } = this.pretenderContext;
			return as.elementType === 'authored' || as.localName.includes('-');
		}
		return this.elementType !== 'html';
	}

	/**
	 * Whether the document tells the case of a tag name apart (see {@link MLDocument.tagNameCaseSensitive}).
	 * A type selector reads it, as {@link localName} alone cannot tell it: an element that HTML names
	 * case-insensitively (`<foobar>`) has a lowercase-folded pair of `localName` / `nodeName` in
	 * every document, but in JSX it is not `<FooBar>`.
	 *
	 * @implements `SelectorElement#tagNameCaseSensitive` of `@markuplint/selector`
	 */
	get tagNameCaseSensitive(): boolean {
		return this.ownerMLDocument.tagNameCaseSensitive;
	}

	/**
	 * The child elements in the tree of this element (`getTreeChildren` of `rendered-children.ts`): for a component, those
	 * that it renders, of which {@link children} has only the ones given to it at the usage site. Those in every branch
	 * of a condition are among them. The other direction is {@link treeParentElement}.
	 *
	 * @implements `SelectorElement#treeChildren` of `@markuplint/selector`
	 */
	get treeChildren(): readonly MLElement<T, O>[] {
		return getTreeChildren(this);
	}

	/**
	 * The nodes that have the parent of this element in its tree, itself included (`getTreeSiblings` of
	 * `rendered-children.ts`), where {@link previousSibling} and {@link nextSibling} give those that are written next to it.
	 * Those in every branch of a condition are among them, so a reader asks which of them are rendered with this element
	 * ({@link isRenderedWith}). `undefined` for an element that the output does not have.
	 *
	 * @implements `SelectorElement#treeSiblings` of `@markuplint/selector`
	 */
	get treeSiblings(): readonly MLChildNode<T, O>[] | undefined {
		return getTreeSiblings(this);
	}

	/**
	 * {@link treeChildren} with those that are written among them and that the output does not have (`getPlaceChildren` of
	 * `rendered-children.ts`).
	 *
	 * @implements `SelectorElement#placeChildren` of `@markuplint/selector`
	 */
	get placeChildren(): readonly MLElement<T, O>[] {
		return getPlaceChildren(this);
	}

	/**
	 * The elements on one side of this one in its place, with those that the output does not have (`getElementsBeside` of
	 * `rendered-children.ts`). They are told for an element that the output does not have as well, where {@link treeSiblings}
	 * is `undefined`.
	 *
	 * @implements `SelectorElement#getElementsBeside` of `@markuplint/selector`
	 * @param side - The side
	 * @returns The elements, the nearest first
	 */
	getElementsBeside(side: 'before' | 'after'): Iterable<MLElement<T, O>> {
		return getElementsBeside(this, side);
	}

	/**
	 * Whether this element is rendered away, and only tells to which slot of a component what is in it is passed: a
	 * `<template v-slot:name>` of Vue, a `<Fragment slot="name">` of Astro.
	 *
	 * @implements `SelectorElement#tellsSlot` of `@markuplint/selector`
	 */
	get tellsSlot(): boolean {
		return this.slotTarget !== undefined && isRenderedAwayElement(this);
	}

	/**
	 * What this element is for a type selector, in a document that resolves a component by any
	 * spelling of its name (Vue, see {@link MLDocument.componentNameVariants}); `undefined` in any other.
	 *
	 * - `component`: not an HTML element (`<FooBar>`, `<foo-bar>`), which {@link localName} names as written
	 * - `native`: an HTML element that the document takes for native (`<button>`, see {@link MLDocument.isNativeTag}:
	 *   the parser's rule, as Vue's `isNativeTag`, else the specification), the guard of {@link pretending}.
	 *   The element that a pretender stands for is judged by the specification alone
	 * - `unknown-html`: an HTML element that it does not (`<foobar>`; in Vue also `<marquee>`, which has a
	 *   specification but resolves to a component when one is imported)
	 *
	 * Like {@link localName}, it follows the pretender, since a selector sees the element the component
	 * renders. An element of the SVG or MathML namespace has none: it keeps the case of its name.
	 *
	 * @implements `SelectorElement#tagNameKind` of `@markuplint/selector`
	 */
	get tagNameKind(): 'component' | 'native' | 'unknown-html' | undefined {
		const document = this.ownerMLDocument;
		if (!document.componentNameVariants) {
			return;
		}
		const target = this.pretenderContext?.type === 'pretender' ? this.pretenderContext.as : this;
		if (target.isForeignElement) {
			return;
		}
		if (target.elementType !== 'html') {
			return 'component';
		}
		// A tag as written is the language's to resolve; the name a pretender gives (`as`) is the element itself
		const isNative =
			target === this
				? document.isNativeTag(target.localName, target.namespaceURI)
				: getSpecByTagName(document.specs.specs, target.localName, target.namespaceURI) != null;
		return isNative ? 'native' : 'unknown-html';
	}

	/**
	 * Whether a name that a user writes for an element (the `tag` of a rule option, as against the
	 * type name of a selector, which {@link matches} takes) stands for this element, written as it is,
	 * in a document that resolves a component by any spelling of its name (Vue, see
	 * {@link MLDocument.componentNameVariants}): `FooBar` stands for `<foo-bar>` and `<fooBar>`.
	 *
	 * It is `false` in any other document, so that a caller that compares a name as it is can ask
	 * it as well without changing what it does there. It ignores the pretender: the name is the one
	 * the element is written with, or the one that a string gives it ({@link MLElement.readAsWritten}).
	 *
	 * @param name - The name as the user wrote it
	 * @returns Whether the name stands for this element
	 */
	matchesTagNameVariant(name: string): boolean {
		if (!this.ownerMLDocument.componentNameVariants) {
			return false;
		}
		return this.readAsWritten(() => this.tagNameKind !== undefined && typeNameMatches(name, this));
	}

	/**
	 * Whether this element has no start tag in the source: the parser inserted it (e.g., an omitted `<body>` tag in
	 * HTML), or made it again ({@link reconstructedFrom}). It can still have a {@link closeTag}, when the source writes the
	 * end tag (`</body>`).
	 */
	readonly isOmitted: boolean;

	/**
	 * Whether the source has the end tag of the element, but it is {@link closeTag} of the element that another branch has in its
	 * place: the first `div` of `<% if (a) { %><div class="a"><% } else { %><div><% } %>…</div>`.
	 *
	 * @implements `@markuplint/ml-core` API: `MLElement`
	 */
	readonly sharesEndTag: boolean;

	/**
	 * Whether what is after the branch that the element is in is in an element of another branch in the syntax tree, though
	 * the element is open at the end of its branch. Its children are those in its branch only: the first `div` of
	 * `<% if (a) { %><div class="a"><% } else { %><div><% } %>…</div>` has none, and what else it has is not known.
	 *
	 * @implements `@markuplint/ml-core` API: `MLElement`
	 */
	readonly isCutByBranch: boolean;
	#foreignLocalName: string | null = null;

	/**
	 * The namespace URI of this element (e.g., `http://www.w3.org/1999/xhtml` for HTML elements).
	 *
	 * Like {@link localName}, it follows the pretender, so that a namespaced selector
	 * (`svg|svg`) and a spec lookup see the element the component renders. An element
	 * given to a component as a child takes the namespace of where the component renders
	 * it, resolved when the document pretends.
	 */
	get namespaceURI(): NamespaceURI {
		if (this.pretenderContext?.type === 'pretender') {
			return this.pretenderContext.as.namespaceURI;
		}
		return this.#namespaceURI;
	}
	#namespaceURI: NamespaceURI;

	/**
	 * ## Why this cache exists
	 *
	 * Multiple rules and the `:aria(has name)` selector evaluate the accessible name
	 * of every element during a single lint pass. Without caching, the same
	 * expensive tree-walking algorithm (AccName Computation 1.2) runs repeatedly
	 * for the same element — once per consumer. Benchmarks on a 500-element page
	 * show **14,626 total calls** of which **11,573 (79%) are cache hits**,
	 * eliminating redundant computation.
	 *
	 * ## Why memoization is safe
	 *
	 * The MLDOM is **immutable** once constructed — no attributes or child nodes
	 * change during a lint pass. Therefore the accessible name for a given ARIA
	 * version is deterministic and will never become stale. No invalidation
	 * logic is needed. The cache is garbage-collected together with the
	 * MLElement instance when the document is released.
	 *
	 * It holds the answer to each question about the name (`name:1.2`): {@link getAccessibleName},
	 * {@link mayHaveAccessibleName}, {@link getAccessibleNameVisits}, {@link getReferencedTextAlternative} and
	 * {@link getHostLanguageLabelSource}. A name depends on roles, and a role on names, so the answers go through
	 * `memoizeAnswer` of `@markuplint/ml-spec`, which keeps an answer only when it is final.
	 *
	 * Introduced to resolve {@link https://github.com/markuplint/markuplint/issues/2179 | #2179}
	 * (AccName performance bottleneck).
	 *
	 * @see {@link getAccessibleName} — the public method that most callers read it through
	 */
	#nameAnswers: Map<string, unknown> = new Map();
	#labels: readonly LabelOfControl<MLElement<any, any>>[] | undefined;
	#normalizedAttrs: Map<MLAttr<T, O>[], MLNamedNodeMap<T, O>> = new Map();
	#normalizedString: string | undefined;

	readonly ontouchcancel?:
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: TouchEvent,
		  ) => any)
		| null
		| undefined;

	readonly ontouchend?:
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: TouchEvent,
		  ) => any)
		| null
		| undefined;

	readonly ontouchmove?:
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: TouchEvent,
		  ) => any)
		| null
		| undefined;

	readonly ontouchstart?:
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: TouchEvent,
		  ) => any)
		| null
		| undefined;

	/**
	 * The pretender context if this element is participating in pretender behavior,
	 * or null if it is not a pretender or pretended element.
	 *
	 * The virtual element created by `pretending()` is not registered in the
	 * document's `nodeList`; walkers visit only the original element, which
	 * delegates its name and attribute getters to the virtual element.
	 *
	 * The children a rule should validate are not `as.childNodes` (the ones given at
	 * the usage site that the component renders in its default slot). They are the ones
	 * of `helper/rendered-children.ts`, as the component may render elements of its own
	 * around them and beside them.
	 */
	pretenderContext: PretenderContext<MLElement<T, O>, T, O> | null = null;

	/**
	 * Whether this element is a component that pretends to be another element: its name and its attributes are those of
	 * that one, except in {@link readAsWritten}.
	 *
	 * @implements `@markuplint/ml-core` API: `MLElement`
	 */
	get isPretending(): boolean {
		return this.pretenderContext?.type === 'pretender';
	}

	/**
	 * The behavior that the parser gives an element its language marks by an attribute (Vue's `v-if`
	 * and `v-for`), or `null`. See {@link MLASTElement.blockBehavior}.
	 */
	readonly blockBehavior: MLASTBlockBehavior | null;

	/**
	 * What the parser says of whether the framework renders this element away. See {@link MLASTElement.renderedAway}
	 * and {@link MLElement.isRenderedAway}, which is what a caller reads.
	 */
	readonly renderedAway: boolean | undefined;

	/**
	 * The text that this raw-text element renders when its language writes it otherwise than as the source between
	 * the tags, `null` when the content is code whose value the markup does not tell
	 * (`<script type="importmap">{JSON.stringify(map)}</script>` in JSX), and `undefined` when it is the source
	 * between the tags. See {@link MLASTElement.renderedRawText}.
	 *
	 * @implements `@markuplint/ml-core` API: `MLElement`
	 */
	readonly renderedRawText: string | null | undefined;

	/**
	 * The slot of the component that this element is written in, which this element names: it is passed to that slot, or,
	 * when the language renders it away, its children are. `null` for a name that is written as code, and `undefined` when it
	 * names none. See {@link MLASTElement.slotTarget}.
	 *
	 * Which nodes of a component are passed to the same slot is told by `getGivenNodes` of `given-slot.ts`.
	 *
	 * @implements `@markuplint/ml-core` API: `MLElement`
	 */
	readonly slotTarget: string | null | undefined;

	/**
	 * The slot of this component that its children are passed to, when the component names it itself (`v-slot:name` of Vue
	 * on the component). See {@link MLASTElement.childrenSlotTarget}.
	 *
	 * @implements `@markuplint/ml-core` API: `MLElement`
	 */
	readonly childrenSlotTarget: string | null | undefined;

	/**
	 * The tag close character string (e.g., `>` or `/>` or `%>`).
	 */
	readonly tagCloseChar: string;

	/**
	 * The tag as what reads the source takes it, which is not always the element that {@link localName} and
	 * {@link namespaceURI} tell: a pretender changes nothing of how its tag, its end tag and the characters in it are read, nor
	 * does the namespace of where a component renders the element. To a compiler (`TextReading`),
	 * `<component is="textarea">` is a `component`. The HTML parser reads what `#{"textarea"}` of Pug renders, so that is a
	 * `textarea`.
	 *
	 * A rule about the source asks it: whether a tag needs an end tag, or a character has to be escaped. {@link rawName} is the
	 * name as the source has it: its case is not folded, and it is `image` for an `<image>` that the parser makes an
	 * `img`. {@link readAsWritten} reads the element that is written without its pretender, which is a `textarea` for that
	 * `<component>`.
	 *
	 * @implements `@markuplint/ml-core` API: `MLElement`
	 */
	get writtenTag(): WrittenTag {
		// Nothing of it changes after the document is parsed
		this.#writtenTag ??= this.#readWrittenTag();
		return this.#writtenTag;
	}
	#writtenTag: WrittenTag | undefined;

	#readWrittenTag(): WrittenTag {
		const { namespace, contentNamespace } = this._astToken;
		const document = this.ownerMLDocument;
		const isReadByCompiler = this.isNamedByValue && document.textReading !== 'html';
		return {
			localName: isReadByCompiler ? this.rawName : this.#foldName(this.#getLocalNameIn(namespace), namespace),
			namespaceURI: namespace,
			contentNamespaceURI: contentNamespace ?? namespace,
		};
	}

	/**
	 * The tag open character string (e.g., `<` or `<%`).
	 */
	readonly tagOpenChar: string;

	/**
	 * Creates a new MLElement instance from an AST element node.
	 *
	 * @param astNode - The AST element node to wrap
	 * @param document - The owning document
	 */
	constructor(
		astNode: MLASTElement,
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		document: MLDocument<T, O>,
	) {
		super(astNode, document, astNode.isFragment);
		this.#attributes = astNode.attributes.map(attr => new MLAttr(attr, this));
		const pairAstNode = astNode.pairNodeUuid
			? (document.getAstNodeByUuid(astNode.pairNodeUuid) as MLASTElementCloseTag | undefined)
			: null;
		this.closeTag = pairAstNode ? new MLElementCloseTag(pairAstNode, document, this) : null;
		this.otherCloseTags = document
			.getAstCloseTags(astNode.uuid)
			.filter(tag => tag !== pairAstNode)
			.map(tag => new MLElementCloseTag(tag, document, this));
		this.#namespaceURI = astNode.namespace;
		this.elementType = astNode.elementType;
		this.partialName = astNode.partialName;

		this.isOmitted = astNode.isGhost;
		this.sharesEndTag = astNode.sharesEndTag ?? false;
		this.isCutByBranch = astNode.isCutByBranch ?? false;

		this.tagOpenChar = astNode.tagOpenChar;
		this.tagCloseChar = astNode.tagCloseChar;

		this.blockBehavior = astNode.blockBehavior;
		this.renderedAway = astNode.renderedAway;
		this.renderedRawText = astNode.renderedRawText;
		this.slotTarget = astNode.slotTarget;
		this.childrenSlotTarget = astNode.childrenSlotTarget;
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get accessKey(): string {
		throw new UnexpectedCallError('Not supported "accessKey" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get accessKeyLabel(): string {
		throw new UnexpectedCallError('Not supported "accessKeyLabel" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ariaActiveDescendantElement(): MLElement<T, O> | null {
		throw new UnexpectedCallError('Not supported "ariaActiveDescendantElement" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ariaAtomic(): string | null {
		throw new UnexpectedCallError('Not supported "ariaAtomic" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ariaAutoComplete(): string | null {
		throw new UnexpectedCallError('Not supported "ariaAutoComplete" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ariaBrailleLabel(): string | null {
		throw new UnexpectedCallError('Not supported "ariaBrailleLabel" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ariaBrailleRoleDescription(): string | null {
		throw new UnexpectedCallError('Not supported "ariaBrailleRoleDescription" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ariaBusy(): string | null {
		throw new UnexpectedCallError('Not supported "ariaBusy" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ariaChecked(): string | null {
		throw new UnexpectedCallError('Not supported "ariaChecked" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ariaColCount(): string | null {
		throw new UnexpectedCallError('Not supported "ariaColCount" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ariaColIndex(): string | null {
		throw new UnexpectedCallError('Not supported "ariaColIndex" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ariaColIndexText(): string | null {
		throw new UnexpectedCallError('Not supported "ariaColIndexText" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ariaColSpan(): string | null {
		throw new UnexpectedCallError('Not supported "ariaColSpan" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ariaControlsElements(): readonly MLElement<T, O>[] | null {
		throw new UnexpectedCallError('Not supported "ariaControlsElements" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ariaCurrent(): string | null {
		throw new UnexpectedCallError('Not supported "ariaCurrent" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ariaDescribedByElements(): readonly MLElement<T, O>[] | null {
		throw new UnexpectedCallError('Not supported "ariaDescribedByElements" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ariaDescription(): string | null {
		throw new UnexpectedCallError('Not supported "ariaDescription" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ariaDetailsElements(): readonly MLElement<T, O>[] | null {
		throw new UnexpectedCallError('Not supported "ariaDetailsElements" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ariaDisabled(): string | null {
		throw new UnexpectedCallError('Not supported "ariaDisabled" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ariaErrorMessageElements(): readonly MLElement<T, O>[] | null {
		throw new UnexpectedCallError('Not supported "ariaErrorMessageElements" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ariaExpanded(): string | null {
		throw new UnexpectedCallError('Not supported "ariaExpanded" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ariaFlowToElements(): readonly MLElement<T, O>[] | null {
		throw new UnexpectedCallError('Not supported "ariaFlowToElements" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ariaHasPopup(): string | null {
		throw new UnexpectedCallError('Not supported "ariaHasPopup" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ariaHidden(): string | null {
		throw new UnexpectedCallError('Not supported "ariaHidden" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ariaInvalid(): string | null {
		throw new UnexpectedCallError('Not supported "ariaInvalid" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ariaKeyShortcuts(): string | null {
		throw new UnexpectedCallError('Not supported "ariaKeyShortcuts" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ariaLabel(): string | null {
		throw new UnexpectedCallError('Not supported "ariaLabel" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ariaLabelledByElements(): readonly MLElement<T, O>[] | null {
		throw new UnexpectedCallError('Not supported "ariaLabelledByElements" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ariaLevel(): string | null {
		throw new UnexpectedCallError('Not supported "ariaLevel" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ariaLive(): string | null {
		throw new UnexpectedCallError('Not supported "ariaLive" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ariaModal(): string | null {
		throw new UnexpectedCallError('Not supported "ariaModal" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ariaMultiLine(): string | null {
		throw new UnexpectedCallError('Not supported "ariaMultiLine" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ariaMultiSelectable(): string | null {
		throw new UnexpectedCallError('Not supported "ariaMultiSelectable" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ariaOrientation(): string | null {
		throw new UnexpectedCallError('Not supported "ariaOrientation" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ariaOwnsElements(): readonly MLElement<T, O>[] | null {
		throw new UnexpectedCallError('Not supported "ariaOwnsElements" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ariaPlaceholder(): string | null {
		throw new UnexpectedCallError('Not supported "ariaPlaceholder" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ariaPosInSet(): string | null {
		throw new UnexpectedCallError('Not supported "ariaPosInSet" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ariaPressed(): string | null {
		throw new UnexpectedCallError('Not supported "ariaPressed" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ariaReadOnly(): string | null {
		throw new UnexpectedCallError('Not supported "ariaReadOnly" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ariaRequired(): string | null {
		throw new UnexpectedCallError('Not supported "ariaRequired" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ariaRelevant(): string | null {
		throw new UnexpectedCallError('Not supported "ariaRelevant" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ariaRoleDescription(): string | null {
		throw new UnexpectedCallError('Not supported "ariaRoleDescription" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ariaRowCount(): string | null {
		throw new UnexpectedCallError('Not supported "ariaRowCount" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ariaRowIndex(): string | null {
		throw new UnexpectedCallError('Not supported "ariaRowIndex" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ariaRowIndexText(): string | null {
		throw new UnexpectedCallError('Not supported "ariaRowIndexText" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ariaRowSpan(): string | null {
		throw new UnexpectedCallError('Not supported "ariaRowSpan" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ariaSelected(): string | null {
		throw new UnexpectedCallError('Not supported "ariaSelected" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ariaSetSize(): string | null {
		throw new UnexpectedCallError('Not supported "ariaSetSize" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ariaSort(): string | null {
		throw new UnexpectedCallError('Not supported "ariaSort" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ariaValueMax(): string | null {
		throw new UnexpectedCallError('Not supported "ariaValueMax" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ariaValueMin(): string | null {
		throw new UnexpectedCallError('Not supported "ariaValueMin" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ariaValueNow(): string | null {
		throw new UnexpectedCallError('Not supported "ariaValueNow" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ariaValueText(): string | null {
		throw new UnexpectedCallError('Not supported "ariaValueText" property');
	}

	/**
	 * The slot of an open declarative shadow root that this element is assigned to, or `null` when no
	 * slot takes it, the root is closed (the DOM does not expose it), or the assignment is not known
	 * (see {@link MLElement.getFlatTreeSlot}).
	 *
	 * @implements DOM API: `Element`
	 * @see https://dom.spec.whatwg.org/#dom-slotable-assignedslot
	 */
	get assignedSlot(): HTMLSlotElement | null {
		return getAssignedSlot(this) as HTMLSlotElement | null;
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get attributeStyleMap(): StylePropertyMap {
		throw new UnexpectedCallError('Not supported "attributeStyleMap" property');
	}

	/**
	 * Every attribute written on the tag, the second of two spellings of one name too: unlike a DOM
	 * element, which keeps one of them, a rule checks each attribute that the author wrote, and
	 * `no-duplicate-attr` reports the second. Which of them the DOM keeps is what {@link getAttribute}
	 * returns.
	 *
	 * @implements DOM API: `Element`
	 * @see https://dom.spec.whatwg.org/#dom-element-attributes
	 */
	get attributes(): MLNamedNodeMap<T, O> {
		const origin =
			this.pretenderContext?.type === 'pretender' ? this.pretenderContext.as.#attributes : this.#attributes;

		const cached = this.#normalizedAttrs.get(origin);
		if (cached) {
			return cached;
		}

		const map = toNamedNodeMap(origin);
		this.#normalizedAttrs.set(origin, map);
		return map;
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get autocapitalize(): string {
		throw new UnexpectedCallError('Not supported "autocapitalize" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get autocorrect(): boolean {
		throw new UnexpectedCallError('Not supported "autocorrect" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get autofocus(): boolean {
		throw new UnexpectedCallError('Not supported "autofocus" property');
	}

	/**
	 * @implements DOM API: `Element`
	 * @see https://dom.spec.whatwg.org/#ref-for-dom-element-classlist%E2%91%A0
	 */
	get classList(): MLDomTokenList {
		// The `class` that the element has (of two, the one that the language keeps), and what the framework merges
		// with it (`:class` of Vue, `class:list` of Astro, `MLAttr#isDuplicatable`)
		const classAttrs = this.getAttributeToken('class').filter(attr => !attr.overridden);
		const value = classAttrs.map(c => c.value).join(' ');
		return new MLDomTokenList(value, classAttrs);
	}

	/**
	 * @implements DOM API: `Element`
	 * @see https://dom.spec.whatwg.org/#ref-for-dom-element-classname%E2%91%A0
	 */
	get className() {
		return this.classList.value;
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Element`
	 * @see https://www.w3.org/TR/cssom-view-1/#dom-element-clientheight
	 */
	get clientHeight(): number {
		throw new UnexpectedCallError('Not supported "clientHeight" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Element`
	 * @see https://www.w3.org/TR/cssom-view-1/#dom-element-clientleft
	 */
	get clientLeft(): number {
		throw new UnexpectedCallError('Not supported "clientLeft" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Element`
	 * @see https://www.w3.org/TR/cssom-view-1/#dom-element-clienttop
	 */
	get clientTop(): number {
		throw new UnexpectedCallError('Not supported "clientTop" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Element`
	 * @see https://www.w3.org/TR/cssom-view-1/#dom-element-clientwidth
	 */
	get clientWidth(): number {
		throw new UnexpectedCallError('Not supported "clientWidth" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get contentEditable(): string {
		throw new UnexpectedCallError('Not supported "contentEditable" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get currentCSSZoom(): number {
		throw new UnexpectedCallError('Not supported "currentCSSZoom" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get customElementRegistry(): CustomElementRegistry | null {
		throw new UnexpectedCallError('Not supported "customElementRegistry" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get dataset(): DOMStringMap {
		throw new UnexpectedCallError('Not supported "dataset" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get dir(): string {
		throw new UnexpectedCallError('Not supported "dir" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get draggable(): boolean {
		throw new UnexpectedCallError('Not supported "draggable" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get enterKeyHint(): string {
		throw new UnexpectedCallError('Not supported "enterKeyHint" property');
	}

	/**
	 * Whether this element has attributes that the markup does not show: a spread attribute (e.g., `{...props}`
	 * in JSX, `v-bind="obj"` in Vue: {@link MLAttr.isSpread}), or a component that its `as` attribute makes stand
	 * for an element, which may set attributes of its own
	 * (`PretenderContextPretender#fromAsAttribute`, {@link MLElement.mayHaveUnknownAttribute}).
	 * It reads the attributes that are written on the element itself: for an element that a pretender makes
	 * stand for a component, it does not follow the pretender (`MLElement#attributes` does). It does not
	 * read where the spread is: what a spread may override depends on the attributes before it
	 * (`isRoleUnknown` of `@markuplint/ml-spec` and `helper/unknown-id.ts` read that).
	 */
	get hasSpreadAttr() {
		return this.#isMadeOfAsAttribute || this.#attributes.some(attr => attr.isSpread === true);
	}

	/**
	 * Whether this element is a component that its `as` attribute makes stand for an element, or the element
	 * that stands for it (`PretenderContextPretender#fromAsAttribute`).
	 */
	get #isMadeOfAsAttribute(): boolean {
		const context = this.pretenderContext;
		return context?.fromAsAttribute === true;
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get hidden(): boolean {
		throw new UnexpectedCallError('Not supported "hidden" property');
	}

	/**
	 * @implements DOM API: `Element`
	 * @see https://dom.spec.whatwg.org/#ref-for-dom-element-id%E2%91%A0
	 */
	get id() {
		return this.getAttribute('id') ?? '';
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 * @see https://html.spec.whatwg.org/multipage/dom.html#dom-inert
	 */
	get inert(): boolean {
		throw new UnexpectedCallError('Not supported "inert" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Element`
	 * @see https://w3c.github.io/DOM-Parsing/#dom-innerhtml
	 */
	get innerHTML(): string {
		throw new UnexpectedCallError('Not supported "innerHTML" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get innerText(): string {
		throw new UnexpectedCallError('Not supported "innerText" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get inputMode(): string {
		throw new UnexpectedCallError('Not supported "inputMode" property');
	}

	/**
	 * Whether the element is an editing host or editable, as the `contenteditable` attribute of it or of the closest
	 * ancestor that says so makes it. A value that is not known until it is rendered makes it not known, which is
	 * `false` here, as a checker does not report what it cannot tell.
	 *
	 * > The isContentEditable IDL attribute, on getting, must return true if the element is either an editing host or editable, and false otherwise.
	 *
	 * > The attribute's missing value default and invalid value default are both the Inherit state. The inherit state indicates that the element is editable (or not) based on the parent element's state. The attribute's empty value default is the True state.
	 *
	 * @implements DOM API: `HTMLElement`
	 * @see https://html.spec.whatwg.org/multipage/interaction.html#dom-iscontenteditable
	 * @see https://html.spec.whatwg.org/multipage/interaction.html#attr-contenteditable
	 */
	get isContentEditable(): boolean {
		return isEditable(this);
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get lang(): string {
		throw new UnexpectedCallError('Not supported "lang" property');
	}

	/**
	 * Returns a lowercase name if it is an HTML element.
	 *
	 * ```html
	 * <div> => "div"
	 * <DIV> => "div"
	 * <svg> => "svg"
	 * <foreignObject> => "foreignObject"
	 * <x-foo> => "x-foo"
	 * <X-FOO> => "x-foo"
	 * <foo:div> => "foo:div"
	 * ```
	 *
	 * The name of an element in a foreign namespace that the HTML parser reads is lower-cased and then
	 * restored for SVG, as the HTML parser does, so `<FOREIGNOBJECT>` and `<foreignobject>` in an
	 * `<svg>` are `foreignObject`. A language that keeps the case of a tag name (JSX, Svelte, Astro,
	 * MDX) or sets the element through the DOM API keeps the name as written.
	 *
	 * @implements DOM API: `Element`
	 * @see https://dom.spec.whatwg.org/#ref-for-dom-element-localname%E2%91%A0
	 * @see https://html.spec.whatwg.org/multipage/parsing.html#parsing-main-inforeign
	 */
	get localName(): string {
		if (this.pretenderContext?.type === 'pretender') {
			return this.pretenderContext.as.localName;
		}
		if (this.isForeignElement) {
			// The name, the namespace and the language do not change, so the name is worked out once.
			this.#foreignLocalName ??= this.#foldName(this.#localName, this.#namespaceURI);
			return this.#foreignLocalName;
		}
		return this.#foldName(this.#localName, this.#namespaceURI);
	}

	/**
	 * Folds the case of the name of this element as the language does in a namespace.
	 */
	#foldName(name: string, namespace: NamespaceURI): string {
		if (namespace !== HTML_NAMESPACE) {
			return this.#isNamedByHTMLParser ? adjustForeignTagName(asciiLowerCase(name), namespace) : name;
		}
		return this.elementType !== 'html' || this.ownerMLDocument.tagNameCaseSensitive ? name : name.toLowerCase();
	}

	/**
	 * The element immediately following the specified one in its parent's children list.
	 *
	 * @readonly
	 * @implements DOM API: `Element`
	 * @see https://dom.spec.whatwg.org/#ref-for-dom-nondocumenttypechildnode-nextelementsibling%E2%91%A1
	 */
	get nextElementSibling(): MLElement<T, O> | null {
		if (!this.#hasSettledPlace()) {
			return nextElementSibling(this);
		}
		// Kept, as a sibling combinator (`li ~ li`) goes from one to the next for every element of a list
		if (this.#nextElementSibling === undefined) {
			this.#nextElementSibling = nextElementSibling(this);
		}
		return this.#nextElementSibling;
	}
	#nextElementSibling: MLElement<T, O> | null | undefined;

	/**
	 * Returns a string appropriate for the type of node as `Element`
	 *
	 * @see https://dom.spec.whatwg.org/#ref-for-element%E2%91%A2%E2%93%AA
	 */
	get nodeName(): string {
		if (this.pretenderContext?.type === 'pretender') {
			return this.pretenderContext.as.nodeName;
		}
		if (this.isForeignElement || this.elementType !== 'html') {
			return this._astToken.nodeName;
		}
		return this._astToken.nodeName.toUpperCase();
	}

	/**
	 * Returns a number appropriate for the type of `Element`
	 */
	get nodeType(): ElementNodeType {
		return this.ELEMENT_NODE;
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get nonce(): string {
		throw new UnexpectedCallError('Not supported "nonce" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get offsetHeight(): number {
		throw new UnexpectedCallError('Not supported "offsetHeight" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get offsetLeft(): number {
		throw new UnexpectedCallError('Not supported "offsetLeft" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get offsetParent(): Element | null {
		throw new UnexpectedCallError('Not supported "offsetParent" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get offsetTop(): number {
		throw new UnexpectedCallError('Not supported "offsetTop" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get offsetWidth(): number {
		throw new UnexpectedCallError('Not supported "offsetWidth" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onabort():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: UIEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onabort" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onanimationcancel():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: AnimationEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onanimationcancel" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onanimationend():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: AnimationEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onanimationend" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onanimationiteration():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: AnimationEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onanimationiteration" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onanimationstart():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: AnimationEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onanimationstart" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onauxclick():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: MouseEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onauxclick" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onbeforematch():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onbeforematch" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onbeforeinput():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: InputEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onbeforeinput" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onbeforetoggle():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onbeforetoggle" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onblur():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: FocusEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onblur" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get oncancel():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "oncanplay" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get oncanplay():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "oncanplay" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get oncanplaythrough():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "oncanplaythrough" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onchange():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onchange" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onclick():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: MouseEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onclick" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onclose():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onclose" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get oncommand():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "oncommand" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get oncontextlost():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "oncontextlost" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get oncontextmenu():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: MouseEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "oncontextmenu" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get oncontextrestored():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "oncontextlost" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get oncopy():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: ClipboardEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "oncopy" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get oncuechange():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onpointerleave" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get oncut():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: ClipboardEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onpointerleave" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ondblclick():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: MouseEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "ondblclick" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ondrag():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: DragEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "ondrag" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ondragend():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: DragEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "ondragend" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ondragenter():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: DragEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "ondragenter" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ondragleave():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: DragEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "ondragleave" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ondragover():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: DragEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "ondragover" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ondragstart():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: DragEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "ondragstart" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ondrop():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: DragEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "ondrop" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ondurationchange():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "ondurationchange" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onemptied():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onemptied" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onended():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onended" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onerror(): OnErrorEventHandler {
		throw new UnexpectedCallError('Not supported "onerror" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onfocus():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: FocusEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onfocus" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onformdata():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: FormDataEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onformdata" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onfullscreenchange():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: Element,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onfullscreenchange" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onfullscreenerror():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: Element,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onfullscreenerror" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ongotpointercapture():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: PointerEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "ongotpointercapture" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get oninput():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "oninput" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get oninvalid():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "oninvalid" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onkeydown():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: KeyboardEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onkeydown" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onkeypress():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: KeyboardEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onkeypress" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onkeyup():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: KeyboardEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onkeyup" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onload():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onload" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onloadeddata():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onloadeddata" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onloadedmetadata():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onloadedmetadata" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onloadstart():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onloadstart" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onlostpointercapture():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: PointerEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onlostpointercapture" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onmousedown():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: MouseEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onmousedown" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onmouseenter():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: MouseEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onmouseenter" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onmouseleave():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: MouseEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onmouseleave" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onmousemove():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: MouseEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onmousemove" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onmouseout():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: MouseEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onmouseout" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onmouseover():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: MouseEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onmouseover" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onmouseup():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: MouseEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onmouseup" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onpaste():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: ClipboardEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onpaste" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onpause():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onpause" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onplay():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onplay" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onplaying():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onplaying" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onpointercancel():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: PointerEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onpointercancel" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onpointerdown():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: PointerEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onpointerdown" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onpointerenter():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: PointerEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onpointerenter" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onpointerleave():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: PointerEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onpointerleave" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onpointermove():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: PointerEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onpointermove" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onpointerout():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: PointerEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onpointerout" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onpointerover():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: PointerEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onpointerover" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onpointerrawupdate():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onpointerrawupdate" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onpointerup():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: PointerEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onpointerup" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onprogress():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: ProgressEvent<EventTarget>,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onprogress" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onratechange():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onratechange" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onreset():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onreset" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onresize():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: UIEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onresize" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onscroll():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onscroll" property');
	}

	get onscrollend():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onscrollend" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onsecuritypolicyviolation():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: SecurityPolicyViolationEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onsecuritypolicyviolation" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onseeked():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onseeked" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onseeking():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onseeking" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onselect():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onselect" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onselectionchange():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onselectionchange" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onselectstart():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onselectstart" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onslotchange():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onslotchange" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onstalled():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onstalled" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onsubmit():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: SubmitEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onsubmit" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onsuspend():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onsuspend" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ontimeupdate():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "ontimeupdate" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ontoggle():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "ontoggle" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ontransitioncancel():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: TransitionEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "ontransitioncancel" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ontransitionend():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: TransitionEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "ontransitionend" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ontransitionrun():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: TransitionEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "ontransitionrun" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get ontransitionstart():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: TransitionEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "ontransitionstart" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onvolumechange():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onvolumechange" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onwaiting():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onwaiting" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onwebkitanimationend():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onwebkitanimationend" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onwebkitanimationiteration():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onwebkitanimationiteration" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onwebkitanimationstart():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onwebkitanimationstart" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onwebkittransitionend():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onwebkittransitionend" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get onwheel():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: WheelEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onwheel" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Element`
	 * @see https://w3c.github.io/DOM-Parsing/#dom-element-outerhtml
	 */
	get outerHTML(): string {
		throw new UnexpectedCallError('Not supported "outerHTML" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get outerText(): string {
		throw new UnexpectedCallError('Not supported "outerText" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Element`
	 * @see https://www.w3.org/TR/css-shadow-parts-1/#idl
	 */
	get part(): DOMTokenList {
		throw new UnexpectedCallError('Not supported "part" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Element`
	 * @see https://html.spec.whatwg.org/multipage/popover.html#dom-popover
	 */
	get popover(): string | null {
		throw new UnexpectedCallError('Not supported "popover" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Element`
	 * @see https://dom.spec.whatwg.org/#ref-for-dom-element-prefix%E2%91%A0
	 */
	get prefix(): string | null {
		throw new UnexpectedCallError('Not supported "prefix" property');
	}

	/**
	 * The element immediately prior the specified one in its parent's children list.
	 *
	 * @readonly
	 * @implements DOM API: `Element`
	 * @see https://dom.spec.whatwg.org/#ref-for-dom-nondocumenttypechildnode-previouselementsibling%E2%91%A1
	 */
	get previousElementSibling(): MLElement<T, O> | null {
		if (!this.#hasSettledPlace()) {
			return previousElementSibling(this);
		}
		if (this.#previousElementSibling === undefined) {
			this.#previousElementSibling = previousElementSibling(this);
		}
		return this.#previousElementSibling;
	}
	#previousElementSibling: MLElement<T, O> | null | undefined;

	/**
	 * Whether the elements next to this one may be kept. Unlike most of what is read (`isSettled` of `helper/as-written.ts`),
	 * they are the same ones while an element is read as it is written, unless a component renders this one itself.
	 */
	#hasSettledPlace(): boolean {
		return isSettled(this.ownerMLDocument) || (this.ownerMLDocument.hasPretended && !isRenderedByComponent(this));
	}

	/**
	 * Returns the original raw element name exactly as it appears in the source,
	 * without any case normalization or pretender resolution.
	 *
	 * @implements `@markuplint/ml-core` API: `MLElement`
	 */
	get rawName() {
		return this._astToken.writtenName ?? this._astToken.renamedFrom ?? this._astToken.nodeName;
	}

	/**
	 * The name that the tag has (`image` of `<image>`), when the HTML parser gives the element another one (`img`, its
	 * {@link localName}); `undefined` for any other element.
	 *
	 * @implements `@markuplint/ml-core` API: `MLElement`
	 * @see https://html.spec.whatwg.org/multipage/parsing.html#parsing-main-inbody
	 */
	get renamedFrom(): string | undefined {
		return this.#namespaceURI === HTML_NAMESPACE ? this._astToken.renamedFrom : undefined;
	}

	/**
	 * Whether the element has its name from a string of the code, not from its tag: the `p` of
	 * `<svelte:element this="p">`, `<component is="p">` of Vue and `#{"p"}` of Pug. {@link rawName} is what the tag has.
	 *
	 * @implements `@markuplint/ml-core` API: `MLElement`
	 */
	get isNamedByValue(): boolean {
		return this._astToken.writtenName !== undefined;
	}

	/**
	 * The element that has the start tag, when the HTML parser made this one from the same start tag again. It does so with
	 * a misnested formatting element: the `y` of `<p><a href="/x"><div>y</div></a></p>` is in a second `a`, as the `div`
	 * ends the `p`.
	 *
	 * This one has no attributes ({@link isOmitted}), so that a rule reports what is written once only once. What asks
	 * what the element is in the DOM, where it has them, reads those of the element that this gives.
	 *
	 * @implements `@markuplint/ml-core` API: `MLElement`
	 * @see https://html.spec.whatwg.org/multipage/parsing.html#reconstruct-the-active-formatting-elements
	 * @see https://html.spec.whatwg.org/multipage/parsing.html#adoption-agency-algorithm
	 * @returns The element that has the start tag, or `null` for every other element
	 */
	get reconstructedFrom(): MLElement<T, O> | null {
		const uuid = this._astToken.reconstructedFromUuid;
		return uuid === undefined ? null : (this._getNodeByUuid(uuid) as MLElement<T, O>);
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Element`
	 * @see https://w3c.github.io/aria/#ARIAMixin
	 */
	get role(): string {
		throw new UnexpectedCallError('Not supported "role" property');
	}

	/**
	 * Returns the rule configuration for this element, respecting the pretender context.
	 * If the element is a pretended origin, returns the rule from the pretending element.
	 * Rules are mapped only to nodes in the document's `nodeList`; the virtual
	 * pretender element never appears there, so it must read the resolved
	 * rules from the original element.
	 *
	 * @implements `@markuplint/ml-core` API: `MLNode`
	 */
	get rule(): RuleInfo<T, O> {
		if (this.pretenderContext?.type === 'origin') {
			return this.pretenderContext.origin.rule;
		}

		return super.rule;
	}

	/**
	 * The setting that a selector gave, as {@link MLNode.selectedRule} says. An element that stands for a component (a
	 * pretender) has the one of the component, which is what the configuration selects, as {@link MLElement.rule} does.
	 *
	 * @implements `@markuplint/ml-core` API: `MLElement`
	 */
	override get selectedRule(): RuleInfo<T, O> | null {
		return this.pretenderContext?.type === 'origin'
			? this.pretenderContext.origin.selectedRule
			: super.selectedRule;
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Element`
	 * @see https://www.w3.org/TR/cssom-view-1/#dom-element-scrollheight
	 */
	get scrollHeight(): number {
		throw new UnexpectedCallError('Not supported "scrollHeight" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Element`
	 * @see https://www.w3.org/TR/cssom-view-1/#dom-element-scrollleft
	 */
	get scrollLeft(): number {
		throw new UnexpectedCallError('Not supported "scrollLeft" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Element`
	 * @see https://www.w3.org/TR/cssom-view-1/#dom-element-scrolltop
	 */
	get scrollTop(): number {
		throw new UnexpectedCallError('Not supported "scrollTop" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Element`
	 * @see https://www.w3.org/TR/cssom-view-1/#dom-element-scrollwidth
	 */
	get scrollWidth(): number {
		throw new UnexpectedCallError('Not supported "scrollWidth" property');
	}

	/**
	 * The shadow root that a `template` element with `shadowrootmode="open"` declares on this element:
	 * `null` for a `closed` one, which the DOM does not expose, and when there is none. See
	 * {@link MLElement.declarativeShadowRoot} for one of either mode.
	 *
	 * @implements DOM API: `Element`
	 * @see https://dom.spec.whatwg.org/#ref-for-dom-element-shadowroot%E2%91%A0
	 */
	get shadowRoot(): MLShadowRoot<T, O> | null {
		const shadowRoot = this.declarativeShadowRoot;
		return shadowRoot?.mode === 'open' ? shadowRoot : null;
	}

	/**
	 * Whether the framework or the template engine renders this element away and renders its children in
	 * its place, so that it is no element of the output: a fragment (JSX `<>`, Astro's `<Fragment>`), and a
	 * `template` that Vue's `v-if`, `v-else-if`, `v-else`, `v-for` or `v-slot` takes. A parser that says
	 * (`MLASTElement#renderedAway`) is believed; for any other, a `template` that has a directive that renders its
	 * content is (`MLAttr#rendersTemplateContent`). So is a component that a pretender says to stand for a fragment
	 * (`#fragment`), though it is a node like any other in the syntax tree.
	 *
	 * The algorithms of `@markuplint/ml-spec` read it to pass through such an element on the way up the
	 * ancestors (`isRenderedAway` of `tree-boundary.ts`), as they do a `slot`, and the rules that walk the
	 * ancestors read it.
	 *
	 * @implements `@markuplint/ml-core` API: `MLElement`
	 * @see https://github.com/vuejs/core/blob/main/packages/compiler-core/src/transforms/vIf.ts#transformIf
	 * @see https://github.com/vuejs/core/blob/main/packages/compiler-core/src/transforms/vFor.ts#transformFor
	 * @see https://github.com/vuejs/core/blob/main/packages/compiler-core/src/transforms/vSlot.ts#buildSlots
	 */
	get isRenderedAway(): boolean {
		return this.localName === '#fragment' || isRenderedAwayElement(this);
	}

	/**
	 * Whether this element is an HTML `template` element, which holds its children in {@link MLElement.content},
	 * a tree of its own. A `template` of a framework that puts the children in the element itself
	 * (`templateContent: 'in-place'` in the spec, or in the parser when the spec says nothing: React, Vue),
	 * a fragment, and a `template` that is rendered away (`isRenderedAway`) are not.
	 *
	 * The getters about trees (this one, {@link MLElement.declarativeShadowRootAttachment},
	 * {@link MLElement.content}, `getRootNode()` and the id lookups) keep what they return, except while an element is read
	 * as it is written (see `isSettled` in `helper/as-written.ts`): they depend on the pretenders, the spec, the parser's
	 * declaration and the whole syntax tree, which are all in place once the document is built, and the document does not
	 * change after that.
	 *
	 * @implements `@markuplint/ml-core` API: `MLElement`
	 * @see https://html.spec.whatwg.org/multipage/scripting.html#the-template-element
	 */
	get isHTMLTemplateElement(): boolean {
		return keepIfSettled(
			this.ownerMLDocument,
			this.#isHTMLTemplateElement,
			() => isHTMLTemplateElement(this),
			isTemplate => (this.#isHTMLTemplateElement = isTemplate),
		);
	}
	#isHTMLTemplateElement: boolean | undefined;

	/**
	 * Whether this element is an HTML `template` element whose content a directive renders in another place (`x-teleport`
	 * of Alpine.js: `MLAttr#rendersTemplateContentElsewhere`). What is written in it is in the tree of the document, and
	 * the elements that it is in are not known (`MLNode#isRenderedElsewhere`). The element itself is as any other `template`
	 * element: it shows nothing, and has nothing in it.
	 *
	 * @implements `@markuplint/ml-core` API: `MLElement`
	 */
	get rendersContentElsewhere(): boolean {
		return keepIfSettled(
			this.ownerMLDocument,
			this.#rendersContentElsewhere,
			() => rendersContentElsewhere(this),
			isElsewhere => (this.#rendersContentElsewhere = isElsewhere),
		);
	}
	#rendersContentElsewhere: boolean | undefined;

	/**
	 * Whether this element is in no tree: an HTML `template` element that a declarative shadow root is
	 * attached to, or that may have one (see {@link DeclarativeShadowRootAttachment}). The parser inserts
	 * such an element into no tree, so it has no parent in a tree, is its own root, and is found by no
	 * query of a tree. Unknown is treated as in no tree, as markuplint does not count what it cannot tell.
	 *
	 * @implements `@markuplint/ml-core` API: `MLElement`
	 */
	get isInNoTree(): boolean {
		return this.isHTMLTemplateElement && this.declarativeShadowRootAttachment !== 'not-attached';
	}

	/**
	 * The mode that the `shadowrootmode` attribute of an HTML `template` element asks for. `null` when the
	 * element is not one, the attribute is missing or invalid, or its value is dynamic.
	 *
	 * @implements `@markuplint/ml-core` API: `MLElement`
	 */
	get declarativeShadowRootMode(): 'open' | 'closed' | null {
		return getDeclarativeShadowRootMode(this);
	}

	/**
	 * Whether the HTML parser attaches a declarative shadow root to the parent of this `template`
	 * element (see {@link DeclarativeShadowRootAttachment}).
	 *
	 * @implements `@markuplint/ml-core` API: `MLElement`
	 */
	get declarativeShadowRootAttachment(): DeclarativeShadowRootAttachment {
		return keepIfSettled(
			this.ownerMLDocument,
			this.#declarativeShadowRootAttachment,
			() => getDeclarativeShadowRootAttachment(this),
			attachment => (this.#declarativeShadowRootAttachment = attachment),
		);
	}
	#declarativeShadowRootAttachment: DeclarativeShadowRootAttachment | undefined;

	/**
	 * The content of an HTML `template` element: a document fragment that is a tree of its own, holding
	 * the same nodes as the children of the element. When a declarative shadow root is attached to the
	 * parent of the `template`, it is the shadow root. `null` for an element that is not an HTML
	 * `template` element, and for one that {@link MLElement.rendersContentElsewhere}: its nodes are in the document, and a
	 * node is in one tree.
	 *
	 * @implements DOM API: `HTMLTemplateElement`
	 * @see https://html.spec.whatwg.org/multipage/scripting.html#dom-template-content
	 */
	get content(): MLDocumentFragment<T, O> | null {
		if (!this.isHTMLTemplateElement || this.rendersContentElsewhere) {
			return null;
		}
		// Which of the two it is may differ while an element is read as it is written, but each is always the same object, as
		// the root of a tree is compared with that of another node
		if (this.declarativeShadowRootAttachment === 'attached') {
			this.#attachedShadowRoot ??= new MLShadowRoot<T, O>(this.#contentToken, this.ownerMLDocument, this);
			return this.#attachedShadowRoot;
		}
		this.#content ??= new MLDocumentFragment<T, O>(this.#contentToken, this.ownerMLDocument);
		return this.#content;
	}
	#content: MLDocumentFragment<T, O> | undefined;
	#attachedShadowRoot: MLShadowRoot<T, O> | undefined;

	get #contentToken() {
		return { ...this._astToken, uuid: `${this.uuid}:content` };
	}

	/**
	 * The shadow root that a `template` element declares on this element, whatever its mode.
	 *
	 * @implements `@markuplint/ml-core` API: `MLElement`
	 * @returns The shadow root, or `null` when none is attached to this element
	 */
	get declarativeShadowRoot(): MLShadowRoot<T, O> | null {
		return keepIfSettled(
			this.ownerMLDocument,
			this.#declarativeShadowRoot,
			() => {
				const content = getShadowRootTemplate(this)?.content;
				return content instanceof MLShadowRoot ? content : null;
			},
			root => (this.#declarativeShadowRoot = root),
		);
	}
	#declarativeShadowRoot: MLShadowRoot<T, O> | null | undefined;

	/**
	 * @implements DOM API: `Element`
	 * @see https://dom.spec.whatwg.org/#ref-for-dom-element-slot%E2%91%A0
	 */
	get slot() {
		return this.getAttribute('slot') ?? '';
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get spellcheck(): boolean {
		throw new UnexpectedCallError('Not supported "spellcheck" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get style(): CSSStyleDeclaration {
		throw new UnexpectedCallError('Not supported "style" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get tabIndex(): number {
		throw new UnexpectedCallError('Not supported "tabIndex" property');
	}

	/**
	 * Returns the HTML-uppercased qualified name.
	 *
	 * If this is in the HTML namespace and its node document is an HTML document, then set qualifiedName to qualifiedName in ASCII uppercase.
	 *
	 * (In markuplint evaluation, the node document always is an HTML document.)
	 *
	 * ```html
	 * <div> => "DIV"
	 * <svg> => "svg"
	 * <x-foo> => "X-FOO"
	 * ```
	 *
	 * @implements DOM API: `Element`
	 * @see https://dom.spec.whatwg.org/#ref-for-dom-element-tagname%E2%91%A0
	 */
	get tagName() {
		if (this.pretenderContext?.type === 'pretender') {
			return this.pretenderContext.as.nodeName;
		}
		return this.nodeName;
	}

	/**
	 * @implements DOM API: `Element`
	 * @see https://dom.spec.whatwg.org/#dom-node-textcontent
	 */
	get textContent(): string {
		return getChildNodesWithText(this)
			.filter(child => !child.is(child.COMMENT_NODE))
			.map(child => child.textContent ?? '')
			.join('');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get title(): string {
		throw new UnexpectedCallError('Not supported "title" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get translate(): boolean {
		throw new UnexpectedCallError('Not supported "translate" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get writingSuggestions(): string {
		throw new UnexpectedCallError('Not supported "writingSuggestions" property');
	}

	/**
	 * @implements DOM API: `Element`
	 */
	after(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		...nodes: (string | MLNode<any, any>)[]
	): void {
		after(this, ...nodes);
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Element`
	 * @see https://www.w3.org/TR/web-animations-1/#dom-animatable-animate
	 */
	animate(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		keyframes: Keyframe[] | PropertyIndexedKeyframes | null,
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		options?: number | KeyframeAnimationOptions,
	): Animation {
		throw new UnexpectedCallError('Not supported "animate" method');
	}

	/**
	 * The nodes this `slot` places, in tree order, or with `flatten` what it renders in the flat tree. It
	 * is empty when the assignment is not known; use {@link MLElement.getAssignedNodes} to tell the two apart.
	 * The text that an expression of JSX writes (`{"OK"}`) is among them as the block that it is, which has it in
	 * `textContent`.
	 *
	 * @implements DOM API: `HTMLSlotElement`
	 * @see https://html.spec.whatwg.org/multipage/scripting.html#dom-slot-assignednodes
	 */
	assignedNodes(options?: AssignedNodesOptions): MLChildNode<T, O>[] {
		if (this.localName !== 'slot') {
			throw new TypeError('assignedNodes is not a function');
		}

		return [...(options?.flatten ? getFlattenedSlottables(this) : (this.getAssignedNodes() ?? []))];
	}

	/**
	 * The nodes this `slot` places, by the named slot assignment of the declarative shadow root it is in.
	 * A slot that takes none has `[]`, and renders its own children. `null` when the assignment is not
	 * known; what makes it so is in the module comment of `helper/slot-assignment.ts`.
	 *
	 * @implements `@markuplint/ml-core` API: `MLElement`
	 * @see https://dom.spec.whatwg.org/#find-slotables
	 */
	getAssignedNodes(): readonly MLChildNode<T, O>[] | null {
		return getAssignedNodes(this);
	}

	/**
	 * The slot that places this element in the flat tree: the slot of the shadow root of its parent that
	 * takes it. `null` when its parent is a shadow host and no slot takes it, so that it is not rendered;
	 * `undefined` when its parent is not a shadow host, or the assignment is not known
	 * (see {@link MLElement.getAssignedNodes}). For a child of a custom element whose shadow root only a
	 * pretender tells, the element that the pretender says the child is rendered in.
	 *
	 * `getComposedParentElement` of `@markuplint/ml-spec` reads it as the parent that the accessibility
	 * tree has for the element.
	 *
	 * @implements `@markuplint/ml-core` API: `MLElement`
	 * @see https://dom.spec.whatwg.org/#find-a-slot
	 */
	getFlatTreeSlot(): MLElement<T, O> | null | undefined {
		return getFlatTreeSlot(this);
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	attachInternals(): ElementInternals {
		throw new UnexpectedCallError('Not supported "attachInternals" method');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Element`
	 * @see https://dom.spec.whatwg.org/#ref-for-dom-element-attachshadow%E2%91%A0
	 */
	attachShadow(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		init: ShadowRootInit,
	): ShadowRoot {
		throw new UnexpectedCallError('Not supported "attachShadow" method');
	}

	/**
	 * @implements DOM API: `Element`
	 */
	before(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		...nodes: (string | MLElement<any, any>)[]
	): void {
		before(this, ...nodes);
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	blur(): void {
		throw new UnexpectedCallError('Not supported "blur" method');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	checkVisibility(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		options?: CheckVisibilityOptions,
	): boolean {
		throw new UnexpectedCallError('Not supported "checkVisibility" method');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	click(): void {
		throw new UnexpectedCallError('Not supported "click" method');
	}

	/**
	 * The ancestors are those of the tree (`treeParentElement`), and what the selector names where it is written: an
	 * element that is rendered away (`closest('template')` in a `<template v-if>`), and a component.
	 *
	 * @implements DOM API: `Element`
	 * @see https://dom.spec.whatwg.org/#ref-for-dom-element-closest%E2%91%A0
	 */
	closest(selectors: string): MLElement<T, O> | null {
		if (this.matches(selectors)) {
			return this;
		}
		return createSelector(selectors, this.ownerMLDocument.specs).findAncestor(this) as MLElement<T, O> | null;
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	computedStyleMap(): StylePropertyMapReadOnly {
		throw new UnexpectedCallError('Not supported "computedStyleMap" method');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	focus(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		options?: FocusOptions,
	): void {
		throw new UnexpectedCallError('Not supported "focus" method');
	}

	/**
	 * Returns the accessible name of this element, with per-element memoization.
	 *
	 * On the first call for a given ARIA version the full AccName Computation
	 * algorithm runs (tree walk, `aria-labelledby` resolution, `<label>` lookup,
	 * etc.) and the result is stored in {@link #nameAnswers}.
	 * Subsequent calls for the same version return the cached value in O(1).
	 *
	 * **All callers that need the accessible name of an MLElement should use
	 * this method** rather than importing `getAccname()` directly, so that
	 * every consumer benefits from the shared cache. This includes the
	 * `:aria(has name)` selector in `@markuplint/selector`, which uses
	 * duck-typing to detect and call this method.
	 *
	 * Added as part of the fix for {@link https://github.com/markuplint/markuplint/issues/2179 | #2179}
	 * to eliminate redundant AccName computation across rules.
	 *
	 * It is the name of the markup as written, in which a conditional block is a node that the computation
	 * does not go into. A caller that reports an element for having no name, or counts on the name it has,
	 * asks {@link mayHaveAccessibleName} instead, as the name may be in a branch, or in an element that an
	 * `aria-labelledby` refers to and the markup does not tell. A caller whose answer is
	 * already decided by the descendants (`require-adjacent-popover`, which reports the perceptible
	 * text or named element in the branch itself) reads this.
	 *
	 * @implements `@markuplint/ml-core` API: `MLElement`
	 * @param version - The ARIA specification version to use for computation
	 * @returns The computed accessible name string (may be empty)
	 */
	getAccessibleName(version: ARIAVersion): string {
		return this.#accessibleNameResult(version).name;
	}

	/**
	 * Returns where the accessible name of this element comes from, such as `'alt'` or `'content'`, or `null` when it
	 * has none. Memoized with {@link getAccessibleName}, which it is computed with.
	 *
	 * A name that the name from content takes is the text of the descendants, which a reader of the markup can place
	 * piece by piece; the other sources are one value.
	 *
	 * @implements `@markuplint/ml-core` API: `MLElement`
	 * @param version - The ARIA specification version to use for computation
	 * @returns The source of the name
	 */
	getAccessibleNameSource(version: ARIAVersion): AccnameSource | null {
		return this.#accessibleNameResult(version).source;
	}

	/**
	 * Returns the `figcaption` that names this image (HTML-AAM: an `img` with neither `alt` nor `title` in a
	 * `figure` that holds nothing else), or may name it in a branch of a conditional block. A rule that judges
	 * whether the image has a name reads the content of it, as it reads the content of a `label`.
	 *
	 * @implements `@markuplint/ml-core` API: `MLElement`
	 * @returns The `figcaption`, or `null` when none names the element
	 */
	getNamingFigcaption(): MLElement<any, any> | null {
		return this.#answerOfName('naming-figcaption', () => getNamingFigcaption(this));
	}

	#accessibleNameResult(version: ARIAVersion): AccnameResult {
		// A role that depends on whether the element has a name (`:aria(has name)` of the spec) may be asked by the
		// computation of the name itself, when the answer is not the same with and without one (`answerForAnyName`): no
		// name is known then
		return this.#answerOfName<AccnameResult>(
			`name:${version}`,
			() => getAccnameResult(this, version),
			() => ({ name: '', source: null }),
		);
	}

	#answerOfName<A>(question: string, compute: () => A, whenInProgress?: () => A): A {
		// While the elements begin to pretend one after another, a name is not yet what it will be
		const cache = isSettled(this.ownerMLDocument) ? (this.#nameAnswers as Map<string, A>) : null;
		return memoizeAnswer(cache, this, question, compute, whenInProgress);
	}

	/**
	 * Whether this element has an accessible name, or may have one when a branch of a conditional
	 * block (`if`, `switch`, `await` and their clauses) is rendered, or when an element that a conditional
	 * directive may leave out (Vue's `v-if`) is, or when its `aria-labelledby` may refer to an element that
	 * the markup does not tell, memoized per ARIA version like {@link getAccessibleName}.
	 * What the directive changes is which `legend`, `caption` or SVG `title` is the first that gives the
	 * name: the text of the element is in the name as written either way.
	 *
	 * {@link getAccessibleName} reads the markup as written, in which a conditional block is a node that
	 * the computation does not go into. Which branch is rendered is not known, so an element whose name
	 * is in a branch is not unnamed: the caller that reports an element without a name, or one that
	 * counts on the name it has, asks this instead.
	 *
	 * The text of the branches is read as one, so only whether it is empty is used: the name from
	 * content is the concatenation of what each child gives on its own, and the lookups of a name that
	 * takes one child (`legend`, `caption`, the SVG `title`) read each that a branch may leave out
	 * (`AccnameResolver#mayBeAbsentWith`).
	 *
	 * An element whose `aria-labelledby` may refer to an element that the markup does not tell
	 * (`labelledbyMayReferToUnknownId` of `@markuplint/ml-spec`: `aria-labelledby={id}`, a token that
	 * refers to no element in a tree that has `<p id={id}>`, or a token that refers to an element whose text is not
	 * known, {@link referencedTextMayBeUnknown}) is not unnamed either: markuplint does not
	 * decide what it cannot know. That answer does not read a branch, so it holds with or without a
	 * conditional block in the document.
	 *
	 * The role of an element depends on its name (`:aria(has name)` in the spec) and its name on its
	 * role, so this is called from inside the computation it makes. A call for an element that is being
	 * computed answers from the reference above, and what was computed from that answer is not kept
	 * (`memoizeAnswer` of `@markuplint/ml-spec`).
	 *
	 * @implements `@markuplint/ml-core` API: `MLElement`
	 * @see https://w3c.github.io/accname/#comp_name_from_content
	 * @see https://svelte.dev/docs/svelte/if
	 * @see https://vuejs.org/guide/essentials/conditional.html
	 * @param version - The ARIA specification version to use for computation
	 * @returns `true` if the accessible name is not empty, or is not empty in some branch, or may come from
	 * an element that the `aria-labelledby` refers to and the markup does not tell, or whose text it does not
	 * tell. A name of
	 * non-ASCII white space only, such as U+00A0, is not empty.
	 */
	mayHaveAccessibleName(version: ARIAVersion): boolean {
		if (hasText(this.getAccessibleName(version))) {
			return true;
		}
		// What the `aria-labelledby` refers to is not known (`aria-labelledby={id}`, `<p id={id}>`)
		const mayBeNamedByReference = () => labelledbyMayReferToUnknownId(this);
		return this.#answerOfName(
			`may-have-name:${version}`,
			() =>
				mayBeNamedByReference() ||
				(this.ownerMLDocument.hasConditionalNode && hasText(getAccnameOfEveryBranch(this, version))),
			mayBeNamedByReference,
		);
	}

	/**
	 * Returns the `label` elements of this control, and those that may be one as far as the markup tells
	 * (`isKnown: false`), in tree order: see the module comment of `helper/labels.ts`. An element that is not
	 * labelable has none.
	 *
	 * @implements `@markuplint/ml-core` API: `MLElement`
	 * @see https://html.spec.whatwg.org/multipage/forms.html#dom-lfe-labels
	 * @returns The labels, empty when the element has none
	 */
	getLabels(): readonly LabelOfControl<MLElement<any, any>>[] {
		return keepIfSettled(
			this.ownerMLDocument,
			this.#labels,
			() => (getLabelableState(this) === 'unmatched' ? [] : getLabels(this)),
			labels => (this.#labels = labels),
		);
	}

	/**
	 * Returns the elements that the computation of this element's text
	 * alternative reaches, with how it reaches each, memoized per ARIA version
	 * and mode like {@link getAccessibleName}.
	 *
	 * A descendant missing from the map takes no part in the text alternative:
	 * the computation ends before it (a hidden element, a name given before
	 * content, a component that does not render its children). When the
	 * computation fails, the map is empty.
	 *
	 * @implements `@markuplint/ml-core` API: `MLElement`
	 * @param version - The ARIA specification version to use for computation
	 * @param asReferenced - Computes it as a node referenced by `aria-labelledby`
	 *   or `aria-describedby` instead of as this element's accessible name
	 * @param referrer - The element that refers to it then ({@link getReferencedTextAlternative})
	 * @returns The reached elements and their visits
	 */
	getAccessibleNameVisits(
		version: ARIAVersion,
		asReferenced = false,
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		referrer?: MLElement<any, any>,
	): ReadonlyMap<MLElement<any, any>, readonly AccnameVisit[]> {
		return this.#answerOfName(`name-visits:${version}:${asReferenced}:${referrer?.uuid ?? ''}`, () =>
			getAccnameVisits(this, version, asReferenced, referrer),
		);
	}

	/**
	 * Returns the text alternative of this element as a node referenced by
	 * `aria-labelledby` or `aria-describedby` (AccName Step 2B, LabelledBy
	 * Traversal), memoized per ARIA version like {@link getAccessibleName}.
	 *
	 * @implements `@markuplint/ml-core` API: `MLElement`
	 * @param version - The ARIA specification version to use for computation
	 * @param referrer - The element that refers to this one. The `dialog`, `popover` or `details` that it is in is open
	 *   when it is rendered, so an element in the same one is not hidden, and what is hidden in it is not read
	 * @returns The text alternative (may be empty)
	 */
	getReferencedTextAlternative(
		version: ARIAVersion,
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		referrer?: MLElement<any, any>,
	): string {
		return this.#answerOfName(`referenced-text:${version}${referrer ? `:${referrer.uuid}` : ''}`, () =>
			getReferencedTextAlternative(this, version, referrer),
		);
	}

	/**
	 * Returns the source of this element's host language text alternative
	 * (AccName Step 2E), such as `'alt'` or `'svg-title'`, whether or not an
	 * explicit `none` or `presentation` role keeps it out of the name.
	 * Memoized per ARIA version like {@link getAccessibleName}.
	 *
	 * @implements `@markuplint/ml-core` API: `MLElement`
	 * @param version - The ARIA specification version to use for computation
	 * @param everyBranch - Reads every branch of the conditional blocks, so that the source is
	 *   one that gives a text in some branch
	 * @returns The source, or `null` if the element has no host language text alternative
	 */
	getHostLanguageLabelSource(version: ARIAVersion, everyBranch = false): AccnameSource | null {
		return this.#answerOfName(`host-label-source:${version}:${everyBranch}`, () =>
			getHostLanguageLabelSource(this, version, everyBranch),
		);
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Element`
	 * @see https://www.w3.org/TR/web-animations-1/#dom-animatable-getanimations
	 */
	getAnimations(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		options?: GetAnimationsOptions,
	): Animation[] {
		throw new UnexpectedCallError('Not supported "getAnimations" method');
	}

	/**
	 * Whether `attrName` is the name of an attribute of this element is what {@link MLAttr.isNamedBy}
	 * says: `ROLE` is `role` on a `<div>` and, in JSX, is not on an `<svg>`, and `:title` of Vue is found by
	 * `title` and by `:title`. `hasAttribute`,
	 * `getAttributeToken`, `getAttributePretended`, a pretender's `fromAttr` and `getNamedItem` ask the same.
	 *
	 * @implements DOM API: `Element`
	 * @see https://dom.spec.whatwg.org/#ref-for-dom-element-getattribute%E2%91%A0
	 */
	getAttribute(attrName: string) {
		// The value of what `getAttributeNode` returns: of two attributes of one name, see `findDecidingAttr`
		return findDecidingAttr(this.attributes, attrName)?.value ?? null;
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Element`
	 * @see https://dom.spec.whatwg.org/#dom-element-getattributenodens
	 */
	getAttributeNS(namespace: string | null, localName: string): string | null {
		throw new UnexpectedCallError('Not supported "getAttributeNS" method');
	}

	/**
	 * @implements DOM API: `Element`
	 * @see https://dom.spec.whatwg.org/#ref-for-dom-element-getattributenames%E2%91%A0
	 */
	getAttributeNames(): string[] {
		return [...this.attributes].filter(attr => !attr.isAbsent).map(attr => attr.name);
	}

	/**
	 * The attribute whose value `getAttribute` returns: of two attributes of one name, the first in the HTML
	 * syntax and in Vue, the last in JSX and MDX (`MLDocument#duplicateAttrPrecedence`), and none when the one
	 * that code sets last is not output (`role={undefined}`). `getAttributeToken` lists all of them.
	 *
	 * @implements DOM API: `Element`
	 * @see https://dom.spec.whatwg.org/#dom-element-getattributenode
	 */
	getAttributeNode(qualifiedName: string): MLAttr<T, O> | null {
		return findDecidingAttr(this.getAttributeTokens(), qualifiedName);
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Element`
	 * @see https://dom.spec.whatwg.org/#dom-element-getattributenodens
	 */
	getAttributeNodeNS(namespace: string | null, localName: string): Attr | null {
		throw new UnexpectedCallError('Not supported "getAttributeNodeNS" method');
	}

	/**
	 * Gets the attribute value from the original (non-pretended) attributes list,
	 * bypassing any pretender context that might be active.
	 *
	 * Exists for the pretender ARIA `{ fromAttr }` accessible-name resolution:
	 * the source attribute (e.g. `label` on `<MyButton label="...">`) lives on
	 * the original component element, not on the virtual pretender element.
	 *
	 * @implements `@markuplint/ml-core` API: `MLElement`
	 * @param attrName - The attribute name to look up (see {@link MLAttr.isNamedBy} for which names an attribute has)
	 * @returns The attribute value, or null if the attribute is not found
	 */
	getAttributePretended(attrName: string) {
		// Of two attributes of one name, the one that `getAttribute` reads (see `getAttributeNode`)
		return findDecidingAttr(this.#attributes, attrName)?.value ?? null;
	}

	/**
	 * Returns all attribute tokens matching the given name, including duplicates, in the order written.
	 * The one of them that the element has is what `getAttributeNode` returns, which is not always the first
	 * (code that sets two of one name keeps the last). An attribute that the
	 * framework does not output (`MLAttr#isAbsent`) is not one of them, as it is not for `getAttribute`.
	 *
	 * @implements `@markuplint/ml-core` API: `MLElement`
	 * @param attrName - The attribute name to look up (see {@link MLAttr.isNamedBy} for which names an attribute has)
	 * @returns An array of matching attribute tokens
	 */
	getAttributeToken(attrName: string) {
		const attrs: MLAttr<T, O>[] = [];
		for (const attr of this.getAttributeTokens()) {
			if (!attr.isAbsent && attr.isNamedBy(attrName)) {
				attrs.push(attr);
			}
		}
		return attrs;
	}

	/**
	 * Returns all attribute tokens for this element, respecting the pretender context.
	 * If the element is pretending to be another, returns the pretender's attributes.
	 * It lists every attribute that is written, those that the framework does not output
	 * (`MLAttr#isAbsent`) too, as a name that is misspelled is so whatever its value is; what is asked
	 * of the DOM by name (`getAttributeToken`, `getAttribute`) does not find them.
	 *
	 * @implements `@markuplint/ml-core` API: `MLElement`
	 * @returns A frozen array of all attribute tokens
	 */
	getAttributeTokens() {
		return Object.freeze(
			this.pretenderContext?.type === 'pretender' ? this.pretenderContext.as.#attributes : this.#attributes,
		);
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Element`
	 * @see https://www.w3.org/TR/cssom-view-1/#dom-element-getboundingclientrect
	 */
	getBoundingClientRect(): DOMRect {
		throw new UnexpectedCallError('Not supported "getBoundingClientRect" method');
	}

	/**
	 * Returns child elements and text nodes that are not of ASCII white space only, skipping omitted elements
	 * by flattening their children into the result. Results are cached for performance.
	 *
	 * @implements `@markuplint/ml-core` API: `MLElement`
	 * @returns An array of child elements and text nodes that are not of ASCII white space only
	 */
	getChildElementsAndTextNodeWithoutWhitespaces() {
		return keepIfSettled(
			this.ownerMLDocument,
			this.#getChildElementsAndTextNodeWithoutWhitespacesCache,
			() => this.#readChildElementsAndTextNodeWithoutWhitespaces(),
			nodes => (this.#getChildElementsAndTextNodeWithoutWhitespacesCache = nodes),
		);
	}

	#readChildElementsAndTextNodeWithoutWhitespaces(): (MLElement<T, O> | MLText<T, O>)[] {
		const filteredNodes: (MLElement<T, O> | MLText<T, O>)[] = [];
		for (const node of this.childNodes) {
			if (node.is(node.ELEMENT_NODE)) {
				if (node.isOmitted) {
					const children = node.getChildElementsAndTextNodeWithoutWhitespaces();
					filteredNodes.push(...children);
				} else {
					filteredNodes.push(node);
				}
			}
			if (node.is(node.TEXT_NODE) && !node.isWhitespace()) {
				filteredNodes.push(node);
			}
		}
		return filteredNodes;
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Element`
	 * @see https://www.w3.org/TR/cssom-view-1/#dom-element-getclientrects
	 */
	getClientRects(): DOMRectList {
		throw new UnexpectedCallError('Not supported "getClientRects" method');
	}

	/**
	 * @implements DOM API: `Element`
	 * @see https://dom.spec.whatwg.org/#ref-for-dom-element-getelementsbyclassname
	 */
	getElementsByClassName(classNames: string): HTMLCollectionOf<MLElement<T, O>> {
		return toHTMLCollection(
			this._descendantsToArray<MLElement<T, O>>(node => {
				if (node.is(node.ELEMENT_NODE) && node.classList.contains(classNames)) {
					return node;
				}
			}),
		);
	}

	/**
	 * @implements DOM API: `Element`
	 * @see https://dom.spec.whatwg.org/#ref-for-dom-element-getelementsbyclassname
	 */
	getElementsByTagName(qualifiedName: string): ReturnType<(typeof Element)['prototype']['getElementsByTagName']> {
		return toHTMLCollection(
			this._descendantsToArray<MLElement<T, O>>(node => {
				if (node.is(node.ELEMENT_NODE) && node.nodeName.toLowerCase() === qualifiedName.toLowerCase()) {
					return node;
				}
			}),
		);
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Element`
	 * @see https://dom.spec.whatwg.org/#dom-element-getelementsbytagnamens
	 */
	getElementsByTagNameNS(namespace: any, localName: any): any {
		throw new UnexpectedCallError('Not supported "getElementsByTagNameNS" method');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Element`
	 * @see https://html.spec.whatwg.org/multipage/dynamic-markup-insertion.html#dom-element-gethtml
	 */
	getHTML(options?: any): string {
		throw new UnexpectedCallError('Does not implement "getHTML" method yet');
	}

	/**
	 * Returns the source location of the element's tag name (excluding the opening `<` character).
	 *
	 * @implements `@markuplint/ml-core` API: `MLElement`
	 * @returns An object with `offset`, `line`, and `col` properties indicating where the name starts
	 */
	getNameLocation() {
		return {
			offset: this.startOffset,
			line: this.startLine,
			col: this.startCol + this.tagOpenChar.length,
		};
	}

	/**
	 * @implements DOM API: `Element`
	 * @see https://dom.spec.whatwg.org/#ref-for-dom-element-hasattribute%E2%91%A0
	 */
	hasAttribute(qualifiedName: string): boolean {
		return this.getAttribute(qualifiedName) !== null;
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Element`
	 * @see https://dom.spec.whatwg.org/#ref-for-dom-element-hasattributens%E2%91%A0
	 */
	hasAttributeNS(namespace: string | null, localName: string): boolean {
		throw new UnexpectedCallError('Not supported "hasAttributeNS" method');
	}

	/**
	 * @implements DOM API: `Element`
	 * @see https://dom.spec.whatwg.org/#dom-element-hasattributes
	 */
	hasAttributes() {
		return this.attributes.some(attr => !attr.isAbsent);
	}

	/**
	 * Checks whether this element has any mutable attributes, such as spread
	 * attributes, attributes with dynamic values from template expressions, or attributes that only some renders have
	 * ({@link MLAttr.isConditional}).
	 * An attribute that tells of no property of the element is not one, whatever the code of it is: a condition or a loop
	 * (`v-if`, `v-for`), which decides whether the element is rendered, an event (`onClick={a}`, `@click`), a `key` or a `ref`,
	 * and what styles the element (`class`, `style`).
	 * It is true as well for a component that its `as` attribute makes stand for an element, which may set
	 * attributes of its own (`PretenderContextPretender#fromAsAttribute`).
	 *
	 * @implements `@markuplint/ml-core` API: `MLElement`
	 * @param isIrrelevant - Tells the attributes that do not count, for a caller that asks about a part of the element that
	 * they do not decide
	 * @returns True if any attribute is dynamic, conditional, or lacks a name node (spread). One whose value is a text with
	 *   expressions in it counts only where the value tells what the element is or its name (`role`, `title`).
	 */
	hasMutableAttributes(isIrrelevant?: (attr: MLAttr<T, O>) => boolean) {
		if (this.#isMadeOfAsAttribute) {
			return true;
		}
		for (const attr of this.attributes) {
			if (
				attr.nameNode &&
				!attr.isSpread &&
				(attr.isOverriddenByChildren || tellsNoProperty(attr) || isIrrelevant?.(attr))
			) {
				continue;
			}
			if (!attr.nameNode || attr.isConditional) {
				return true;
			}
			// An attribute that is known not to be output does not change
			if (attr.isDynamicValue && !attr.isAbsent && !(attr.knownTexts && isOutputAsText(attr))) {
				return true;
			}
		}
		return false;
	}

	/**
	 * Checks whether this element is a component whose rendered output is not known: the
	 * parser sees it as a component (`elementType` is `'authored'`), and it has no pretender, or
	 * one that stands for another component (the chain of `pretenders.auto` stopped at `Tabs.Root`).
	 *
	 * A web component is not one: it is the element that it is written as. The criterion of
	 * `isTreatedAsCustom` in `@markuplint/rules` (`permitted-contents`) includes it, because
	 * a content model accepts a custom element wherever it accepts flow content; change them
	 * together.
	 *
	 * @implements `@markuplint/ml-core` API: `MLElement`
	 * @returns True if what this element renders is not known
	 */
	isUnresolvedComponent(): boolean {
		if (this.pretenderContext?.type === 'pretender') {
			return this.pretenderContext.as.elementType === 'authored';
		}
		return this.elementType === 'authored';
	}

	/**
	 * Checks whether code may set or override the attribute: what the markup tells of it is not what the element
	 * has. That is so when:
	 *
	 * - code may set the attribute, in the cases that {@link MLElement.attributeMayBeSetByCode} lists (a spread
	 *   attribute, a component that its `as` attribute makes stand for an element);
	 * - the element is a component that renders what the markup does not show ({@link rendersUnknownElement}).
	 *
	 * `helper/unknown-id.ts` reads these criteria for `id`, and the heading rules for `headingoffset` and
	 * `headingreset` (`getPossibleHeadingLevels` of `@markuplint/ml-spec`). A value known only at run time
	 * (`MLAttr#isDynamicValue`) is not asked here.
	 *
	 * @implements `@markuplint/ml-core` API: `MLElement`
	 * @param name - The name of the attribute
	 * @returns `true` if code may set or override the attribute
	 */
	mayHaveUnknownAttribute(name: string): boolean {
		// What the pretender context says is not cached: it is set when the pretender is made
		if (this.attributeMayBeSetByCode(name) || this.#isMadeOfAsAttribute) {
			return true;
		}
		// Which element this is does not depend on the attribute, and the heading walk asks it for every ancestor of
		// every heading. It may still get a pretender while the document is not settled
		return keepIfSettled(
			this.ownerMLDocument,
			this.#rendersUnknownElement,
			() => this.rendersUnknownElement,
			isUnknown => (this.#rendersUnknownElement = isUnknown),
		);
	}

	/**
	 * Checks whether code may set or override the attribute, so that what the markup tells of it is not what the
	 * element has: a spread attribute (`{...props}`, `v-bind="obj"`) after the attribute, or when the element has none of
	 * that name (a spread of a language where the object overrides the attributes wherever they are written,
	 * `MLAttr#spreadOverridesWritten` of Alpine.js, counts wherever it is); the branch of a template language that the
	 * attribute is written in (`MLAttr#isConditional`), as another render has no such attribute or another value of it; and,
	 * for an attribute that is not written, the
	 * element that a component stands for by its `as` attribute (`PretenderContextPretender#fromAsAttribute`), which
	 * sets what the markup does not show. What is written on that element is what the markup tells.
	 *
	 * It is {@link MLElement.mayHaveUnknownAttribute} without what the element renders that the markup does not show: a
	 * component that no pretender resolved, and a custom element name that a language resolves to a component (Vue).
	 * Both are selected by the props that they are written with, and those are what the markup tells of them. A selector reads this one (`SelectorElement#attributeMayBeSetByCode` of `@markuplint/selector`), so that
	 * `Button[variant="primary"]` of a configuration is decided by the prop that is written.
	 *
	 * @implements `SelectorElement#attributeMayBeSetByCode` of `@markuplint/selector`
	 * @param name - The name of the attribute
	 * @returns `true` if code may set or override the attribute
	 */
	attributeMayBeSetByCode(name: string): boolean {
		// `attributes` follows a pretender, so the spread is the one of the element that the attribute would be on
		const attrs = this.attributes;
		// The selector engine asks this for every attribute selector that does not match, on every node: an element with
		// no spread attribute and no `as` is answered before the attributes are read by name
		if (!this.#isMadeOfAsAttribute && !attrs.some(attr => attr.isSpread === true || attr.isConditional)) {
			return false;
		}
		let lastIndex = -1;
		let hasSpread = false;
		for (const [index, attr] of attrs.entries()) {
			if (attr.isSpread === true) {
				hasSpread = true;
			} else if (attr.nameKey === attr.keyOf(name) && !attr.isAbsent) {
				if (attr.isConditional) {
					return true;
				}
				lastIndex = index;
			}
		}
		// Most elements have no spread, so the position of the spread is looked up only for one that has
		if (
			hasSpread &&
			attrs.some(
				(attr, index) => attr.isSpread === true && (index > lastIndex || attr.spreadOverridesWritten === true),
			)
		) {
			return true;
		}
		return lastIndex === -1 && this.#isMadeOfAsAttribute;
	}
	#rendersUnknownElement: boolean | undefined;

	/**
	 * Whether this is a component that renders an element that the markup does not tell, or more than one: no pretender
	 * resolved it ({@link isUnresolvedComponent}), and the language does not say that it renders what it is given
	 * ({@link isPassThroughComponent}). A custom element name that a language resolves to a component unless the project says
	 * it is a custom element (`tagNameKind` is `component`: Vue) is one.
	 *
	 * What is given to it has parents that are not known, up to the component itself: `@markuplint/ml-spec`, which cannot
	 * import this class, asks it of the ancestors (`rendersUnknownElement` of `algorithm/dom/tree-boundary.ts`).
	 *
	 * What the pretender of a component tells is told as well while the component is read as it is written
	 * ({@link readAsWritten}): `Card:has(p > b)` is known to fail when nothing but the `Card` is around the `b`.
	 *
	 * @implements `@markuplint/ml-core` API: `MLElement`
	 */
	get rendersUnknownElement(): boolean {
		return readAsRendered(() => {
			const isComponent =
				this.isUnresolvedComponent() ||
				(this.elementType === 'web-component' &&
					this.pretenderContext?.type !== 'pretender' &&
					this.tagNameKind === 'component');
			return isComponent && !this.isPassThroughComponent;
		});
	}

	/**
	 * Whether this is a component that the language says renders what it is given (`MLParser#isPassThroughComponent`,
	 * Vue's built-in components), and that has no pretender.
	 *
	 * @implements `@markuplint/ml-core` API: `MLElement`
	 */
	get isPassThroughComponent(): boolean {
		// The name of a component that has a pretender is the pretender's, so only the name written is asked
		return (
			this.pretenderContext?.type !== 'pretender' && this.ownerMLDocument.isPassThroughComponent(this.nodeName)
		);
	}

	/**
	 * The element that an id refers to when it is written on this element (`getReferencedElement` of
	 * `id-reference.ts`). `@markuplint/ml-spec`, which cannot import the function, asks the element.
	 *
	 * It is `getElementById` of the tree of this element where one render has all that the markup writes. The other
	 * branches of a condition and the other components of a file come after that.
	 *
	 * @implements `@markuplint/ml-core` API: `MLElement`
	 * @param id - The id, as the DOM has it (with the character references decoded)
	 * @returns The element, which may be this one, or `null` when the id refers to none
	 */
	getReferencedElement(id: string): MLElement<T, O> | null {
		return getReferencedElement(this, id);
	}

	/**
	 * Checks whether this element has children that are potentially mutable,
	 * such as preprocessor-specific blocks, slot elements, or (optionally) elements
	 * with dynamic attributes and components that no pretender resolved.
	 *
	 * A block that carries a `blockBehavior` is not mutable itself, as its branches are enumerable via
	 * `conditionalChildNodes()`, but what is written in a branch is as unknown as what is written
	 * outside of it: the walk goes into the branches (`{#if a}{label}{/if}` and `{#if a}<Comp />{/if}`
	 * are mutable as `{label}` and `<Comp />` are). A block that is not read (`MLBlock#isUnread`, e.g. expression
	 * output like `{value}`) can produce arbitrary content, so the children are considered mutable, unless its code tells
	 * the text that it renders (`{"a"}`), or that it renders none (`{null}`).
	 *
	 * A component that no pretender resolved renders something that is not known, however its
	 * attributes are written (`size={size}`, `size={16}` and `size="16"` tell the same): a rule that
	 * asks about what the descendants are or have (the accessible name, the owned elements) cannot decide
	 * on it, so it is mutable when `attr` is true ({@link MLElement.isUnresolvedComponent}). A component
	 * that a pretender resolved is the element that it renders, which the rules read themselves.
	 *
	 * A rule that asks which children an element has (the required children, the elements that
	 * satisfy a query) does not pass `attr`: an attribute that cannot be known does not decide whether
	 * a child exists. It looks for the unresolved components among the children itself.
	 *
	 * Every `slot` is mutable by default, as a `slot` that is not in a declarative shadow root renders what
	 * is given to it, and a rule that reads the children as they are written (`require-datetime`) cannot
	 * know it. A rule that reads what a slot of a shadow root renders by `MLElement#getAssignedNodes` says
	 * which slots are with `isMutableSlot`.
	 *
	 * A rule that asks about elements alone says with `isMutableCode` that code which renders no element of its own
	 * (`{name}` of Svelte, `MLBlock#rendersUnknownElement`) is not mutable. What is written in the code is read all the same.
	 *
	 * @implements `@markuplint/ml-core` API: `MLElement`
	 * @param attr - When true, also considers children with mutable attributes, and components that no
	 * pretender resolved, as mutable
	 * @param isMutableSlot - Whether a `slot` among the descendants may render what is not known
	 * @param isMutableCode - Whether a block that is not read may render what the caller asks about
	 * @param readsChildrenOf - Whether the caller reads what is in an element, this one or one among the descendants: a
	 *   `video` does not render it. The attributes of such an element are asked for all the same
	 * @returns True if this element has potentially mutable children
	 */
	hasMutableChildren(
		attr = false,
		isMutableSlot: (slot: MLElement<T, O>) => boolean = () => true,
		isMutableCode: (code: MLBlock<T, O>) => boolean = () => true,
		readsChildrenOf: (el: MLElement<T, O>) => boolean = () => true,
	): boolean {
		return (
			!this.rendersContentElsewhere &&
			readsChildrenOf(this) &&
			hasMutableNodes(this.getPureChildNodes(), attr, isMutableSlot, isMutableCode, readsChildrenOf)
		);
	}

	/**
	 * Whether the tree of this element ({@link MLElement.getRootNode}) may hold an element whose `id` the
	 * markup does not tell: an `id` that code gives, a spread attribute, a component that no pretender
	 * resolved, content that is not known. An id reference that finds no element in such a tree may refer to
	 * that one. What counts, and why, is in the module comment of `helper/unknown-id.ts`.
	 *
	 * @implements `@markuplint/ml-core` API: `MLElement`
	 * @returns True if the tree may hold such an element
	 */
	treeMayHoldUnknownId(): boolean {
		return treeMayHoldUnknownId(this);
	}

	/**
	 * Whether the text that this element gives as the target of a reference (`aria-labelledby`) is not known from
	 * the markup: it is an element that a pretender declares, or it renders content that the markup does not tell.
	 * `labelledbyMayReferToUnknownId` of `@markuplint/ml-spec` reads it, so `mayHaveAccessibleName`, `:aria()` and
	 * the rules follow one criterion.
	 *
	 * Computed once per referrer, as the tree does not change while it is linted.
	 *
	 * @implements `@markuplint/ml-core` API: `MLElement`
	 * @param referrer - The element that refers to this one ({@link getReferencedTextAlternative})
	 * @returns True if the text it gives is not known
	 */
	referencedTextMayBeUnknown(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		referrer?: MLElement<any, any>,
	): boolean {
		return this.#answerOfName(`referenced-text-unknown:${referrer?.uuid ?? ''}`, () =>
			referencedTextMayBeUnknown(this, referrer),
		);
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Element`
	 * @see https://www.w3.org/TR/pointerevents2/#dom-element-haspointercapture
	 */
	hasPointerCapture(pointerId: number): boolean {
		throw new UnexpectedCallError('Not supported "hasPointerCapture" method');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Element`
	 * @see https://html.spec.whatwg.org/multipage/popover.html#dom-hidepopover
	 */
	hidePopover(): void {
		throw new UnexpectedCallError('Not supported "hidePopover" method');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Element`
	 * @see https://dom.spec.whatwg.org/#dom-element-insertadjacentelement
	 */
	insertAdjacentElement(
		where: InsertPosition,
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		element: MLElement<T, O>,
	): MLElement<T, O> | null {
		throw new UnexpectedCallError('Does not implement "insertAdjacentElement" method yet');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Element`
	 * @see https://w3c.github.io/DOM-Parsing/#dom-element-insertadjacenthtml
	 */
	insertAdjacentHTML(position: InsertPosition, text: string): void {
		throw new UnexpectedCallError('Does not implement "insertAdjacentHTML" method yet');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Element`
	 * @see https://dom.spec.whatwg.org/#dom-element-insertadjacenttext
	 */
	insertAdjacentText(where: InsertPosition, data: string): void {
		throw new UnexpectedCallError('Does not implement "insertAdjacentText" method yet');
	}

	/**
	 * Checks whether this element is a descendant of any element whose UUID
	 * is in the given list, by walking up its ancestors in its tree ({@link treeParentElement}).
	 *
	 * @implements `@markuplint/ml-core` API: `MLElement`
	 * @param uuidList - A list of element UUIDs to check against
	 * @returns True if any ancestor element's UUID is in the list
	 */
	isDescendantByUUIDList(uuidList: readonly string[]) {
		let el = this.treeParentElement;
		while (el) {
			if (uuidList.includes(el.uuid)) {
				return true;
			}
			el = el.treeParentElement;
		}
		return false;
	}

	/**
	 * Checks whether this element has no meaningful child content
	 * (only text nodes of ASCII white space or no children at all).
	 *
	 * @implements `@markuplint/ml-core` API: `MLElement`
	 * @returns True if the element has no child content other than ASCII white space
	 */
	isEmpty() {
		for (const childNode of getChildNodesWithText(this)) {
			// An expression of JSX or Astro is judged by the text that it writes
			if (
				childNode.is(childNode.MARKUPLINT_PREPROCESSOR_BLOCK) &&
				(childNode.isFragment || childNode.rendersElsewhere)
			) {
				if (hasText(childNode.textContent)) {
					return false;
				}
				continue;
			}
			if (!(childNode.is(childNode.TEXT_NODE) && !hasText(childNode.textContent))) {
				return false;
			}
		}
		return true;
	}

	/**
	 * A selector that the markup does not decide (see {@link MLElement.mayMatch}) is read as not matched.
	 *
	 * @implements DOM API: `Element`
	 * @see https://dom.spec.whatwg.org/#ref-for-dom-element-matches%E2%91%A0
	 */
	matches<K extends keyof HTMLElementTagNameMap>(selectors: K): this is HTMLElementTagNameMap[K];
	matches<K extends keyof SVGElementTagNameMap>(selectors: K): this is SVGElementTagNameMap[K];
	matches<K extends keyof MathMLElementTagNameMap>(selectors: K): this is MathMLElementTagNameMap[K];
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	matches(selectors: string, scope?: MLParentNode<T, O>): boolean;
	matches(
		selector: string,
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		scope?: MLParentNode<T, O>,
	): boolean {
		return this.matchMLSelector(selector, scope).matched;
	}

	/**
	 * Whether the element matches a selector, or the markup does not decide it: a condition on the value of an
	 * attribute that is known only when it is rendered (`type={t}`), or on one that a spread attribute may set
	 * ({@link MLElement.attributeMayBeSetByCode}). {@link MLElement.matches} reads such a selector as not matched; this reads
	 * it as matched. A reader whose match means that nothing is to be reported (an element that is required, a
	 * condition under which a rule is skipped) asks this, so that what the markup does not tell is not reported.
	 *
	 * @implements `@markuplint/ml-core` API: `MLElement`
	 * @param selector - The CSS selector
	 * @param scope - An optional scope node for scoped selector matching
	 * @returns `true` if the selector matches or is not decided by the markup
	 */
	mayMatch(
		selector: string,
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		scope?: MLParentNode<T, O>,
	): boolean {
		return this.matchState(selector, scope) !== 'unmatched';
	}

	/**
	 * Whether the element matches a selector, does not, or the markup does not decide it (see
	 * {@link MLElement.mayMatch}). A reader that gives each of the three its own meaning asks this.
	 *
	 * @implements `@markuplint/ml-core` API: `MLElement`
	 * @param selector - The CSS selector
	 * @param scope - An optional scope node for scoped selector matching
	 * @returns `'matched'`, `'unmatched'`, or `'unknown'`
	 */
	matchState(
		selector: string,
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		scope?: MLParentNode<T, O>,
	): MatchState {
		return toMatchState(this.matchMLSelector(selector, scope));
	}

	/**
	 * Whether the element that is rendered matches a selector ({@link MLElement.matchState}). For a component that has a
	 * pretender, that is what it renders alone, and not the component as it is written.
	 *
	 * It is for a condition of a specification (`:where(a[href])`, `[tabindex]`), which is about what is rendered: a
	 * prop that the component does not pass on (`<Heading tabindex="0">`) is no attribute of any element. A selector
	 * that a user writes takes {@link MLElement.matches} or {@link MLElement.matchState}, which also match the component as
	 * it is written when the selector has its name or a prop of it. `getMatchState` of `@markuplint/ml-spec` reads this one.
	 *
	 * @implements `@markuplint/ml-core` API: `MLElement`
	 * @param selector - The CSS selector
	 * @param options - How to read what is above the markup
	 * @param options.isTopUnknown - Whether what is above an element at the top of a file that is a part of a page, or of
	 *   the content of a `template` element, is not known: `ol > li` is then `'unknown'` for a `li` there. Without it such
	 *   an element is in nothing, and the condition is `'unmatched'`
	 * @returns `'matched'`, `'unmatched'`, or `'unknown'`
	 */
	renderedMatchState(selector: string, options?: { readonly isTopUnknown?: boolean }): MatchState {
		if (selector === '') {
			return 'unmatched';
		}
		const match = () => {
			// Not `matchSelector`, which asks the component as it is written as well
			const result = withOutputOnly(() =>
				createSelector(selector, this.ownerMLDocument.specs).matchWithUnknown(this),
			);
			return result === false ? 'unmatched' : 'unknown' in result ? 'unknown' : 'matched';
		};
		return this.readAsRendered(() => (options?.isTopUnknown ? withUnknownTop(match) : match()));
	}

	/**
	 * Reads this element as it is written, without the pretender that it has. Nothing in `read` may be async.
	 *
	 * @implements `@markuplint/ml-core` API: `MLElement`
	 * @template R - What is read
	 * @param read - Reads the element
	 * @returns What `read` returns
	 */
	readAsWritten<R>(read: () => R): R {
		const pretender = this.pretenderContext;
		if (pretender?.type !== 'pretender') {
			return read();
		}
		this.pretenderContext = null;
		elementsAsWritten.push({ el: this, pretender });
		try {
			return read();
		} finally {
			elementsAsWritten.pop();
			this.pretenderContext = pretender;
		}
	}

	/**
	 * Reads the elements as they are rendered, also while one is read as it is written
	 * ({@link MLElement.readAsWritten}). A role and a name are what the rendered element has: `X:role(button)` asks
	 * whether the element written as `X` is rendered as a button. So `:role()` and `:aria()` read through it, and no
	 * answer about the element as it is written is kept as the one about the rendered element.
	 *
	 * @implements `SelectorElement#readAsRendered` of `@markuplint/selector`
	 * @template R - What is read
	 * @param read - Reads the elements
	 * @returns What `read` returns
	 */
	readAsRendered<R>(read: () => R): R {
		return readAsRendered(read);
	}

	/**
	 * Matches this element against a CSS selector or regex selector pattern,
	 * returning detailed match results.
	 *
	 * A component that has a pretender is matched as the element that it stands for (`button`). If the selector names an
	 * element, the component is matched as it is written, too (`MyButton`), as a combinator matches one that it reaches
	 * (`combinator.ts` of `@markuplint/selector`). A selector that names nothing (`:not(button)`) is about the
	 * rendered element alone, or about the component as it is written if it renders no element of its own (a
	 * `#fragment`). A pseudo-class that asks what the element is (`:role()`, `:aria()`, `:model()` …) asks it of the
	 * element that is rendered either way ({@link readAsRendered}), so `MyButton:role(button)` matches.
	 *
	 * @param selector - The CSS selector string or regex selector to match against
	 * @param scope - An optional scope node for scoped selector matching
	 * @returns The detailed match result including captured groups from regex selectors. An unmatched result carries
	 * `unknown: true` when the markup does not decide the selector for the rendered element or for the component, and the
	 * other does not match
	 */
	matchMLSelector(
		selector: string | RegexSelector | undefined,
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		scope?: MLParentNode<T, O>,
	): SelectorMatches {
		return matchSelector(this, selector, scope, this.ownerMLDocument.specs);
	}

	/**
	 * The element this element is rendered in: when the parent is a component, the
	 * element the component wraps its children with (the slot wrapper, or the element
	 * it renders), otherwise the parent. `null` at the top level. `undefined` when the
	 * pretender of the component does not tell which one it is, and those that it may be give
	 * the children different namespaces.
	 *
	 * A custom element is not a component here: it puts the children in its light DOM,
	 * where they keep the namespace they are parsed in ({@link keepsLightChildren}).
	 *
	 * The parent has pretended already: `MLDocument` calls `pretending()` in
	 * document order.
	 */
	#getRenderedParent(): MLElement<T, O> | null | undefined {
		const parent = this.parentElement;
		if (parent?.pretenderContext?.type !== 'pretender' || keepsLightChildren(parent)) {
			return parent;
		}
		const wrapper = getSlotWrapper(this, parent) ?? parent.pretenderContext.as;
		return isUnknownWrapper(wrapper) ? (wrapper.#sharedWrapper ?? undefined) : wrapper;
	}

	/**
	 * Of an element that stands for the ones that a pretender does not tell ({@link isUnknownWrapper}), one that what it
	 * holds may be right in, when that one gives its children the same namespace as all the others do, so that the children
	 * can still be resolved. `null` when they differ (`<svg>` and the `<div>` inside its `foreignObject`).
	 */
	#sharedWrapper: MLElement<T, O> | null = null;

	#findSharedWrapper(wrappers: readonly MLElement<T, O>[]): MLElement<T, O> | null {
		const [first] = wrappers;
		if (!first) {
			return null;
		}
		const namespace = first.#getChildNamespace(null);
		return wrappers.every(wrapper => wrapper.#getChildNamespace(null) === namespace) ? first : null;
	}

	/**
	 * The namespace of an element named `name` rendered as a child of this element, from
	 * its own resolved namespace rather than the one of what it pretends to be.
	 * `null` takes the namespace this element gives any element.
	 */
	#getChildNamespace(name: string | null): NamespaceURI {
		// The name and the `encoding` of this element itself, not of what it pretends to be; a component is no
		// integration point, whatever its name
		return getChildNamespace(
			name,
			this.#namespaceURI,
			this.elementType === 'authored' ? null : this._astToken.nodeName,
			this.getAttributePretended('encoding'),
			this.ownerMLDocument.integrationPoints,
		);
	}

	/**
	 * Re-resolves the namespace for the element this element is rendered in.
	 *
	 * The parser does not know what a component renders. It gives the children written
	 * inside one the namespace that their names tell (`<path />` is SVG), and otherwise
	 * that of where the component is written: in `<Icon><title /></Icon>`, where `Icon`
	 * renders `<svg>`, `title` is an HTML element to it.
	 * Its namespace is kept while the parent is where the parser put it, so that where no
	 * component is involved, the namespace stays what the parser gave, and when where the
	 * component renders it is unknown. So is one that the names tell, in a component that
	 * is still not known to render an element.
	 *
	 * `getChildNamespace` follows the integration points (`foreignObject`, `desc`, `<mi>`,
	 * `annotation-xml` by its `encoding`), but not the HTML elements that break out of
	 * foreign content in an HTML document (`<div>` inside `<svg>`).
	 *
	 * A component is given no name, so that its own name is not taken for an element:
	 * `getChildNamespace` compares names in lowercase, so `<Math>` would enter MathML.
	 * The parsers of this repository do the same, but the AST may come from a parser
	 * that does not.
	 */
	#resolveNamespace(renderedParent: MLElement<T, O> | null | undefined) {
		const parent = this.parentElement;
		if (!parent || !renderedParent) {
			return;
		}
		if (renderedParent === parent && parent.#namespaceURI === parent._astToken.namespace) {
			return;
		}
		if (this._astToken.fragmentNamespace && renderedParent.#tellsNoNamespace()) {
			return;
		}
		this.#namespaceURI = renderedParent.#getChildNamespace(
			this.elementType === 'authored' ? null : this._astToken.nodeName,
		);
	}

	/**
	 * The namespace of an element named `name` rendered where this element is, for the
	 * element this element pretends to be. `null` for what is not an element, a
	 * component.
	 *
	 * Where this element is has the namespace of this element, so the element gets the
	 * namespace an element written there gets. For a component, it is taken from the
	 * parent instead, as a parser that does not keep the name of a component out of
	 * the namespace may have taken it for an element (`<Svg>`, `<Math>`: the names are
	 * compared in lowercase).
	 *
	 * Where nothing around tells the namespace, the names do: those of the elements beside
	 * this one, which the parser has read, or else `name`. A component that renders a
	 * `path` is of SVG there, as a `<path>` that is written there is.
	 */
	#getNamespaceInPlace(name: string | null, renderedParent: MLElement<T, O> | null | undefined): NamespaceURI {
		let here = this.#namespaceURI;
		if (this.elementType === 'authored' && renderedParent !== undefined) {
			here = renderedParent ? renderedParent.#getChildNamespace(null) : HTML_NAMESPACE;
		}
		if (here === HTML_NAMESPACE && (!renderedParent || renderedParent.#tellsNoNamespace())) {
			here = this.#inferNamespace(name) ?? here;
		}
		return getChildNamespace(name, here, null);
	}

	/**
	 * Whether what is in this element is not told a namespace by it: a component that no pretender resolves to an element,
	 * and a fragment where nothing around it tells either. One that is in SVG or MathML is taken to render there what it is
	 * given.
	 */
	#tellsNoNamespace(): boolean {
		if (this.#namespaceURI !== HTML_NAMESPACE) {
			return false;
		}
		if (this.isFragment || this.renderedAway) {
			const parent = this.#getRenderedParent();
			return !parent || parent.#tellsNoNamespace();
		}
		return this.elementType === 'authored' && !this.isPretending;
	}

	/**
	 * What the names tell of an element named `name` that is rendered where this component is, by the rule of the parsers.
	 *
	 * @returns The namespace, or `null` when they do not tell, or when an element around tells it
	 */
	#inferNamespace(name: string | null): NamespaceURI | null {
		const { fragmentNamespace, namespace } = this._astToken;
		if (fragmentNamespace !== null) {
			return fragmentNamespace ?? null;
		}
		// The one of what is written around, when it is not of HTML
		if (namespace !== HTML_NAMESPACE) {
			return namespace;
		}
		return name === null ? null : inferFragmentNamespace(name === 'a' ? getNamesIn(this) : [name]);
	}

	/**
	 * The first of the pretenders whose selector matches this element.
	 *
	 * @implements `@markuplint/ml-core` API: `MLElement`
	 * @param pretenders - The pretenders
	 * @returns The pretender, `null` when none matches, and `'unknown'` when the markup does not decide whether one that
	 *   comes before any that matches does (`type={t}`, a spread attribute)
	 */
	findPretender(pretenders: readonly Pretender[]): Pretender | 'unknown' | null {
		for (const pretender of pretenders) {
			let state: ReturnType<MLElement<T, O>['matchState']>;
			try {
				state = this.matchState(pretender.selector);
			} catch (error: unknown) {
				// An entry that a scan or a file made names the file that declares its component, which is
				// where the user fixes it. `MLDocument` names the configuration for any other.
				if (!isFatalError(error) && error instanceof InvalidSelectorError && pretender.filePath) {
					throw new ConfigParserError(error.message, {
						filePath: pretender.filePath,
						raw: pretender.selector,
					});
				}
				throw error;
			}
			if (state !== 'unmatched') {
				return state === 'matched' ? pretender : state;
			}
		}
		return null;
	}

	/**
	 * Initializes the pretender context for this element based on the pretender that is
	 * for it. If there is one or the element has an `as` attribute,
	 * sets up the pretender/pretended relationship between elements.
	 *
	 * @param pretenders - The pretenders to match against, or what finds the one that is for this element
	 */
	pretending(pretenders: readonly Pretender[] | PretenderFinder = []) {
		const renderedParent = this.#getRenderedParent();
		this.#resolveNamespace(renderedParent);

		// Pretender must not apply to a recognised standard HTML element (e.g. <marquee>,
		// <h1>, <button>). Allowing such elements to masquerade as another would silently
		// mask spec-driven rules — deprecation, ARIA role restrictions, browser support —
		// keyed on the original tag. See issue #3740.
		//
		// What is recognised is what the document says (`MLDocument#isNativeTag`): the specification, unless
		// the parser has a rule of its own. Vue's rule does not hold `<marquee>`, which Vue resolves to a
		// component when one is imported, so there it is pretender-eligible. See issue #4351.
		//
		// Names that the HTML parser cannot distinguish from typos (PascalCase JSX-like
		// usage in plain HTML such as `<SimpleButton>`) get `elementType === 'html'`
		// from the parser but have no spec entry; those remain pretender-eligible
		// (this is what `pretenders.scan` relies on). The legacy "no inline `as=` on
		// HTML elements" guard is preserved further down for that case.
		if (this.elementType === 'html' && this.ownerMLDocument.isNativeTag(this.localName, this.namespaceURI)) {
			return;
		}
		const pretenderConfig = typeof pretenders === 'function' ? pretenders(this) : this.findPretender(pretenders);
		if (pretenderConfig === 'unknown') {
			// The markup does not say whether that entry applies: the element is neither what it says nor what one of the
			// entries after it does, so it stays a component that no pretender resolved
			return;
		}
		// Without a pretender given for it, a component that has the `as` attribute stands for the element that
		// it names. That is a guess from one attribute: what is rendered is the element, and nothing of its
		// attributes is known (`PretenderContextPretender#fromAsAttribute`). Not so for a custom element, which
		// is the element that it is written as, with the attributes it is written with: its `as` is still what
		// tells the element, so it is not one of those attributes either.
		let fromAsAttribute = false;
		let pretenderElement: Pretender['as'] | null;
		if (pretenderConfig?.as == null) {
			const asName = this.elementType === 'html' ? null : this.#readKnownAttrValue('as');
			if (asName) {
				fromAsAttribute = this.rendersUnknownElement;
				// `as` is what makes the element, never an attribute of it
				pretenderElement = { element: asName, inheritAttrs: true, elementFromAttr: 'as' };
			} else {
				pretenderElement = null;
			}
		} else {
			pretenderElement = pretenderConfig.as;
		}

		if (pretenderElement === null) {
			return;
		}

		let nodeName: string;
		let elementFromAttr: string | undefined;
		const attributes: MLASTAttr[] = [];
		let aria: PretenderARIA | undefined;
		if (typeof pretenderElement === 'string') {
			nodeName = pretenderElement;
		} else {
			nodeName = pretenderElement.element;
			if (pretenderElement.elementFromAttr !== undefined) {
				// A value that is not known until it is rendered (`as={tag}`) names no element: the component is not resolved
				const written = this.#readKnownAttrValue(pretenderElement.elementFromAttr);
				if (written === null || written === '') {
					return;
				}
				if (written !== undefined) {
					nodeName = written;
					elementFromAttr = pretenderElement.elementFromAttr;
				}
			}
			if (pretenderElement.inheritAttrs) {
				const { omitInheritedAttrs = [], elementFromAttr: from } = pretenderElement;
				attributes.push(
					...this.#getAttrsToInherit([...omitInheritedAttrs, ...(from === undefined ? [] : [from])]),
				);
			}
			if (pretenderElement.attrs) {
				attributes.push(...this.#createPretenderAttrs(pretenderElement.attrs, this.uuid));
			}
			if (pretenderElement.dynamicAttrs) {
				attributes.push(this.#createUnknownAttrs(this.uuid));
			}
			aria = pretenderElement.aria;
		}

		// A name written at the usage site is folded as the document folds a tag name that is written
		// (`MLElement#localName`). Where the HTML parser names every element, no name is a component's: it is
		// lower-cased and then restored for SVG, so `as="METER"` is `meter` and `as="foreignobject"` in an `<svg>` is
		// `foreignObject`. A language whose tag names are not case-sensitive but that has components (Vue) creates the
		// element through the DOM API: it keeps a component name as it is (`as="RouterLink"`), lower-cases the name of
		// an HTML element (`createElement` does), and keeps a foreign name as it is written (`createElementNS` does
		// not restore its case, so `as="clippath"` in an `<svg>` is `clippath`, as a written `<clippath>` is).
		const document = this.ownerMLDocument;
		if (elementFromAttr !== undefined && !document.tagNameCaseSensitive) {
			const lowerCaseName = asciiLowerCase(nodeName);
			const namespace = this.#getNamespaceInPlace(lowerCaseName, renderedParent);
			if (document.attrNameRoute === 'html-parser') {
				nodeName = adjustForeignTagName(lowerCaseName, namespace);
			} else if (!document.isComponentName(nodeName) && namespace === HTML_NAMESPACE) {
				nodeName = lowerCaseName;
			}
		}

		// A component is given no name for the namespace, as `#resolveNamespace` does:
		// `getChildNamespace` compares names in lowercase, so `Svg` would enter SVG.
		const isComponent = this.ownerMLDocument.isComponentName(nodeName);
		const namespace =
			typeof pretenderElement !== 'string' && pretenderElement.namespace
				? pretenderNamespaceToURI(pretenderElement.namespace)
				: this.#getNamespaceInPlace(isComponent ? null : nodeName, renderedParent);

		const as = new MLElement<T, O>(
			{
				...this._astToken,
				uuid: this.uuid + '_pretender',
				raw: `<${nodeName}>`,
				nodeName,
				writtenName: undefined,
				renamedFrom: undefined,
				fragmentNamespace: undefined,
				contentNamespace: undefined,
				namespace,
				elementType: isComponent ? 'authored' : 'html',
				attributes,
			},
			this.ownerMLDocument,
		);

		as.pretenderContext = {
			type: 'origin',
			origin: this,
			...(fromAsAttribute ? { fromAsAttribute: true as const } : {}),
		};

		const slotContent = this.#createSlotContent(
			typeof pretenderElement === 'string' ? { element: pretenderElement } : pretenderElement,
			as,
		);

		this.pretenderContext = {
			type: 'pretender',
			as,
			aria,
			...(slotContent ? { slotContent } : {}),
			...(fromAsAttribute ? { fromAsAttribute: true as const } : {}),
			...(elementFromAttr === undefined ? {} : { elementFromAttr }),
			...(typeof pretenderElement !== 'string' && pretenderElement.inheritAttrs
				? { inheritAttrs: true as const }
				: {}),
		};
	}

	/**
	 * The value of an attribute that the markup tells: `undefined` when it is not written, `null` when
	 * its value is known only when it is rendered (`as={tag}`, `as={undefined}`: `MLAttr#isDynamicValue`).
	 * A literal written as code (`as={"p"}`) is a value.
	 */
	#readKnownAttrValue(name: string): string | null | undefined {
		const attr = this.getAttributeNode(name);
		if (!attr) {
			return undefined;
		}
		return attr.isDynamicValue ? null : attr.value;
	}

	/**
	 * The attributes written at the usage site that the component passes on.
	 *
	 * @param omitted - The names of the attributes that the component takes for itself. A name is compared without
	 *   regard to case, as `@markuplint/pretenders` composes them
	 */
	#getAttrsToInherit(omitted: readonly string[]): readonly MLASTAttr[] {
		const omittedNames = new Set(omitted.map(name => name.toLowerCase()));
		// The prop is named as the element reads it, however it is written: `:as` of Vue is `as`, which the
		// spec package tells and not the parser (`MLAttr#name`). The spelling of the source (`className` of React,
		// whose name is `class`) is the name of the prop too.
		return this._astToken.attributes.filter((attr, i) => {
			if (attr.type === 'spread') {
				return true;
			}
			const names = [attr.potentialName ?? attr.nodeName, this.#attributes[i]?.name];
			return !names.some(name => name !== undefined && omittedNames.has(name.toLowerCase()));
		});
	}

	/**
	 * Converts pretender attributes to AST attributes for a virtual element. They are marked as made by
	 * a pretender (`MLAttr#isPretended`): the position of their tokens is the element's, not the source's.
	 *
	 * `{ expression }` is the code that the attribute is written as in the component. It becomes an
	 * attribute written as code (`{` and `}` are its quotes), which `MLAttr` reads as JavaScript
	 * whatever the language of the document is: a literal in it is rendered as the framework renders
	 * it, and any other code is dynamic.
	 *
	 * `{ fromAttr }` reads this (the origin) element's attribute. When that attribute is a literal
	 * (`kind={false}`, `kind`), the literal is rendered under the name of the attribute that the
	 * virtual element gets, which is what the component does with the prop it forwards
	 * (`<Button disabled={false}>` forwarded to `<button disabled={props.disabled}>` has no `disabled`,
	 * and forwarded to `aria-label={props.disabled}` it has `aria-label="false"`). When it is any other
	 * expression (`kind={kind}`), the result is dynamic as well: the value the component
	 * receives is unknown, and the source text of the expression is not a value to validate.
	 * When the attribute is not written and `omitIfMissing` is set, the virtual element gets
	 * no such attribute, as a component that forwards an `undefined` prop renders none.
	 * Without `omitIfMissing`, it is an empty attribute.
	 * A spread on the component (`{...props}`) may be what gives the prop, so then neither is told: the value is dynamic,
	 * and with `omitIfMissing` the virtual element has a spread instead. That one comes before the attributes that are
	 * declared, as it overrides none of them. After the attribute that gives the prop, it may give the prop another value, so
	 * that spread comes after what takes the prop.
	 *
	 * `{ dynamic: true }` yields an attribute flagged `isDynamicValue`, which rules do not
	 * validate.
	 */
	#createPretenderAttrs(attrs: readonly PretenderAttr[], uuidBase: string): MLASTAttr[] {
		const hasSpread = this.#attributes.some(attr => attr.isSpread === true);
		let mayHaveMore = false;
		// A spread after the attribute that is a prop can give the prop another value
		const overridable = new Set<string>();
		const declared = attrs.flatMap(({ name, value }, i): MLASTAttr[] => {
			let isDynamic = value != null && typeof value === 'object' && 'dynamic' in value;
			let _value = '';
			// The code that the attribute is written as, when it is known
			let expression: string | undefined;
			let expressionRanges: MLASTExpressionRange[] | undefined;
			if (typeof value === 'string') {
				_value = value;
			} else if (value != null && 'expression' in value) {
				expression = value.expression;
			} else if (value != null && 'fromAttr' in value) {
				// The attribute of the usage site that the prop is. Vue gives a prop the attribute by the camelCase
				// of its name (`my-label` and `myLabel` are the prop `myLabel`, and `mylabel` is another),
				// and the prop declared as `'my-label'` is the same one, so both sides are read so. Of two of them,
				// the one that the element has is what `getAttributePretended` reads (`findDecidingAttr`).
				const { fromAttr } = value;
				const isVue = this.ownerMLDocument.componentNameVariants;
				const origin = findDecidingAttr(
					this.#attributes,
					fromAttr,
					isVue ? attr => vuePropKey(attr.name) === vuePropKey(fromAttr) : undefined,
				);
				if (!origin && value.omitIfMissing) {
					mayHaveMore ||= hasSpread;
					return [];
				}
				if (
					origin &&
					this.#attributes.slice(this.#attributes.indexOf(origin) + 1).some(attr => attr.isSpread)
				) {
					overridable.add(`${uuidBase}_attr_${i}`);
				}
				if (!origin && hasSpread) {
					isDynamic = true;
				} else if (origin?.literal) {
					// The key of a literal is the code that it is written as (`true`, `"x"`, `0`), except for a number that
					// is not finite (`Infinity` is a name, which is not a literal)
					expression = literalToExpression(origin.literal);
				} else if (origin?.knownTexts) {
					// The texts are decoded already, so the offsets of the expressions are not those of the source
					const [first = '', ...rest] = origin.knownTexts;
					_value = first;
					expressionRanges = rest.map((text, j) => {
						const { start, end } = origin.expressionRanges![j]!;
						const code = origin.valueNode!.raw.slice(start, end);
						const range = { start: _value.length, end: _value.length + code.length };
						_value += code + text;
						return range;
					});
				} else if (origin?.isDynamicValue) {
					isDynamic = true;
				} else {
					_value = origin?.value ?? '';
				}
			}
			const isExpression = expression !== undefined;
			return [
				markPretendedAttr({
					...this._astToken,
					uuid: `${uuidBase}_attr_${i}`,
					type: 'attr',
					nodeName: name,
					spacesBeforeName: {
						...this._astToken,
						raw: '',
					},
					name: {
						...this._astToken,
						raw: name,
					},
					spacesBeforeEqual: {
						...this._astToken,
						raw: '',
					},
					equal: {
						...this._astToken,
						raw: '',
					},
					spacesAfterEqual: {
						...this._astToken,
						raw: '',
					},
					startQuote: {
						...this._astToken,
						raw: isExpression ? '{' : '',
					},
					value: {
						...this._astToken,
						raw: expression ?? _value,
					},
					endQuote: {
						...this._astToken,
						raw: isExpression ? '}' : '',
					},
					isDuplicatable: true,
					...(isDynamic || isExpression ? { isDynamicValue: true } : {}),
					...(expressionRanges ? { expressionRanges } : {}),
					parentNode: null,
					nextNode: null,
					prevNode: null,
					isFragment: false,
					isGhost: false,
				} as MLASTAttr),
			];
		});
		if (!mayHaveMore && overridable.size === 0) {
			return declared;
		}
		return [
			...declared.filter(attr => overridable.has(attr.uuid)),
			this.#createUnknownAttrs(`${uuidBase}_given`),
			...declared.filter(attr => !overridable.has(attr.uuid)),
		];
	}

	/**
	 * Creates what stands for attributes that are not told: those that a pretender does not declare (`dynamicAttrs`), of
	 * which it does not say what they override, so that they are taken to come after all the others, and those that a
	 * spread on the component may give.
	 */
	#createUnknownAttrs(uuid: string): MLASTSpreadAttr {
		return markPretendedAttr<MLASTSpreadAttr>({
			...this._astToken,
			uuid: `${uuid}_spread`,
			type: 'spread',
			nodeName: '#spread',
			raw: '',
		});
	}

	/**
	 * Creates a childless virtual element that is not registered in the document's
	 * `nodeList`, used for a slot wrapper or a static entry of `contents`.
	 * Its close tag is deliberately dropped (`pairNodeUuid: null`): the MLElement
	 * constructor would otherwise re-register the origin's real close tag under
	 * the virtual element. What a directive says of the component (`v-if`, `v-slot`) is
	 * said of the component, and not of an element in it.
	 */
	#createVirtualElement(
		definition: DeclaredElement,
		uuid: string,
		parentNodeUuid: string,
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		renderedIn: MLElement<T, O>,
		knownChildren: KnownChildren | undefined,
	): MLElement<T, O> {
		const attributes: MLASTAttr[] = [];
		if (definition.inheritAttrs) {
			attributes.push(...this.#getAttrsToInherit(definition.omitInheritedAttrs ?? []));
		}
		if (definition.attrs) {
			attributes.push(...this.#createPretenderAttrs(definition.attrs, uuid));
		}
		if (definition.dynamicAttrs) {
			attributes.push(this.#createUnknownAttrs(uuid));
		}
		const isComponent = this.ownerMLDocument.isComponentName(definition.element);
		let elementType: ElementType = 'html';
		if (isComponent) {
			elementType = 'authored';
		} else if (definition.element.includes('-')) {
			elementType = 'web-component';
		}
		return this.#makeVirtualElement(
			{
				uuid,
				parentNodeUuid,
				raw: `<${definition.element}>`,
				nodeName: definition.element,
				namespace: definition.namespace
					? pretenderNamespaceToURI(definition.namespace)
					: renderedIn.#getChildNamespace(isComponent ? null : definition.element),
				elementType,
				attributes,
				// As an element that carries a condition of its own (`v-if` of Vue)
				blockBehavior: definition.optional ? { type: 'if', expression: '' } : null,
			},
			knownChildren,
		);
	}

	/**
	 * Creates the element that stands for the ones that this component renders around something, when its pretender does
	 * not tell which ones they are ({@link isUnknownWrapper}). It is a component that no pretender resolves.
	 */
	#createUnknownElement(
		uuid: string,
		parentNodeUuid: string,
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		renderedIn: MLElement<T, O>,
		places: readonly MLElement<T, O>[],
		knownChildren: KnownChildren | undefined,
	): MLElement<T, O> {
		const sharedWrapper = this.#findSharedWrapper(places);
		const virtual = this.#makeVirtualElement(
			{
				uuid,
				parentNodeUuid,
				raw: '',
				nodeName: UNKNOWN_ELEMENT_NAME,
				namespace: (sharedWrapper ?? renderedIn).#getChildNamespace(null),
				elementType: 'authored',
				attributes: [],
				blockBehavior: null,
			},
			knownChildren,
		);
		virtual.#sharedWrapper = sharedWrapper;
		return virtual;
	}

	#makeVirtualElement(
		token: Pick<
			MLASTElement,
			| 'uuid'
			| 'parentNodeUuid'
			| 'raw'
			| 'nodeName'
			| 'namespace'
			| 'elementType'
			| 'attributes'
			| 'blockBehavior'
		>,
		knownChildren: KnownChildren | undefined,
	): MLElement<T, O> {
		const virtual = new MLElement<T, O>(
			{
				...this._astToken,
				writtenName: undefined,
				renamedFrom: undefined,
				fragmentNamespace: undefined,
				contentNamespace: undefined,
				childNodes: [],
				pairNodeUuid: null,
				renderedAway: undefined,
				renderedRawText: undefined,
				slotTarget: undefined,
				childrenSlotTarget: undefined,
				...token,
			},
			this.ownerMLDocument,
		);
		virtual.resetChildren(toNodeList([]));
		// Like the pretender element `as`, it stands for this element, so that a report
		// on it can be moved to where the user wrote the component.
		virtual.pretenderContext = {
			type: 'origin',
			origin: this,
			declared: true,
			...(knownChildren ? { knownChildren } : {}),
		};
		return virtual;
	}

	/**
	 * Creates a text that the component renders, which is not registered in the document's `nodeList` either.
	 */
	#createVirtualText(text: string, uuid: string, parentNodeUuid: string): MLText<T, O> {
		const { offset, line, col, depth } = this._astToken;
		const virtual = new MLText<T, O>(
			{
				uuid,
				raw: text,
				data: text,
				offset,
				line,
				col,
				depth,
				type: 'text',
				nodeName: '#text',
				parentNodeUuid,
			},
			this.ownerMLDocument,
		);
		virtual.pretenderContext = { type: 'origin', origin: this, declared: true };
		return virtual;
	}

	/**
	 * Builds {@link PretenderSlotContent} from the pretender definition, and gives `as` its children (see
	 * {@link createSlotContent}).
	 */
	#createSlotContent(
		definition: OriginalNode,
		as: MLElement<T, O>,
	): PretenderSlotContent<MLElement<T, O>, T, O> | undefined {
		// The parent of what is rendered in the element that this one stands for is this one, which is in the tree
		const uuidOf = (parent: MLElement<T, O>) => (parent === as ? this.uuid : parent.uuid);
		return createSlotContent<T, O>(definition, this, as, {
			createElement: (child, id, parent, knownChildren) =>
				this.#createVirtualElement(
					child,
					`${this.uuid}_pretender_${id}`,
					uuidOf(parent),
					parent,
					knownChildren,
				),
			createUnknown: (id, parent, places, knownChildren) =>
				this.#createUnknownElement(
					`${this.uuid}_pretender_${id}`,
					uuidOf(parent),
					parent,
					places,
					knownChildren,
				),
			createText: (text, id, parent) =>
				this.#createVirtualText(text, `${this.uuid}_pretender_${id}`, uuidOf(parent)),
			setChildNodes: (element, childNodes) => element.resetChildren(toNodeList([...childNodes])),
		});
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Element`
	 * @see https://www.w3.org/TR/pointerevents2/#dom-element-releasepointercapture
	 */
	releasePointerCapture(pointerId: number): void {
		throw new UnexpectedCallError('Not supported "releasePointerCapture" method');
	}

	/**
	 * @implements DOM API: `Element`
	 */
	remove(): void {
		remove(this);
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Element`
	 * @see https://dom.spec.whatwg.org/#dom-element-removeattribute
	 */
	removeAttribute(qualifiedName: string): void {
		throw new UnexpectedCallError('Not supported "removeAttribute" method');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Element`
	 * @see https://dom.spec.whatwg.org/#ref-for-dom-element-removeattributens%E2%91%A0
	 */
	removeAttributeNS(namespace: string | null, localName: string): void {
		throw new UnexpectedCallError('Not supported "removeAttributeNS" method');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Element`
	 * @see https://www.w3.org/TR/DOM-Level-2-Core/core.html#ID-D589198
	 */
	removeAttributeNode(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		attr: Attr,
	): Attr {
		throw new UnexpectedCallError('Not supported "removeAttributeNode" method');
	}

	/**
	 * @implements DOM API: `Element`
	 */
	replaceWith(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		...nodes: (string | MLElement<any, any>)[]
	): void {
		replaceWith(this, ...nodes);
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Element`
	 * @see https://fullscreen.spec.whatwg.org/#dom-element-requestfullscreen
	 */
	requestFullscreen(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		options?: FullscreenOptions,
	): Promise<void> {
		throw new UnexpectedCallError('Not supported "requestFullscreen" method');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Element`
	 * @see https://www.w3.org/TR/pointerlock-2/#dom-element-requestpointerlock
	 */
	requestPointerLock(options?: any): Promise<void> {
		throw new UnexpectedCallError('Not supported "requestPointerLock" method');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Element`
	 * @see https://www.w3.org/TR/cssom-view-1/#dom-element-scroll
	 */
	scroll(x?: any, y?: any): void {
		throw new UnexpectedCallError('Not supported "scroll" method');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Element`
	 * @see https://www.w3.org/TR/cssom-view-1/#dom-element-scrollby
	 */
	scrollBy(x?: any, y?: any): void {
		throw new UnexpectedCallError('Not supported "scrollBy" method');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Element`
	 * @see https://www.w3.org/TR/cssom-view-1/#dom-element-scrollintoview
	 */
	scrollIntoView(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		arg?: boolean | ScrollIntoViewOptions,
	): void {
		throw new UnexpectedCallError('Not supported "scrollIntoView" method');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Element`
	 * @see https://www.w3.org/TR/cssom-view-1/#dom-element-scrollto
	 */
	scrollTo(x?: any, y?: any): void {
		throw new UnexpectedCallError('Not supported "scrollTo" method');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Element`
	 * @see https://dom.spec.whatwg.org/#ref-for-dom-element-setattribute%E2%91%A0
	 */
	setAttribute(qualifiedName: string, value: string): void {
		throw new UnexpectedCallError('Not supported "setAttribute" method');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Element`
	 * @see https://dom.spec.whatwg.org/#ref-for-dom-element-setattributens%E2%91%A0
	 */
	setAttributeNS(namespace: string | null, qualifiedName: string, value: string): void {
		throw new UnexpectedCallError('Not supported "setAttributeNS" method');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Element`
	 * @see https://dom.spec.whatwg.org/#dom-element-setattributenode
	 */
	setAttributeNode(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		attr: Attr,
	): Attr | null {
		throw new UnexpectedCallError('Not supported "setAttributeNode" method');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Element`
	 * @see https://dom.spec.whatwg.org/#dom-element-setattributenodens
	 */
	setAttributeNodeNS(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		attr: Attr,
	): Attr | null {
		throw new UnexpectedCallError('Not supported "setAttributeNodeNS" method');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Element`
	 * @see https://html.spec.whatwg.org/multipage/dynamic-markup-insertion.html#dom-element-sethtmlunsafe
	 */
	setHTMLUnsafe(html: string): void {
		throw new UnexpectedCallError('Not supported "setHTMLUnsafe" method');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Element`
	 * @see https://www.w3.org/TR/pointerevents2/#idl-def-element-setpointercapture-pointerid
	 */
	setPointerCapture(pointerId: number): void {
		throw new UnexpectedCallError('Not supported "setPointerCapture" method');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Element`
	 * @see https://html.spec.whatwg.org/multipage/popover.html#dom-showpopover
	 */
	showPopover(): void {
		throw new UnexpectedCallError('Not supported "showPopover" method');
	}

	/**
	 * Returns a normalized string representation of this element including its tag name,
	 * attributes, and child content. Whitespace-only text nodes are excluded.
	 * The result is cached for repeated calls.
	 *
	 * @implements `@markuplint/ml-core` API: `MLElement`
	 * @returns The normalized HTML string of this element
	 */
	toNormalizeString(): string {
		return keepIfSettled(
			this.ownerMLDocument,
			this.#normalizedString,
			() => this.#readNormalizedString(),
			html => (this.#normalizedString = html),
		);
	}

	#readNormalizedString(): string {
		const children = this.getChildElementsAndTextNodeWithoutWhitespaces();
		const attrs = this.attributes.map(attr => attr.toNormalizeString());
		const attrString = attrs.length > 0 ? ' ' + attrs.join('') : '';
		const startTag = `<${this.nodeName}${attrString}>`;
		const childNodes = children.map(node => {
			if (node.is(node.ELEMENT_NODE)) {
				return node.toNormalizeString();
			}
			return node.raw;
		});
		const endTag = `</${this.nodeName}>`;
		return `${startTag}${childNodes.join('')}${endTag}`;
	}

	/**
	 * Returns the raw string representation of this element.
	 *
	 * @implements `@markuplint/ml-core` API: `MLElement`
	 * @returns The string content of this element
	 */
	toString() {
		return this.raw;
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Element`
	 * @see https://dom.spec.whatwg.org/#ref-for-dom-element-toggleattribute%E2%91%A0
	 */
	toggleAttribute(qualifiedName: string, force?: boolean): boolean {
		throw new UnexpectedCallError('Not supported "toggleAttribute" method');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Element`
	 * @see https://html.spec.whatwg.org/multipage/popover.html#dom-togglepopover
	 */
	togglePopover(force?: boolean): boolean {
		throw new UnexpectedCallError('Not supported "togglePopover" method');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	webkitMatchesSelector(selectors: string): boolean {
		throw new UnexpectedCallError('Not supported "webkitMatchesSelector" method');
	}
}

function toMatchState(result: SelectorMatches): MatchState {
	if (result.matched) {
		return 'matched';
	}
	return result.unknown ? 'unknown' : 'unmatched';
}

/**
 * The attributes that say nothing of what the element is or has, by the name that is written:
 *
 * - The conditions and the loops of Vue, and `v-show`, which shows the element or not
 * - The events (`onClick` of React, `@click` and `v-on` of Vue and Alpine, `on:click` of Svelte, `hx-on::load` of htmx)
 * - What tells the framework which element it is (`key`, `ref`, `bind:this`)
 * - What styles it (`class`, `className`, `class:a`, `style:color`)
 */
const TELLS_NO_PROPERTY =
	/^(?:v-(?:if|else-if|else|for|show)$|[Oo][Nn][:A-Z]|@|v-on(?:[.:]|$)|(?:data-)?hx-on[:-]|x-(?:on:|show$)|bind:this$|(?:class|style):)/;

/** The same, by the name of the attribute that is meant: `class` of `:class`, `onclick` of `{onclick}` */
const NAMES_OF_NO_PROPERTY: ReadonlySet<string> = new Set(['key', 'ref', 'class', 'classname', 'style']);

/** Whether an attribute tells of no property of the element. The names of the events in lower case are those of the spec */
function tellsNoProperty<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	attr: MLAttr<T, O>,
): boolean {
	const name = asciiLowerCase(attr.name);
	return (
		TELLS_NO_PROPERTY.test(attr.nameNode?.raw ?? '') ||
		TELLS_NO_PROPERTY.test(attr.name) ||
		NAMES_OF_NO_PROPERTY.has(name) ||
		name in (attr.ownerMLDocument.specs.def['#globalAttrs']['#GlobalEventAttrs'] ?? {})
	);
}

/** The attributes, with `aria-*`, whose values tell what the element is, holds or is named */
const NAMES_THAT_TELL_THE_ELEMENT: ReadonlySet<string> = new Set([
	'alt',
	'contenteditable',
	'hidden',
	'is',
	'label',
	'list',
	'multiple',
	'placeholder',
	'role',
	'scope',
	'shadowrootmode',
	'size',
	'slot',
	'tabindex',
	'title',
	'type',
	'value',
]);

/**
 * Whether an attribute that is known to be in the output (its value is a text with expressions in it) tells nothing else of
 * the element, whatever the value is: `id="a-{b}"`, `href="/{a}"`.
 */
function isOutputAsText(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	attr: MLAttr<any, any>,
): boolean {
	const name = asciiLowerCase(attr.name);
	return !name.startsWith('aria-') && !NAMES_THAT_TELL_THE_ELEMENT.has(name);
}

/**
 * The walk of {@link MLElement.hasMutableChildren}. A block that is read (`MLBlock#isUnread`) is not
 * mutable itself, but what is written in its branches is as unknown as what is written outside
 * of it, so the walk goes into it.
 */
function hasMutableNodes<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	nodes: Iterable<MLChildNode<T, O>>,
	attr: boolean,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	isMutableSlot: (slot: MLElement<T, O>) => boolean,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	isMutableCode: (code: MLBlock<T, O>) => boolean,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	readsChildrenOf: (el: MLElement<T, O>) => boolean,
): boolean {
	for (const child of nodes) {
		if (child.is(child.MARKUPLINT_PREPROCESSOR_BLOCK)) {
			// Code whose text is told (`{"a"}`, `{null}`) is read as that text
			const isUnread = child.isUnread && child.textContent === null && !rendersOnlyItsNodes(child);
			if (
				(isUnread && isMutableCode(child)) ||
				hasMutableNodes(getNodesInPlace(child), attr, isMutableSlot, isMutableCode, readsChildrenOf)
			) {
				return true;
			}
			continue;
		}
		if (child.is(child.ELEMENT_NODE)) {
			// One that gives the content (`v-html`) tells of what is not read
			const isContent = (attr: MLAttr<T, O>) => !!attr.isInnerHTML || !!attr.isTextContent;
			if (attr && child.hasMutableAttributes(readsChildrenOf(child) ? undefined : isContent)) {
				return true;
			}
			if (attr && child.isUnresolvedComponent()) {
				return true;
			}
			if (child.hasMutableChildren(attr, isMutableSlot, isMutableCode, readsChildrenOf)) {
				return true;
			}
			if (child.localName === 'slot' && isMutableSlot(child)) {
				return true;
			}
		}
	}
	return false;
}

/** Whether an expression renders what is written in it or nothing: `{<i />}`, `{a && <i />}`, `{a ? <i /> : null}` */
function rendersOnlyItsNodes(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	code: MLBlock<any, any>,
): boolean {
	return isConditionInExpression(code)
		? [...code.getPureChildNodes()].length > 0
		: rendersNodesAlone(code) || !!readValuesOfExpression(code)?.every(({ text }) => text.trim() === '');
}

/**
 * @param el - An element
 * @returns Whether its own `contenteditable` or that of the closest ancestor that says so makes it editable (see
 *   `MLElement#isContentEditable`). An element that is not in the HTML namespace has no `isContentEditable`, which
 *   `HTMLElement` defines, so it is false there.
 */
function isEditable(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: MLElement<any, any>,
): boolean {
	if (el.namespaceURI !== HTML_NAMESPACE) {
		return false;
	}
	let current: MLElement<any, any> | null = el;
	while (current) {
		// A component that no pretender resolved renders what the markup does not tell, and its props are not
		// attributes of the DOM: whether it, or what it holds, is editable is not known
		if (current.isUnresolvedComponent()) {
			return false;
		}
		const attr = current.namespaceURI === HTML_NAMESPACE ? current.getAttributeNode('contenteditable') : null;
		// A spread may set `contenteditable` (to `false`), so what the element is is not known: one where the element
		// has no `contenteditable`, or one after it, which the later attribute overrides it with
		if (current.hasSpreadAttr) {
			const attrs = [...current.attributes];
			const index = attr ? attrs.indexOf(attr) : -1;
			if (attrs.some((a, i) => a.isSpread === true && (i > index || a.spreadOverridesWritten === true))) {
				return false;
			}
		}
		if (attr) {
			if (attr.isDynamicValue || attr.isConditional) {
				return false;
			}
			// An enumerated attribute: the keyword ASCII case-insensitively
			const keyword = asciiLowerCase(attr.value);
			if (keyword === '' || keyword === 'true' || keyword === 'plaintext-only') {
				return true;
			}
			if (keyword === 'false') {
				return false;
			}
		}
		// The content of a `template` is a tree of its own, which no editing host outside it reaches
		current = current.treeParentElement;
	}
	return false;
}
