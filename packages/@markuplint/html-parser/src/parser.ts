import type { Node, SourceRange } from './types.js';
import type { MLASTNodeTreeItem, MLASTParentNode, MLASTParseError, MLASTTag, NamespaceURI } from '@markuplint/ml-ast';
import type { ChildToken, ParseOptions, ParserOptions } from '@markuplint/parser-utils';
import type { ParserError as Parse5ParserError } from 'parse5';

import { Parser } from '@markuplint/parser-utils';
import { html } from 'parse5';

import { findHtmlEndTagAfterFrameset } from './find-html-end-tag-after-frameset.js';
import { parseWithImplicitEndTags } from './implicit-end-tags.js';
import { isDocumentFragment } from './is-document-fragment.js';
import { isProcessingInstructionAt } from './processing-instruction.js';
import {
	OriginalNames,
	optimizeStartsHeadTagOrBodyTagResume,
	optimizeStartsHeadTagOrBodyTagSetup,
} from './optimize-starts-head-or-body.js';
import { getEndPosition } from '@markuplint/parser-utils/location';

type State = {
	/** The names of the `<head>` and `<body>` tags, when the code starts with one of them */
	originalNames: OriginalNames | null;
	/** The offsets of the start tags that an element of this parse was made from. */
	startTagOffsets: Set<number>;
	/** Reads the end tag that parse5 processed for an element it inserted without a start tag (set by `tokenize`). */
	implicitEndTag: ((node: Node) => SourceRange | null) | null;
	/** The offsets of the end tags that an element of parse5's tree owns (set by `tokenize`). */
	ownedEndTagOffsets: Set<number>;
	afterPosition: {
		endOffset: number;
		endLine: number;
		endCol: number;
		depth: number;
	};
};

/**
 * The elements of the HTML namespace whose content the tokenizer reads as text (`style`, `script` and `xmp` are in
 * `rawTextElements` instead).
 */
const TEXT_ONLY_ELEMENTS: ReadonlySet<string> = new Set([
	'iframe',
	'noembed',
	'noframes',
	'plaintext',
	'textarea',
	'title',
]);

type ExtendsOptions = Pick<ParserOptions, 'ignoreTags' | 'markupInCode' | 'maskChar'>;

/**
 * Parser implementation for standard HTML, built on top of parse5.
 * Handles document and fragment parsing, ghost elements (omitted tags),
 * and optimizations for `<head>` / `<body>` tag handling.
 */
export class HtmlParser extends Parser<Node, State> {
	/**
	 * `xmp` is RAWTEXT in HTML, so its content must not be re-tokenized as
	 * markup; a literal `</head>` there is plain text (#4180). It is listed here
	 * rather than in the `Parser` default because Vue/Svelte/JSX treat
	 * `Xmp`/`xmp` as an ordinary element whose children are parsed.
	 *
	 * @see https://html.spec.whatwg.org/multipage/parsing.html#rawtext-state
	 */
	constructor(options?: ExtendsOptions) {
		super(
			// parse5 takes a leading BOM for text (so `<html><head><body>` open implicitly)
			{ ...options, rawTextElements: ['style', 'script', 'xmp'], leadingBom: 'mask' },
			{
				originalNames: null,
				startTagOffsets: new Set(),
				implicitEndTag: null,
				ownedEndTagOffsets: new Set(),
				afterPosition: {
					endOffset: 0,
					endLine: 1,
					endCol: 1,
					depth: 0,
				},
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
	 * with `<head>`, `<meta>`, `<title>`, etc. Template-engine parsers that
	 * delegate embedded HTML chunks to a private `HtmlParser` instance
	 * (e.g. `@markuplint/markdown-parser`, `@markuplint/pug-parser`)
	 * hard-set `'fragment'` on the embedded
	 * call because the host syntax owns the document boundary; users cannot
	 * override that.
	 *
	 * The collected `parseErrors` are consumed by `@markuplint/ml-core`,
	 * which reports them as violations with `ruleId: 'parse-error'`.
	 */
	tokenize(options?: ParseOptions): { ast: Node[]; isFragment: boolean; parseErrors: readonly MLASTParseError[] } {
		const mode = options?.documentMode ?? 'auto';
		const isFragment = mode === 'document' ? false : mode === 'fragment' ? true : isDocumentFragment(this.rawCode);
		const collected: MLASTParseError[] = [];
		const rawCode = this.rawCode;
		const writtenCode = this.state.originalNames?.restore(rawCode, 0) ?? rawCode;
		const { root: doc, getImplicitEndTag } = parseWithImplicitEndTags(rawCode, isFragment, {
			scriptingEnabled: false,
			sourceCodeLocationInfo: true,
			onParseError(error: Parse5ParserError) {
				// A processing instruction is not a parse error in the Standard, which parse5 does not know
				if (
					error.code === 'unexpected-question-mark-instead-of-tag-name' &&
					isProcessingInstructionAt(rawCode, error.startOffset)
				) {
					return;
				}
				const startOffset = error.startOffset;
				const endOffset = error.endOffset;
				collected.push({
					code: error.code,
					startOffset,
					startLine: error.startLine,
					startCol: error.startCol,
					endOffset,
					endLine: error.endLine,
					endCol: error.endCol,
					raw: extractRawForParseError(writtenCode, startOffset, endOffset),
				});
			},
		});
		this.state.implicitEndTag = getImplicitEndTag;
		this.state.ownedEndTagOffsets = collectEndTagOffsets(doc, getImplicitEndTag, rawCode);
		const childNodes = doc.childNodes;

		return {
			ast: childNodes,
			isFragment,
			parseErrors: collected,
		};
	}

	beforeParse(rawCode: string, options?: ParseOptions) {
		rawCode = super.beforeParse(rawCode, options);
		const { code, heads, bodies } = optimizeStartsHeadTagOrBodyTagSetup(rawCode);
		if (heads.length + bodies.length > 0) {
			this.state.originalNames = new OriginalNames(rawCode);
		}
		if (code) {
			return code;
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
	 * parse5 makes no node for a source that has only end tags that nothing opens (`</div></body>`, the last part of a
	 * page that is split into templates). `Parser` finds what the tree lacks in the gaps between nodes, and here there
	 * are none, so the whole source is read as a text, which `Parser` divides into these tags.
	 *
	 * A source with a start tag that has no place in a fragment (`<frame>`) has no node either, and keeps none: it would
	 * be left a text, whose `<` is not a character that the author forgot to escape.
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
		const text = this.visitText({ ...this.sliceFragment(0), depth: 0, parentNode: null });
		const exposed = super.afterFlattenNodes(text, options);
		return exposed.every(node => node.type === 'invalid') ? exposed : [];
	}

	afterParse(nodeList: readonly MLASTNodeTreeItem[], options?: ParseOptions) {
		nodeList = super.afterParse(nodeList, options);
		if (this.state.originalNames) {
			return optimizeStartsHeadTagOrBodyTagResume(this, nodeList, this.state.originalNames);
		}
		return nodeList;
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
				return this.visitText({
					...token,
					depth,
					parentNode,
				});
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

				return this.visitElement(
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
	 * `<body>`) is paired with it, as parse5 processed it (see `parseWithImplicitEndTags`).
	 *
	 * The other is an element that the parser makes again where a formatting element is misnested (`<p><a href><div>`:
	 * the `div` closes the `p`, and the `a` is made again inside the `div`), which has the location of the start tag
	 * that it repeats. It is in the tree that the HTML Standard builds, so it is in the tree here. It has no start tag
	 * to read, so it has no attributes: the `href` of the repeated `a` is on the first `a` only, and a rule that reads the
	 * attributes reports the first and not this one, as it would otherwise report each twice. An end tag that closes it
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
				? this.state.afterPosition
				: parentNode
					? getEndPosition(parentNode.raw, parentNode.offset, parentNode.line, parentNode.col)
					: null;
		const offset = afterNode?.endOffset ?? 0;
		const line = afterNode?.endLine ?? 0;
		const col = afterNode?.endCol ?? 0;

		const childNodes = 'childNodes' in originNode ? originNode.childNodes : [];

		return this.visitElement(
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
					const endTagLoc = findEndTag(originNode, this.state.implicitEndTag, this.rawCode);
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
		}

		return after;
	}

	/**
	 * The tokenizer emits no tags in the content of these elements (up to the end tag of the element itself, which
	 * is not in the text), so `</p>` in `<noframes></p></noframes>` is a part of the text. Searching the text for tags
	 * would split it into an end tag node, which `Parser` then turns into an `#invalid` node and
	 * `no-orphaned-end-tag` reports.
	 *
	 * `rawTextElements` does not serve here: it drops the children of the element, and the text of `title` and
	 * `textarea` is needed (character references in RCDATA are not decoded on that path, see
	 * `Parser#parseCodeFragment`). `style`, `script` and `xmp` are listed there for their own reasons.
	 *
	 * Only the HTML namespace: `title` in `<svg>` is an ordinary element whose content is markup.
	 *
	 * @see https://html.spec.whatwg.org/multipage/parsing.html#generic-raw-text-element-parsing-algorithm
	 * @see https://html.spec.whatwg.org/multipage/parsing.html#generic-rcdata-element-parsing-algorithm
	 * @see https://html.spec.whatwg.org/multipage/parsing.html#parsing-main-inbody (`plaintext` switches the tokenizer to the PLAINTEXT state)
	 *
	 * @param token - The text and its parent
	 * @returns The text node, or the nodes that the text holds when it is searched for tags
	 */
	visitText(token: ChildToken) {
		const parent = token.parentNode;
		const isTextOnly =
			parent?.type === 'starttag' &&
			parent.namespace === html.NS.HTML &&
			TEXT_ONLY_ELEMENTS.has(parent.nodeName.toLowerCase());
		return super.visitText(token, {
			researchTags: !isTextOnly,
			invalidTagAsText: true,
		});
	}

	visitSpreadAttr() {
		return null;
	}

	/**
	 * An end tag in a text is one that an element of parse5's tree owns when its offset is that of the end tag that
	 * parse5 recorded for an element: parse5 merges the text on both sides of an end tag that it processes without
	 * closing anything into one text (`a</html>b`), and the end tag is already the element's.
	 *
	 * @param tag - An end tag found in the content of a text
	 * @returns `true` if an element of the tree owns it
	 */
	isOwnedEndTag(tag: MLASTTag): boolean {
		return this.state.ownedEndTagOffsets.has(tag.offset);
	}
}

/**
 * The end tag of an element of parse5's tree: the one that parse5 recorded for it (`ElementLocation#endTag`), the one
 * recorded for an element inserted without a start tag, or the `</html>` after a frameset.
 *
 * @param node - An element of parse5's tree
 * @param getImplicitEndTag - Reads the end tag recorded for an element inserted without a start tag
 * @param rawCode - The source
 * @returns The end tag, or null when the element has none
 */
function findEndTag(
	node: Node,
	getImplicitEndTag: ((node: Node) => SourceRange | null) | null,
	rawCode: string,
): SourceRange | null {
	const location = ('sourceCodeLocation' in node ? node.sourceCodeLocation : null) as {
		readonly endTag?: SourceRange;
	} | null;
	return location?.endTag ?? getImplicitEndTag?.(node) ?? findHtmlEndTagAfterFrameset(rawCode, node);
}

/**
 * @param root - The root of parse5's tree
 * @param getImplicitEndTag - Reads the end tag recorded for an element inserted without a start tag
 * @param rawCode - The source
 * @returns The offsets of the end tags that the elements of the tree own
 */
function collectEndTagOffsets(
	root: Node,
	getImplicitEndTag: (node: Node) => SourceRange | null,
	rawCode: string,
): Set<number> {
	const offsets = new Set<number>();
	const visit = (node: Node) => {
		const endTag = findEndTag(node, getImplicitEndTag, rawCode);
		if (endTag) {
			offsets.add(endTag.startOffset);
		}
		const children =
			'content' in node && node.content ? node.content.childNodes : 'childNodes' in node ? node.childNodes : [];
		for (const child of children) {
			visit(child);
		}
	};
	visit(root);
	return offsets;
}

/**
 * Default singleton instance of the HTML parser.
 */
export const parser = new HtmlParser();

/**
 * parse5 frequently reports parse errors at zero-width positions
 * (e.g., `duplicate-attribute` fires at the `=` between the attribute name
 * and its value, not over the name itself). A bare `rawCode.slice(start, end)`
 * on these positions yields the empty string, which leaves the reporter with
 * no excerpt to show the user.
 *
 * If the span is empty, fall back to the **token-shaped** substring around
 * `startOffset` — the run of non-whitespace, non-`<>"'/=` characters that
 * sits at that position. This is a best-effort heuristic: it surfaces the
 * attribute name, tag-name fragment, or character-reference body that
 * triggered the error, without claiming any specific spec semantics.
 *
 * Capped at 32 chars so a runaway slice (e.g., on `unexpected-null-character`
 * pointing into a long text node) does not bloat reporter output.
 */
export function extractRawForParseError(rawCode: string, startOffset: number, endOffset: number): string {
	if (endOffset > startOffset) {
		return rawCode.slice(startOffset, endOffset);
	}
	let begin = startOffset;
	while (begin > 0 && !/[\s<>"'/=&]/.test(rawCode[begin - 1] ?? '')) {
		begin--;
	}
	let end = startOffset;
	const max = Math.min(rawCode.length, startOffset + 32);
	while (end < max && !/[\s<>"'/=&]/.test(rawCode[end] ?? '')) {
		end++;
	}
	return rawCode.slice(begin, end);
}
