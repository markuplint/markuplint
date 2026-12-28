import type { Element, Node, SourceRange } from './types.js';
import type { ParsedSource } from './implicit-end-tags.js';
import type { SourceTag } from './source-tags.js';
import type {
	MLASTElement,
	MLASTNodeTreeItem,
	MLASTParentNode,
	MLASTParseError,
	MLASTTag,
	NamespaceURI,
} from '@markuplint/ml-ast';
import type { ChildToken, ParseOptions, ParserOptions } from '@markuplint/parser-utils';
import type { ParserError as Parse5ParserError } from 'parse5';

import { Parser, PositionFinder, renameAsHTMLParser } from '@markuplint/parser-utils';
import { html } from 'parse5';

import { ELEMENTS_OF_DOCUMENT } from './branches.js';
import { getContentNamespace } from './content-patching.js';
import { findHtmlEndTagAfterFrameset } from './find-html-end-tag-after-frameset.js';
import { parseSource } from './implicit-end-tags.js';
import { isDocumentFragment } from './is-document-fragment.js';
import { isProcessingInstructionAt } from './processing-instruction.js';
import { markMovedNodes } from './moved-nodes.js';
import { optimizeStartsHeadTagOrBodyTagSetup } from './optimize-starts-head-or-body.js';
import { findParseErrorRange, isUnfinishedNumber } from './parse-errors.js';
import { getEndPosition } from '@markuplint/parser-utils/location';

/** A tag or a doctype that no node of the tree is made from */
type IgnoredTag = SourceTag & {
	/** The element that it is an end tag of, which has another one in another branch of a statement, or `null` */
	readonly closes: Node | null;
};

type State = {
	/** The offsets of the start tags that an element of this parse was made from. */
	startTagOffsets: Set<number>;
	/** What parse5 made of the source, and what is recorded beside its tree (set by `tokenize`) */
	source: ParsedSource | null;
	/** The tags and the doctypes that the tree construction ignored, in the order of the source (set by `tokenize`) */
	ignoredTags: readonly IgnoredTag[];
	/** The elements of this parse, by the element of parse5 that they are made from */
	elements: Map<Node, MLASTElement>;
	/**
	 * The nodes of this parse that stand for an element, by the element of parse5. A subclass can make another node than
	 * an element of it: the block of `<template x-for>` in Alpine.js.
	 */
	nodes: Map<Node, MLASTNodeTreeItem>;
	/** The first one of those that share an array of attributes in parse5, by that array (see `#visitElementOf`) */
	firstElements: Map<Element['attrs'], MLASTElement>;
	/** Whether the source is read as a fragment (set by `tokenize`) */
	isFragment: boolean;
	/** The depth of the nodes that have no parent (set by `tokenize`) */
	rootDepth: number;
	afterPosition: {
		endOffset: number;
		endLine: number;
		endCol: number;
		depth: number;
	};
	/** The node that `afterPosition` is the end of */
	afterNode: MLASTNodeTreeItem | null;
};

type ExtendsOptions = Pick<ParserOptions, 'ignoreTags' | 'markupInCode' | 'maskChar'>;

/**
 * Parser implementation for standard HTML, built on top of parse5.
 * Handles document and fragment parsing, ghost elements (omitted tags),
 * and optimizations for `<head>` / `<body>` tag handling.
 */
export class HtmlParser extends Parser<Node, State> {
	constructor(options?: ExtendsOptions) {
		super(
			// parse5 takes a leading BOM for text (so `<html><head><body>` open implicitly)
			{ ...options, leadingBom: 'mask' },
			{
				startTagOffsets: new Set(),
				source: null,
				ignoredTags: [],
				elements: new Map(),
				nodes: new Map(),
				firstElements: new Map(),
				isFragment: false,
				rootDepth: 0,
				afterPosition: {
					endOffset: 0,
					endLine: 1,
					endCol: 1,
					depth: 0,
				},
				afterNode: null,
			},
		);
	}

	/**
	 * `documentMode: 'auto'` (default) decides document vs. fragment via
	 * `isDocumentFragment()`. Forcing `'document'` exists to surface parse5's
	 * document-level conformance errors (`missing-doctype`, `misplaced-doctype`,
	 * `non-conforming-doctype`, ...) on pages that omit the doctype, which
	 * auto-detection would otherwise parse as a fragment and silence. Forcing
	 * `'fragment'` exists for SSR / template partials that legitimately start
	 * with `<head>`, `<meta>`, `<title>`, etc. A parser that delegates the
	 * HTML in its language to a private `HtmlParser` instance sets the mode of
	 * that call itself, because the host syntax owns the document boundary:
	 * `@markuplint/markdown-parser` always `'fragment'`, and
	 * `@markuplint/pug-parser` `'document'` only when the HTML in its texts has
	 * the `<html>` tag. Users cannot override that.
	 *
	 * The collected `parseErrors` are consumed by `@markuplint/ml-core`,
	 * which reports them as violations with `ruleId: 'parse-error'`.
	 */
	tokenize(options?: ParseOptions): { ast: Node[]; isFragment: boolean; parseErrors: readonly MLASTParseError[] } {
		const mode = options?.documentMode ?? 'auto';
		const isFragment = mode === 'document' ? false : mode === 'fragment' ? true : isDocumentFragment(this.rawCode);
		const collected: MLASTParseError[] = [];
		const rawCode = this.rawCode;
		// The nodes are made from the source, and parse5 tells where they are: it can be given another code of the same length
		const code = isFragment ? optimizeStartsHeadTagOrBodyTagSetup(rawCode).code : rawCode;
		const positions = new PositionFinder(rawCode);
		const source = parseSource(
			code,
			isFragment,
			{
				scriptingEnabled: false,
				sourceCodeLocationInfo: true,
				onParseError: (error: Parse5ParserError) => {
					// A processing instruction is not a parse error in the Standard, which parse5 does not know
					if (
						error.code === 'unexpected-question-mark-instead-of-tag-name' &&
						isProcessingInstructionAt(rawCode, error.startOffset)
					) {
						return;
					}
					const code = error.code as MLASTParseError['code'];
					const range = findParseErrorRange(rawCode, code, error);
					const { startOffset, endOffset } = range;
					if (error.startOffset === error.endOffset) {
						// The mask of a block of a template language is not in the source, and the digits that a block gives
						// a character reference (`&#<%= code %>;`) are not known
						const next = isUnfinishedNumber(rawCode, code, range) ? 1 : 0;
						if (this.hasBlockIn(startOffset, endOffset + next)) {
							return;
						}
					}
					const raw = rawCode.slice(startOffset, endOffset);
					// The lines of parse5 are not used: it counts the line break after a `&` twice, and it takes a CR for one,
					// as no node here does
					const { line, col } = positions.at(startOffset);
					collected.push({
						code,
						startOffset,
						startLine: line,
						startCol: col,
						...getEndPosition(raw, startOffset, line, col),
						raw,
					});
				},
			},
			{
				statements: this.flatStatements,
				getUnknownName: offset => {
					const name = this.getTagNameWithBlock(offset);
					return name?.hasBlock ? name : null;
				},
			},
		);
		this.state.source = source;
		this.state.isFragment = isFragment;
		this.state.ignoredTags = findIgnoredTags(source, rawCode);
		this.state.rootDepth = options?.depth ?? 0;

		return {
			ast: source.root.childNodes,
			isFragment,
			parseErrors: collected,
		};
	}

	beforeParse(rawCode: string, options?: ParseOptions) {
		rawCode = super.beforeParse(rawCode, options);
		if (rawCode) {
			return rawCode;
		}
		this.state.afterPosition = {
			endOffset: (options?.offsetOffset ?? 0) + this.state.afterPosition.endOffset,
			endLine: (options?.offsetLine ?? 0) + this.state.afterPosition.endLine,
			endCol: (options?.offsetColumn ?? 0) + this.state.afterPosition.endCol,
			depth: this.state.afterPosition.depth,
		};
		return rawCode;
	}

	/**
	 * parse5 makes no node for a source that has only tags that the tree construction ignores (`</div></body>`, the last
	 * part of a page that is split into templates). `Parser` finds what the tree lacks in the gaps between nodes, and
	 * here there are none, so the whole source is read as a gap.
	 *
	 * @param nodeList - The flat list of the nodes of the tree
	 * @param options - Which of the nodes that the tree lacks are exposed
	 * @returns The node list
	 */
	afterFlattenNodes(
		nodeList: readonly MLASTNodeTreeItem[],
		options?: {
			readonly exposeInvalidNode?: boolean;
			readonly exposeWhiteSpace?: boolean;
			readonly concatText?: boolean;
		},
	) {
		if (nodeList.length > 0 || !this.rawCode) {
			return super.afterFlattenNodes(nodeList, options);
		}
		const ignored = this.#visitGap({
			...this.sliceFragment(0),
			depth: this.state.rootDepth,
			parentNode: null,
		}).filter(node => node.type === 'invalid');
		return ignored.length > 0 ? super.afterFlattenNodes(ignored, options) : [];
	}

	/**
	 * Tells the order of the tree where it is not that of the source. It is the last step, since a text gets another
	 * uuid when it is joined with the next one, and when the blocks of a template language in it are restored.
	 *
	 * @param nodeList - The flat list of the nodes
	 * @param options - The options of the parse
	 * @returns The node list
	 */
	afterParse(nodeList: readonly MLASTNodeTreeItem[], options?: ParseOptions): readonly MLASTNodeTreeItem[] {
		const nodes = super.afterParse(nodeList, options);
		const { source } = this.state;
		if (source) {
			markMovedNodes(nodes, {
				root: source.root,
				getNode: element => this.state.nodes.get(element),
				getTextRanges: text => source.getTextRanges(text),
			});
		}
		return nodes;
	}

	nodeize(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		originNode: Node,
		parentNode: MLASTParentNode | null,
		depth: number,
	) {
		const location = originNode.sourceCodeLocation;

		if (!location) {
			return this.#visitGhostElement(originNode, parentNode, depth);
		}

		const { startOffset, endOffset } = location;
		const token = this.sliceFragment(startOffset, endOffset ?? startOffset);

		switch (originNode.nodeName) {
			case '#documentType': {
				if (!('name' in originNode)) {
					throw new TypeError("DocumentType doesn't have name");
				}

				return this.visitDoctype({
					...token,
					depth,
					name: originNode.name ?? '',
					publicId: originNode.publicId ?? '',
					systemId: originNode.systemId ?? '',
					parentNode,
				});
			}
			case '#text': {
				// The range that parse5 gives has in it what is between the characters: a tag that it ignored, the start
				// tag of a table that the text is moved out of
				const ranges = this.state.source?.getTextRanges(originNode) ?? [];
				return ranges.flatMap(range =>
					this.visitText({
						...this.sliceFragment(range.startOffset, range.endOffset),
						depth,
						parentNode,
					}),
				);
			}
			case '#comment': {
				return this.visitComment({
					...token,
					depth,
					parentNode,
				});
			}
			default: {
				const tagLoc = 'startTag' in location ? location.startTag : null;

				const offset = tagLoc?.startOffset ?? startOffset;
				const endOffset = tagLoc?.endOffset ?? offset;

				// The parser makes an element again for a misnested formatting element, from the same start tag, so
				// two elements share a position. The one that comes later in the tree has no source of its own.
				if (this.state.startTagOffsets.has(offset)) {
					return this.#visitGhostElement(originNode, parentNode, depth);
				}
				this.state.startTagOffsets.add(offset);

				const startTagToken = this.sliceFragment(offset, endOffset);

				const childNodes =
					'childNodes' in originNode
						? originNode.nodeName === 'template' && 'content' in originNode
							? originNode.content.childNodes
							: originNode.childNodes
						: [];

				return this.#visitElementOf(
					originNode,
					{
						...startTagToken,
						depth,
						parentNode,
						nodeName: originNode.nodeName,
					},
					childNodes,
					{
						// What a `template` that patches into SVG or MathML contains is in that namespace, which its
						// parent (an element of HTML) does not give (see `ContentPatchingParser`)
						...(this.#isDirectChildOfHtmlTemplate(parentNode) && 'namespaceURI' in originNode
							? { overwriteProps: { namespace: originNode.namespaceURI as NamespaceURI } }
							: {}),
						createEndTagToken: () => {
							const endTagLoc =
								('endTag' in location ? location.endTag : null) ??
								findHtmlEndTagAfterFrameset(this.rawCode, originNode);
							if (!endTagLoc) {
								return null;
							}
							const { startOffset, endOffset } = endTagLoc;
							const endTagToken = this.sliceFragment(startOffset, endOffset);
							return {
								...endTagToken,
								depth,
								parentNode,
							};
						},
					},
				);
			}
		}
	}

	/**
	 * `visitElement`, that also records which element of parse5 the element is made from: a tag that the tree
	 * construction ignored is in the element that was open there (see `#visitGap`).
	 *
	 * parse5 gives all the elements that it makes from one start tag the same array of attributes, an empty one as well,
	 * and to no other element. The one that has the start tag is the first of them in the tree. A parse5 update that
	 * copies the array fails the specs in `tree-of-parse5.spec.ts`.
	 *
	 * @param originNode - The element of parse5
	 * @param args - The arguments of `visitElement`
	 * @returns The element and its descendants
	 */
	#visitElementOf(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		originNode: Node,
		...args: Parameters<Parser<Node, State>['visitElement']>
	) {
		const nodes = this.visitElement(...args);
		const element = nodes[0];
		if (element) {
			this.state.nodes.set(originNode, element);
		}
		if (element?.type === 'starttag') {
			this.state.elements.set(originNode, element);
			if (originNode.nodeName === 'img') {
				renameAsHTMLParser(element);
			}
			const contentNamespace = getContentNamespace(originNode);
			if (contentNamespace !== undefined) {
				Object.assign(element, { contentNamespace });
			}
			if (this.state.source?.sharesEndTag(originNode)) {
				Object.assign(element, { sharesEndTag: true });
			}
			if (this.state.source?.isCutByBranch(originNode)) {
				Object.assign(element, { isCutByBranch: true });
			}
			if ('attrs' in originNode) {
				const first = this.state.firstElements.get(originNode.attrs);
				if (first) {
					Object.assign(element, { reconstructedFromUuid: first.uuid });
				} else {
					this.state.firstElements.set(originNode.attrs, element);
				}
			}
		}
		return this.#markOrphans(nodes);
	}

	/**
	 * Marks the end tags that close nothing in a page with another branch than their element is in.
	 */
	#markOrphans(nodes: readonly MLASTNodeTreeItem[]) {
		for (const node of nodes) {
			if (node.type === 'endtag' && this.state.source?.isOrphanedInBranch(node.offset)) {
				Object.assign(node, { isOrphanedInBranch: true });
			}
		}
		return nodes;
	}

	/**
	 * @param parentNode - The parent in the markuplint AST, or `null` at the top
	 * @returns Whether it is a `template` element of the HTML namespace
	 */
	#isDirectChildOfHtmlTemplate(parentNode: MLASTParentNode | null): boolean {
		return (
			parentNode !== null &&
			parentNode.type === 'starttag' &&
			parentNode.nodeName.toLowerCase() === 'template' &&
			parentNode.namespace === html.NS.HTML
		);
	}

	/**
	 * Makes an element that has no start tag in the source: its `raw` is empty, and its position is where the previous
	 * sibling ends (or the end of the start tag of its parent), so that the source mapping of the real elements stays intact.
	 *
	 * Two kinds of element come here. One is an element that parse5 inserts implicitly, following the tree
	 * construction of the HTML Standard (`<html>`, `<head>`, `<body>`, `<tbody>`, `<colgroup>`, …), which has no
	 * `sourceCodeLocation`. The end tag of such an element that the source does have (`</body>` after an omitted
	 * `<body>`) is paired with it, as parse5 processed it (see `parseSource`).
	 *
	 * The other is an element that the parser makes again where a formatting element is misnested (`<p><a href><div>`:
	 * the `div` closes the `p`, and the `a` is made again inside the `div`), which has the location of the start tag
	 * that it repeats. It is in the tree that the HTML Standard builds, so it is in the tree here. It has no start tag
	 * to read, so it has no attributes: the `href` of the repeated `a` is on the first `a` only, and a rule that reads the
	 * attributes reports the first and not this one, as it would otherwise report each twice. What needs the attributes
	 * that it has in the DOM finds the first one by `MLASTElement#reconstructedFromUuid`. An end tag that closes it
	 * (`</i>` of `<b><i>x</b> y</i>`, where the `</b>` closes the first `i` and the parser makes it again for `y`) is
	 * its end tag, as parse5 records it.
	 *
	 * @see https://html.spec.whatwg.org/multipage/parsing.html#reconstruct-the-active-formatting-elements
	 *
	 * @param originNode - The element of parse5
	 * @param parentNode - The parent in the markuplint AST, or `null` at the top
	 * @param depth - The nesting depth
	 * @returns The element and its descendants
	 */
	#visitGhostElement(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		originNode: Node,
		parentNode: MLASTParentNode | null,
		depth: number,
	) {
		const afterNode =
			this.state.afterPosition.depth === depth
				? this.state.afterNode
					? getEndOfContent(this.state.afterNode)
					: this.state.afterPosition
				: parentNode
					? getEndPosition(parentNode.raw, parentNode.offset, parentNode.line, parentNode.col)
					: null;
		// `</br>` and `</p>` make an element where they are, whatever is before them
		const endTag = this.state.source?.getEndTagThatMakes(originNode);
		const { offset, line, col } = endTag
			? this.sliceFragment(endTag.startOffset, endTag.startOffset)
			: { offset: afterNode?.endOffset ?? 0, line: afterNode?.endLine ?? 0, col: afterNode?.endCol ?? 0 };

		const childNodes = 'childNodes' in originNode ? originNode.childNodes : [];

		return this.#visitElementOf(
			originNode,
			{
				raw: '',
				offset,
				line,
				col,
				depth,
				parentNode,
				nodeName: originNode.nodeName,
			},
			childNodes,
			{
				createEndTagToken: () => {
					const endTagLoc = findEndTag(originNode, this.state.source, this.rawCode);
					if (!endTagLoc) {
						return null;
					}
					return {
						...this.sliceFragment(endTagLoc.startOffset, endTagLoc.endOffset),
						depth,
						parentNode,
					};
				},
			},
		);
	}

	afterNodeize(siblings: readonly MLASTNodeTreeItem[], parentNode: MLASTParentNode | null, depth: number) {
		const after = super.afterNodeize(siblings, parentNode, depth);

		const prevNode = after.siblings.at(-1) ?? after.ancestors.findLast(n => n.depth === depth);
		if (prevNode) {
			const endPos = getEndPosition(prevNode.raw, prevNode.offset, prevNode.line, prevNode.col);
			this.state.afterPosition = {
				...endPos,
				depth,
			};
			this.state.afterNode = prevNode;
		}

		return after;
	}

	/**
	 * The text of the tree has no tag in it: the tokenizer tells which `<b>` of the source is one, and where the tags
	 * are is recorded (see `SourceRecordingParser`). So a text is never searched for tags (`</p>` in `<noframes></p>` is
	 * text), and what is between two nodes is read from the record.
	 *
	 * @param token - The text and its parent
	 * @param options - `Parser` gives `researchTags` for what is between two nodes
	 * @returns The text node, or the nodes of what is between two nodes
	 */
	visitText(token: ChildToken, options?: { readonly researchTags?: boolean }) {
		return options?.researchTags ? this.#visitGap(token) : super.visitText(token);
	}

	/**
	 * Reads a part of the source that no node of the tree is made from: the tags and the doctypes that the tree
	 * construction ignored, and the characters that it dropped (the white space before `<html>`).
	 *
	 * @param token - The part of the source, and the parent of the node after it
	 * @returns The nodes
	 */
	#visitGap(token: ChildToken): readonly MLASTNodeTreeItem[] {
		const end = token.offset + token.raw.length;
		const nodes: MLASTNodeTreeItem[] = [];
		let offset = token.offset;
		const pushText = (textEnd: number) => {
			if (offset < textEnd) {
				nodes.push(
					...super.visitText({
						...this.sliceFragment(offset, textEnd),
						depth: token.depth,
						parentNode: token.parentNode,
					}),
				);
			}
		};
		for (const tag of this.state.ignoredTags) {
			if (tag.startOffset < offset) {
				continue;
			}
			if (tag.startOffset >= end) {
				break;
			}
			pushText(tag.startOffset);
			nodes.push(...this.#visitIgnoredTag(tag));
			offset = tag.endOffset;
		}
		pushText(end);
		return nodes;
	}

	/**
	 * A tag that the source ends in goes on to the end of the source for the tokenizer: a quotation mark that is not
	 * closed takes every tag after it. The end tags in it are nodes of their own, so that a slip in one tag does not
	 * hide where the elements around it were to end. Their `kind` is `text`: they are characters of the tag, and none
	 * that closes nothing.
	 *
	 * A `frame` and a `frameset` at the top of a fragment have no node: the fragment is a part of a page, and they are
	 * elements of it when the page has it in a `frameset`, or in the place of the `body`.
	 *
	 * An end tag that closes an element in another branch than the end tag of the element does is one of that element.
	 *
	 * @param tag - A tag or a doctype that the tree construction ignored
	 * @returns Its node, and the nodes of the end tags in it
	 */
	#visitIgnoredTag(tag: IgnoredTag): readonly MLASTNodeTreeItem[] {
		const element = tag.closes && this.state.elements.get(tag.closes);
		if (element) {
			return this.#markOrphans(
				this.visitEndTagOfBranch(this.sliceFragment(tag.startOffset, tag.endOffset), element),
			);
		}
		if (
			this.state.isFragment &&
			tag.writtenIn === null &&
			/^<\/?frame(?:set)?[\s/>]/i.test(this.rawCode.slice(tag.startOffset, tag.endOffset))
		) {
			return [];
		}
		// A parser of a language can make a block of an element (`<template x-for>` of Alpine.js)
		const node = tag.writtenIn && this.state.nodes.get(tag.writtenIn);
		const parentNode = node?.type === 'starttag' || node?.type === 'psblock' ? node : null;
		const place = { parentNode, depth: parentNode ? parentNode.depth + 1 : this.state.rootDepth };
		const token = { ...this.sliceFragment(tag.startOffset, tag.endOffset), ...place };
		if (tag.isCut) {
			const parts = this.parseCodeFragment(token, { inPlacedText: true });
			if (parts.every(part => part.type !== 'starttag')) {
				return parts.flatMap((part, i) =>
					i === 0
						? this.visitInvalid({ ...part, ...place }, tag.kind, { isUnclosed: true })
						: this.visitInvalid({ ...part, ...place }, 'text'),
				);
			}
		}
		return this.visitInvalid(token, tag.kind, { isUnclosed: tag.isCut });
	}

	visitSpreadAttr() {
		return null;
	}

	/**
	 * `Parser` asks this of an end tag that it finds in source that it searches for tags, which is only what a tag that
	 * the source ends in has in it here (see `#visitIgnoredTag`): the tokenizer made no tag of it.
	 *
	 * @param _tag - The end tag
	 * @returns `false`
	 */
	isOwnedEndTag(_tag: MLASTTag): boolean {
		return false;
	}
}

/**
 * The end of what a node has in the source: that of its end tag, or else that of its last child. An element whose start
 * tag is omitted has nothing but its content, so one after it would start where it does.
 */
function getEndOfContent(node: MLASTNodeTreeItem): ReturnType<typeof getEndPosition> {
	let last = node;
	for (;;) {
		const next: MLASTNodeTreeItem | undefined =
			last.type === 'starttag' ? (last.pairNode ?? last.childNodes.at(-1)) : undefined;
		if (!next || next.offset < last.offset) {
			return getEndPosition(last.raw, last.offset, last.line, last.col);
		}
		last = next;
	}
}

/**
 * The end tag of an element of parse5's tree: the one that parse5 recorded for it (`ElementLocation#endTag`), the one
 * recorded for an element inserted without a start tag, or the `</html>` after a frameset.
 *
 * @param node - An element of parse5's tree
 * @param source - What is recorded beside the tree
 * @param rawCode - The source
 * @returns The end tag, or null when the element has none
 */
function findEndTag(node: Node, source: ParsedSource | null, rawCode: string): SourceRange | null {
	const location = ('sourceCodeLocation' in node ? node.sourceCodeLocation : null) as {
		readonly endTag?: SourceRange;
	} | null;
	return location?.endTag ?? source?.getImplicitEndTag(node) ?? findHtmlEndTagAfterFrameset(rawCode, node);
}

/**
 * @param source - The tree, and what is recorded beside it
 * @param rawCode - The source
 * @returns The tags and the doctypes that no node of the tree is made from, in the order of the source
 */
function findIgnoredTags(source: ParsedSource, rawCode: string): readonly IgnoredTag[] {
	const owned = new Set<number>();
	/** The elements of which a document has one, whose end is recorded once (see `ImplicitEndTagParser`) */
	const endsOfDocument: { readonly node: Node; readonly offset: number }[] = [];
	const visit = (node: Node) => {
		const location = node.sourceCodeLocation;
		if (location && node.nodeName !== '#text') {
			owned.add(('startTag' in location ? location.startTag?.startOffset : null) ?? location.startOffset);
		}
		const endTag = findEndTag(node, source, rawCode);
		if (endTag) {
			owned.add(endTag.startOffset);
			if (ELEMENTS_OF_DOCUMENT.has(node.nodeName)) {
				endsOfDocument.push({ node, offset: endTag.startOffset });
			}
		}
		const children =
			'content' in node && node.content ? node.content.childNodes : 'childNodes' in node ? node.childNodes : [];
		for (const child of children) {
			visit(child);
		}
	};
	visit(source.root);
	return source.getIgnoredTags(owned).map(tag => {
		const [, name] = /^<\/([a-z]+)/i.exec(rawCode.slice(tag.startOffset, tag.endOffset)) ?? [];
		const end = endsOfDocument.find(
			({ node, offset }) =>
				node.nodeName === name?.toLowerCase() && source.areAlternatives(offset, tag.startOffset),
		);
		return { ...tag, closes: source.getElementClosedBy(tag.startOffset) ?? end?.node ?? null };
	});
}

/**
 * Default singleton instance of the HTML parser.
 */
export const parser = new HtmlParser();
