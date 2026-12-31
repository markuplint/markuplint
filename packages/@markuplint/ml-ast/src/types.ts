/**
 * Discriminant union tag representing the kind of AST node.
 *
 * - `'doctype'`   – A DOCTYPE declaration node
 * - `'starttag'`  – An opening element tag
 * - `'endtag'`    – A closing element tag
 * - `'comment'`   – An HTML comment
 * - `'text'`      – A text node
 * - `'omittedtag'`– An omitted tag (e.g. implicit `<tbody>`)
 * - `'psblock'`   – A preprocessor-specific block (template engine constructs)
 * - `'invalid'`   – A node that could not be parsed correctly
 * - `'attr'`      – A regular HTML attribute
 * - `'spread'`    – A spread attribute (e.g. `{...props}` in JSX)
 *
 * Adding a value here requires a corresponding `case` in `ml-core`'s
 * `createNode()` (`packages/@markuplint/ml-core/src/ml-dom/helper/create-node.ts`);
 * an unhandled value throws `TypeError: Invalid AST node types` at runtime.
 */
export type MLASTNodeType =
	| 'doctype'
	| 'starttag'
	| 'endtag'
	| 'comment'
	| 'text'
	| 'omittedtag'
	| 'psblock'
	| 'invalid'
	| 'attr'
	| 'spread';

/**
 * Element type
 *
 * - `html`: From native HTML Standard
 * - `web-component`: As the Web Component according to HTML Standard
 * - `authored`:  Authored element (JSX Element etc.) through the view framework or the template engine.
 */
export type ElementType = 'html' | 'web-component' | 'authored';

/**
 * Union of every possible AST node type produced by a markuplint parser.
 */
export type MLASTNode =
	| MLASTDoctype
	| MLASTTag
	| MLASTComment
	| MLASTText
	| MLASTPreprocessorSpecificBlock
	| MLASTInvalid
	| MLASTAttr;

/**
 * Nodes that can act as a parent in the AST tree (i.e. contain child nodes).
 */
export type MLASTParentNode = MLASTElement | MLASTPreprocessorSpecificBlock;

/**
 * Top-level items in the AST node tree: either child nodes or a DOCTYPE declaration.
 */
export type MLASTNodeTreeItem = MLASTChildNode | MLASTDoctype;

/**
 * Nodes that can appear as children within an element or preprocessor block.
 */
export type MLASTChildNode = MLASTTag | MLASTText | MLASTComment | MLASTPreprocessorSpecificBlock | MLASTInvalid;

/**
 * A tag node: either an opening element or a closing element tag.
 */
export type MLASTTag = MLASTElement | MLASTElementCloseTag;

/**
 * An attribute node: either a regular HTML attribute or a spread attribute.
 */
export type MLASTAttr = MLASTHTMLAttr | MLASTSpreadAttr;

/**
 * Base token representing a span of source text with positional information.
 * Every AST node ultimately extends this interface.
 *
 * End positions (`endOffset`, `endLine`, `endCol`) are not stored;
 * they can be derived from `offset + raw.length`, or via helper utilities
 * in `@markuplint/parser-utils`.
 */
export interface MLASTToken {
	/**
	 * Unique identifier for this token instance.
	 *
	 * Cross-references between nodes (`parentNodeUuid`, `pairNodeUuid`) use
	 * UUID strings rather than object references so the AST stays free of
	 * circular references and can be serialized as JSON; consumers resolve a
	 * UUID against `MLASTDocument.nodeList`.
	 */
	readonly uuid: string;
	/** The original raw source text of this token */
	readonly raw: string;
	/** Zero-based character offset of the token start in the source */
	readonly offset: number;
	/** One-based line number where the token starts */
	readonly line: number;
	/** One-based column number where the token starts */
	readonly col: number;
}

/**
 * Abstract base for all AST nodes. Extends {@link MLASTToken} with
 * a discriminant `type`, a `nodeName`, and a reference to the parent node.
 */
interface MLASTAbstractNode extends MLASTToken {
	/** Discriminant tag identifying the concrete node kind */
	readonly type: MLASTNodeType;
	/** The node name (tag name, `#text`, `#comment`, etc.) */
	readonly nodeName: string;
	/** UUID of the parent node, or `null` for top-level nodes */
	readonly parentNodeUuid: string | null;
	/**
	 * @internal Temporary object reference set during parsing and removed by post-processing.
	 * Use {@link parentNodeUuid} instead.
	 */
	readonly parentNode?: MLASTParentNode | null;
	/**
	 * UUID of the sibling that this node is before in the DOM, though it is after it in the source: the HTML parser puts
	 * what is not allowed in a table before the table, and it moves what is misnested. `undefined` for any other node. The
	 * sibling can have the property too, and it can be missing where a parser has left it out of the tree.
	 *
	 * The lists ({@link MLASTDocument.nodeList}, {@link MLASTElement.childNodes}) stay in the order of the source, since
	 * positions, the tokens before and after a node, and the restored blocks of a template language are read from it. A
	 * node at the top is in no other list than `nodeList`, so another order of `childNodes` could not tell its place.
	 * `MLNode#getPureChildNodes` of `@markuplint/ml-core` puts the children in the order of the DOM.
	 *
	 * A parser that makes nodes anew from those of the HTML parser (Pug) carries the property over, and gives it the UUID
	 * of the node that is in the place of the sibling.
	 *
	 * @see https://html.spec.whatwg.org/multipage/parsing.html#appropriate-place-for-inserting-a-node
	 * @see https://html.spec.whatwg.org/multipage/parsing.html#adoption-agency-algorithm
	 */
	readonly movedBeforeUuid?: string;
}

/**
 * A DOCTYPE declaration node (e.g. `<!DOCTYPE html>`).
 */
export interface MLASTDoctype extends MLASTAbstractNode {
	readonly type: 'doctype';
	/** Nesting depth in the document tree (always 0 for DOCTYPE) */
	readonly depth: number;
	/** The declared document type name (e.g. `"html"`) */
	readonly name: string;
	/** The public identifier of the DOCTYPE, if any */
	readonly publicId: string;
	/** The system identifier of the DOCTYPE, if any */
	readonly systemId: string;
}

/**
 * An opening element tag (e.g. `<div class="foo">`).
 * This is the primary element representation in the AST and owns
 * child nodes, attributes, and a reference to its closing tag.
 */
export interface MLASTElement extends MLASTAbstractNode {
	readonly type: 'starttag';
	/** Nesting depth in the document tree */
	readonly depth: number;
	/** Namespace URI of the element (e.g. `"http://www.w3.org/1999/xhtml"`) */
	readonly namespace: NamespaceURI;
	/** Whether the element is native HTML, a Web Component, or an authored component */
	readonly elementType: ElementType;
	/**
	 * What the name of the element starts with, in lower case, when code gives the rest of it: `h` of
	 * `<h<%= level %>>`, and an empty string of `<<%= tag %>>`, `#{tag}` of Pug and `<svelte:element this={tag}>`.
	 * `nodeName` is what the source has in the place of the name, and `elementType` is `'authored'`, as what the element
	 * is is not known. `undefined` when the source has the name.
	 */
	readonly partialName?: string;
	/**
	 * What the source has in the place of the name, when a string of the code gives the name: `svelte:element` of
	 * `<svelte:element this="p">`, `component` of `<component is="p">`, and `#{"p"}` of Pug. `nodeName` is the name that
	 * the string gives (`p`), and {@link elementType} is of that name. `undefined` when no string gives it: `nodeName` is what is written then, except
	 * for {@link renamedFrom}.
	 */
	readonly writtenName?: string;
	/**
	 * The name that the tag has, when the HTML parser gives the element another one: `image` (or `IMAGE`) of an element
	 * whose `nodeName` is `img`. `undefined` for any other element, `image` of SVG included. It is not
	 * {@link writtenName}, as no code names the element.
	 *
	 * @see https://html.spec.whatwg.org/multipage/parsing.html#parsing-main-inbody
	 */
	readonly renamedFrom?: string;
	/**
	 * What the names of the elements beside this one tell of the namespace, where nothing around them tells it: at the top of a
	 * component, or in what is given to another one. `null` when they tell nothing (`<Foo />` alone), and {@link namespace}
	 * is then that of where the component is written. `undefined` where an element around tells it, and in a language that
	 * has no components of its own.
	 *
	 * The parser does not know what a component renders. What knows it (a pretender) asks this, as the name of the element
	 * that the component renders may tell more.
	 */
	readonly fragmentNamespace?: NamespaceURI | null;
	/**
	 * The namespace that the parser reads the content of the element in, where it is not {@link namespace}: that of the place that
	 * a `template` element patches (`<template for>`), which is SVG or MathML there. `undefined` for any other element.
	 *
	 * The text that is directly in the element needs it: it can have a CDATA section.
	 *
	 * @see https://html.spec.whatwg.org/multipage/scripting.html#the-template-element
	 */
	readonly contentNamespace?: NamespaceURI;
	/** Whether this element acts as a fragment (no actual DOM node, e.g. a JSX fragment `<>` or a Vue `<template>` wrapper) */
	readonly isFragment: boolean;
	/** Attributes on this element */
	readonly attributes: readonly MLASTAttr[];
	/** Whether the element has one or more spread attributes */
	readonly hasSpreadAttr?: boolean;
	/** Direct child nodes of this element */
	readonly childNodes: readonly MLASTChildNode[];
	/**
	 * The behavior of an element that its language marks by an attribute: Vue's `v-if`, `v-else-if`,
	 * `v-else` (`'if'`, `'if:elseif'`, `'if:else'`) and `v-for` (`'each'`). The element is not a block and
	 * `conditionalChildNodes()` does not enumerate it; what asks whether a node may be left out (`mayBeLeftOut`
	 * of `@markuplint/ml-core`) reads it. `null` for an element without such an attribute.
	 */
	readonly blockBehavior: MLASTBlockBehavior | null;
	/**
	 * Whether the framework renders this element away and renders its children in its place: Vue's
	 * `<template>` that has `v-if`, `v-else-if`, `v-else`, `v-for` or `v-slot`. The parser says it for
	 * every `template` element of such a language, `false` for one that stays an element (a `template`
	 * without those, or with `v-show`, `:id`), so that it holds without the spec of the framework.
	 * `undefined` for a parser that does not say: the directives that the spec declares to render the content of a
	 * `template` tell (`DirectivePattern#rendersTemplateContent` of `@markuplint/ml-spec`).
	 *
	 * Unlike {@link MLASTElement.isFragment} it does not flatten the element out of the child nodes:
	 * what a rule reads as the children of the parent (`MLNode#childNodes`) is decided by
	 * {@link MLASTElement.blockBehavior}.
	 *
	 * @see https://github.com/vuejs/core/blob/main/packages/compiler-core/src/transforms/vIf.ts#transformIf
	 * @see https://github.com/vuejs/core/blob/main/packages/compiler-core/src/transforms/vFor.ts#transformFor
	 * @see https://github.com/vuejs/core/blob/main/packages/compiler-core/src/transforms/vSlot.ts#buildSlots
	 */
	readonly renderedAway?: boolean;
	/**
	 * The text that the element renders when it is a raw-text element (`script`, `style`, or a component that a
	 * pretender makes one), when its language writes it otherwise than as the source between the tags: JSX renders
	 * its children by the rules of JSX (`{'{"imports":{}}'}` is the string the literal gives). `null` when the
	 * content is code whose value the markup does not tell (`{JSON.stringify(map)}`) or holds an element.
	 * `undefined` for a parser that does not say: the content of a raw-text element is the source between the tags,
	 * which a rule reads there, as the parser drops the children of a raw-text element.
	 */
	readonly renderedRawText?: string | null;
	/**
	 * The slot of the component that this element is written in, when the element names it: `'default'`, the name of the
	 * slot, or `null` for a name that is written as code (`#[name]` of Vue, `slot={name}` of Astro).
	 *
	 * The element is passed to that slot (`<p slot="footer">` of Svelte and Astro). Of one that is rendered away, its
	 * children are (a `v-slot` template of Vue, `<Fragment slot="footer">` of Astro).
	 *
	 * What is passed to the default slot is what the component renders for its children, so a rule that reads
	 * the children of a component reads it in place of the template. A named or dynamic slot is placed where the
	 * component says, which is not known from the markup.
	 *
	 * `undefined` when the element names none, or is not written directly in a component. It is not for the light children
	 * of a custom element, whose `slot` is an attribute of HTML.
	 *
	 * @see https://vuejs.org/guide/components/slots.html#named-slots
	 * @see https://svelte.dev/docs/svelte/legacy-slots
	 * @see https://docs.astro.build/en/basics/astro-components/#named-slots
	 */
	readonly slotTarget?: string | null;
	/**
	 * The slot of this component that its children are passed to, when the component names it itself
	 * (`<List #item="{ a }">` of Vue): `'default'`, the name of the slot, or `null` for a name that is written as code.
	 * `undefined` when it names none, so that they are passed to the default slot or to those that they name
	 * ({@link MLASTElement.slotTarget}).
	 *
	 * @see https://vuejs.org/guide/components/slots.html#scoped-slots
	 */
	readonly childrenSlotTarget?: string | null;
	/** UUID of the matching closing tag, or `null` for void / self-closing elements */
	readonly pairNodeUuid: string | null;
	/**
	 * @internal Temporary object reference set during parsing and removed by post-processing.
	 * Use {@link pairNodeUuid} instead.
	 */
	readonly pairNode?: MLASTElementCloseTag | null;
	/**
	 * Whether the end tag of the element is that of the element in its place in another branch of a flat statement
	 * ({@link MLASTDocument.flatStatements}): the first `div` of
	 * `<% if (a) { %><div class="a"><% } else { %><div><% } %>…</div>`. {@link pairNodeUuid} is `null`, as the end tag is
	 * paired with the other one, and what is between the two is in the other one.
	 */
	readonly sharesEndTag?: boolean;
	/**
	 * Whether what is after a flat statement ({@link MLASTDocument.flatStatements}) is in an element of another branch, though
	 * the element is open at the end of its own branch: the first `div` of
	 * `<% if (a) { %><div class="a"><% } else { %><div><% } %>…</div>`. Its children are those in its branch only, so what
	 * else it has is not known.
	 */
	readonly isCutByBranch?: boolean;
	/** The characters that open this tag (usually `"<"`) */
	readonly tagOpenChar: string;
	/** The characters that close this tag (usually `">"`) */
	readonly tagCloseChar: string;
	/**
	 * Whether this element is a ghost node (omitted tag inferred by the parser, e.g. an implicit `<tbody>`); ghost nodes have an empty `raw`.
	 * An element whose start tag is omitted is paired with its end tag when the source has one (`</tbody>` after an
	 * omitted `<tbody>`), and so is one that the parser makes again ({@link reconstructedFromUuid}).
	 */
	readonly isGhost: boolean;
	/**
	 * UUID of the element that has the start tag, when the HTML parser made this one from the same start tag again. It does
	 * so with a formatting element (`a`, `b`, `code`) that is misnested: in `<p><a href="/x"><div>y</div></a></p>` the `div`
	 * ends the `p`, and the `y` is in a second `a`. The second one is a ghost ({@link isGhost}) without attributes, as the
	 * source has the start tag once; in the DOM it has those of the element that this names. `undefined` for every other
	 * element.
	 *
	 * @see https://html.spec.whatwg.org/multipage/parsing.html#reconstruct-the-active-formatting-elements
	 * @see https://html.spec.whatwg.org/multipage/parsing.html#adoption-agency-algorithm
	 */
	readonly reconstructedFromUuid?: string;
}

/**
 * A closing element tag (e.g. `</div>`).
 * Always paired with an {@link MLASTElement} via `pairNodeUuid`.
 *
 * Close tags are not part of DOM tree traversal in `ml-core`: `createNode()`
 * skips `'endtag'` entries in the node list, and the paired `MLElement`
 * instead resolves `pairNodeUuid` to create its `MLElementCloseTag`, which
 * exists only as a satellite of that element.
 */
export interface MLASTElementCloseTag extends MLASTAbstractNode {
	readonly type: 'endtag';
	/** Nesting depth in the document tree */
	readonly depth: number;
	/**
	 * UUID of the matching opening element tag. The element may be paired with another end tag: it has one for each branch
	 * of a flat statement that closes it (`<% if (a) { %></div><% } else { %></div><% } %>`), and is paired with one of them.
	 */
	readonly pairNodeUuid: string | null;
	/**
	 * @internal Temporary object reference set during parsing and removed by post-processing.
	 * Use {@link pairNodeUuid} instead.
	 */
	readonly pairNode?: MLASTElement;
	/**
	 * Whether the end tag closes nothing when another branch of a flat statement ({@link MLASTDocument.flatStatements}) is
	 * rendered than the one that its element is in: the `</section>` of
	 * `<% if (a) { %><div><% } else { %><section><div><% } %>…</div></section>`.
	 */
	readonly isOrphanedInBranch?: boolean;
	/** What the source has in the place of the name, as {@link MLASTElement.writtenName} of the start tag */
	readonly writtenName?: string;
	/** The characters that open this tag (usually `"</"`) */
	readonly tagOpenChar: string;
	/** The characters that close this tag (usually `">"`) */
	readonly tagCloseChar: string;
}

/**
 * A preprocessor-specific block node, representing control-flow constructs
 * from template engines and frameworks (e.g. `{#if}`, `{#each}` in Svelte,
 * `<% if %>` in EJS/ERB). Vue's `v-if` is no block: the element carries the behavior
 * ({@link MLASTElement.blockBehavior}).
 *
 * In `ml-core` this maps to `MLBlock`. `parentNode` walks through every such
 * block, so an element inside it keeps the element that contains the block
 * as its parent. `childNodes` flattens only a fragment and a block whose
 * `blockBehavior.type` is `each` or `end`. A conditional block stays in
 * `childNodes`: branches that never render together must not become siblings.
 */
export interface MLASTPreprocessorSpecificBlock extends MLASTAbstractNode {
	readonly type: 'psblock';
	/** Nesting depth in the document tree */
	readonly depth: number;
	/** The block's name as determined by the parser */
	readonly nodeName: string;
	/** Whether this block acts as a transparent fragment */
	readonly isFragment: boolean;
	/** Direct child nodes within this block */
	readonly childNodes: readonly MLASTChildNode[];
	/**
	 * Block behavior associated with this block, or `null` when the block has no control-flow semantic (e.g. a pure expression
	 * output like `<%= expr %>` in EJS). It is `null` for a tag of {@link MLASTDocument.flatStatements} as well: the content of the
	 * statement is beside the block, not in it.
	 */
	readonly blockBehavior: MLASTBlockBehavior | null;
	/** Whether this block is bogus (unparsable or malformed) */
	readonly isBogus: boolean;
	/**
	 * The text that the block renders, as far as its code tells without being run, in the order it is rendered:
	 *
	 * - An empty list: the block renders nothing (`{/* comment *\/}`, `{null}` of JSX, a front matter).
	 * - Pieces alone: it renders that text and nothing else (`{' '}`, `{'text'}`).
	 * - `null` among the pieces: something that the code does not tell can be between the two, or the two are not
	 *   rendered together (`{ok ? 'a' : 'b'}`, `` {`${n} items`} ``). A piece at an end of the list, with no `null`
	 *   beside it there, touches what is beside the block.
	 * - `undefined`: the parser does not say, or the code tells no text. In a template engine that gives a text, the
	 *   block may be the start or the end of a condition around what is beside it, which is not among
	 *   {@link MLASTDocument.flatStatements} as its code is not understood (`<% if (a) { %>` without an end).
	 *
	 * The elements in the block are its {@link MLASTPreprocessorSpecificBlock.childNodes}. For the text, each of them
	 * is a `null`.
	 */
	readonly renderedText?: readonly (MLASTTextPiece | null)[];
	/**
	 * Whether the block may render an element that is not one of its {@link MLASTPreprocessorSpecificBlock.childNodes}:
	 * `{items}`, `{ok ? <li /> : rest}` of JSX. It is `false` when every element that it may render is one of them, or when
	 * it renders none (`{ok && <li />}`, `{' '}`). Absent means that the parser does not say.
	 *
	 * An element that stands for those that are not told (`createUnknownElement` of `@markuplint/parser-utils`), in a block
	 * for which this is `false`, renders nothing where the block is: what is in it is rendered by another child of the block,
	 * or by none (`<b />` of Astro's `{items.map(({ icon = <b /> }) => <li>{icon}</li>)}`).
	 */
	readonly rendersUnknownElement?: boolean;
	/**
	 * Which of its {@link MLASTPreprocessorSpecificBlock.childNodes} the block renders, as far as its code tells:
	 *
	 * - `'always'`: all of them, where the block is (`{#key}` and `<svelte:boundary>` of Svelte,
	 *   `{[<b />, <i />]}` of JSX). A loop renders all of them in each of its turns.
	 * - `'together'`: all of them or none (`{ok && [<b />, <i />]}` of JSX), or all of them where other code asks for the
	 *   block, any number of times (`{#snippet}` of Svelte, a mixin of Pug).
	 * - `'one'`: at most one of them (`{v}` of JSX, where the function has given `v` one of two elements before).
	 * - `undefined`: the parser does not say. The block may render one without another (`{ok ? <b /> : <i />}` of JSX).
	 */
	readonly rendersChildNodes?: 'always' | 'together' | 'one';
	/**
	 * Whether its {@link MLASTPreprocessorSpecificBlock.childNodes} are rendered in the document, but not where the block
	 * is, in a place that the markup does not tell (`createPortal(<div />, document.body)` of React). Nothing around the
	 * block is known to be around them, and the block itself renders nothing there.
	 */
	readonly rendersElsewhere?: boolean;
	/**
	 * The slot of the component that this block is written in, to which what the block renders is passed: the one that
	 * the block names (`{#snippet footer()}` and `<svelte:fragment slot="footer">` of Svelte), or that the elements in it
	 * name (`{ok && <p slot="footer" />}` of Astro), and `null` when they do not name the same one. The values are those
	 * of {@link MLASTElement.slotTarget}.
	 */
	readonly slotTarget?: string | null;
	/**
	 * Whether the code of the block renders nothing itself: it has nothing but tags of {@link MLASTDocument.flatStatements}
	 * (`<% } else { %>`), or it only holds the branches that do (`case` of Pug).
	 */
	readonly rendersNothing?: boolean;
}

/**
 * A part of the text that a node renders, and the part of its source that gives it.
 *
 * When the two are the same characters (`raw.slice(start, end) === text`), each character is where it is written. When
 * they are not (a character reference, an escape in a string literal, a line break that the language joins two lines
 * at), the whole of the one gives the whole of the other.
 */
export interface MLASTTextPiece {
	/** The characters that are rendered */
	readonly text: string;
	/** The offset in the `raw` of the node where their source starts */
	readonly start: number;
	/** The offset in the `raw` of the node where their source ends (exclusive) */
	readonly end: number;
}

/**
 * Describes the behavior of a preprocessor block or element,
 * capturing both the kind of control-flow construct and the
 * source expression that drives it.
 *
 * `ml-core` uses the `type` to enumerate conditional branches
 * (`conditionalChildNodes()`) so content-model rules such as
 * `permitted-contents` can analyze each branch separately, and to ask
 * whether a node may be left out (`mayBeLeftOut`, `mayBeAbsentWith`) and what
 * is in a branch (`MLElement#hasMutableChildren`).
 */
export interface MLASTBlockBehavior {
	/** The kind of block behavior (e.g. `'if'`, `'each'`, `'await'`) */
	readonly type: MLASTBlockBehaviorType;
	/** The source expression associated with this block. That of an `unless` is negated: `!(a)` */
	readonly expression: string;
}

/**
 * The type of control-flow construct represented by a block behavior.
 */
export type MLASTBlockBehaviorType =
	| 'if'
	| 'if:elseif'
	| 'if:else'
	| 'switch:case'
	| 'switch:default'
	| 'each'
	| 'each:empty'
	| 'await'
	| 'await:then'
	| 'await:catch'
	| 'end';

/**
 * An HTML comment node (e.g. `<!-- ... -->`).
 */
export interface MLASTComment extends MLASTAbstractNode {
	readonly type: 'comment';
	readonly nodeName: '#comment';
	/** Nesting depth in the document tree */
	readonly depth: number;
	/**
	 * Whether the comment is bogus (malformed per the HTML parsing spec,
	 * e.g. `<!...>` or a processing instruction such as `<?xml ... ?>`).
	 * The parser still captures these as comment nodes but flags them so
	 * lint rules can report them.
	 */
	readonly isBogus: boolean;
}

/**
 * A text node containing character data between elements.
 */
export interface MLASTText extends MLASTAbstractNode {
	readonly type: 'text';
	readonly nodeName: '#text';
	/** Nesting depth in the document tree */
	readonly depth: number;
	/**
	 * The characters of the text as the DOM has them, when the language reads its source otherwise than the
	 * tokenizer of HTML does (JSX decodes its own set of character references; Markdown decodes them outside a
	 * code span and keeps a backslash escape out). Absent means the text is read as the tokenizer of HTML reads
	 * it (`MLText#data` of `@markuplint/ml-core` decodes the character references of `raw`, and takes the delimiters
	 * of a CDATA section of SVG and MathML away).
	 *
	 * It is the data of `raw` as the parser hands it over: `Parser` of `@markuplint/parser-utils` joins it when it
	 * joins text nodes (a node without it decoded as the tokenizer of HTML would), slices it with the offset spaces
	 * of an embedded parse, and drops it when it trims `raw` to end before the next node (there the text falls back
	 * to the reading of HTML, as no map from `raw` to `data` is kept).
	 */
	readonly data?: string;
	/**
	 * Whether a CDATA section of SVG or MathML, which a text before this one opens, is open where this one starts. A
	 * language that puts what is in a branch in the block of the branch (Pug) tells it. Absent means that
	 * `MLText#startsInCDATASection` of `@markuplint/ml-core` finds it in the texts beside this one.
	 */
	readonly startsInCDATASection?: boolean;
}

/**
 * A node representing markup that the parser of the language makes nothing of: an end tag that closes nothing, a start
 * tag or a doctype that the tree construction ignores. Always marked as bogus.
 *
 * This is a recovery node: the source is kept instead of failing the whole parse. It has no counterpart in the DOM,
 * so `ml-core` makes a bogus `MLText` of it whatever its `kind` is: an element would be there for the selectors and
 * the content models, which the document does not have.
 */
export interface MLASTInvalid extends MLASTAbstractNode {
	readonly type: 'invalid';
	readonly nodeName: '#invalid';
	/** Nesting depth in the document tree */
	readonly depth: number;
	/**
	 * The kind of node that the source is written as. A tag is a `text` when nothing tells that it is wrong: an end tag in
	 * a tag that the source does not close (`<b class="c</p>`), one whose name is code of a template language
	 * (`</<%= tag %>>`), and a tag that the parser drops though the Standard does not (`<span>` in an `option`).
	 */
	readonly kind?: Exclude<MLASTChildNode['type'], 'invalid'> | 'doctype';
	/**
	 * Whether the source ends in the tag (`<b class="c`): the tokenizer makes no tag of it, and what is after it is not
	 * read. `undefined` is `false`.
	 *
	 * @see https://html.spec.whatwg.org/multipage/parsing.html#parse-error-eof-in-tag
	 */
	readonly isUnclosed?: boolean;
	/** Invalid nodes are always bogus */
	readonly isBogus: true;
}

/**
 * A regular HTML attribute node, decomposed into its constituent tokens
 * (name, equal sign, quotes, value, and surrounding whitespace).
 *
 * The decomposition exists so lint rules can validate whitespace around the
 * equal sign, quoting style, and attribute naming conventions with precise
 * source locations. For boolean attributes without a value (e.g.
 * `disabled`), the `equal`, `startQuote`, `value`, and `endQuote` tokens
 * still exist but have empty `raw` strings.
 */
export interface MLASTHTMLAttr extends MLASTToken {
	readonly type: 'attr';
	/** The attribute name as a string */
	readonly nodeName: string;
	/** Whitespace token before the attribute name */
	readonly spacesBeforeName: MLASTToken;
	/** The attribute name token */
	readonly name: MLASTToken;
	/** Whitespace token between the name and the equal sign */
	readonly spacesBeforeEqual: MLASTToken;
	/** The equal sign token */
	readonly equal: MLASTToken;
	/** Whitespace token between the equal sign and the value */
	readonly spacesAfterEqual: MLASTToken;
	/** The opening quote token */
	readonly startQuote: MLASTToken;
	/** The attribute value token */
	readonly value: MLASTToken;
	/** The closing quote token */
	readonly endQuote: MLASTToken;
	/**
	 * Whether the value is written as code (e.g. a binding in a framework). It is the source of
	 * `MLAttr#isExpressionValue`; whether the value is known is up to `MLAttr#isDynamicValue`, which
	 * reads the code. A text with expressions in it has {@link MLASTHTMLAttr.expressionRanges} instead.
	 */
	readonly isDynamicValue?: true;
	/**
	 * Where the expressions are in a value that is a text with expressions in it (`a-{b}` and `{a}{b}` of Svelte), as
	 * offsets in the `raw` of `value`, in the order of the source. What is outside of them is a text as in any other value.
	 * It is the source of `MLAttr#knownTexts`.
	 *
	 * Such a value is known only when it is rendered, and it is not written as code: the parser does not set
	 * `isDynamicValue` for it. A value that is one expression has `isDynamicValue` and not this.
	 *
	 * Only the parser of Svelte gives it. Those of the template engines (EJS, PHP) do not, on purpose: they set
	 * `isDynamicValue` for a value with a tag in it, of which nothing is known then.
	 */
	readonly expressionRanges?: readonly MLASTExpressionRange[];
	/** Whether the attribute is a framework directive (e.g. `v-if`, `@click`) */
	readonly isDirective?: true;
	/**
	 * Whether the value is the name of the element, as a string of the code (`is` of `<component is="p">`). The framework
	 * does not render the attribute. See {@link MLASTElement.writtenName}.
	 */
	readonly namesElement?: true;
	/**
	 * The resolved attribute name when the actual name is a framework-specific directive (e.g. Vue's `:class` resolves to `class`, `@click` to `onclick`),
	 * or a name that the language writes in another way (Pug's `'data-value'`, see {@link MLASTHTMLAttr.isValueOfPotentialName}).
	 */
	readonly potentialName?: string;
	/**
	 * Whether `potentialName` is the attribute's own name, which the language only writes in another way (Pug's
	 * `'data-value'="x"` and `href!="x"`). `MLAttr` then treats the attribute as if that name were written: the name of
	 * an IDL attribute is resolved, and the value is read as the value of any other attribute. Without it, a
	 * `potentialName` says that the value is not the value of the attribute (a condition of Astro's `class:list`, the
	 * variable of a Svelte `{name}` shorthand), so `MLAttr` does not read a literal from it. It means nothing without
	 * `potentialName`.
	 */
	readonly isValueOfPotentialName?: true;
	/**
	 * Whether the language outputs the value as it is, where it escapes the value of an attribute that is written
	 * as code otherwise (Pug's `href!="x"`). A string literal of it is read as markup: its character references are
	 * decoded, and one that holds a `"` is not known, as it ends the value in the output (`pug_attr` writes the value
	 * in `"`). It is not applied to the prop of a component, which is not output as an attribute.
	 *
	 * @see https://github.com/pugjs/pug/blob/master/packages/pug-runtime/index.js#pug_attr
	 */
	readonly isUnescapedValue?: true;
	/** The resolved attribute value when the actual value is dynamic */
	readonly potentialValue?: string;
	/** The semantic type of the attribute value */
	readonly valueType?: 'string' | 'number' | 'boolean' | 'code';
	/** A candidate attribute name for auto-correction */
	readonly candidate?: string;
	/** Whether this attribute is allowed to appear multiple times on the same element (e.g. `class` in template engines that merge values) */
	readonly isDuplicatable: boolean;
	/**
	 * Whether the attribute replaces the children of the element with markup that the template does not show, as
	 * the parser of a language declares it (Astro's `set:html`). It is the source of `MLAttr#isInnerHTML` where no
	 * `DirectivePattern` of a spec resolves the attribute.
	 */
	readonly isInnerHTML?: true;
	/**
	 * Whether the attribute replaces the children of the element with a text that the template does not show, as the
	 * parser of a language declares it (Astro's `set:text`). It is the source of `MLAttr#isTextContent` where no
	 * `DirectivePattern` of a spec resolves the attribute.
	 */
	readonly isTextContent?: true;
}

/** The offsets of an expression in a text: that of its first character (`{`), and the one after its last (`}`) */
export interface MLASTExpressionRange {
	readonly start: number;
	readonly end: number;
}

/**
 * A spread attribute node (e.g. `{...props}` in JSX).
 *
 * Minimal by design: a spread cannot be statically decomposed into
 * name/value tokens, so only the positional token information is kept.
 */
export interface MLASTSpreadAttr extends MLASTToken {
	readonly type: 'spread';
	readonly nodeName: '#spread';
}

/**
 * Stable identifier for a non-fatal parse error that parse5 reports. The full
 * set mirrors parse5's `ERR` enum (HTML LS tokenizer / tree-construction parse
 * errors) — each value is a kebab-case string that appears verbatim in the
 * `code` field of `MLASTParseError` and as the key in
 * `severity.parseError`'s `Record` form.
 *
 * Source of truth: `parse5/dist/common/error-codes.d.ts`, which
 * `@markuplint/html-parser`'s `parse-error-code-sync.spec.ts` holds this type to
 * in both directions. When parse5 adds a new code, append it here and update the
 * migration guide. A code that a framework parser reports is not parse5's: it
 * is {@link MLASTFrameworkParseErrorCode}.
 *
 * @see https://html.spec.whatwg.org/multipage/parsing.html#parse-errors
 */
export type MLASTHtmlParseErrorCode =
	// Input stream
	| 'control-character-in-input-stream'
	| 'noncharacter-in-input-stream'
	| 'surrogate-in-input-stream'
	// Tag syntax
	| 'non-void-html-element-start-tag-with-trailing-solidus'
	| 'end-tag-with-attributes'
	| 'end-tag-with-trailing-solidus'
	| 'unexpected-solidus-in-tag'
	| 'unexpected-null-character'
	| 'unexpected-question-mark-instead-of-tag-name'
	| 'invalid-first-character-of-tag-name'
	| 'unexpected-equals-sign-before-attribute-name'
	| 'missing-end-tag-name'
	| 'unexpected-character-in-attribute-name'
	// Character reference
	| 'unknown-named-character-reference'
	| 'missing-semicolon-after-character-reference'
	| 'absence-of-digits-in-numeric-character-reference'
	| 'null-character-reference'
	| 'surrogate-character-reference'
	| 'character-reference-outside-unicode-range'
	| 'control-character-reference'
	| 'noncharacter-character-reference'
	// Attribute
	| 'unexpected-character-in-unquoted-attribute-value'
	| 'missing-attribute-value'
	| 'missing-whitespace-between-attributes'
	| 'duplicate-attribute'
	// DOCTYPE
	| 'unexpected-character-after-doctype-system-identifier'
	| 'missing-whitespace-after-doctype-public-keyword'
	| 'missing-whitespace-between-doctype-public-and-system-identifiers'
	| 'missing-whitespace-after-doctype-system-keyword'
	| 'missing-quote-before-doctype-public-identifier'
	| 'missing-quote-before-doctype-system-identifier'
	| 'missing-doctype-public-identifier'
	| 'missing-doctype-system-identifier'
	| 'abrupt-doctype-public-identifier'
	| 'abrupt-doctype-system-identifier'
	| 'missing-whitespace-before-doctype-name'
	| 'missing-doctype-name'
	| 'invalid-character-sequence-after-doctype-name'
	| 'non-conforming-doctype'
	| 'missing-doctype'
	| 'misplaced-doctype'
	| 'eof-in-doctype'
	// Comment
	| 'incorrectly-opened-comment'
	| 'incorrectly-closed-comment'
	| 'nested-comment'
	| 'abrupt-closing-of-empty-comment'
	| 'eof-in-comment'
	// CDATA / script-comment-like text
	| 'cdata-in-html-content'
	| 'eof-in-cdata'
	| 'eof-in-script-html-comment-like-text'
	// EOF
	| 'eof-before-tag-name'
	| 'eof-in-tag'
	| 'eof-in-element-that-can-contain-only-text'
	// Tree construction
	| 'end-tag-without-matching-open-element'
	| 'closing-of-element-with-open-child-elements'
	| 'disallowed-content-in-noscript-in-head'
	| 'open-elements-left-after-eof'
	| 'abandoned-head-element-child'
	| 'misplaced-start-tag-for-head-element'
	| 'nested-noscript-in-head';

/**
 * Stable identifier for a non-fatal parse error that a framework parser reports
 * for markup that the framework's compiler does not accept. It is not parse5's,
 * so it is not in `parse-error-code-sync.spec.ts`'s comparison with parse5.
 * A code added here is listed with its meaning in the `parse-error` page of the
 * v4 to v5 migration guide (`website/docs/migration/v4-to-v5/rules/parse-error.md`
 * and its translation).
 *
 * - `vue-ignored-side-effect-tag`: a `<style>` or a `<script>` in the template of a
 *   Vue component, which the compiler removes (`X_IGNORED_SIDE_EFFECT_TAG`).
 *
 * The compiler's message for `X_IGNORED_SIDE_EFFECT_TAG`:
 *
 * > Tags with side effect (<script> and <style>) are ignored in client component templates.
 *
 * @see https://github.com/vuejs/core/blob/main/packages/compiler-dom/src/errors.ts#DOMErrorMessages
 */
export type MLASTFrameworkParseErrorCode = 'vue-ignored-side-effect-tag';

/**
 * Stable identifier for a non-fatal parse error: parse5's
 * ({@link MLASTHtmlParseErrorCode}) or a framework parser's
 * ({@link MLASTFrameworkParseErrorCode}). It appears verbatim in the `code`
 * field of `MLASTParseError` and as the key in `severity.parseError`'s
 * `Record` form.
 */
export type MLASTParseErrorCode = MLASTHtmlParseErrorCode | MLASTFrameworkParseErrorCode;

/**
 * Non-fatal parser-level conformance error emitted by the underlying parser
 * during tokenisation: parse5's `onParseError` events (HTML LS tokenizer /
 * tree-construction conformance errors), or an error of a framework parser
 * for markup that its compiler does not accept. Unlike `unknownParseError`
 * these do not abort the parse — the document is still usable — and the
 * `parse-error` channel surfaces them as lint violations.
 *
 * @see https://html.spec.whatwg.org/multipage/parsing.html#parse-errors
 */
export interface MLASTParseError {
	/**
	 * Stable kebab-case identifier from the underlying parser. parse5's
	 * `ERR` enum is {@link MLASTHtmlParseErrorCode}; a framework parser's own
	 * codes are {@link MLASTFrameworkParseErrorCode}. A new one is added to
	 * the latter so that user configuration (`severity.parseError`) can target it.
	 */
	readonly code: MLASTParseErrorCode;
	/** Zero-based offset into the source where the error starts. */
	readonly startOffset: number;
	/** 1-based line where the error starts. */
	readonly startLine: number;
	/** 1-based column where the error starts. */
	readonly startCol: number;
	/** Zero-based offset into the source where the error ends. */
	readonly endOffset: number;
	/** 1-based line where the error ends. */
	readonly endLine: number;
	/** 1-based column where the error ends. */
	readonly endCol: number;
	/** The slice of the source between `startOffset` and `endOffset`. */
	readonly raw: string;
}

/**
 * The root document node returned by a parser.
 * Contains the full node list and metadata about the parse result.
 */
export interface MLASTDocument {
	/** The full original source code */
	readonly raw: string;
	/**
	 * Flattened list of all AST nodes in the order they appear in the
	 * source, not in that of the DOM (see `movedBeforeUuid` of a node) — nodes also appear in their parent's
	 * `childNodes`. A node can come before the one that it is in: an element that is rendered where a variable is
	 * (`const a = <b />; return <p>{a}</p>` of JSX). UUID cross-references (`parentNodeUuid`, `pairNodeUuid`)
	 * are resolved against this list, so every node referenced by UUID must
	 * be present in it.
	 */
	readonly nodeList: readonly MLASTNodeTreeItem[];
	/** Whether the document is a fragment (no root element required) */
	readonly isFragment: boolean;
	/** A description of any unknown parse error that occurred, if any */
	readonly unknownParseError?: string;
	/**
	 * Non-fatal parser-level conformance errors collected during tokenisation.
	 * Populated by parsers that support it (e.g., `@markuplint/html-parser`
	 * via parse5's `onParseError`); omitted otherwise. Consumed by
	 * `@markuplint/ml-core`'s verify pipeline, which surfaces each entry as a
	 * `ruleId: 'parse-error'` violation (sharing the channel with fatal
	 * `ParserError`s; controlled by `severity.parseError`).
	 *
	 * **Order contract**: entries must appear in the order the parser emitted
	 * them, and `ml-core` pushes them onto the violations list **before** any
	 * rule iteration runs — so they always precede rule-level violations in
	 * test fixtures and reporter output. Custom parsers populating this field
	 * must preserve emit order; downstream consumers (including 80+ rule spec
	 * files) rely on it.
	 */
	readonly parseErrors?: readonly MLASTParseError[];
	/**
	 * The conditionals and the loops whose tags are blocks beside their content, in the order in which they start:
	 * `<% if (a) { %>…<% } else { %>…<% } %>`. Absent when there is none, and for a language whose blocks hold their
	 * content (`{#if}` of Svelte), which have {@link MLASTPreprocessorSpecificBlock.blockBehavior}.
	 *
	 * The content is no child of the blocks, because the tags of the elements need not be nested in those of the
	 * statement: in `<% if (a) { %><div class="a"><% } else { %><div><% } %>…</div>`, each branch has a start tag, and
	 * the end tag is after them. What is in a branch is told by its place in the source. The place can be in a tag
	 * (`<div <% if (a) { %>class="b"<% } %>>`).
	 */
	readonly flatStatements?: readonly MLASTFlatStatement[];
}

/**
 * A statement of {@link MLASTDocument.flatStatements}. At most one of its branches is rendered at a time.
 */
export interface MLASTFlatStatement {
	/** The branches, in the order of the source. There is one at least. */
	readonly branches: readonly MLASTFlatBranch[];
}

/**
 * A branch of a {@link MLASTFlatStatement}, or the body of a loop.
 */
export interface MLASTFlatBranch extends MLASTBlockBehavior {
	/** Where the content starts: the end of the block before it */
	readonly startOffset: number;
	/** Where the content ends: the start of the block after it */
	readonly endOffset: number;
}

/**
 * Interface for a markuplint-compatible parser.
 * Implementations parse markup source code and produce an {@link MLASTDocument}.
 */
export interface MLParser {
	parse(
		sourceCode: string,
		options?: ParserOptions & {
			readonly offsetOffset?: number;
			readonly offsetLine?: number;
			readonly offsetColumn?: number;
		},
	): MLASTDocument;

	/**
	 * @default "omittable"
	 */
	endTag?: EndTagType;

	/**
	 * Detect value as a true if its attribute is booleanish value and omitted.
	 *
	 * Ex:
	 * ```jsx
	 * <Component aria-hidden />
	 * ```
	 *
	 * In the above, the `aria-hidden` is `true`.
	 */
	booleanish?: boolean;

	/**
	 * The language of the code that an attribute value is written in when it is written as code
	 * (`{…}` of JSX, Svelte and Astro, `:x="…"` of Vue, a value of `=` in Pug). Absent means that the
	 * parser does not say, and no value is read as a literal. A value that is written in it and is
	 * nothing but a literal is rendered as the framework renders it; see {@link LiteralValues}.
	 */
	attrExpressionLanguage?: ExpressionLanguage;

	/**
	 * How the framework renders a literal in an attribute value, where it differs from the default of
	 * `@markuplint/ml-core`. A parser that has a spec package (`@markuplint/vue-spec`) leaves it to the
	 * spec; one that has none (Astro, Pug) declares it here. What the spec says wins over this.
	 * Both say it in the same form ({@link LiteralValueDeclaration}).
	 */
	literalValues?: LiteralValueDeclaration;

	/**
	 * Where the framework holds the children of a `template` element that the author wrote without a
	 * directive of the framework (`'separate-tree'`, the default, or `'in-place'`; see
	 * `MLMLSpec#templateContent` of `@markuplint/ml-spec` for what each says). A parser declares it so that
	 * the document is read right without the spec package of the framework in the configuration; what
	 * the spec says (`MLMLSpec#templateContent`) wins over this.
	 *
	 * Only a parser of a framework that creates the element and appends the children to it declares `'in-place'`
	 * (Vue). A parser that several frameworks share (JSX: React, SolidJS, Qwik) leaves it to the spec of the
	 * framework (`@markuplint/react-spec`), as it does for `slotElement`. One that puts them in the `content` as the HTML parser does keeps the default: Svelte
	 * (the compiler appends the children of a `template` to its `content`), a framework or a template
	 * language that renders HTML for the browser to parse (Astro, Pug, Nunjucks and the like), and Alpine.js,
	 * which works on the DOM of the HTML.
	 *
	 * @see https://github.com/sveltejs/svelte/blob/main/packages/svelte/src/compiler/phases/3-transform/client/visitors/RegularElement.js#RegularElement
	 */
	templateContent?: 'separate-tree' | 'in-place';

	/**
	 * What the `slot` element is in the language of the parser.
	 *
	 * - `'html'` (the default): the HTML `slot` element, which places the light DOM nodes of a shadow host
	 *   in its shadow root.
	 * - `'framework'`: the placeholder of a framework's component for the content given to it (Vue, Svelte
	 *   and Astro), which is not the HTML element. `@markuplint/ml-core` does not compute the slot
	 *   assignment of such a file, as a `slot` in a declarative shadow root (`<template shadowrootmode>`) of
	 *   it is not known to place what the DOM says.
	 *
	 * It is the parser that says it, not a spec: a file of the language is read by its parser whatever the
	 * configuration `specs` is, and not every framework has a spec package (Astro).
	 */
	slotElement?: 'html' | 'framework';

	/**
	 * Whether what is written in a component is its prop `children`, so that an attribute or a spread can give it as well: in
	 * JSX, MDX included, and in Svelte. Absent means `false`.
	 *
	 * > You can think of the `children` prop as having a "hole" that can be "filled in" by its parent components with
	 * > arbitrary JSX.
	 *
	 * @see https://react.dev/learn/passing-props-to-a-component#passing-jsx-as-children
	 * @see https://svelte.dev/docs/svelte/snippet#Passing-snippets-to-components-Implicit-children-snippet
	 */
	hasChildrenProp?: boolean;

	/** Whether tag names should be treated as case-sensitive (e.g. for XHTML or JSX) */
	tagNameCaseSensitive?: boolean;

	/**
	 * Whether a component is referred to by any spelling of its name: as it is written,
	 * in camelCase, in PascalCase or in kebab-case (`<FooBar>`, `<fooBar>` and `<foo-bar>`
	 * are one component). Vue is the one framework that resolves a tag so
	 * (https://vuejs.org/guide/components/registration.html#component-name-casing); in JSX, MDX,
	 * Svelte and Astro a tag with a lowercase initial is an HTML element.
	 *
	 * A type selector reads it to compare the name of the selector with the name of a
	 * component. `localName`, `nodeName` and `rawName` are not rewritten.
	 */
	componentNameVariants?: boolean;

	/**
	 * Whether a name is a reference to a component, not the name of an element, judged by its form
	 * alone in the language of this parser (`Tabs.Root` is, `div` is not). A pretender's target
	 * (`as.element`) is typed by it. A parser without it is taken to name components as most
	 * languages do: a capital initial or a `.`.
	 */
	isComponentName?(name: string): boolean;

	/**
	 * Whether the language takes a tag name for a native element, as against a reference to a component,
	 * by its own list of names (Vue: `isNativeTag` of `@vue/compiler-dom`, which resolves any other tag
	 * to a component). Name as written, case kept; it knows no namespace.
	 *
	 * What a tag resolves to is the language's to say, so a type selector (`Marquee` for `<marquee>`)
	 * and the guard that keeps a pretender off a native element read it, not the specification: the
	 * two lists differ (`<marquee>` has a specification, and Vue resolves it to a component when one
	 * is imported). A parser without it leaves the answer to the specification: Vue is the one that has
	 * it, as the other languages that tell a component by its name (JSX, Svelte, Astro) take a lowercase
	 * tag for an HTML element. It is asked of a tag as the author wrote it; the name that a pretender
	 * gives (`as`) is the element itself and is judged by the specification.
	 */
	isNativeTag?(name: string): boolean;

	/**
	 * Whether the language takes a component for one that renders what it is given as it is written, and
	 * brings nothing of its own into the tree (Vue's built-in components, `<transition>` and
	 * `<keep-alive>`). Name as written, case kept.
	 *
	 * A component that no pretender resolved renders what the markup does not tell, so what depends on the
	 * elements that the tree holds (an id that a reference refers to) cannot decide on it. A component
	 * that this says renders its children, which the markup shows. A parser without it takes every
	 * component for one of unknown output.
	 */
	isPassThroughComponent?(name: string): boolean;

	/**
	 * Whether attribute names should be treated as case-sensitive (e.g. JSX props such as `onClick`).
	 * Currently consumed only by the `case-sensitive-attr-name` rule.
	 */
	attrNameCaseSensitive?: boolean;

	/**
	 * How the name of an attribute gets into the DOM of the browser, which decides whether another
	 * spelling of the name is the same attribute (see {@link AttrNameRoute}). Absent means the HTML
	 * parser of the browser reads it.
	 */
	attrNameRoute?: AttrNameRoute;

	/**
	 * Which of two attributes written under one name the language keeps (see {@link DuplicateAttrPrecedence}).
	 * Absent means the first, as the HTML parser of the browser does.
	 */
	duplicateAttrPrecedence?: DuplicateAttrPrecedence;

	/**
	 * Which of two attributes written under one name a component (an `authored` element) or a custom element (a
	 * `web-component` element) gets, where the language passes its attributes otherwise than those of an HTML element
	 * (see {@link DuplicateAttrPrecedence}). Absent means what {@link MLParser.duplicateAttrPrecedence} says.
	 */
	componentDuplicateAttrPrecedence?: DuplicateAttrPrecedence;

	/**
	 * How the character references of an attribute value written in the markup are decoded (see
	 * {@link AttrValueDecoding}). Absent means as the HTML tokenizer decodes them.
	 */
	attrValueDecoding?: AttrValueDecoding;

	/**
	 * How the character references of an attribute value of a component (an `authored` element) or a custom element
	 * (a `web-component` element) are decoded, where the language passes it otherwise than that of an HTML element.
	 * Absent means what {@link MLParser.attrValueDecoding} says.
	 */
	componentAttrValueDecoding?: AttrValueDecoding;

	/**
	 * How the text between the tags is read (see {@link TextReading}). Absent means as the HTML tokenizer reads it.
	 */
	textReading?: TextReading;

	/**
	 * Which integration points of SVG and MathML the language follows (see {@link IntegrationPoints}). Absent means
	 * those of the HTML parser.
	 */
	integrationPoints?: IntegrationPoints;

	/**
	 * Whether a file of the language is code that holds its markup in pieces (a JSX expression, a tagged template
	 * literal), as against a file that is the markup itself. Absent means it is not.
	 *
	 * The markup does not tell where the code puts each piece, nor whether a render has two of them: two components of
	 * one file, two `return`s of one function, an element in the value of an attribute (`icon={<i />}`). Two nodes at the
	 * top of such a file are of one piece only when nothing is between them in the source.
	 */
	markupInCode?: boolean;
}

/**
 * How a language decodes the character references of an attribute value written in the markup (not code).
 *
 * - `"html"`: As the tokenizer of HTML decodes an attribute value, where a named reference without a semicolon
 *   before `=` or an ASCII alphanumeric is kept as written. The HTML syntax, and the templates of Vue (its tokenizer
 *   decodes an attribute value in the attribute mode of the HTML decoder), Svelte and Astro.
 * - `"jsx"`: As JSX decodes a string attribute: the names of XHTML with their characters, with a semicolon.
 * - `"mdx"`: As MDX decodes a string attribute: the names of HTML with their characters, with a semicolon.
 * - `"none"`: Not at all: Astro passes a string attribute of a component and of a custom element to the component as
 *   it is written.
 *
 * `AttrValueDecoding` of `@markuplint/shared`, which decodes, has the same values.
 *
 * @see https://html.spec.whatwg.org/multipage/parsing.html#named-character-reference-state
 * @see https://github.com/vuejs/core/blob/main/packages/compiler-core/src/tokenizer.ts#Tokenizer
 * @see https://react.github.io/jsx/#sec-HTMLCharacterReference
 * @see https://github.com/syntax-tree/mdast-util-mdx-jsx/blob/main/lib/index.js#exitMdxJsxTagAttributeValueLiteral
 */
export type AttrValueDecoding = 'html' | 'jsx' | 'mdx' | 'none';

/**
 * What a language makes of the text between the tags, before a style sheet collapses the white space in it.
 *
 * - `"html"`: As the tokenizer of HTML in the data state: the character references are decoded, and nothing else is
 *   changed. A language that decodes them otherwise says what it gives with {@link MLASTText.data}.
 * - `"jsx"`: As JSX: the references of the XHTML set are decoded, and the lines are put together. The white space at a
 *   line break is dropped, and one space is put between two lines that have something else.
 * - `"astro"`: As the compiler of Astro 7 (`compressHTML: 'jsx'`): the references of HTML, the lines put together as
 *   JSX, and a tab as a space. It leaves as written what is directly in a component, and what is in an element such as
 *   `pre` or one that has `is:raw`.
 * - `"vue"`: As the compiler of Vue (`whitespace: 'condense'`, without comments as in production): the references of
 *   HTML, and each run of white space as one space. A text that is white space alone is removed at the ends of what
 *   holds it, and between two elements when it has a line break. A `pre`, a `textarea` and a `title` keep theirs.
 * - `"svelte"`: As the compiler of Svelte: the references of HTML, no white space at the ends of what holds the text,
 *   and one space for that next to anything but a text or an expression (`{…}`). The white space between two words is
 *   as written. A `pre` and a `textarea` keep theirs, as does a file with `<svelte:options preserveWhitespace />`.
 *
 * `TextReading` of `@markuplint/shared`, which reads, has the same values.
 *
 * @see https://html.spec.whatwg.org/multipage/parsing.html#data-state
 * @see https://react.github.io/jsx/#prod-JSXText
 * @see https://docs.astro.build/en/reference/configuration-reference/#compresshtml
 * @see https://github.com/vuejs/core/blob/main/packages/compiler-core/src/parser.ts#condenseWhitespace
 * @see https://github.com/sveltejs/svelte/blob/main/packages/svelte/src/compiler/phases/3-transform/utils.js#clean_nodes
 */
export type TextReading = 'html' | 'jsx' | 'astro' | 'vue' | 'svelte';

/**
 * Which elements of SVG and MathML put what is in them in the HTML namespace.
 *
 * - `"html"`: The integration points of the HTML parser: `foreignObject`, `desc` and `title` of SVG, the MathML text
 *   integration points (`mi`, `mo`, `mn`, `ms`, `mtext`) and an `annotation-xml` whose `encoding` is HTML. The HTML
 *   syntax, Astro (whose output is an HTML string), Svelte (whose compiler hands the static markup of a template to
 *   the HTML parser as an HTML string), and Vue, whose compiler decides the namespace of an element as the HTML
 *   parser does.
 * - `"foreign-object"`: `foreignObject` only. React makes an element in the namespace of its parent, and an element
 *   in `foreignObject` in the HTML namespace.
 *
 * @see https://html.spec.whatwg.org/multipage/parsing.html#tree-construction-dispatcher
 * @see https://github.com/vuejs/core/blob/main/packages/compiler-dom/src/parserOptions.ts#parserOptions
 * @see https://github.com/facebook/react/blob/main/packages/react-dom-bindings/src/client/ReactFiberConfigDOM.js#getChildHostContextProd
 */
export type IntegrationPoints = 'html' | 'foreign-object';

/**
 * Which of two attributes written under one name (the same spelling) a language keeps.
 *
 * - `"first"`: The first, and the later one is dropped. The HTML parser of the browser (a duplicate attribute is
 *   a parse error, and the attribute name state removes the new one from the token), and Vue, whose compiler keeps the
 *   first of two static keys (`dedupeProperties` of `@vue/compiler-core`, which merges only `class`, `style`
 *   and the listeners).
 * - `"last"`: The last, as a later key of an object literal replaces the value of an earlier one. JSX and MDX,
 *   whose attributes are the props object of the element.
 *
 * Two spellings of one name that the DOM takes for one attribute (`ID` and `id` set through the DOM API) are
 * two keys, which are set one after another, so the later one is what the element has in either case.
 *
 * Svelte and Astro take the default: Svelte makes two attributes of one name a compile error, and Astro writes
 * the attributes of an HTML element into an HTML string (the props of an Astro component and of a custom element are
 * an object, where a later key replaces an earlier one, which `MLParser#componentDuplicateAttrPrecedence` says).
 * TypeScript makes two props of one name in TSX an error too (TS17001), so the case of JSX is for its JavaScript.
 *
 * @see https://html.spec.whatwg.org/multipage/parsing.html#attribute-name-state
 * @see https://github.com/vuejs/core/blob/main/packages/compiler-core/src/transforms/transformElement.ts#dedupeProperties
 */
export type DuplicateAttrPrecedence = 'first' | 'last';

/**
 * How the name of an attribute gets into the DOM of the browser.
 *
 * - `"html-parser"`: The HTML parser reads it from an HTML string. It lower-cases the name, and restores
 *   the case of the names of SVG and MathML ([HTML LS 13.2.5.33, 13.2.6.1]), so `VIEWBOX` and `viewbox`
 *   on an `<svg>` are both `viewBox`. The `.html` file, and the static attribute of Svelte.
 * - `"dom-api"`: Code sets it under the name as written (`setAttribute`, which lower-cases a name only on
 *   an element of the HTML namespace). So `ROLE` on an `<svg>` stays `ROLE`, which is not `role`. JSX and MDX;
 *   Vue, whose compiler makes an element by `setAttribute` unless it can put the whole static tree into an
 *   HTML string, and does so only when every attribute name in the tree is one it knows by its exact
 *   spelling. A name like that reads the same through the HTML parser, so a name that differs from the
 *   spelling of the specification only in case is always set by `setAttribute` and keeps its case.
 * - `"dom-api-when-dynamic"`: A static attribute is in an HTML string (`"html-parser"`) and a dynamic one is
 *   set by code (`"dom-api"`). Svelte.
 *
 * @see https://html.spec.whatwg.org/multipage/parsing.html#attribute-name-state
 * @see https://dom.spec.whatwg.org/#dom-element-setattribute
 */
export type AttrNameRoute = 'html-parser' | 'dom-api' | 'dom-api-when-dynamic';

/**
 * The language of the code in an attribute value that is written as code (`{…}` of JSX, `:x="…"` of
 * Vue). Only JavaScript is known: a value in it that is nothing but a literal is rendered as the
 * framework renders it (see {@link LiteralValues}).
 */
export type ExpressionLanguage = 'javascript';

/**
 * How a literal in an attribute value written as code is rendered when it differs from the default of
 * `@markuplint/ml-core`: the key is the normal form of the literal (`"true"` is the boolean, `"\"true\""`
 * is the string, `"0"` is the number, `"null"`, `"undefined"`, `"\"\""` is the empty string; `'x'`, `"x"` and
 * `` `x` `` are one key), and the value is the attribute value that results, or `null` when the
 * framework does not output the attribute (as `getAttribute()` returns `null`).
 *
 * Only a literal that is rendered other than the default is written. A string or a number that
 * is not listed is rendered by the default (the string, `String(n)`).
 *
 * @example { "true": "", "false": null } — `disabled={true}` is `disabled=""`, `disabled={false}` is no attribute
 */
export type LiteralValues = Readonly<Record<string, string | null>>;

/**
 * The tables of {@link LiteralValues} by kind of attribute: a name that starts with `aria-`, one that
 * starts with `data-`, a boolean attribute (a name whose type is `Boolean` in the spec), and the
 * others. The kinds are independent: an attribute is of one kind and does not fall back to another.
 */
export type LiteralValueKinds = {
	readonly booleanAttrs?: LiteralValues;
	readonly ariaAttrs?: LiteralValues;
	readonly dataAttrs?: LiteralValues;
	readonly otherAttrs?: LiteralValues;
};

/**
 * The tables of {@link LiteralValues} by kind of attribute, and `attrs` by attribute name, in lower case,
 * for an attribute that is rendered differently from the kind it is of. A framework decides how to
 * render an attribute by its name and not by the element it is on, so a table is written once for
 * a name (`value`, `download`) whatever elements have it.
 */
export type LiteralValueTable = LiteralValueKinds & {
	readonly attrs?: Readonly<Record<string, LiteralValues>>;
};

/**
 * How a framework renders a literal in an attribute value, where it differs from the default of
 * `@markuplint/ml-core`. A spec (`MLMLSpec#literalValues`) and a parser (`MLParser#literalValues`) say it
 * in this form. `customElements` overrides the tables on a custom element (`elementType: "web-component"`),
 * which some frameworks render differently (React sets `true` as `""` on any attribute of it).
 *
 * A declaration is a reading of the source of the framework, which the JSDoc of each one cites. When the
 * framework changes how it renders, read the cited source again and correct the table; the specs of
 * `@markuplint/ml-core` that hold a table (`framework-literal-values.spec.ts`) and the names that the
 * spec types as `Boolean` and the framework does not (`literal-values-declarations.spec.ts`) fail
 * where a table no longer says what the framework renders.
 *
 * The JSDoc of a declaration cites the section of the framework's documentation and each declaration of its
 * source that the table was read from, in the form that `yarn spec-citations` reads
 * (`scripts/spec-citations/cli.ts`), so that a change in either is reported by the weekly run. A framework is
 * monitored only once its documentation site and repository are listed in `scripts/spec-citations/collect.ts`.
 */
export type LiteralValueDeclaration = LiteralValueTable & {
	readonly customElements?: LiteralValueTable;
};

/**
 * A module that exports a parser. Used for dynamic parser resolution.
 */
export interface MLParserModule {
	/** The parser instance */
	readonly parser: MLParser;
}

/**
 * The end tag omittable type.
 *
 * - `"xml"`: Must need an end tag or must self-close
 * - `"omittable"`: May omit
 * - `"never"`: Never need
 */
export type EndTagType = 'xml' | 'omittable' | 'never';

/**
 * Options that can be passed to a parser to customize its behavior.
 */
export type ParserOptions = {
	/** Whether to ignore front matter (e.g. YAML in Markdown or Astro files) */
	readonly ignoreFrontMatter?: boolean;
	/** How to distinguish authored (component) element names from native HTML elements */
	readonly authoredElementName?: ParserAuthoredElementNameDistinguishing;
	/**
	 * Override how the underlying HTML parser decides between full-document
	 * and fragment parsing.
	 *
	 * - `'auto'` (default) — inspect the source. It is a full document when
	 *   a doctype or `<html>` comes before every other start tag (comments,
	 *   text and blocks of a template language may come first), or when it
	 *   has two of the parts that only a document has (a doctype, `<html>`,
	 *   `<head>`, `<body>`), one of them a doctype or `<html>`. Anything
	 *   else is a fragment.
	 * - `'document'` — force full-document parsing. Use for sources that
	 *   are complete HTML pages without an explicit doctype, so that
	 *   document-level parse5 errors (`missing-doctype`, `misplaced-doctype`,
	 *   etc.) surface via the `parse-error` channel.
	 * - `'fragment'` — force fragment parsing. Use for SSR / template
	 *   partials whose source intentionally starts with `<head>`, `<meta>`,
	 *   `<title>`, … as legitimate inserted chunks (parse5 should not emit
	 *   `missing-doctype` for those).
	 *
	 * It has no effect on the HTML in another language (the HTML blocks of
	 * Markdown, the HTML in the texts of Pug): the parser of that language
	 * decides how it is read.
	 */
	readonly documentMode?: 'auto' | 'document' | 'fragment';
};

/**
 * Configuration for distinguishing authored (component) elements from native HTML elements.
 * Can be a string pattern, a RegExp, a predicate function, or an array of these.
 */
export type ParserAuthoredElementNameDistinguishing =
	| string
	| Readonly<RegExp>
	| Readonly<ParserAuthoredElementNameDistinguishingFunction>
	| readonly (string | Readonly<RegExp> | ParserAuthoredElementNameDistinguishingFunction)[];

/**
 * A predicate function that returns `true` if the given element name
 * should be treated as an authored (component) element.
 *
 * @param name - The element name to test
 * @returns `true` if the name represents an authored element
 */
export type ParserAuthoredElementNameDistinguishingFunction = (name: string) => boolean;

/**
 * Callback function used for walking through AST nodes.
 *
 * @template Node - The specific AST node type being walked
 * @param node - The current node being visited
 * @param sequentailPrevNode - The previous node in sequential (document) order, or `null`
 * @param depth - The nesting depth of the current node
 */
export type Walker<Node extends MLASTNodeTreeItem> = (
	node: Node,
	sequentailPrevNode: MLASTNodeTreeItem | null,
	depth: number,
) => void;

/**
 * Standard namespace URIs for HTML, SVG, MathML, and XLink.
 */
export type NamespaceURI =
	| 'http://www.w3.org/1999/xhtml'
	| 'http://www.w3.org/2000/svg'
	| 'http://www.w3.org/1998/Math/MathML'
	| 'http://www.w3.org/1999/xlink';

/**
 * Short namespace identifiers used internally by markuplint.
 *
 * - `'html'`  – XHTML namespace
 * - `'svg'`   – SVG namespace
 * - `'mml'`   – MathML namespace
 * - `'xlink'` – XLink namespace
 */
export type Namespace = 'html' | 'svg' | 'mml' | 'xlink';
