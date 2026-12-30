/**
 * Minimal attribute representation for selector matching.
 * Pure data — no methods, no class instances.
 *
 * In Rust this maps directly to a struct.
 */
export interface SelectorAttr {
	readonly name: string;
	readonly localName: string;
	readonly value: string;
	readonly namespaceURI: string | null;
	/**
	 * Whether the DOM makes this name the same attribute under another ASCII case: an attribute set
	 * on an HTML element is (`setAttribute` lower-cases the name), one on an SVG or MathML element is
	 * not, and neither is a prop of a component. Absent means the host does not say, and the element
	 * decides by its namespace: only a pure HTML element folds (see `isPureHTMLElement`).
	 */
	readonly nameCaseInsensitive?: boolean;
	/**
	 * The name the attribute has in the DOM, which a selector is matched with: the HTML parser
	 * restores `viewBox` for `<svg VIEWBOX>`. Absent means `name` for an attribute in a namespace, and `localName`
	 * for any other.
	 */
	readonly domName?: string;
	/**
	 * Whether the framework makes the name of a selector the same prop as `domName` once it is
	 * camelized (Vue: `my-label` and `myLabel` are one prop). Absent means it does not.
	 */
	readonly nameIsCamelized?: boolean;
	/**
	 * Whether the framework does not output the attribute (`disabled={false}`): it is in the list
	 * of the attributes of the element but is not an attribute of the DOM, so no selector matches it.
	 * Absent means that it is output.
	 */
	readonly absent?: boolean;
	/**
	 * Whether another attribute of the same name is the one that the element has: of two attributes of one name the
	 * HTML parser keeps the first, and a props object the last, so the other is no attribute of the DOM and no
	 * selector matches it. Absent means that it is the one.
	 */
	readonly overridden?: boolean;
	/**
	 * Whether the value is known only when it is rendered (`type={t}`): `value` is then the code, not what the
	 * attribute has in the DOM, so a condition on the value is neither known to hold nor known to fail
	 * ({@link SelectorUnmatchedResult#unknown}). The attribute is there, though: a condition on its presence holds.
	 * Absent means that the value is known.
	 */
	readonly dynamicValue?: boolean;
	/**
	 * The texts that a value of which only a part is known ({@link SelectorAttr#dynamicValue}) has before, between and
	 * after the parts that are not (`a-{b}` has `a-` and an empty one), so that a condition that they decide holds or
	 * fails. Absent means that nothing of the value is known.
	 */
	readonly knownTexts?: readonly string[];
	/**
	 * Whether the attribute is a directive of the framework (`v-if`, `v-else`), which the output does not have. A selector
	 * that names one is about what is written: `[v-if] + [v-else]` matches the second of two elements that are never
	 * rendered together. Absent means that it is not.
	 */
	readonly isDirective?: boolean;
}

/**
 * Whether a node is there when another one is: in every render, in some of them as far as the markup tells, or in none
 * (they are in different branches of one condition).
 */
export type RenderedWith = 'always' | 'maybe' | 'never';

/**
 * Minimal node representation for selector matching.
 * Pure data with tree-navigation references.
 *
 * In Rust this maps to a trait backed by arena indices.
 */
export interface SelectorNode {
	readonly nodeType: number;
	readonly nodeName: string;
	readonly parentNode: SelectorNode | null;
	/**
	 * The DOM `Node` property: the data of a text node. The engine uses it only
	 * to find text before an element (`isContentModelFirstChild`).
	 */
	readonly nodeValue?: string | null;
	/**
	 * The DOM `Node` property: the preceding sibling node, a text node included.
	 * Absent means the host does not give it, and text before an element is not
	 * seen (`isContentModelFirstChild`).
	 */
	readonly previousSibling?: SelectorNode | null;
	/**
	 * The DOM `Node` method: the root of the tree of the node. An element that has no parent and whose root is the
	 * scope is at the top of the scope (`:scope > p` in a document that is a fragment, where a block of a template
	 * language may be between the two). Absent means the host does not give it, and the scope is asked for its children.
	 */
	readonly getRootNode?: () => SelectorNode;
	/**
	 * Whether the node is the root of a file that is a part of a page (a component, a partial), so that what the elements
	 * at its top are in is not told. A match that is about the page reads it (`withUnknownTop`), and so does `:root`: an
	 * element at the top of such a file is not the root of the page. Absent means that it is not.
	 */
	readonly isFragment?: boolean;
	/**
	 * Whether the node is the root of the content of a `<template>`, which a script puts anywhere. A match that is about
	 * the page reads it as {@link SelectorNode#isFragment}. A shadow root is not one: it is in its host.
	 */
	readonly isTemplateContent?: boolean;
	/**
	 * Whether this node is there when `other` is, for a host whose markup has conditions: two elements in different
	 * branches of one are no siblings. Absent means that every node is always there (a plain DOM).
	 *
	 * @param other - A node that is there
	 */
	isRenderedWith?(other: SelectorNode): RenderedWith;
	/**
	 * Whether what the host says of the node and of its tree stays so, and every element is read as it is rendered, so that
	 * the engine may keep what it finds of them for the next match. Absent, or `false`, means that nothing is kept: a plain
	 * DOM changes. It only saves time, but a host that has {@link SelectorElement#readAsWritten} must not give `true` while an
	 * element is read so: `main:has(> section) > Card` would not match a `Card` that stands for a `section`.
	 */
	readonly isSettled?: boolean;
}

/**
 * Minimal element representation for CSS selector matching.
 * Captures **only** the properties the selector engine actually reads.
 *
 * DOM `Element` and `MLElement` both satisfy this interface,
 * but plain objects can satisfy it too — enabling Rust interop
 * and unit-testing without a full DOM.
 *
 * In Rust this maps to a struct + trait.
 */
export interface SelectorElement extends SelectorNode {
	readonly localName: string;
	readonly id: string;
	readonly namespaceURI: string | null;
	readonly classList: { contains(className: string): boolean };
	readonly attributes: Iterable<SelectorAttr>;
	/**
	 * Whether a spread attribute (`{...props}`, `v-bind="obj"`) may set or override the attribute of the name: one
	 * after it, or the element has none of that name. What the markup tells of the attribute is then not what the
	 * element has, so a condition on it is neither known to hold nor known to fail
	 * ({@link SelectorUnmatchedResult#unknown}). Only that: a component that no pretender resolved is selected by the
	 * props it is written with, which are what the markup tells. Absent means the host has no such code, and the
	 * attributes are what the element has (a plain DOM).
	 *
	 * @param name - The name of the attribute, as the selector writes it
	 */
	readonly attributeMayBeSetByCode?: (name: string) => boolean;
	/**
	 * Whether the `#custom` entry of a content model category (`:model(flow)` etc.) covers
	 * this element. Absent means it does not: a host without a notion of custom elements
	 * (a plain DOM) never matches `#custom`.
	 */
	readonly isCustomElement?: boolean;
	/**
	 * Whether the document this element is in tells the case of a tag name apart (JSX, Svelte, Astro
	 * and MDX do: `<foobar>` and `<FooBar>` are not the same element). A type selector, and the `nodeName`
	 * of a regular expression selector, are then compared with `localName` as it is, even for an element
	 * that HTML names case-insensitively. Absent means it does not: a plain DOM follows HTML.
	 */
	readonly tagNameCaseSensitive?: boolean;
	/**
	 * What the element is for a type selector, in a document that resolves a component by any
	 * spelling of its name (Vue: `<FooBar>`, `<fooBar>` and `<foo-bar>` are one component). Absent
	 * means the document does not, and the type selector is compared as `tagNameCaseSensitive` says.
	 *
	 * - `component`: a component, which `localName` names as written
	 * - `native`: an HTML element that the document takes for native (`<button>`): the rule of the parser
	 *   when it has one (`MLParser#isNativeTag`; Vue's lists differ from the specification), else the specification
	 * - `unknown-html`: an HTML element that it does not (`<foobar>`, and in Vue `<marquee>`)
	 *
	 * An element that has a pretender is what the pretender makes it, as `localName` is.
	 * An element of the SVG or MathML namespace has none: it keeps the case of its name.
	 */
	readonly tagNameKind?: 'component' | 'native' | 'unknown-html';
	/**
	 * Whether the element is a component that stands for another element (a pretender), so that it is matched as both:
	 * `Card > p` and `section > p` match a `p` in a `Card` that renders a `section`. It is `false` while the element is read
	 * as it is written ({@link SelectorElement#readAsWritten}). A host that has it has {@link SelectorElement#readAsWritten}
	 * and {@link SelectorElement#readAsRendered} too: without either, one of the two names does not match. Absent means that
	 * it is not.
	 */
	readonly isPretending?: boolean;
	/**
	 * Reads the element as it is written, with the name and the attributes of the component, when it is one that
	 * {@link SelectorElement#isPretending}.
	 *
	 * @param read - Reads the element
	 * @returns What `read` returns
	 */
	readonly readAsWritten?: <R>(read: () => R) => R;
	/**
	 * Reads the elements as they are rendered while a selector is matched with one as it is written: a component that is
	 * rendered as another element (a pretender) is matched as both. A pseudo-class that asks what an element is (its
	 * role, its name, its content model category …) reads through it, as that does not depend on which name the rest of
	 * the selector has: `Button:role(button)`. So does what a combinator leads to: `main:has(> button) > Button`. Absent
	 * means the host has no such element (a plain DOM).
	 *
	 * @param read - Reads the elements
	 * @returns What `read` returns
	 */
	readonly readAsRendered?: <R>(read: () => R) => R;
	readonly parentElement: SelectorElement | null;
	/**
	 * The parent element in the tree of the element, where `parentElement` is the one of the syntax tree.
	 * They differ for an element at the top of the content of an `<template>`, which has none in the
	 * tree (`null`) though its `parentElement` is the `<template>`: `section p` does not match a `p`
	 * in the content of a `<template>` in a `<section>`. They differ as well for a child given to a component
	 * that renders it in an element of its own, which is the parent in the tree, and for a child of an element that is
	 * rendered away ({@link SelectorElement#isRenderedAway}), which is never one. Absent means the host has no such
	 * tree (a plain DOM, whose `parentElement` is already what the tree says), and `parentElement` is read.
	 */
	readonly treeParentElement?: SelectorElement | null;
	/**
	 * Whether the element is written but is no element of the output, which has its children in its place: a fragment, a
	 * `<template v-if>` of Vue, a component that renders nothing around its children. No combinator reaches it in the
	 * tree, but a compound selector that names it does where it is written (`template > li`). Absent means that it is
	 * not.
	 */
	readonly isRenderedAway?: boolean;
	/**
	 * Whether the element is written but is in no tree: the `<template>` that a declarative shadow root is made of. It is
	 * found as one that is rendered away is, by its name, but it has no children in the output. Absent means that it is not.
	 */
	readonly isInNoTree?: boolean;
	/**
	 * Whether the element is rendered away and only tells to which slot of a component what is in it is passed (the
	 * `<template v-slot>` of Vue). It is in no place of the output itself, so the elements that it is written beside are its
	 * siblings, though their contents are rendered in different places. Absent means that it is not.
	 */
	readonly tellsSlot?: boolean;
	/**
	 * Whether the element is a component whose output the markup does not tell. What it holds has a parent in the output,
	 * so a condition on that one (`dl > div`) is neither known to hold nor known to fail
	 * ({@link SelectorUnmatchedResult#unknown}), unless it names the component (`Card > div`) or gives the same whichever
	 * element that is (`* > div`). Absent means that it is not.
	 */
	readonly rendersUnknownElement?: boolean;
	/**
	 * Whether the children of the element are in a tree of their own (the content of an HTML `<template>`),
	 * so that `:has()` does not look into them. Absent means they are not.
	 */
	readonly isHTMLTemplateElement?: boolean;
	/**
	 * Whether the element is in what a framework renders in another place than the one where it is written, in the tree of
	 * the document (`x-teleport` of Alpine.js, `createPortal()` of React). The elements above the top of it are not told, as
	 * those of {@link SelectorNode#isTemplateContent} are not. Absent means that it is not.
	 */
	readonly isRenderedElsewhere?: boolean;
	readonly previousElementSibling: SelectorElement | null;
	readonly nextElementSibling: SelectorElement | null;
	readonly children: Iterable<SelectorElement>;
	/**
	 * The child elements in the tree of the element, those of every branch of a condition included, where `children` are
	 * the ones of the syntax tree. They differ for a component that renders elements of its own around the children that
	 * it is given, so that `:has(h2)` holds for a component that renders an `h2`, and for what is in an element that is
	 * rendered away. Absent means that they do not (a plain DOM), and `children` is read.
	 */
	readonly treeChildren?: Iterable<SelectorElement>;
	/**
	 * The nodes that have the parent of the element in its tree, itself included, in the order of the tree, for the
	 * sibling combinators and `:first-child`. Those of every branch of a condition are among them: which ones a render has
	 * with the element is {@link SelectorNode#isRenderedWith}. An element among them that is rendered away
	 * ({@link isRenderedAway}: the `slot` of a framework) is there for what it may render, and is found only by its name. They
	 * differ from the siblings of the syntax tree for a child given to a component that renders something next to it, and for
	 * what is in an element that is rendered away. Absent means that they do not, or that the output does not have the
	 * element, and `previousElementSibling`, `nextElementSibling` and `previousSibling` are read.
	 */
	readonly treeSiblings?: Iterable<SelectorNode>;
	/**
	 * The elements on one side of the element in its place, the nearest first: those of {@link treeSiblings}, and those that
	 * are written among them and that the output does not have ({@link isRenderedAway}, {@link isInNoTree}), each beside what
	 * it holds. An element that the output does not have tells them as well. What the element holds, and what holds it, is on
	 * neither side.
	 *
	 * The two sides have to agree for every two elements, as `A ~ B` reads the one side and `A:has(~ B)` the other. Absent
	 * means that the output has every element that is written, and {@link treeSiblings} or the siblings of the DOM are read.
	 *
	 * @param side - The side
	 */
	getElementsBeside?(side: 'before' | 'after'): Iterable<SelectorElement>;
	/**
	 * The elements that a `:has()` reaches right in the element: {@link treeChildren}, those that are written among them and
	 * are rendered away ({@link isRenderedAway}), at any depth, and those given to a component that is not known to render
	 * them. {@link treeParentElement} of each is this element, or one that is rendered in it. Absent means that the output has
	 * every element that is written, and {@link treeChildren} or `children` is read.
	 */
	readonly placeChildren?: Iterable<SelectorElement>;
}

/**
 * A CSS specificity tuple: `[id, class, type]`.
 * Each component counts selectors of the corresponding category.
 */
export type Specificity = readonly [number, number, number];

/**
 * The result of evaluating a parsed selector against a node.
 */
export type SelectorResult = SelectorMatchedResult | SelectorUnmatchedResult;

/**
 * A successful selector match result, including the specificity,
 * the matched nodes, and any `:has()` sub-match results.
 */
export type SelectorMatchedResult = {
	/** The computed specificity of the matched selector */
	readonly specificity: Specificity;
	readonly matched: true;
	/** The elements that were matched */
	readonly nodes: readonly SelectorElement[];
	/** Results from `:has()` pseudo-class sub-matches */
	readonly has: readonly SelectorMatchedResult[];
};

/**
 * An unsuccessful selector match result.
 *
 * A selector has three outcomes. `matched: false` with no `unknown` is a selector that does not hold; with
 * `unknown: true` it is a selector that the markup does not decide: a condition on the value of an attribute
 * that is known only when it is rendered (`SelectorAttr#dynamicValue`), on an attribute that code may set
 * (`SelectorElement#attributeMayBeSetByCode`), on a sibling that may not be there with the element
 * (`SelectorNode#isRenderedWith`), on the parent of what a component is given that nothing resolves
 * (`SelectorElement#rendersUnknownElement`), or, when it is asked for, on what a part of a page is put in
 * (`withUnknownTop`). `matched` stays a boolean so that a reader that tests only it
 * reads an unknown result as not matched; a reader that must not report on it reads `unknown`. The outcomes
 * combine as the three-valued logic of Kleene does: a compound selector fails when any of its parts fails,
 * whatever the others are; `:not()` of an unknown selector is unknown; a list or `:is()` holds when any item holds.
 */
export type SelectorUnmatchedResult = {
	/** The computed specificity of the unmatched selector */
	readonly specificity: Specificity;
	readonly matched: false;
	/** Results from `:not()` pseudo-class sub-matches that did match */
	readonly not?: readonly SelectorMatchedResult[];
	/**
	 * Another part of the selector fails as well as the `:not()` that `not` is of: `:model(phrasing)` in
	 * `:model(phrasing):not(a)` for a `div`. Absent when there is nothing in `not`.
	 */
	readonly failsBesideNot?: true;
	/** The markup does not decide whether the selector holds */
	readonly unknown?: true;
};

/**
 * A regex-based selector that matches elements by node name and/or attribute
 * patterns using regular expressions. Supports combinators for chained matching.
 */
export type RegexSelector = RegexSelectorWithoutCombination & {
	/** An optional chained selector with a combinator */
	readonly combination?: {
		readonly combinator: RegexSelectorCombinator;
	} & RegexSelector;
};

/**
 * CSS combinator types supported by regex selectors.
 *
 * - `' '`      – Descendant combinator
 * - `'>'`      – Child combinator
 * - `'+'`      – Next-sibling combinator
 * - `'~'`      – Subsequent-sibling combinator
 * - `':has(+)'`– Previous-sibling combinator (via `:has()`)
 * - `':has(~)'`– Previous subsequent-sibling combinator (via `:has()`)
 */
export type RegexSelectorCombinator = ' ' | '>' | '+' | '~' | ':has(+)' | ':has(~)';

/**
 * The non-combinatorial part of a regex selector.
 * Matches against the element's node name, attribute name, and/or attribute value
 * using regular expression patterns.
 */
export type RegexSelectorWithoutCombination = {
	/** Regex pattern to match against the element's local name */
	readonly nodeName?: string;
	/** Regex pattern to match against attribute names */
	readonly attrName?: string;
	/** Regex pattern to match against attribute values */
	readonly attrValue?: string;
};
