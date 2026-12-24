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
	 * restores `viewBox` for `<svg VIEWBOX>`. Absent means `localName`.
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
}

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
	 * An element that a pretender stands for is what the pretender makes it, as `localName` is.
	 * An element of the SVG or MathML namespace has none: it keeps the case of its name.
	 */
	readonly tagNameKind?: 'component' | 'native' | 'unknown-html';
	/**
	 * Reads the element as it is rendered while a selector is matched with it as it is written: a component that is
	 * rendered as another element (a pretender) is matched as both. What the role and the name of an element are is a
	 * question about the rendered one, so `:role()` and `:aria()` read through it. Absent means the host has no such
	 * element (a plain DOM).
	 *
	 * @param read - Reads the element
	 * @returns What `read` returns
	 */
	readonly readAsRendered?: <R>(read: () => R) => R;
	readonly parentElement: SelectorElement | null;
	/**
	 * The parent element in the tree of the element, where `parentElement` is the one of the syntax tree.
	 * They differ for an element at the top of the content of an `<template>`, which has none in the
	 * tree (`null`) though its `parentElement` is the `<template>`: `section p` does not match a `p`
	 * in the content of a `<template>` in a `<section>`. Absent means the host has no such tree (a plain
	 * DOM, whose `parentElement` is already what the tree says), and `parentElement` is read.
	 */
	readonly treeParentElement?: SelectorElement | null;
	/**
	 * Whether the element is not in the rendered document, which has its children in its place: a fragment of JSX, a
	 * `<template v-if>` of Vue. The child combinator reaches the element around it as well. Absent means it is not.
	 */
	readonly isRenderedAway?: boolean;
	/**
	 * Whether the children of the element are in a tree of their own (the content of an HTML `<template>`),
	 * so that `:has()` does not look into them. Absent means they are not.
	 */
	readonly isHTMLTemplateElement?: boolean;
	readonly previousElementSibling: SelectorElement | null;
	readonly nextElementSibling: SelectorElement | null;
	/**
	 * Whether some render has both the element and a sibling of it: not when they are in two branches of one conditional
	 * (`v-if` and `v-else` of Vue, `<% if (a) { %>` and `<% } else { %>` of EJS), which the siblings above do not tell. A
	 * sibling that is never rendered with the element is passed over by `+`, `~` and `:first-child`. Absent means that
	 * the host has no conditional (a plain DOM), and every sibling is.
	 *
	 * @param sibling - An element or a text node that has the same parent
	 */
	mayBeRenderedWith?(sibling: SelectorNode): boolean;
	readonly children: Iterable<SelectorElement>;
	/**
	 * The elements whose `parentElement` is this one, in tree order, where `children` leaves some of them out: those in a
	 * conditional block of a template language, of every branch. `:has()` looks into them, as `section b` matches a `b`
	 * in a block of the `section`. Absent means that `children` has them all (a plain DOM).
	 */
	readonly childElementsOfEveryBranch?: Iterable<SelectorElement>;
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
 * that is known only when it is rendered (`SelectorAttr#dynamicValue`), or on an attribute that code may set
 * (`SelectorElement#attributeMayBeSetByCode`). `matched` stays a boolean so that a reader that tests only it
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
