import type { RawContent } from './raw-content-parser.js';
import type { AstroRoot, Node } from './to-nodes.js';
import type {
	NamespaceURI,
	MLASTChildNode,
	MLASTElement,
	MLASTNodeTreeItem,
	MLASTParentNode,
	MLASTPreprocessorSpecificBlock,
	MLASTTextPiece,
} from '@markuplint/ml-ast';
import type { ChildToken, ParseOptions, RenderedValues, Token } from '@markuplint/parser-utils';

import {
	AttrState,
	Parser,
	ParserError,
	getNamespace,
	inferFragmentNamespace,
	readRenderedText,
	renameAsHTMLParser,
} from '@markuplint/parser-utils';

import { astroParse } from './astro-parser.js';
import { detectBlockBehavior } from './detect-block-behavior.js';
import { ASTRO_LITERAL_VALUES } from './literal-values.js';
import { RawContentParser, hasRawHtml, isRawElement } from './raw-content-parser.js';
import { extractSpreadAttribute, splitTemplateLiteralAttribute } from './spread-attr.js';
import { expressionOf, toNodes } from './to-nodes.js';

/**
 * What Astro renders of a value (`renderChild` of its runtime): each item of a list, and nothing for a value that is
 * false, but for `0`. So `true` is a word, and `false` is nothing.
 *
 * @see https://github.com/withastro/astro/blob/main/packages/runtime/src/internal/server/render/any.ts
 */
const RENDERED_VALUES: RenderedValues = { shownBooleans: [true], rendersItems: true };

/** A name of a member of a variable, which the compiler takes for a component when it starts with an ASCII letter */
const MEMBER_EXPRESSION = /^[A-Za-z][$\p{ID_Continue}]*(?:\.[$_\p{ID_Start}][$\p{ID_Continue}]*)+$/u;

/**
 * The text that a part of an expression renders: the pieces that are written in it, with something that is not told
 * on each side, as the rest of the expression is in another block.
 *
 * @param pieces - What the whole expression renders, with the positions of the source
 * @param start - Where the part starts
 * @param end - Where it ends
 * @returns The pieces counted from `start`, or `undefined` when the part has none
 */
function readPartOf(
	pieces: MLASTPreprocessorSpecificBlock['renderedText'],
	start: number,
	end: number,
): MLASTPreprocessorSpecificBlock['renderedText'] {
	const inPart = pieces?.flatMap(piece => (piece && piece.start >= start && piece.end <= end ? [piece] : []));
	return inPart?.length ? [null, ...inPart.map(piece => shift(piece, start)), null] : undefined;
}

/**
 * Whether the code in the braces is an element itself, or the elements and texts that are written side by side
 * (`{<b /> x}`), which is read as those of the template
 *
 * @param expression - The code, as a node of ESTree
 */
function isMarkup(expression: unknown) {
	const { type } = expression as { readonly type?: string };
	return type === 'JSXElement' || type === 'JSXFragment';
}

/** Whether the node is a part of the code of an expression */
function isCode(node: Node) {
	return node.type === 'text' && !node.isMarkup;
}

function isFragmentName(name: string) {
	return name === 'Fragment' || name === 'slot';
}

function shift({ text, start, end }: MLASTTextPiece, offset: number): MLASTTextPiece {
	return { text, start: start - offset, end: end - offset };
}

/**
 * Parser implementation for Astro component templates.
 * Extends the base Parser to handle Astro-specific syntax including frontmatter blocks,
 * expression containers (`{}`), component/element/fragment types, Astro directives
 * (e.g., `class:list`, `set:html`), and shorthand attributes.
 *
 * When forward-porting a fix from the `v4` branch, beware the `Token` field
 * rename: v4 uses `startOffset` / `startLine` / `startCol` where this branch
 * uses `offset` / `line` / `col` (also in AST properties asserted in spec
 * files). The build surfaces mismatches as `TS2339`.
 */
class AstroParser extends Parser<Node> {
	constructor() {
		super({
			// Astro requires explicit closing tags like XML.
			endTagType: 'xml',
			// Accepts both HTML void elements and XML-style self-closing (`<Component />`).
			selfCloseType: 'html+xml',
			spaceInSelfClosing: true,
			commentsInTag: true,
			// Distinguishes components (`<MyComp>`) from HTML elements (`<div>`).
			tagNameCaseSensitive: true,
			// A value in `{…}` is JavaScript
			attrExpressionLanguage: 'javascript',
			literalValues: ASTRO_LITERAL_VALUES,
			// The compiler of Astro 7 (`@astrojs/compiler-rs`) writes an HTML element into an HTML string (the first of
			// two attributes of one name), and passes the attributes of a component and of a custom element as a props
			// object to `$$renderComponent`, where a later key replaces an earlier one
			// @see https://github.com/withastro/compiler-rs/blob/main/crates/astro_codegen/src/printer/components.rs
			componentDuplicateAttrPrecedence: 'last',
			// and the string values of those props as written, with no character reference decoded (the Go compiler of
			// Astro 5 and earlier decoded them)
			componentAttrValueDecoding: 'none',
			// `<slot />` is replaced with the children that the page or the layout passes to the component,
			// not the HTML `slot` element of a shadow tree
			// @see https://docs.astro.build/en/basics/astro-components/#slots
			slotElement: 'framework',
			// `compressHTML: 'jsx'`, the default of Astro 7. Whatever a project of its own tells, the parser reads a file
			// by it
			// @see https://docs.astro.build/en/reference/configuration-reference/#compresshtml
			textReading: 'astro',
		});
	}

	/** The comments of JavaScript of the source, those of the front matter and of the attributes included */
	#comments: NonNullable<AstroRoot['comments']> = [];

	/** The nodes of the comments that the expressions have, which `afterParse` adds to the list */
	#commentNodes: MLASTNodeTreeItem[] = [];

	/** Reads what the elements with `is:raw` have */
	readonly #rawContentParser = new RawContentParser();

	/** The elements with `is:raw` that have `<` in their content, whose nodes `afterParse` adds to the list */
	#rawContents: RawContent[] = [];

	tokenize() {
		const root = astroParse(this.rawCode);
		// The parser object is reused, so this is set again by every `tokenize`
		this.#comments = root.comments ?? [];
		this.#commentNodes = [];
		this.#rawContents = [];
		return {
			ast: toNodes(root),
			isFragment: true,
		};
	}

	/**
	 * Keeps the nodes of the comments of an expression, except those in an element of it, which are of its tags and of
	 * its own content. As in JSX, a comment is a node of the document and not of the block, so that the text that the
	 * block stands in goes on past it.
	 */
	#readCommentsOf(expression: Extract<Node, { readonly type: 'expression' }>, offset: number, endOffset: number) {
		const comments = this.#comments
			.filter(
				({ start, end }) =>
					start >= offset &&
					end <= endOffset &&
					// The text between the elements of the code is not one of them
					!expression.children.some(
						child => child.type === 'element' && child.start <= start && end <= child.end,
					),
			)
			.flatMap(({ start, end }) =>
				this.visitComment(
					{ ...this.sliceFragment(start, end), depth: 0, parentNode: null },
					{ isBogus: false },
				),
			);
		this.#commentNodes.push(...comments);
	}

	/**
	 * Converts an Astro AST node into markuplint node tree items.
	 * Handles frontmatter, doctype, text, comment, component/element/fragment,
	 * and expression nodes.
	 *
	 * @param originNode - The Astro AST node to convert
	 * @param parentNode - The parent node in the markuplint tree, or null for root nodes
	 * @param depth - The nesting depth of the node
	 * @returns An array of markuplint node tree items
	 */
	nodeize(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		originNode: Node,
		parentNode: MLASTParentNode | null,
		depth: number,
	) {
		const offset = originNode.start;
		const endOffset = originNode.end;
		const token = this.sliceFragment(offset, endOffset);

		switch (originNode.type) {
			case 'frontmatter': {
				return this.visitPsBlock({
					...token,
					depth,
					parentNode,
					nodeName: 'Frontmatter',
					isFragment: false,
					renderedText: [],
				});
			}
			case 'doctype': {
				return this.visitDoctype({
					...token,
					depth,
					parentNode,
					name: originNode.value,
					publicId: '',
					systemId: '',
				});
			}
			case 'text': {
				// The code around the elements of an expression is no text
				if (parentNode?.type === 'psblock' && !originNode.isMarkup) {
					return [];
				}
				return this.visitText({
					...token,
					depth,
					parentNode,
				});
			}
			case 'comment': {
				return this.visitComment({
					...token,
					depth,
					parentNode,
				});
			}
			case 'element': {
				return this.visitElement(
					{
						...token,
						depth,
						parentNode,
					},
					originNode.children,
					{
						overwriteProps: {
							...getSlotTarget(originNode, parentNode),
							// What is beside it does not tell what it is
							...(originNode.isBundled ? { namespace: getNamespace(null, parentNode) } : {}),
						},
					},
				);
			}
			case 'expression': {
				const firstChild = originNode.children.at(0);
				const lastChild = originNode.children.at(-1);

				let startExpressionRaw = token.raw;
				let startExpressionStartLine = token.line;
				let startExpressionStartCol = token.col;

				const nodes: MLASTNodeTreeItem[] = [];

				let closeExpressionLocation: Token | null = null;

				if (firstChild && lastChild && firstChild !== lastChild) {
					// The code before the first element is a text, unless it is `{` alone. So is the code after the last one.
					const startExpressionEndOffset = isCode(firstChild) ? firstChild.end : firstChild.start;
					const startExpressionLocation = this.sliceFragment(offset, startExpressionEndOffset);

					startExpressionRaw = startExpressionLocation.raw;
					startExpressionStartLine = startExpressionLocation.line;
					startExpressionStartCol = startExpressionLocation.col;

					closeExpressionLocation = this.sliceFragment(
						isCode(lastChild) ? lastChild.start : lastChild.end,
						endOffset,
					);
				}

				const blockBehavior = detectBlockBehavior(startExpressionRaw);
				const slotTarget = getSlotTarget(originNode, parentNode);
				const expression = expressionOf(originNode);
				// The positions are those of the source
				const pieces = readRenderedText(expression, this.rawCode, 0, RENDERED_VALUES);
				// The code around the elements of the expression is in two blocks, each of which has the strings in its
				// part. What is markup itself renders what is written in it and no string of the code
				const openingText = isMarkup(expression)
					? []
					: closeExpressionLocation
						? readPartOf(pieces, offset, offset + startExpressionRaw.length)
						: pieces?.map(piece => piece && shift(piece, offset));
				const closingText =
					closeExpressionLocation &&
					readPartOf(
						pieces,
						closeExpressionLocation.offset,
						closeExpressionLocation.offset + closeExpressionLocation.raw.length,
					);

				nodes.push(
					...this.visitPsBlock(
						{
							raw: startExpressionRaw,
							offset,
							line: startExpressionStartLine,
							col: startExpressionStartCol,
							depth,
							parentNode,
							nodeName: 'MustacheTag',
							isFragment: true,
							rendersChildNodes: originNode.rendersChildNodes,
							...(originNode.rendersOnlyElements ? { rendersUnknownElement: false } : {}),
							...(openingText ? { renderedText: openingText } : {}),
							...slotTarget,
						},
						originNode.children,
						blockBehavior,
					),
					...(closeExpressionLocation
						? this.visitPsBlock(
								{
									...closeExpressionLocation,
									depth,
									parentNode,
									nodeName: 'MustacheTag',
									isFragment: false,
									// What is after an element of the expression may be a text (`{a ? <b /> : name}`)
									renderedText: closingText || (originNode.rendersOnlyElements ? [] : [null]),
									...slotTarget,
								},
								[],
								blockBehavior
									? {
											type: 'end',
											expression: closeExpressionLocation.raw,
										}
									: undefined,
							)
						: []),
				);
				this.#readCommentsOf(originNode, offset, endOffset);

				return nodes;
			}
			default: {
				return [];
			}
		}
	}

	/**
	 * Astro writes HTML, and what a component renders is written where it is used, so its own source tells no more of the
	 * namespace than the names in it.
	 */
	detectFragmentNamespace(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		nodes: readonly Node[],
	): NamespaceURI | null {
		return inferFragmentNamespace(this.#getElementNames(nodes));
	}

	/** The names of the elements that are rendered side by side, without the components */
	*#getElementNames(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		nodes: readonly Node[],
	): Generator<string, void> {
		for (const node of nodes) {
			if (node.type === 'expression') {
				yield* this.#getElementNames(node.children);
			}
			if (node.type !== 'element' || node.isBundled) {
				continue;
			}
			// An `a` is of HTML or of SVG as what is in it is
			if (node.name === undefined || node.name === 'a' || isFragmentName(node.name)) {
				yield* this.#getElementNames(node.children);
			} else if (this.detectElementType(node.name) !== 'authored') {
				yield node.isImageOfHTML ? 'img' : node.name;
			}
		}
	}

	afterFlattenNodes(nodeList: readonly MLASTNodeTreeItem[]) {
		return super.afterFlattenNodes(nodeList, {
			exposeInvalidNode: false,
		});
	}

	afterParse(nodeList: readonly MLASTNodeTreeItem[], options?: ParseOptions) {
		// The comment nodes and the nodes of `is:raw` are in the source that a block or an element has, so that nothing
		// before this step may see them: the gaps between nodes are read for white space, and a text is trimmed where the
		// next node starts
		// The content of an element with `is:raw` is one text so far, which its nodes of HTML take the place of
		const replaced = new Set<string>();
		for (const { element, nodes } of this.#rawContents) {
			for (const child of element.childNodes) {
				replaced.add(child.uuid);
			}
			Object.assign(element, {
				childNodes: nodes.filter(
					(node): node is MLASTChildNode => node.type !== 'endtag' && node.parentNodeUuid === element.uuid,
				),
			});
		}
		const added = [...this.#commentNodes, ...this.#rawContents.flatMap(({ nodes }) => nodes)];
		return super.afterParse(
			[...nodeList.filter(node => !replaced.has(node.uuid)), ...added].toSorted((a, b) => a.offset - b.offset),
			options,
		);
	}

	/**
	 * Visits an element token by first parsing the raw HTML fragment to extract
	 * the start tag, then delegating to the base visitElement with Astro-specific
	 * options including nameless fragment support.
	 *
	 * This hands the entire element source (including body and end tag) to
	 * `parseCodeFragment()`. Raw-text safety for `<script>` and `<style>`
	 * bodies is owned by parser-utils' `parseCodeFragment()` (its
	 * `rawTextElements` handling per HTML LS 13.2.5.1); without it, HTML-like
	 * substrings in a script body (e.g. a regex matching a `<br>` tag) would
	 * be re-tokenized as tags and throw `Invalid tag syntax` (#3825). If that
	 * regression reappears, the fix belongs in parser-utils, not here.
	 *
	 * @see https://github.com/markuplint/markuplint/issues/3825
	 * @see https://html.spec.whatwg.org/multipage/syntax.html#cdata-rcdata-restrictions
	 *
	 * @param token - The child token representing the element
	 * @param childNodes - The child Astro AST nodes within the element
	 * @param options - Only `overwriteProps` is read: the rest is told by the markup of the element
	 * @returns An array of markuplint node tree items
	 */
	visitElement(
		token: ChildToken,
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		childNodes: readonly Node[],
		options?: Parameters<Parser<Node>['visitElement']>[2],
	): readonly MLASTNodeTreeItem[] {
		const parsedNodes = this.parseCodeFragment(token, {
			// https://docs.astro.build/en/basics/astro-syntax/#fragments
			namelessFragment: true,
			// The compiler ends what `is:raw` has at the first end tag of the element
			isRawText: isRawElement,
		});

		const startTagNode = parsedNodes.at(0);

		if (!startTagNode || startTagNode.type !== 'starttag') {
			throw new ParserError('Not found start tag', startTagNode ?? token);
		}

		const nodes = super.visitElement({ ...startTagNode, parentNode: token.parentNode }, childNodes, {
			// https://docs.astro.build/en/basics/astro-syntax/#fragments
			namelessFragment: true,
			// Astro renders no element for `<Fragment>`, and `<slot>` is replaced with what is passed to it
			// @see https://docs.astro.build/en/basics/astro-syntax/#fragments
			// @see https://docs.astro.build/en/basics/astro-components/#slots
			overwriteProps: {
				...(isFragmentName(startTagNode.nodeName) ? { isFragment: true } : {}),
				...options?.overwriteProps,
			},
			createEndTagToken: () => {
				if (startTagNode.tagCloseChar.startsWith('/')) {
					return null;
				}

				const endTagNode = parsedNodes.at(-1);

				if (endTagNode?.type !== 'endtag') {
					return null;
				}

				return { ...endTagNode, parentNode: endTagNode.parentNode ?? null };
			},
		});

		const element = nodes.find(node => node.type === 'starttag' && node.offset === startTagNode.offset);
		const endTag = parsedNodes.at(-1);
		if (element?.type === 'starttag' && endTag?.type === 'endtag') {
			this.#readRawContent(element, endTag.offset);
		}
		if (element?.type === 'starttag') {
			renameAsHTMLParser(element);
		}

		return nodes;
	}

	/**
	 * Keeps what an element with `is:raw` has as nodes of HTML (see {@link RawContentParser}). An element that has no
	 * `<` in it has nothing to read.
	 */
	#readRawContent(element: MLASTElement, end: number) {
		if (!hasRawHtml(element)) {
			return;
		}
		const start = element.offset + element.raw.length;
		const content = this.rawCode.slice(start, end);
		if (!content.includes('<')) {
			return;
		}
		const { nodes, parseErrors } = this.#rawContentParser.read(element, content, this.sliceFragment(start, end));
		this.accumulateParseErrors(parseErrors);
		this.#rawContents.push({ element, nodes });
	}

	/**
	 * Visits child nodes and verifies that no sibling nodes with differing
	 * hierarchy levels are produced. Throws a ParserError if unexpected
	 * sibling nodes are discovered.
	 *
	 * @param children - The child Astro AST nodes to visit
	 * @param parentNode - The parent node in the markuplint tree
	 * @returns An empty array (all children are attached via the visitor)
	 */
	visitChildren(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		children: readonly Node[],
		parentNode: MLASTParentNode | null,
	): never[] {
		const siblings = super.visitChildren(children, parentNode);
		if (siblings.length > 0) {
			throw new ParserError('Discovered child nodes with differing hierarchy levels', siblings[0]!);
		}
		return [];
	}

	/**
	 * Visits an attribute token, handling Astro-specific syntax including
	 * curly-brace expression values, shorthand attributes (`{name}`),
	 * spread attributes (`{...expr}`, including TypeScript and nested
	 * expressions, see #3856; root cause originally reported as #3824),
	 * and template directives (e.g., `class:list`, `set:html`).
	 *
	 * @param token - The token representing the attribute
	 * @returns The parsed attribute node with Astro-specific metadata
	 */
	visitAttr(token: Token) {
		// The spread pre-pass MUST run before `super.visitAttr()`: falling
		// through to the base path routes the token through the espree-based
		// `safeScriptParser`, which reproduces the truncation and
		// `Invalid tag syntax` failures of #3824 / #3856.
		const spreadHit = extractSpreadAttribute(token.raw);
		if (spreadHit) {
			let spreadLine = token.line;
			let spreadCol = token.col;
			for (const c of spreadHit.leadingSpace) {
				if (c === '\n') {
					spreadLine++;
					spreadCol = 1;
				} else {
					spreadCol++;
				}
			}
			const spread = super.visitSpreadAttr({
				raw: spreadHit.spreadRaw,
				offset: token.offset + spreadHit.leadingSpace.length,
				line: spreadLine,
				col: spreadCol,
			});
			// `extractSpreadAttribute` already validates the `{...EXPR}` shape
			// so `super.visitSpreadAttr` is expected to return a node here.
			// Falling through to the generic attr path is a defensive safeguard
			// against future shape changes in the parent class.
			if (spread) {
				return spreadHit.leftover ? { ...spread, __rightText: spreadHit.leftover } : spread;
			}
		}

		const templateLiteralAttr = this.#visitTemplateLiteralAttr(token);
		const attr =
			templateLiteralAttr ??
			super.visitAttr(token, {
				quoteSet: [
					{ start: '"', end: '"', type: 'string' },
					{ start: "'", end: "'", type: 'string' },
					{ start: '{', end: '}', type: 'script' },
				],
				startState:
					// is shorthand attribute
					token.raw.trim().startsWith('{') ? AttrState.BeforeValue : AttrState.BeforeName,
			});

		if (attr.type === 'spread') {
			return attr;
		}

		const isDynamicValue = templateLiteralAttr !== null || attr.startQuote.raw === '{' || undefined;

		let potentialName: string | undefined;
		let isDirective: true | undefined;

		if (isDynamicValue && attr.name.raw === '') {
			potentialName = attr.value.raw;
		}

		/**
		 * Detects Template Directive
		 *
		 * `class:` is special-cased with `potentialName: 'class'` so markuplint
		 * rules for the standard `class` attribute still apply to `class:list`.
		 * Every other `prefix:name` pattern gets `isDirective: true`, which
		 * tells markuplint it is framework-specific and must not be validated
		 * as a standard HTML attribute.
		 *
		 * @see https://docs.astro.build/en/reference/directives-reference/
		 */
		// The compiler merges `class:list` with a `class` of the element into one attribute, whichever comes first
		let isDuplicatable = attr.isDuplicatable;
		let isInnerHTML: true | undefined;
		let isTextContent: true | undefined;
		const [, directive, directiveName] = attr.name.raw.match(/^([^:]+):([^:]+)$/) ?? [];
		if (directive) {
			const lowerCaseDirectiveName = directive.toLowerCase();
			/**
			 * `set:html` injects a string of HTML as the children of the element, which the template does not show.
			 *
			 * > Injects an HTML string into an element, similar to setting el.innerHTML.
			 *
			 * @see https://docs.astro.build/en/reference/directives-reference/#sethtml
			 */
			if (lowerCaseDirectiveName === 'set' && directiveName?.toLowerCase() === 'html') {
				isInnerHTML = true;
			}
			/**
			 * `set:text` injects a text as the children of the element, which the template does not show.
			 *
			 * > Injects a text string into an element, similar to setting el.innerText.
			 *
			 * @see https://docs.astro.build/en/reference/directives-reference/#settext
			 */
			if (lowerCaseDirectiveName === 'set' && directiveName?.toLowerCase() === 'text') {
				isTextContent = true;
			}
			switch (lowerCaseDirectiveName) {
				case 'class': {
					potentialName = lowerCaseDirectiveName;
					isDuplicatable = true;
					break;
				}
				default: {
					isDirective = true;
				}
			}
		}

		return {
			...attr,
			isDynamicValue,
			isDirective,
			isDuplicatable,
			potentialName,
			...(isInnerHTML ? { isInnerHTML } : {}),
			...(isTextContent ? { isTextContent } : {}),
		};
	}

	/**
	 * Visits an attribute whose value is a template literal (`` class=`a ${b}` ``), which the compiler reads to its end:
	 * white space, `>` and quotes are a part of it. The backticks belong to the value, as it is code and they are not quotes
	 * around it.
	 *
	 * @param token - The token representing the attribute
	 * @returns The attribute, or `null` when its value is not a template literal
	 */
	#visitTemplateLiteralAttr(token: Token) {
		const split = splitTemplateLiteralAttribute(token.raw);
		if (!split) {
			return null;
		}
		const { head, literal, leftover } = split;
		// A value without quotes ends at white space, so the literal is put in the place of an empty one
		const attr = super.visitAttr({ ...token, raw: `${head}\`\`` });
		if (attr.type === 'spread') {
			return null;
		}
		const { offset } = attr.value;
		const endOffset = offset + literal.length;
		return {
			...attr,
			...this.sliceFragment(attr.offset, endOffset),
			value: this.createToken(this.sliceFragment(offset, endOffset)),
			endQuote: this.createToken(this.sliceFragment(endOffset, endOffset)),
			...(leftover ? { __rightText: leftover } : {}),
		};
	}

	detectElementType(nodeName: string) {
		return super.detectElementType(nodeName, (name: string) => this.isComponentName(name));
	}

	/**
	 * A variable used as a tag must be capitalized in Astro, or be a member of one (`<motion.div>`, `<ui.Item>`), as the
	 * compiler of Astro takes them. It writes a name with a `-` to the page as a tag, capitalized or not.
	 *
	 * > Variable names must be capitalized. For example, use `Element`, not `element`.
	 * > Otherwise, Astro will try to render your variable name as a literal HTML tag.
	 *
	 * @see https://docs.astro.build/en/reference/astro-syntax/#dynamic-tags
	 * @param name - A tag name as written, case kept
	 * @returns Whether the name is a component's
	 */
	isComponentName(name: string): boolean {
		if (name.includes('-')) {
			return false;
		}
		return name.includes('.') ? MEMBER_EXPRESSION.test(name) : /^[A-Z]/.test(name);
	}
}

/**
 * A `slot` attribute passes the element to a slot only when it is written directly in a component, or in an expression
 * that is, and the expression then has a target as well. A `<Fragment>` is no component: it has no slot to name.
 */
function getSlotTarget(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	{ slotTarget }: Extract<Node, { readonly type: 'element' | 'expression' }>,
	parentNode: MLASTParentNode | null,
): Pick<MLASTElement, 'slotTarget'> {
	const isInComponent =
		parentNode?.type === 'psblock'
			? parentNode.slotTarget !== undefined
			: parentNode?.elementType === 'authored' && !parentNode.isFragment;
	return isInComponent && slotTarget !== undefined ? { slotTarget } : {};
}

export const parser = new AstroParser();
