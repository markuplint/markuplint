import type { ProcessingInstruction } from './processing-instruction.js';
import type { DefaultTreeAdapterMap, Token } from 'parse5';

import { foreignContent, html, InsertionMode, Parser } from 'parse5';

import { readProcessingInstruction } from './processing-instruction.js';

type Node = DefaultTreeAdapterMap['node'];
type ParentNode = DefaultTreeAdapterMap['parentNode'];
type Element = DefaultTreeAdapterMap['element'];

const { NS, TAG_ID } = html;

/**
 * The content namespace of a `template` that patches into SVG or MathML, by the element. It is not a field of the
 * parser: the constructor of `Parser` calls `_setContextModes`, before the fields of this class exist.
 */
const CONTENT_NAMESPACES = new WeakMap<object, html.NS>();

/**
 * The namespace that the content of an element is read in, when it is a `template` that patches into SVG or MathML.
 *
 * @param node - A node of the tree that {@link ContentPatchingParser} makes
 * @returns The namespace, or `undefined` for any other node, whose content is read in the namespace of the node
 */
export function getContentNamespace(node: Node): html.NS | undefined {
	return CONTENT_NAMESPACES.get(node);
}

/**
 * `Parser` of parse5 that reads the content of a `template` that patches a range (`<template for>`) in the
 * namespace of the place that it patches, as the HTML Standard has it.
 *
 * parse5 does not implement content patching: a `template` is a `template` whose content is HTML, and the
 * `<?start?>`, `<?end?>` and `<?marker?>` instructions are bogus comments to it. `<template for="x"><circle>` that
 * patches into an `svg` element is `circle` of the SVG namespace in the Standard, and of the HTML namespace in parse5,
 * so a rule that judges SVG never sees it. The tree here keeps the `template` element and its content as parse5 builds
 * them (the content stays in the `template`, as the AST of this package and the rules read it); what changes is the
 * namespace that the content is read in. This is the whole of what this class does:
 *
 * - at the start tag of a `template` that has a `for` attribute, finds the markers that it patches and the namespace of
 *   their parent (`template content namespace`)
 * - when that is not the HTML namespace, reads the content by the rules for parsing tokens in foreign content, with
 *   the `template` standing for the element that the content is inserted into
 *
 * Which instruction is a marker is read from the source (`setSource`): a bogus comment that starts with `<?` is a
 * processing instruction, and one that starts with `<!--` is a comment, which is the same node for parse5.
 *
 * A `template` that patches takes the markers it patches: its `<?start?>` and `<?end?>`, or `<?marker?>`, and the
 * instructions between them, are not found by the `template` after it. The source keeps them as it keeps any node. Its
 * content is where its start marker is in the tree of the Standard, so the instructions in it are found by the
 * `template` after it, and their parent is the element that the content is in.
 *
 * The search of the markers and the removal of a range walk the siblings, so a `template` costs the number of the
 * siblings of its marker: a document of thousands of `template` with as many siblings is not what this is made for.
 *
 * What is not as the Standard has it, with what each costs:
 *
 * - Can't be detected: a customized built-in `template` (`<template for="x" is="x-foo">`) that the script defines is not
 *   patched in the Standard. The definition is in the script, which a linter does not run, so it is not known here and
 *   `is` is not read.
 * - A start tag that breaks out of foreign content (`<div>`, `<p>`, `<i>`…) in the content of a `template` that
 *   patches into SVG or MathML is ignored, as the Standard says, so it makes no element. It is in the syntax tree as
 *   any other ignored tag (`source-tags.ts`), and `no-stray-start-tag-or-doctype` reports it.
 *
 * It overrides `_insertTemplate`, `_setContextModes`, `_startTagOutsideForeignContent`, `_processStartTag` and
 * `onEndTag` of `Parser`, which is an `@internal` export of parse5 that its semver does not cover; that is why
 * `package.json` takes parse5 with a tilde range (see `findHtmlEndTagAfterFrameset`). The specs of
 * `content-patching.spec.ts` that compare the tree with the one of the same markup written in place fail when an
 * update of parse5 changes what these methods rely on: run them, with `implicit-end-tags.spec.ts`,
 * `tree-of-parse5.spec.ts` and `cdata-section.spec.ts`, on every update of parse5. A parse5 that patches the content itself makes this class
 * unnecessary, and it is removed then. The state of the maps of this module is per parser, except `CONTENT_NAMESPACES`,
 * which is keyed by the element and is global for the reason given at it.
 *
 * @see https://html.spec.whatwg.org/multipage/scripting.html#the-template-element
 * @see https://html.spec.whatwg.org/multipage/parsing.html#parsing-main-inhead
 * @see https://html.spec.whatwg.org/multipage/parsing.html#parsing-main-inforeign
 */
export class ContentPatchingParser extends Parser<DefaultTreeAdapterMap> {
	#source = '';

	/** The `template` that is the host of the content (a `DocumentFragment`). */
	readonly #hosts = new WeakMap<object, Element>();

	/** The `template` elements that patch: their `template content namespace` is set, and it may be HTML. */
	readonly #patching = new WeakSet<object>();

	/** The instructions that a `template` took: they are not in the tree of the Standard any more. */
	readonly #taken = new WeakSet<object>();

	/** The content of a `template` that patches, by the start marker that it patches at (where the Standard inserts it). */
	readonly #patchedContents = new WeakMap<object, Node>();

	readonly #instructions = new WeakMap<object, ProcessingInstruction | null>();

	/** The `template` that was just inserted and has a content namespace other than HTML (see `_startTagOutsideForeignContent`). */
	#inserted: Element | null = null;

	/**
	 * @param source - The source that this parser is given, which the locations of the nodes are in
	 */
	setSource(source: string) {
		this.#source = source;
	}

	override _insertTemplate(token: Token.TagToken) {
		const patched = this.#prepareContentPatching(token);
		super._insertTemplate(token);
		const template = this.openElements.current;
		if (template === undefined || !this.treeAdapter.isElementNode(template) || !('content' in template)) {
			return;
		}
		const content = this.treeAdapter.getTemplateContent(template);
		this.#hosts.set(content, template);
		if (patched === null) {
			return;
		}
		this.#patching.add(template);
		this.#patchedContents.set(patched.start, content);
		if (patched.namespace !== NS.HTML) {
			CONTENT_NAMESPACES.set(template, patched.namespace);
			this.#inserted = template;
			// The element is the current node now: the context of the tokens that follow is its content namespace
			this._setContextModes(template, TAG_ID.TEMPLATE);
		}
	}

	/**
	 * The `template` element is not in the HTML namespace for what it contains: it is the current node of the
	 * namespace of its content, so the tokens in it are processed by the rules for foreign content.
	 *
	 * > If the adjusted current node's parser namespace is the HTML namespace
	 *
	 * @see https://html.spec.whatwg.org/multipage/parsing.html#tree-construction-dispatcher
	 * @param current - The current node
	 * @param tid - Its tag ID
	 */
	protected override _setContextModes(current: ParentNode | undefined, tid: number | undefined) {
		super._setContextModes(current, tid);
		if (current !== undefined && CONTENT_NAMESPACES.has(current)) {
			this.currentNotInHTML = true;
			this.tokenizer.inForeignNode = true;
		}
	}

	/**
	 * The insertion mode that a `template` pushes depends on its content namespace:
	 *
	 * > Let mode be "in template" if namespace is the HTML namespace; otherwise "in body".
	 *
	 * parse5 pushes "in template" at the start tag, so the one for a content in SVG or MathML is put in its place
	 * once the start tag is processed.
	 *
	 * @see https://html.spec.whatwg.org/multipage/parsing.html#the-insertion-mode
	 * @param token - A start tag
	 */
	override _startTagOutsideForeignContent(token: Token.TagToken) {
		super._startTagOutsideForeignContent(token);
		const template = this.#inserted;
		if (template !== null && this.openElements.current === template) {
			this.#inserted = null;
			this.insertionMode = InsertionMode.IN_BODY;
			this.tmplInsertionModeStack[this.tmplInsertionModeStack.length - 1] = InsertionMode.IN_BODY;
		}
	}

	/**
	 * Two places where the rules for foreign content name an element by its namespace and the `template` is HTML:
	 *
	 * - A start tag in the content of the `template` itself is an element of the namespace of the content:
	 *
	 *   > Let namespace be the adjusted current node's parser namespace.
	 *
	 * - A start tag that breaks out of foreign content (`<div>` in `<svg>`) does not leave the `template`:
	 *
	 *   > If target is a template element whose template content namespace is not the HTML namespace, then ignore the token and return.
	 *
	 * @see https://html.spec.whatwg.org/multipage/parsing.html#parsing-main-inforeign
	 * @param token - A start tag
	 */
	override _processStartTag(token: Token.TagToken) {
		const namespace = CONTENT_NAMESPACES.get(this._getAdjustedCurrentElement());
		if (namespace !== undefined) {
			if (foreignContent.causesExit(token)) {
				return;
			}
			if (namespace === NS.MATHML) {
				foreignContent.adjustTokenMathMLAttrs(token);
			} else {
				foreignContent.adjustTokenSVGTagName(token);
				foreignContent.adjustTokenSVGAttrs(token);
			}
			foreignContent.adjustTokenXMLAttrs(token);
			if (token.selfClosing) {
				this._appendElement(token, namespace);
			} else {
				this._insertElement(token, namespace);
			}
			token.ackSelfClosing = true;
			return;
		}
		if (
			this.shouldProcessStartTagTokenInForeignContent(token) &&
			foreignContent.causesExit(token) &&
			this.#exitsIntoTemplate()
		) {
			return;
		}
		super._processStartTag(token);
	}

	/**
	 * The end tags `</p>` and `</br>` break out of foreign content as the start tags do.
	 *
	 * @see https://html.spec.whatwg.org/multipage/parsing.html#parsing-main-inforeign
	 * @param token - An end tag
	 */
	override onEndTag(token: Token.TagToken) {
		if (
			this.currentNotInHTML &&
			(token.tagID === TAG_ID.P || token.tagID === TAG_ID.BR) &&
			this.#exitsIntoTemplate()
		) {
			this.skipNextNewLine = false;
			this.currentToken = token;
			return;
		}
		super.onEndTag(token);
	}

	/**
	 * Whether the element that a token breaks out of foreign content into is a `template` of a content namespace that
	 * is not HTML.
	 *
	 * > Let target be the last element in the stack of open elements that is a MathML text integration point, an HTML integration point, or an element in the HTML namespace.
	 *
	 * @see https://html.spec.whatwg.org/multipage/parsing.html#parsing-main-inforeign
	 * @returns Whether the token is ignored
	 */
	#exitsIntoTemplate(): boolean {
		const { items, tagIDs } = this.openElements;
		for (let i = this.openElements.stackTop; i >= 0; i--) {
			const element = items[i];
			const tid = tagIDs[i];
			if (element === undefined || tid === undefined) {
				continue;
			}
			if (!this.treeAdapter.isElementNode(element)) {
				continue;
			}
			if (this.treeAdapter.getNamespaceURI(element) === NS.HTML || this._isIntegrationPoint(tid, element)) {
				return CONTENT_NAMESPACES.has(element);
			}
		}
		return false;
	}

	/**
	 * Prepares content patching for the start tag of a `template`: finds the markers of its `for`, and the namespace of
	 * their parent. It takes the markers (and what is between them) when it succeeds.
	 *
	 * > If markerName is the empty string, then return false.
	 *
	 * > Let patchTarget be start's parent.
	 *
	 * > If patchTarget is a MathML annotation-xml element or a MathML text integration point, then return false.
	 *
	 * > Let targetNamespace be the result of resolving a parser context namespace given patchTarget.
	 *
	 * > Set template's template content namespace to targetNamespace.
	 *
	 * A `template` in the content of a `template` that patches finds no markers in the Standard:
	 *
	 * > Nested patching is not supported, since in this case the template element's template contents will have no children and prepare content patching will fail.
	 *
	 * @see https://html.spec.whatwg.org/multipage/scripting.html#the-template-element
	 * @see https://html.spec.whatwg.org/multipage/parsing.html#parsing-main-inhead
	 * @param token - The start tag of a `template`
	 * @returns The template content namespace and the start marker that it patches at, or null when the `template`
	 *   patches nothing
	 */
	#prepareContentPatching(token: Token.TagToken): { readonly namespace: html.NS; readonly start: Node } | null {
		const markerName = token.attrs.find(attr => attr.name === 'for')?.value;
		if (!markerName) {
			return null;
		}
		const current = this.openElements.current;
		if (current !== undefined && this.#patching.has(current)) {
			return null;
		}
		let scope: ParentNode = this._getInsertionLocation().parent;
		// This is to support patching head with a template inside body
		if (this.#isHtmlElement(scope, 'body') && this.openElements.contains(scope)) {
			const parent = this.treeAdapter.getParentNode(scope);
			if (parent !== null && this.treeAdapter.isElementNode(parent)) {
				scope = parent;
			}
		}
		const markers = this.#findMarkers(scope, markerName);
		if (markers === null) {
			return null;
		}
		const patchTarget = this.treeAdapter.getParentNode(markers.start);
		if (patchTarget !== null && this.#isMathMLTextIntegrationPointOrAnnotationXml(patchTarget)) {
			return null;
		}
		this.#take(markers.start, markers.end);
		return { namespace: this.#parserContextNamespace(patchTarget), start: markers.start };
	}

	/**
	 * @see https://html.spec.whatwg.org/multipage/scripting.html#the-template-element
	 * @param scope - Where to look
	 * @param name - The `for` of the `template`
	 * @returns The first marker in tree order that is named so (`<?marker?>` is both of its ends), or null
	 */
	#findMarkers(scope: ParentNode, name: string): { readonly start: Node; readonly end: Node | null } | null {
		for (const child of this.treeAdapter.getChildNodes(scope)) {
			const instruction = this.#taken.has(child) ? null : this.#instructionOf(child);
			if (instruction?.attributes.get('name') === name) {
				if (instruction.target === 'marker') {
					return { start: child, end: child };
				}
				if (instruction.target === 'start') {
					return { start: child, end: this.#findEnd(child) };
				}
			}
			if ('childNodes' in child) {
				const found = this.#findMarkers(child, name);
				if (found) {
					return found;
				}
			}
			// The content that a `template` patches is in the tree where its markers are
			const content = this.#patchedContents.get(child);
			if (content !== undefined && 'childNodes' in content) {
				const found = this.#findMarkers(content, name);
				if (found) {
					return found;
				}
			}
		}
		return null;
	}

	/**
	 * @param start - A `<?start?>`
	 * @returns The `<?end?>` that closes it among its siblings, or null (the range is to the end of the parent)
	 */
	#findEnd(start: Node): Node | null {
		const parent = this.treeAdapter.getParentNode(start);
		if (parent === null) {
			return null;
		}
		const siblings = this.treeAdapter.getChildNodes(parent);
		let nestingLevel = 0;
		for (const sibling of siblings.slice(siblings.indexOf(start as never) + 1)) {
			if (this.#taken.has(sibling)) {
				continue;
			}
			const target = this.#instructionOf(sibling)?.target;
			if (target === 'start') {
				nestingLevel++;
			} else if (target === 'end') {
				if (nestingLevel === 0) {
					return sibling;
				}
				nestingLevel--;
			}
		}
		return null;
	}

	/**
	 * The `template` removes the range that it patches from the tree, and removes its markers when it ends. A
	 * later `template` does not find them.
	 *
	 * @param start - The start marker
	 * @param end - The end marker, or null when the range is to the end of the parent
	 */
	#take(start: Node, end: Node | null) {
		const parent = this.treeAdapter.getParentNode(start);
		if (parent === null) {
			return;
		}
		const siblings = this.treeAdapter.getChildNodes(parent);
		const from = siblings.indexOf(start as never);
		for (const node of siblings.slice(from)) {
			this.#takeWithDescendants(node);
			if (node === end) {
				break;
			}
		}
	}

	#takeWithDescendants(node: Node) {
		this.#taken.add(node);
		if ('childNodes' in node) {
			for (const child of node.childNodes) {
				this.#takeWithDescendants(child);
			}
		}
		// The content that a `template` patches is in the tree where its start marker is (see `#findMarkers`)
		const content = this.#patchedContents.get(node);
		if (content !== undefined) {
			this.#takeWithDescendants(content);
		}
	}

	/**
	 * The name of a pseudo-attribute is read from the source, where the tokenizer of parse5 has replaced a NUL with
	 * U+FFFD in the `for` of the `template`: a name that holds a NUL is not found.
	 *
	 * @param node - A node of the tree
	 * @returns The instruction that it is, or null when it is not a processing instruction
	 */
	#instructionOf(node: Node): ProcessingInstruction | null {
		if (!this.treeAdapter.isCommentNode(node)) {
			return null;
		}
		const cached = this.#instructions.get(node);
		if (cached !== undefined) {
			return cached;
		}
		const location = this.treeAdapter.getNodeSourceCodeLocation(node);
		const instruction = location
			? readProcessingInstruction(this.#source.slice(location.startOffset, location.endOffset))
			: null;
		this.#instructions.set(node, instruction);
		return instruction;
	}

	/**
	 * > If node is a DocumentFragment node, then set node to node's host.
	 *
	 * > If node is not an Element node, then return the HTML namespace.
	 *
	 * > If node is a template element, then return node's template content namespace.
	 *
	 * > If node is an HTML integration point, then return the HTML namespace.
	 *
	 * > If node's namespace is the SVG namespace or the MathML namespace, then return node's namespace.
	 *
	 * @see https://html.spec.whatwg.org/multipage/parsing.html#the-stack-of-open-elements
	 * @param node - The parent of the start marker (a `DocumentFragment` that is no `template` content is the
	 *   fragment that the parser is given, where the context is HTML)
	 * @returns The namespace that the content of a `template` that patches into it is in
	 */
	#parserContextNamespace(node: ParentNode | null): html.NS {
		const element = node !== null && node.nodeName === '#document-fragment' ? this.#hosts.get(node) : node;
		if (!element || !this.treeAdapter.isElementNode(element)) {
			return NS.HTML;
		}
		if (this.#isHtmlElement(element, 'template')) {
			return CONTENT_NAMESPACES.get(element) ?? NS.HTML;
		}
		const namespace = this.treeAdapter.getNamespaceURI(element);
		if (this._isIntegrationPoint(html.getTagID(this.treeAdapter.getTagName(element)), element)) {
			return NS.HTML;
		}
		return namespace === NS.SVG || namespace === NS.MATHML ? namespace : NS.HTML;
	}

	/**
	 * @param node - A node
	 * @param name - A tag name
	 * @returns Whether it is an element of that name in the HTML namespace
	 */
	#isHtmlElement(node: Node, name: string): node is Element {
		return (
			this.treeAdapter.isElementNode(node) &&
			this.treeAdapter.getNamespaceURI(node) === NS.HTML &&
			this.treeAdapter.getTagName(node) === name
		);
	}

	/**
	 * @param node - The patch target
	 * @returns Whether it is a MathML `annotation-xml` or a MathML text integration point (`mi`, `mo`, `mn`, `ms` and
	 *   `mtext`)
	 */
	#isMathMLTextIntegrationPointOrAnnotationXml(node: ParentNode): boolean {
		if (!this.treeAdapter.isElementNode(node) || this.treeAdapter.getNamespaceURI(node) !== NS.MATHML) {
			return false;
		}
		return ['annotation-xml', 'mi', 'mo', 'mn', 'ms', 'mtext'].includes(this.treeAdapter.getTagName(node));
	}
}
