import type {
	IgnoreTag,
	SelfCloseType,
	Token,
	ChildToken,
	QuoteSet,
	ParseOptions,
	ParserOptions,
	Tokenized,
	ValueType,
	IgnoreBlock,
	TagNameWithBlock,
	ValueName,
} from './types.js';
import type {
	AttrNameRoute,
	DuplicateAttrPrecedence,
	AttrValueDecoding,
	IntegrationPoints,
	EndTagType,
	ExpressionLanguage,
	MLASTDocument,
	MLASTParentNode,
	MLParser,
	ParserAuthoredElementNameDistinguishing,
	MLASTElement,
	MLASTElementCloseTag,
	MLASTFlatStatement,
	MLASTToken,
	MLASTNodeTreeItem,
	MLASTTag,
	MLASTText,
	MLASTDoctype,
	MLASTComment,
	MLASTAttr,
	MLASTChildNode,
	MLASTSpreadAttr,
	MLASTPreprocessorSpecificBlock,
	ElementType,
	MLASTInvalid,
	Walker,
	MLASTHTMLAttr,
	MLASTBlockBehavior,
	MLASTParseError,
	NamespaceURI,
	LiteralValueDeclaration,
	TextReading,
} from '@markuplint/ml-ast';

import { randomUUID } from 'node:crypto';
import { isVoidElement as detectVoidElement } from '@markuplint/ml-spec';

import { attrTokenizer } from './attr-tokenizer.js';
import { defaultSpaces } from './const.js';
import { domLog, PerformanceTimer } from './debug.js';
import { isComponentName } from './decision.js';
import { detectElementType } from './detect-element-type.js';
import { AttrState, TagState } from './enums.js';
import { getEndCol, getEndLine } from './get-location.js';
import { CharQueue } from './char-queue.js';
import { ChildList } from './child-list.js';
import { BlockIndex, ignoreBlock, restoreNode } from './ignore-block.js';
import { findFlatStatements } from './flat-statements.js';
import { ignoreFrontMatter } from './ignore-front-matter.js';
import { ParserError } from './parser-error.js';
import { PositionFinder } from './position-finder.js';
import { readErrorPosition } from './read-error-position.js';
import { shiftPositions } from './shift-leading-bom.js';
import { sortNodes } from './sort-nodes.js';
import { wrapGivenContent } from './wrap-given-content.js';
import { getChildNamespace, getEncoding, getNamespace } from './get-namespace.js';
import { decodeEntities, hasText, isFatalError, UnexpectedCallError } from '@markuplint/shared';

const timer = new PerformanceTimer();

/** U+FEFF as the first character of a source: a byte order mark, not content. */
const BOM = '\uFEFF';

/**
 * Whether the code of a parse starts the source: no offset places it inside a
 * larger one (an embedded block). `offsetLine` and `offsetColumn` are 1-based, so
 * 1 is no offset.
 */
function startsAtDocumentHead(options?: ParseOptions): boolean {
	return (options?.offsetOffset ?? 0) <= 0 && (options?.offsetLine ?? 1) <= 1 && (options?.offsetColumn ?? 1) <= 1;
}

/**
 * Abstract base class for all markuplint parsers. Provides the core parsing pipeline
 * including tokenization, tree traversal, node flattening, and error handling.
 * Subclasses implement `nodeize` to convert language-specific AST nodes into the
 * markuplint AST format. One whose parser gives the final list of nodes overrides
 * `traverse` instead (`@markuplint/jsx-parser`).
 *
 * When adding framework support, choose the lightest extension that fits:
 *
 * - **Spec-only package** (`ExtendedSpec`, no parser) when the framework is
 *   valid HTML plus extra attributes.
 * - **`HtmlParser` subclass** (from `@markuplint/html-parser`) configuring
 *   only `ignoreTags` when the syntax is HTML with embedded template
 *   expressions (EJS, ERB, Liquid, Mustache, Nunjucks, PHP, Smarty, and
 *   tagged template literals, whose blocks `IgnoreTag.findBlocks` gives) — the
 *   expressions are masked before HTML parsing and restored as `psblock`
 *   nodes, so no external parsing library is needed.
 * - **Direct `Parser` subclass** only when the document structure itself
 *   diverges from HTML (JSX, Vue SFC, Svelte, Pug, Astro).
 *
 * A framework whose attribute values are code (`{…}`, `:x="…"`) says so for `@markuplint/ml-core`, which
 * reads a value that is nothing but a literal and renders it as the framework does (`aria-busy={true}`
 * is `aria-busy="true"`; `disabled={false}` is no attribute). The parser only records what is written
 * (`isDynamicValue`) and declares the language of that code (`attrExpressionLanguage`); a template language
 * that an HTML parser reads says it in a `DirectivePattern` of its spec (`expressionLanguage`). How the
 * framework renders is `literalValues` of its spec, or of its parser when it has no spec package.
 *
 * Direct subclasses should delegate tokenization to the framework's
 * established parser library rather than hand-rolling one, and those
 * libraries are chosen to span multiple major framework versions (e.g.
 * `vue-eslint-parser` covers both Vue 2 and Vue 3 template syntax) so the
 * parsers keep working across version ranges without frequent updates.
 *
 * A parser that finds code of another language in its source (an HTML block of Markdown, a template literal) has
 * it parsed by a parser of that language through {@link parseEmbedded}, which gives the positions in the source.
 *
 * A direct subclass also decides what happens to a leading BOM (`leadingBom` of
 * {@link ParserOptions}): `'mask'` when its tokenizer takes the BOM for content,
 * `'strip'` when the library strips it itself or reads a leading space as
 * meaning something, unset when it already ignores a BOM without moving any
 * position. Check it with a BOM-prefixed source, positions included.
 *
 * A parser for components that can be used in an `svg` overrides {@link detectFragmentNamespace}, as the source of one
 * does not tell what is around its roots, and {@link rendersElsewhere} where the language has other places of that kind
 * than what is given to a component. An element that has its name from a string (`<component is="p">`) is given to
 * {@link visitElement} with that name as `valueName`: what asks how the compiler reads the tag asks
 * `MLASTElement.writtenName`. A parser of a language whose markup the HTML parser of the browser reads as it is written
 * gives each element to {@link renameAsHTMLParser} once it has its children, as Pug and Astro do.
 *
 * @template Node - The language-specific AST node type produced by the tokenizer
 * @template State - An optional parser state type that persists across tokenization
 */
export abstract class Parser<Node extends {} = {}, State extends unknown = null> implements MLParser {
	readonly #booleanish: boolean = false;
	readonly #attrExpressionLanguage?: ExpressionLanguage;
	readonly #literalValues?: LiteralValueDeclaration;
	readonly #templateContent?: 'separate-tree' | 'in-place';
	readonly #slotElement: 'html' | 'framework' = 'html';
	readonly #hasChildrenProp: boolean = false;
	readonly #defaultState: State;
	readonly #endTagType: EndTagType = 'omittable';
	readonly #ignoreTags: readonly IgnoreTag[] = [];
	readonly #maskChar?: string;
	#tagNames: IgnoreBlock['tagNames'] | null = null;
	#blocks: BlockIndex | null = null;
	#flatStatements: readonly MLASTFlatStatement[] = [];
	#tagsOfStatements: ReadonlySet<number> = new Set();
	/** The offsets of the blocks whose code is read, and is no part of a statement that is not understood */
	#understoodBlocks: ReadonlySet<number> = new Set();
	readonly #tagNameCaseSensitive: boolean = false;
	readonly #componentNameVariants: boolean = false;
	readonly #attrNameCaseSensitive: boolean = false;
	readonly #attrNameRoute: AttrNameRoute = 'html-parser';
	readonly #duplicateAttrPrecedence: DuplicateAttrPrecedence = 'first';
	readonly #componentDuplicateAttrPrecedence: DuplicateAttrPrecedence | undefined;
	readonly #attrValueDecoding: AttrValueDecoding = 'html';
	readonly #componentAttrValueDecoding: AttrValueDecoding | undefined;
	readonly #textReading: TextReading = 'html';
	readonly #integrationPoints: IntegrationPoints = 'html';
	readonly #markupInCode: boolean = false;
	readonly #selfCloseType: SelfCloseType = 'html';
	readonly #spaceInSelfClosing: boolean = false;
	readonly #commentsInTag: boolean = false;
	readonly #spaceChars: readonly string[] = defaultSpaces;
	readonly #rawTextElements: readonly string[] = ['style', 'script'];
	readonly #leadingBom?: ParserOptions['leadingBom'];

	/**
	 * Buffer for parse errors collected from **embedded** parse() calls
	 * (e.g., Markdown's inline HTML blocks, Pug's raw HTML lines — these
	 * invoke a separate HtmlParser instance from inside `nodeize()`).
	 *
	 * Subclasses that delegate to an internal parser should push the
	 * resulting `parseErrors` onto this array via {@link Parser.accumulateParseErrors}.
	 * The base `parse()` merges them with the top-level tokenize result so
	 * the final `MLASTDocument.parseErrors` is complete.
	 *
	 * Reset when a `parse()` ends, whether it returned or threw.
	 */
	#embeddedParseErrors: MLASTParseError[] = [];
	/**
	 * Keyed by the original tag name (as authored in source) so a
	 * `tagNameCaseSensitive` parser that preserves casing reuses the same
	 * `RegExp` for every occurrence.
	 */
	readonly #rawTextCloseTagPatternCache = new Map<string, RegExp>();
	#authoredElementName?: ParserAuthoredElementNameDistinguishing;
	#originalRawCode = '';
	#rawCode = '';
	/** The positions in `#rawCode` */
	#positions = new PositionFinder('');
	readonly #childList = new ChildList();
	#defaultDepth = 0;
	/** Whether a `parse()` of this instance is running: the state that it holds is one document's. */
	#parsing = false;

	/**
	 * Whether `visitText` is searching a remnant: source that the language's tree does not cover, as opposed to a text
	 * that the language has placed (`parseCodeFragment`'s `inPlacedText`).
	 */
	#inRemnant = false;

	/**
	 * What {@link Parser.detectFragmentNamespace} has told of the elements directly in a node, or at the top of the document
	 * (`null`).
	 */
	readonly #fragmentNamespaces = new Map<MLASTParentNode | null, NamespaceURI | null>();
	#walkMethodSequentailPrevNode: MLASTNodeTreeItem | null = null;

	state: State;

	/**
	 * Creates a new Parser instance with the given options and initial state.
	 *
	 * @param options - Configuration options controlling tag handling, whitespace, and quoting behavior
	 * @param defaultState - The initial parser state, cloned and restored after each parse call
	 */
	constructor(options?: ParserOptions, defaultState?: State) {
		this.#booleanish = options?.booleanish ?? this.#booleanish;
		this.#attrExpressionLanguage = options?.attrExpressionLanguage ?? this.#attrExpressionLanguage;
		this.#literalValues = options?.literalValues ?? this.#literalValues;
		this.#templateContent = options?.templateContent ?? this.#templateContent;
		this.#slotElement = options?.slotElement ?? this.#slotElement;
		this.#hasChildrenProp = options?.hasChildrenProp ?? this.#hasChildrenProp;
		this.#endTagType = options?.endTagType ?? this.#endTagType;
		this.#ignoreTags = options?.ignoreTags ?? this.#ignoreTags;
		this.#maskChar = options?.maskChar ?? this.#maskChar;
		this.#tagNameCaseSensitive = options?.tagNameCaseSensitive ?? this.#tagNameCaseSensitive;
		this.#componentNameVariants = options?.componentNameVariants ?? this.#componentNameVariants;
		this.#attrNameCaseSensitive = options?.attrNameCaseSensitive ?? this.#attrNameCaseSensitive;
		this.#attrNameRoute = options?.attrNameRoute ?? this.#attrNameRoute;
		this.#duplicateAttrPrecedence = options?.duplicateAttrPrecedence ?? this.#duplicateAttrPrecedence;
		this.#componentDuplicateAttrPrecedence = options?.componentDuplicateAttrPrecedence;
		this.#attrValueDecoding = options?.attrValueDecoding ?? this.#attrValueDecoding;
		this.#componentAttrValueDecoding = options?.componentAttrValueDecoding;
		this.#textReading = options?.textReading ?? this.#textReading;
		this.#integrationPoints = options?.integrationPoints ?? this.#integrationPoints;
		this.#markupInCode = options?.markupInCode ?? this.#markupInCode;
		this.#selfCloseType = options?.selfCloseType ?? this.#selfCloseType;
		this.#spaceInSelfClosing = options?.spaceInSelfClosing ?? this.#spaceInSelfClosing;
		this.#commentsInTag = options?.commentsInTag ?? this.#commentsInTag;
		this.#spaceChars = options?.spaceChars ?? this.#spaceChars;
		this.#rawTextElements = options?.rawTextElements ?? this.#rawTextElements;
		this.#leadingBom = options?.leadingBom ?? this.#leadingBom;
		this.#defaultState = defaultState ?? (null as State);
		this.state = structuredClone(this.#defaultState);
	}

	/**
	 * The pattern used to distinguish authored (component) element names
	 * from native HTML elements, as specified by the parse options.
	 */
	get authoredElementName() {
		return this.#authoredElementName;
	}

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
	get booleanish(): boolean {
		return this.#booleanish;
	}

	/**
	 * The language of the code that an attribute value is written in when it is written as code.
	 * See {@link MLParser.attrExpressionLanguage}.
	 */
	get attrExpressionLanguage(): ExpressionLanguage | undefined {
		return this.#attrExpressionLanguage;
	}

	/**
	 * How the framework renders a literal in an attribute value, where it differs from the default
	 * of `@markuplint/ml-core`. See {@link MLParser.literalValues}.
	 */
	get literalValues(): LiteralValueDeclaration | undefined {
		return this.#literalValues;
	}

	/**
	 * Where the framework holds the children of a `template` element written without a directive.
	 * See {@link MLParser.templateContent}.
	 */
	get templateContent(): 'separate-tree' | 'in-place' | undefined {
		return this.#templateContent;
	}

	/**
	 * What the `slot` element is in the language of the parser. See {@link MLParser.slotElement}.
	 */
	get slotElement(): 'html' | 'framework' {
		return this.#slotElement;
	}

	/**
	 * Whether what is written in a component is its prop `children`. See {@link MLParser.hasChildrenProp}.
	 */
	get hasChildrenProp(): boolean {
		return this.#hasChildrenProp;
	}

	/**
	 * The end tag omittable type.
	 *
	 * - `"xml"`: Must need an end tag or must self-close
	 * - `"omittable"`: May omit
	 * - `"never"`: Never need
	 */
	get endTag(): EndTagType {
		return this.#endTagType;
	}

	/**
	 * The current raw source code being parsed, which may have been
	 * preprocessed (e.g., ignore blocks masked, front matter removed).
	 */
	get rawCode() {
		return this.#rawCode;
	}

	/**
	 * What the source has for the name of a tag that a block of a template language (`ignoreTags`) is in or directly
	 * after: `rawCode` has a mask there, from which the names of two tags cannot be told apart.
	 *
	 * @param offset - The offset of the tag in `rawCode`
	 * @returns The name, or `null` when the name of the tag has no block in it or directly after it
	 */
	getTagNameWithBlock(offset: number): TagNameWithBlock | null {
		return this.#tagNames?.get(offset) ?? null;
	}

	/**
	 * Whether a block of a template language (`ignoreTags`), of which `rawCode` has a mask only, is in a range.
	 *
	 * @param startOffset - Where the range starts in `rawCode`
	 * @param endOffset - Where the range ends in `rawCode`
	 * @returns `true` if a part of a block, or all of it, is there
	 */
	hasBlockIn(startOffset: number, endOffset: number): boolean {
		return (this.#blocks?.overlapping(startOffset, endOffset).length ?? 0) > 0;
	}

	/**
	 * The statements of the template language whose content is beside their tags (`MLASTDocument#flatStatements`), as
	 * `readStatements` of the `ignoreTags` reads them. A subclass can add to them the ones that it finds in its own tree,
	 * while the document is being parsed.
	 */
	get flatStatements(): readonly MLASTFlatStatement[] {
		return this.#flatStatements;
	}

	set flatStatements(statements: readonly MLASTFlatStatement[]) {
		this.#flatStatements = statements;
	}

	/**
	 * Whether tag names should be compared in a case-sensitive manner.
	 * When false (the default), tag name comparisons are case-insensitive (HTML behavior).
	 */
	get tagNameCaseSensitive() {
		return this.#tagNameCaseSensitive;
	}

	/**
	 * Whether a component is referred to by any spelling of its name (`<FooBar>`, `<fooBar>`
	 * and `<foo-bar>` are one component). Only Vue resolves a tag so; see
	 * {@link MLParser.componentNameVariants} in `@markuplint/ml-ast`.
	 */
	get componentNameVariants() {
		return this.#componentNameVariants;
	}

	/**
	 * Whether attribute names are case-sensitive in this language (JSX props such as
	 * `onClick`). Independent of {@link Parser.tagNameCaseSensitive}: Svelte and Astro
	 * distinguish components by tag-name case but lowercase or pass through HTML
	 * attribute names, so they leave this `false`.
	 */
	get attrNameCaseSensitive() {
		return this.#attrNameCaseSensitive;
	}

	/**
	 * How the name of an attribute gets into the DOM of the browser (see `AttrNameRoute`), which decides
	 * whether another spelling of the name is the same attribute. Independent of
	 * {@link Parser.attrNameCaseSensitive}, which is about the style rules: Vue sets its attributes through
	 * the DOM API, but its names are not JavaScript identifiers, so a template is still checked for the
	 * case of a name. The HTML parser of the browser by default.
	 */
	get attrNameRoute(): AttrNameRoute {
		return this.#attrNameRoute;
	}

	/**
	 * Which of two attributes written under one name the language keeps (see `DuplicateAttrPrecedence`).
	 * The first by default, as the HTML parser of the browser does.
	 */
	get duplicateAttrPrecedence(): DuplicateAttrPrecedence {
		return this.#duplicateAttrPrecedence;
	}

	/**
	 * Which of two attributes written under one name a component or a custom element gets (see
	 * `MLParser#componentDuplicateAttrPrecedence`). What `duplicateAttrPrecedence` says by default.
	 */
	get componentDuplicateAttrPrecedence(): DuplicateAttrPrecedence {
		return this.#componentDuplicateAttrPrecedence ?? this.#duplicateAttrPrecedence;
	}

	/**
	 * How the character references of an attribute value are decoded (see `AttrValueDecoding`). As the HTML
	 * tokenizer decodes them by default.
	 */
	get attrValueDecoding(): AttrValueDecoding {
		return this.#attrValueDecoding;
	}

	/**
	 * How the character references of an attribute value of a component or a custom element are decoded (see
	 * `MLParser#componentAttrValueDecoding`). What `attrValueDecoding` says by default.
	 */
	get componentAttrValueDecoding(): AttrValueDecoding {
		return this.#componentAttrValueDecoding ?? this.#attrValueDecoding;
	}

	/**
	 * How the text between the tags is read (see `TextReading`). As the HTML tokenizer reads it by default.
	 */
	get textReading(): TextReading {
		return this.#textReading;
	}

	/**
	 * Which integration points of SVG and MathML the language follows (see `IntegrationPoints`). Those of the HTML
	 * parser by default.
	 */
	get integrationPoints(): IntegrationPoints {
		return this.#integrationPoints;
	}

	/**
	 * Whether a file of the language is code that holds its markup in pieces (see `MLParser#markupInCode`). It is not by
	 * default.
	 */
	get markupInCode(): boolean {
		return this.#markupInCode;
	}

	/**
	 * Tokenizes the raw source code into language-specific AST nodes.
	 * Subclasses should override this method to provide actual tokenization logic.
	 *
	 * @param options - Parse options controlling offset, depth, and other parse-time settings
	 * @returns The tokenized result containing the AST node array and fragment flag
	 */
	tokenize(options?: ParseOptions): Tokenized<Node, State> {
		return {
			ast: [],
			isFragment: false,
		};
	}

	/**
	 * Hook called before parsing begins, allowing subclasses to preprocess
	 * the raw source code. The default implementation prepends offset spaces
	 * based on the parse options.
	 *
	 * Overrides must call `super.beforeParse()` first: the offset spaces
	 * prepended here are removed again by {@link Parser.afterParse}, and the
	 * two hooks must stay symmetric or position reporting for embedded code
	 * fragments (e.g., an HTML block of Markdown) breaks.
	 *
	 * A leading BOM is handled after this hook (`leadingBom` of {@link ParserOptions}),
	 * and only if the returned code still starts with it: an override that moves or
	 * drops it turns that handling off.
	 *
	 * @param rawCode - The raw source code about to be parsed
	 * @param options - Parse options that may specify offset positioning
	 * @returns The preprocessed source code to be used for tokenization
	 */
	beforeParse(rawCode: string, options?: ParseOptions) {
		const spaces = this.#createOffsetSpaces(options);
		return spaces + rawCode;
	}

	/**
	 * Parses raw source code through the full pipeline: preprocessing, tokenization,
	 * traversal, flattening, ignore-block restoration, and post-processing.
	 * Returns the complete markuplint AST document.
	 *
	 * A leading U+FEFF (BOM) is not part of the document: the HTML Standard skips it
	 * before tokenization, so a parser that handed it on would see text before the
	 * doctype (parse5 then opens `<html><head><body>` implicitly) and a Svelte
	 * template would be counted from the character after it. A parser that sets
	 * `leadingBom` (see {@link ParserOptions}) has it replaced with one space
	 * (`'mask'`), or taken away while the positions are moved one character later
	 * afterwards (`'strip'`), so that every offset still points into the source that
	 * `fix` edits; the returned `raw` keeps it. Code that starts at an offset (an
	 * embedded block) does not start a document, and its U+FEFF is a character like
	 * any other. The BOM is handled after {@link Parser.beforeParse}, and only if that
	 * hook left it first.
	 *
	 * @param rawCode - The raw source code to parse
	 * @param options - Parse options controlling offsets, depth, front matter, and authored element names
	 * @returns The parsed AST document containing the node list and fragment flag
	 * @see https://html.spec.whatwg.org/multipage/parsing.html#the-input-byte-stream
	 * > A leading Byte Order Mark (BOM) causes the character encoding argument to be ignored and will itself be skipped.
	 */
	parse(rawCode: string, options?: ParseOptions): MLASTDocument {
		if (this.#parsing) {
			throw new UnexpectedCallError(
				'Parser#parse was called while the same instance is parsing: an embedded document is parsed by another instance',
			);
		}
		this.#parsing = true;
		let strippedBom = false;
		try {
			// Initialize raw code
			this.#setRawCode(rawCode, rawCode);

			timer.push('beforeParse');
			const beforeParsedCode = this.beforeParse(this.rawCode, options);

			// Override raw code
			const bom =
				this.#leadingBom && startsAtDocumentHead(options) && beforeParsedCode.startsWith(BOM)
					? this.#leadingBom
					: null;
			const masked = bom === 'mask';
			strippedBom = bom === 'strip';
			this.#setRawCode(bom ? (masked ? ' ' : '') + beforeParsedCode.slice(BOM.length) : beforeParsedCode);

			this.#authoredElementName = options?.authoredElementName;

			let frontMatter: string | null = null;
			// Code that starts at an offset is not the head of a source, where front matter is
			if (options?.ignoreFrontMatter && startsAtDocumentHead(options)) {
				timer.push('ignoreFrontMatter');
				// The masked BOM is part of the front matter's raw, not of what it is looked for in
				const fm = ignoreFrontMatter(masked ? this.rawCode.slice(BOM.length) : this.rawCode);
				this.#setRawCode(masked ? ' ' + fm.code : fm.code);
				frontMatter = fm.frontMatter == null || !masked ? fm.frontMatter : BOM + fm.frontMatter;
			}

			timer.push('ignoreBlock');
			const blocks = ignoreBlock(this.rawCode, this.#ignoreTags, this.#maskChar);
			this.#setRawCode(blocks.replaced);
			this.#tagNames = blocks.tagNames ?? null;
			this.#blocks = new BlockIndex(blocks.stack);
			const { statements, tagsOfStatements, undecidedBlocks, given } = findFlatStatements(
				blocks.source,
				blocks.stack.map(({ type, index, startTag, taggedCode, endTag }) => ({
					startOffset: index,
					endOffset: index + startTag.length + taggedCode.length + (endTag?.length ?? 0),
					events: this.#ignoreTags.find(tag => tag.type === type)?.readStatements?.(taggedCode) ?? [],
					isComment: type.endsWith('-comment'),
				})),
			);
			this.#flatStatements = statements;
			this.#tagsOfStatements = tagsOfStatements;
			this.#understoodBlocks = new Set(
				blocks.stack
					.filter(
						({ type, index }) =>
							!undecidedBlocks.has(index) &&
							this.#ignoreTags.find(tag => tag.type === type)?.readStatements,
					)
					.map(({ index }) => index),
			);

			timer.push('tokenize');
			const tokenized = this.tokenize(options);
			const ast = tokenized.ast;
			const isFragment = tokenized.isFragment;
			// The mask of a block is not in the source
			const parseErrors =
				blocks.stack.length > 0
					? tokenized.parseErrors?.map(error => ({
							...error,
							raw: blocks.source.slice(error.startOffset, error.endOffset),
						}))
					: tokenized.parseErrors;

			this.#defaultDepth = options?.depth ?? this.#defaultDepth;

			timer.push('traverse');
			const traversed = this.traverse(ast, null, this.#defaultDepth);

			timer.push('afterTraverse');
			const nodeTree = this.afterTraverse([...traversed.childNodes, ...traversed.siblings]);

			timer.push('flattenNodes');
			let nodeList = this.flattenNodes(nodeTree);

			timer.push('afterFlattenNodes');
			nodeList = this.afterFlattenNodes(nodeList);

			timer.push('restoreNode');
			nodeList = restoreNode(this, nodeList, { ...blocks, tagsOfStatements }, false);

			timer.push('afterParse');
			nodeList = this.afterParse(nodeList, options);

			if (frontMatter) {
				timer.push('frontMatter');
				// It is white space in the text that the document starts with
				const { offset, line, col } = this.sliceFragment(frontMatter.length);
				let newNodeList = this.#removeOffsetSpaces(nodeList, {
					offsetOffset: offset,
					offsetLine: line,
					offsetColumn: col,
				});
				let raw = frontMatter;
				const index = newNodeList.findIndex(node => node.raw !== '');
				const firstNode = newNodeList[index];
				// White space alone between it and the first tag is no text of the document
				if (firstNode?.type === 'text' && !hasText(firstNode.raw)) {
					raw += firstNode.raw;
					if (firstNode.parentNode) {
						this.#removeChildren(firstNode.parentNode, new Set([firstNode]));
					}
					newNodeList = newNodeList.toSpliced(index, 1);
				}
				const token = this.sliceFragment(0, raw.length);
				const fmNode = this.visitPsBlock({
					...token,
					depth: 0,
					parentNode: null,
					raw,
					nodeName: 'front-matter',
					isFragment: false,
					renderedText: [],
				})[0];
				if (!fmNode) {
					throw new ParserError('Unexpected front matter', firstNode ?? token);
				}
				nodeList = [fmNode, ...newNodeList];
			}

			// The steps before it, those of a subclass included, read the tree that the source has
			timer.push('wrapGivenContent');
			nodeList = wrapGivenContent(nodeList, given, token => this.createToken(token));

			timer.push('removeCircularRefs');
			// Remove circular object references (parentNodeUuid/pairNodeUuid are already set)
			for (const node of nodeList) {
				const n = node as any;
				delete n.parentNode;
				delete n.pairNode;
				if (node.type === 'psblock' && this.#understoodBlocks.has(node.offset)) {
					const isTag = this.#tagsOfStatements.has(node.offset);
					n.renderedText ??= isTag ? [] : [null];
					if (isTag) {
						n.rendersNothing = true;
					}
				}
			}

			timer.log();
			domLog(nodeList);

			// Merge top-level tokenizer parseErrors with any parseErrors
			// pushed by embedded parser delegations (Markdown / Pug HTML
			// regions). The merged list is a copy: #reset() replaces the buffer when the parse ends.
			const embeddedErrors = this.embeddedParseErrors;
			const mergedParseErrors: readonly MLASTParseError[] | undefined =
				parseErrors || embeddedErrors.length > 0 ? [...(parseErrors ?? []), ...embeddedErrors] : undefined;

			if (strippedBom) {
				// Everything above counted from the character after the BOM
				shiftPositions([nodeList, mergedParseErrors], BOM.length);
				this.#flatStatements = this.#flatStatements.map(({ branches }) => ({
					branches: branches.map(branch => ({
						...branch,
						startOffset: branch.startOffset + BOM.length,
						endOffset: branch.endOffset + BOM.length,
					})),
				}));
			}

			return {
				raw: rawCode,
				nodeList,
				isFragment,
				...(mergedParseErrors && mergedParseErrors.length > 0 ? { parseErrors: mergedParseErrors } : {}),
				...(this.#flatStatements.length > 0 ? { flatStatements: this.#flatStatements } : {}),
			};
		} catch (error) {
			const parserError = this.parseError(error);
			// Only the field is put back; the message that the library wrote is left as it is.
			// A column of `0` is a position that is not known.
			if (strippedBom && parserError.line === 1 && parserError.col > 0) {
				Object.assign(parserError, { col: parserError.col + BOM.length });
			}
			throw parserError;
		} finally {
			this.#parsing = false;
			this.#reset();
		}
	}

	/**
	 * Hook called after the main parse pipeline completes, allowing subclasses
	 * to perform final transformations on the node list. The default implementation
	 * removes any offset spaces that were prepended during preprocessing.
	 *
	 * Overrides must call `super.afterParse()` first: it is the counterpart of
	 * {@link Parser.beforeParse} and removes the offset spaces prepended there.
	 *
	 * @param nodeList - The fully parsed and flattened node list
	 * @param options - The parse options used for this parse invocation
	 * @returns The post-processed node list
	 */
	afterParse(nodeList: readonly MLASTNodeTreeItem[], options?: ParseOptions): readonly MLASTNodeTreeItem[] {
		return this.#removeOffsetSpaces(nodeList, options);
	}

	/**
	 * Makes a {@link ParserError} from whatever was thrown while a document was parsed.
	 *
	 * The position is what a library, or a parser of markuplint, has written on the error: the line as `line` or
	 * `lineNumber`, the column as `col` or `column`. A number that is not known is `0`. Override this method for a library
	 * that counts columns from 0, that uses other names, or that writes the line or the column alone: on Bun, and in Safari
	 * and Firefox, the other number may be one in the JavaScript code then.
	 *
	 * The text at the position is the `raw` of the error. Without it, the text is empty, which says that only the position is
	 * known: reports mark what is in it, so it must not be the whole document.
	 *
	 * @param error - What was thrown. It may be something other than an error
	 * @returns A ParserError with the stack and the position of the error. Its message starts with the name of the error
	 *   (`RangeError: …`)
	 */
	parseError(error: any): ParserError {
		return new ParserError(error, {
			...readErrorPosition(error),
			raw: error?.raw,
			stack: error?.stack,
		});
	}

	/**
	 * Recursively traverses language-specific AST nodes by calling `nodeize` on each,
	 * filtering duplicates, and separating child nodes from ancestor-level siblings.
	 *
	 * @param originNodes - The language-specific AST nodes to traverse
	 * @param parentNode - The parent markuplint AST node, or null for top-level nodes
	 * @param depth - The current nesting depth in the tree
	 * @returns An object containing `childNodes` at the current depth and `siblings` that belong to ancestor levels
	 */
	traverse(
		originNodes: readonly Node[],
		parentNode: MLASTParentNode | null = null,
		depth: number,
	): {
		childNodes: readonly MLASTChildNode[];
		siblings: readonly MLASTNodeTreeItem[];
	} {
		if (originNodes.length === 0) {
			return {
				childNodes: [],
				siblings: [],
			};
		}

		this.#readFragmentNamespace(originNodes, parentNode);

		const childNodes: MLASTChildNode[] = [];
		const siblings: MLASTNodeTreeItem[] = [];

		const existence = new Set<string>();

		for (const originNode of originNodes) {
			timer.push('nodeize');
			const nodes = this.nodeize(originNode, parentNode, depth);

			const filteredNodes: MLASTNodeTreeItem[] = [];
			for (const node of nodes) {
				// An element that the source has no start tag of is one of its own: `</p></p>` makes two at one offset
				if (node.type === 'starttag' && node.raw === '') {
					filteredNodes.push(node);
					continue;
				}
				// Remove duplicated nodes
				const id = `${node.offset}:${node.offset + node.raw.length}:${node.nodeName}:${node.type}:${node.raw}`;
				if (existence.has(id)) {
					continue;
				}
				existence.add(id);
				filteredNodes.push(node);
			}

			timer.push('afterNodeize');
			const after = this.afterNodeize(filteredNodes, parentNode, depth);

			childNodes.push(...after.siblings);
			siblings.push(...after.ancestors);
		}

		return {
			childNodes,
			siblings,
		};
	}

	/**
	 * Tells the namespace of siblings that are written where the source does not tell what is around them: at the top of a
	 * component, or in what is given to another one. {@link traverse} asks before it reads the siblings, since what an
	 * element has in it depends on its namespace (the text of a `style` of SVG is a node).
	 *
	 * The base parser does not infer, and the siblings are of HTML then, as in an HTML document.
	 *
	 * @param nodes - The siblings
	 * @param parentNode - The node that they are directly in, or `null` at the top of the document
	 * @returns The namespace, or `null` for that of the siblings around `parentNode`, when these tell nothing. `undefined` in a
	 *   language that has no components of its own
	 */
	// eslint-disable-next-line @typescript-eslint/no-unused-vars
	detectFragmentNamespace(
		nodes: readonly Node[],
		parentNode: MLASTParentNode | null,
	): NamespaceURI | null | undefined {
		return undefined;
	}

	/**
	 * Whether what is written in a node is rendered in a place that the source does not tell, as what is given to a
	 * component is.
	 *
	 * @param node - An element or a block
	 * @returns `true` when the source does not tell where it is rendered
	 */
	rendersElsewhere(node: MLASTParentNode): boolean {
		return (
			node.type === 'starttag' &&
			node.elementType === 'authored' &&
			!node.isFragment &&
			// An element whose name code gives is still where it is written
			node.partialName === undefined
		);
	}

	/**
	 * Whether what is written in a node is rendered in the place of the node: a block, a fragment, and a `template` that the
	 * framework renders away.
	 */
	#isRenderedAway(node: MLASTParentNode): boolean {
		return (
			!this.rendersElsewhere(node) && (node.type === 'psblock' || node.isFragment || node.renderedAway === true)
		);
	}

	#readFragmentNamespace(nodes: readonly Node[], parentNode: MLASTParentNode | null) {
		let around = parentNode;
		while (around && this.#isRenderedAway(around)) {
			around = around.parentNode ?? null;
		}
		if (around && !this.rendersElsewhere(around)) {
			return;
		}
		// A component that is written in an `svg` is taken to render there what it is given
		while (around && (this.rendersElsewhere(around) || this.#isRenderedAway(around))) {
			around = around.parentNode ?? null;
		}
		if (around && getNamespace(null, around, this.#integrationPoints) !== 'http://www.w3.org/1999/xhtml') {
			return;
		}
		const namespace = this.detectFragmentNamespace(nodes, parentNode);
		if (namespace !== undefined) {
			this.#fragmentNamespaces.set(parentNode, namespace);
		}
	}

	/**
	 * The namespace of an element, as {@link getNamespace} tells it, but for one in a fragment whose namespace is known
	 * from what is written in it ({@link detectFragmentNamespace}).
	 */
	#getNamespace(name: string | null, parentNode: MLASTParentNode | null): NamespaceURI {
		let holder = parentNode;
		while (this.#fragmentNamespaces.size > 0) {
			const namespace = this.#fragmentNamespaces.get(holder);
			if (namespace) {
				const entered = getNamespace(name, null);
				return entered === 'http://www.w3.org/1999/xhtml' ? namespace : entered;
			}
			if (!holder || !this.#isRenderedAway(holder)) {
				break;
			}
			holder = holder.parentNode ?? null;
		}
		return getNamespace(name, parentNode, this.#integrationPoints);
	}

	/**
	 * Hook called after traversal completes, used to sort the resulting node tree
	 * by source position. Subclasses may override for custom post-traversal logic.
	 *
	 * @param nodeTree - The unsorted node tree produced by traversal
	 * @returns The node tree sorted by source position
	 */
	afterTraverse(nodeTree: readonly MLASTNodeTreeItem[]): readonly MLASTNodeTreeItem[] {
		return nodeTree.toSorted(sortNodes);
	}

	/**
	 * Converts a single language-specific AST node into one or more markuplint AST nodes.
	 * Subclasses must override this method to provide actual node conversion logic
	 * using visitor methods like `visitElement`, `visitText`, `visitComment`, etc.
	 *
	 * @param originNode - The language-specific AST node to convert
	 * @param parentNode - The parent markuplint AST node, or null for top-level nodes
	 * @param depth - The current nesting depth in the tree
	 * @returns An array of markuplint AST nodes produced from the origin node
	 */
	nodeize(originNode: Node, parentNode: MLASTParentNode | null, depth: number): readonly MLASTNodeTreeItem[] {
		return [];
	}

	/**
	 * Post-processes the nodes produced by `nodeize`, separating them into siblings
	 * at the current depth and ancestors that belong to a shallower depth level.
	 * Doctype nodes at depth 0 are promoted to ancestors.
	 *
	 * @param siblings - The nodes produced by `nodeize` for a single origin node
	 * @param parentNode - The parent markuplint AST node, or null for top-level nodes
	 * @param depth - The current nesting depth
	 * @returns An object with `siblings` at the current depth and `ancestors` at shallower depths
	 */
	afterNodeize(
		siblings: readonly MLASTNodeTreeItem[],
		parentNode: MLASTParentNode | null,
		depth: number,
	): {
		siblings: MLASTChildNode[];
		ancestors: MLASTNodeTreeItem[];
	} {
		const newSiblings: MLASTChildNode[] = [];
		const ancestors: MLASTNodeTreeItem[] = [];

		for (const sibling of siblings) {
			if (sibling.type === 'doctype') {
				if (sibling.depth === 0) {
					ancestors.push(sibling);
					continue;
				}
				throw new ParserError('Unexpected doctype', sibling);
			}

			if (sibling.depth === depth) {
				newSiblings.push(sibling);
				continue;
			}

			if (sibling.depth < depth) {
				ancestors.push(sibling);
				continue;
			}
		}

		return {
			siblings: newSiblings,
			ancestors,
		};
	}

	/**
	 * Flattens a hierarchical node tree into a flat, sorted list by walking
	 * the tree depth-first and removing duplicated nodes.
	 *
	 * @param nodeTree - The hierarchical node tree to flatten
	 * @returns A flat array of all nodes in source order
	 */
	flattenNodes(nodeTree: readonly MLASTNodeTreeItem[]): readonly MLASTNodeTreeItem[] {
		return this.#arrayize(nodeTree);
	}

	/**
	 * Post-processes the flattened node list by exposing remnant whitespace and
	 * invalid nodes between known nodes, converting orphan end tags to bogus markers,
	 * concatenating adjacent text nodes, and trimming overlapping text.
	 *
	 * @param nodeList - The flat node list to post-process
	 * @param options - Controls which post-processing steps are applied
	 * @returns The cleaned-up flat node list
	 */
	afterFlattenNodes(
		nodeList: readonly MLASTNodeTreeItem[],
		options?: {
			readonly exposeInvalidNode?: boolean;
			readonly exposeWhiteSpace?: boolean;
			readonly concatText?: boolean;
		},
	): readonly MLASTNodeTreeItem[] {
		const exposeInvalidNode = options?.exposeInvalidNode ?? true;
		const exposeWhiteSpace = options?.exposeWhiteSpace ?? true;
		const concatText = options?.concatText ?? true;

		nodeList = this.#exposeRemnantNodes(nodeList, exposeInvalidNode, exposeWhiteSpace);
		nodeList = this.#orphanEndTagToBogusMark(nodeList);
		if (concatText) {
			nodeList = this.#concatText(nodeList);
		}
		nodeList = this.#trimText(nodeList);
		return nodeList;
	}

	/**
	 * Creates an AST doctype node from a token containing the doctype
	 * name, public ID, and system ID.
	 *
	 * @param token - The child token with doctype-specific properties
	 * @returns An array containing the single doctype AST node
	 */
	visitDoctype(
		token: ChildToken & {
			readonly name: string;
			readonly publicId: string;
			readonly systemId: string;
		},
	): readonly MLASTNodeTreeItem[] {
		timer.push('visitDoctype');
		const node: MLASTDoctype = {
			...token,
			...this.createToken(token),
			type: 'doctype',
			nodeName: '#doctype',
			parentNodeUuid: token.parentNode?.uuid ?? null,
		};
		return [node];
	}

	/**
	 * Creates an AST comment node from a token. Automatically detects whether
	 * the comment is a bogus comment (not starting with `<!--`).
	 *
	 * @param token - The child token containing the comment's raw text and position
	 * @param options - Optional settings to override the bogus detection
	 * @returns An array containing the single comment AST node
	 */
	visitComment(
		token: ChildToken,
		options?: {
			readonly isBogus?: boolean;
		},
	): readonly MLASTNodeTreeItem[] {
		timer.push('visitComment');
		const isBogus = options?.isBogus ?? !token.raw.startsWith('<!--');
		const node: MLASTComment = {
			...token,
			...this.createToken(token),
			type: 'comment',
			nodeName: '#comment',
			isBogus,
			parentNodeUuid: token.parentNode?.uuid ?? null,
		};
		return [node];
	}

	/**
	 * Creates AST text node(s) from a token. Optionally re-parses the text content
	 * to discover embedded HTML tags within it.
	 *
	 * @param token - The child token containing the text content and position
	 * @param options - Controls whether to search for embedded tags and how to handle invalid ones
	 * @returns An array of AST nodes; a single text node or multiple tag/text nodes if tags were found
	 */
	visitText(
		token: ChildToken,
		options?: {
			readonly researchTags?: boolean;
			readonly invalidTagAsText?: boolean;
		},
	): readonly MLASTNodeTreeItem[] {
		timer.push('visitText');
		const node: MLASTText = {
			...token,
			...this.createToken(token),
			type: 'text',
			nodeName: '#text',
			parentNodeUuid: token.parentNode?.uuid ?? null,
		};

		if (options?.researchTags) {
			const nodes = this.parseCodeFragment(token, { inPlacedText: !this.#inRemnant });
			const includedStartTags = nodes.some(node => node.type === 'starttag');

			// Handle invalid tags as text nodes
			if (options.invalidTagAsText && includedStartTags) {
				return [node];
			}

			return nodes;
		}

		return [node];
	}

	/**
	 * Creates an end tag of an element that another end tag closes in another branch of a statement of a template language, or
	 * that has none yet: `{if a}</div>{else}</div>{/if}`. A parser returns it from `visitText` as it does an invalid node.
	 *
	 * @param token - The end tag
	 * @param startTag - The element
	 * @returns An array containing the end tag
	 */
	visitEndTagOfBranch(token: Token, startTag: MLASTElement): readonly MLASTElementCloseTag[] {
		const parentNode = startTag.parentNode ?? null;
		const endTag = this.#parseEndTag({ ...token, depth: startTag.depth, parentNode }, false);
		Object.assign(endTag, {
			parentNode,
			parentNodeUuid: parentNode?.uuid ?? null,
			pairNode: startTag,
			pairNodeUuid: startTag.uuid,
		});
		if (startTag.pairNodeUuid === null) {
			Object.assign(startTag, { pairNode: endTag, pairNodeUuid: endTag.uuid });
		}
		return [endTag];
	}

	/**
	 * Creates a node of source that the language makes nothing of (`MLASTInvalid`). A parser that knows where such
	 * source is returns it from `visitText` when it is asked what is between two nodes (`researchTags`), with the element
	 * that the source is written in as its parent.
	 *
	 * @param token - The source and its parent
	 * @param kind - The kind of node that the source is written as
	 * @param options - Whether the source ends in the tag (`MLASTInvalid#isUnclosed`)
	 * @returns An array containing the single node
	 */
	visitInvalid(
		token: ChildToken,
		kind: NonNullable<MLASTInvalid['kind']>,
		options?: Pick<MLASTInvalid, 'isUnclosed'>,
	): readonly MLASTInvalid[] {
		timer.push('visitInvalid');
		const node: MLASTInvalid = {
			...token,
			...this.createToken(token),
			type: 'invalid',
			nodeName: '#invalid',
			isBogus: true,
			kind,
			...(options?.isUnclosed ? { isUnclosed: true } : {}),
			parentNodeUuid: token.parentNode?.uuid ?? null,
		};
		return [node];
	}

	/**
	 * Creates AST element node(s) from a token, including the start tag, optional end tag,
	 * and recursively traversed child nodes. Handles ghost elements (empty raw),
	 * self-closing tags, and nameless fragments (e.g., JSX `<>`).
	 *
	 * A ghost element is paired with the end tag that `options.createEndTagToken` finds, as any element is: the
	 * source may write the end tag of an element whose start tag it omits (`</body>`).
	 *
	 * @param token - The child token with the element's node name; namespace is auto-detected from the tag name, the parent
	 *   node, and what is beside the element where nothing around tells ({@link detectFragmentNamespace})
	 * @param childNodes - The language-specific child AST nodes to traverse
	 * @param options - Controls end tag creation, fragment handling, and property overrides
	 *   (`createEndTagToken` is called for a ghost element too). `valueName` is the name of the element when it is not the one
	 *   of the tag but a string that the code gives (`<component is="p">`)
	 * @returns An array of AST nodes including the start tag, optional end tag, and any sibling nodes
	 * @throws {ParserError} When the tag, or an attribute of it, cannot be read. Its position is where that starts
	 */
	visitElement(
		token: ChildToken & {
			readonly nodeName: string;
		},
		childNodes: readonly Node[] = [],
		options?: {
			readonly createEndTagToken?: (startTag: MLASTElement) => ChildToken | null;
			readonly namelessFragment?: boolean;
			readonly overwriteProps?: Partial<MLASTElement>;
			readonly valueName?: ValueName;
		},
	): readonly MLASTNodeTreeItem[] {
		timer.push('visitElement');
		const createEndTagToken = options?.createEndTagToken;
		const namelessFragment = options?.namelessFragment ?? false;
		const overwriteProps = options?.overwriteProps;

		// Handle omitted empty tag as ghost element node
		if (token.raw === '') {
			const startTag: MLASTElement = {
				...token,
				...this.createToken(token),
				type: 'starttag',
				elementType: 'html',
				attributes: [],
				childNodes: [],
				blockBehavior: null,
				parentNode: token.parentNode,
				parentNodeUuid: token.parentNode?.uuid ?? null,
				pairNode: null,
				pairNodeUuid: null,
				tagCloseChar: '',
				tagOpenChar: '',
				isGhost: true,
				isFragment: false,
				namespace: this.#getNamespace(null, token.parentNode),
				...overwriteProps,
			};

			const siblings = this.visitChildren(childNodes, startTag);

			return this.#pairWithEndTag(startTag, siblings, createEndTagToken, namelessFragment);
		}

		const startTag = {
			...this.#parseStartTag(
				token,
				{
					...overwriteProps,
				},
				namelessFragment,
			),
		};
		const valueName = options?.valueName;
		if (valueName) {
			const { name, elementType, attrName } = valueName;
			Object.assign(startTag, {
				nodeName: name,
				writtenName: startTag.nodeName,
				elementType,
				...('namespace' in token
					? {}
					: { namespace: this.#getNamespace(elementType === 'authored' ? null : name, token.parentNode) }),
			});
			for (const attr of startTag.attributes) {
				if (attr.type === 'attr' && attrName?.test(attr.name.raw)) {
					this.updateAttr(attr, { namesElement: true });
				}
			}
		}
		const fragmentNamespace = this.#fragmentNamespaces.get(token.parentNode);
		if (fragmentNamespace !== undefined) {
			Object.assign(startTag, { fragmentNamespace });
		}

		const siblings = this.visitChildren(childNodes, startTag);

		return this.#pairWithEndTag(startTag, siblings, createEndTagToken, namelessFragment);
	}

	/**
	 * Pairs a start tag with the end tag that `createEndTagToken` finds, if it finds one. A ghost start tag (no
	 * source of its own, an element that the language's tree construction inserted) takes part too: the source may
	 * write the end tag of an element whose start tag it omits (`</body>`), and without the pair that end tag would
	 * be an orphaned end tag (`#orphanEndTagToBogusMark`).
	 *
	 * @param startTag - The start tag, ghost or not
	 * @param siblings - The nodes that the children of the element made
	 * @param createEndTagToken - Finds the end tag of the start tag in the source
	 * @param namelessFragment - Whether the element is a nameless fragment (JSX `<>`)
	 * @returns The start tag, the end tag when there is one, and the siblings
	 */
	#pairWithEndTag(
		startTag: MLASTElement,
		siblings: readonly MLASTNodeTreeItem[],
		createEndTagToken: ((startTag: MLASTElement) => ChildToken | null) | undefined,
		namelessFragment: boolean,
	): readonly MLASTNodeTreeItem[] {
		const endTagToken = createEndTagToken?.(startTag);

		if (endTagToken) {
			const endTag = this.#parseEndTag(endTagToken, namelessFragment);

			if (startTag.writtenName !== undefined) {
				Object.assign(endTag, { nodeName: startTag.nodeName, writtenName: endTag.nodeName });
			}

			this.#pairing(startTag, endTag);

			return [startTag, endTag, ...siblings];
		}

		return [startTag, ...siblings];
	}

	/**
	 * Creates an AST preprocessor-specific block node (e.g., for template directives
	 * like `{#if}`, `{#each}`, or front matter). Recursively traverses child nodes.
	 *
	 * @param token - The child token with the block's node name and fragment flag
	 * @param childNodes - The language-specific child AST nodes to traverse
	 * @param blockBehavior - The block behavior if this is a control-flow block (e.g., "if", "each")
	 * @param originBlockNode - The original language-specific block node for reference
	 * @returns An array of AST nodes including the block node and any sibling nodes
	 */
	visitPsBlock(
		token: ChildToken & {
			readonly nodeName: string;
			readonly isFragment: boolean;
			readonly renderedText?: MLASTPreprocessorSpecificBlock['renderedText'];
			readonly rendersUnknownElement?: MLASTPreprocessorSpecificBlock['rendersUnknownElement'];
			readonly rendersChildNodes?: MLASTPreprocessorSpecificBlock['rendersChildNodes'];
			readonly slotTarget?: MLASTPreprocessorSpecificBlock['slotTarget'];
		},
		childNodes: readonly Node[] = [],
		blockBehavior: MLASTBlockBehavior | null = null,
		originBlockNode?: Node,
	): readonly MLASTNodeTreeItem[] {
		timer.push('visitPsBlock');
		const block: MLASTPreprocessorSpecificBlock = {
			...token,
			...this.createToken(token),
			type: 'psblock',
			blockBehavior,
			nodeName: `#ps:${token.nodeName}`,
			childNodes: [],
			isBogus: false,
			parentNodeUuid: token.parentNode?.uuid ?? null,
		};

		const siblings = this.visitChildren(childNodes, block);

		return [block, ...siblings];
	}

	/**
	 * Traverses a list of child nodes under the given parent, appending the resulting
	 * child AST nodes to the parent and returning any sibling nodes that belong
	 * to ancestor levels.
	 *
	 * Children of a raw-text element (`rawTextElements`; `style` and `script` by
	 * default) are dropped on purpose. Their body is CSS or JavaScript, not markup,
	 * so it gets no text node and the element reads as empty downstream
	 * (`textContent === ''`, no `childNodes`, no `Text` visit). A rule that needs the
	 * body reads it from the document source between the element's `endOffset` and
	 * its `closeTag.startOffset`, when a close tag is present. The body of an element that the source ends in, without
	 * a close tag, is a text node of it.
	 *
	 * @param children - The language-specific child AST nodes to traverse
	 * @param parentNode - The parent markuplint AST node to which children will be appended
	 * @returns An array of sibling nodes that belong to ancestor depth levels
	 */
	visitChildren(children: readonly Node[], parentNode: MLASTParentNode | null): readonly MLASTNodeTreeItem[] {
		if (children.length === 0) {
			return [];
		}
		// Every element is asked, not only a raw-text one: a component that a pretender makes a raw-text element
		// (`<MyScript>` as a `script`) renders its children as the language renders them
		if (parentNode?.type === 'starttag') {
			const renderedRawText = this.renderRawText(children);
			if (renderedRawText !== undefined) {
				this.updateElement(parentNode, { renderedRawText });
			}
		}
		if (parentNode && this.#isRawTextElement(parentNode)) {
			return [];
		}

		const traversed = this.traverse(children, parentNode, parentNode ? parentNode.depth + 1 : 0);

		this.appendChild(parentNode, ...traversed.childNodes);

		return traversed.siblings;
	}

	/**
	 * The text that the children of an element render when it is a raw-text element (`MLASTElement#renderedRawText`).
	 * It is asked of every element with children, as a component may stand for a raw-text element. The base parser
	 * says nothing: the content is the source between the tags. A language that renders its children otherwise
	 * (JSX) gives the text, or `null` for code whose value the markup does not tell.
	 *
	 * @param children - The language-specific child nodes of the element
	 * @returns The text, `null` when it is not known, or `undefined` when it is the source between the tags
	 */
	// eslint-disable-next-line @typescript-eslint/no-unused-vars
	renderRawText(children: readonly Node[]): string | null | undefined {
		return undefined;
	}

	/**
	 * Attempts to parse a token as a JSX spread attribute (e.g., `{...props}`).
	 * Returns null if the token does not match the spread attribute pattern.
	 *
	 * @param token - The token to inspect for spread attribute syntax
	 * @returns A spread attribute AST node, or null if the token is not a spread attribute
	 */
	visitSpreadAttr(token: Token): MLASTSpreadAttr | null {
		timer.push('visitSpreadAttr');
		const raw = token.raw.trim();

		if (raw === '') {
			return null;
		}

		// eslint-disable-next-line regexp/strict
		if (!/^{\s*\.{3}[^.]/.test(raw)) {
			return null;
		}

		if (!raw.endsWith('}')) {
			return null;
		}

		const node = this.createToken(raw, token.offset, token.line, token.col);

		return {
			...node,
			type: 'spread',
			nodeName: '#spread',
		};
	}

	/**
	 * Parses a token into a fully structured attribute AST node, breaking it down
	 * into its constituent parts: spaces, name, equal sign, quotes, and value.
	 * Also detects spread attributes. If there is leftover text after the attribute,
	 * it is returned in the `__rightText` property for further processing.
	 *
	 * Subclass contract: overrides must call `super.visitAttr()` first — the base
	 * implementation owns the token decomposition; subclasses only post-process
	 * the returned node (e.g. directive detection).
	 *
	 * An attribute that cannot be read (a value that is not closed) is reported by throwing a `ParserError`: the
	 * text search of `parseCodeFragment` takes that type, and only that type, to mean "this tag is text". An override
	 * that fails in another way is not taken for it.
	 *
	 * @param token - The token containing the raw attribute text and position
	 * @param options - Controls quoting behavior, value types, and the initial parser state
	 * @returns The parsed attribute AST node with an optional `__rightText` for remaining unparsed content
	 */
	visitAttr(
		token: Token,
		options?: {
			readonly quoteSet?: readonly QuoteSet[];
			readonly noQuoteValueType?: ValueType;
			readonly endOfUnquotedValueChars?: readonly string[];
			readonly startState?: AttrState;
			/**
			 * Whether `{…}` in a value that is a string is an expression, in which no character ends the value, as in Svelte.
			 * `expressionRanges` of the attribute tells where they are. A value without quotes then also ends at `/>`, `"`,
			 * `'`, `<`, `=` and a backtick, and goes on after an expression (`a={b}c`). Without it, a brace in such a value is a character, as in most languages.
			 */
			readonly hasExpressions?: boolean;
		},
	): MLASTAttr & { __rightText?: string } {
		timer.push('visitAttr');
		const raw = token.raw;

		const quoteSet = options?.quoteSet;
		const startState = options?.startState ?? AttrState.BeforeName;
		const noQuoteValueType = options?.noQuoteValueType;
		const endOfUnquotedValueChars = options?.endOfUnquotedValueChars ?? [...this.#spaceChars, '>'];

		let curOffset = token.offset;
		let curLine = token.line;
		let curCol = token.col;

		let tokens: ReturnType<typeof attrTokenizer>;
		try {
			tokens = attrTokenizer(
				raw,
				quoteSet,
				startState,
				noQuoteValueType,
				endOfUnquotedValueChars,
				options?.hasExpressions,
				this.#spaceChars,
			);
		} catch (error) {
			if (error instanceof SyntaxError) {
				throw new ParserError(error.message, token);
			}
			throw error;
		}

		const spacesBeforeName = this.createToken(tokens.spacesBeforeAttrName, curOffset, curLine, curCol);
		({ offset: curOffset, line: curLine, col: curCol } = this.#getEndLocation(spacesBeforeName));

		const name = this.createToken(tokens.attrName, curOffset, curLine, curCol);
		({ offset: curOffset, line: curLine, col: curCol } = this.#getEndLocation(name));

		const spacesBeforeEqual = this.createToken(tokens.spacesBeforeEqual, curOffset, curLine, curCol);
		({ offset: curOffset, line: curLine, col: curCol } = this.#getEndLocation(spacesBeforeEqual));

		const equal = this.createToken(tokens.equal, curOffset, curLine, curCol);
		({ offset: curOffset, line: curLine, col: curCol } = this.#getEndLocation(equal));

		const spacesAfterEqual = this.createToken(tokens.spacesAfterEqual, curOffset, curLine, curCol);
		({ offset: curOffset, line: curLine, col: curCol } = this.#getEndLocation(spacesAfterEqual));

		const startQuote = this.createToken(tokens.quoteStart, curOffset, curLine, curCol);
		({ offset: curOffset, line: curLine, col: curCol } = this.#getEndLocation(startQuote));

		const value = this.createToken(tokens.attrValue, curOffset, curLine, curCol);
		({ offset: curOffset, line: curLine, col: curCol } = this.#getEndLocation(value));

		const endQuote = this.createToken(tokens.quoteEnd, curOffset, curLine, curCol);

		const attrToken = this.createToken(
			tokens.attrName +
				tokens.spacesBeforeEqual +
				tokens.equal +
				tokens.spacesAfterEqual +
				tokens.quoteStart +
				tokens.attrValue +
				tokens.quoteEnd,
			name.offset,
			name.line,
			name.col,
		);

		const htmlAttr: MLASTAttr = {
			...attrToken,
			type: 'attr',
			nodeName: name.raw,
			spacesBeforeName,
			name,
			spacesBeforeEqual,
			equal,
			spacesAfterEqual,
			startQuote,
			value,
			endQuote,
			...(tokens.expressionRanges ? { expressionRanges: tokens.expressionRanges } : {}),
			isDuplicatable: false,
		};

		const spread = this.visitSpreadAttr(attrToken);

		if (tokens.leftover) {
			return {
				...(spread ?? htmlAttr),
				__rightText: tokens.leftover,
			};
		}

		return spread ?? htmlAttr;
	}

	/**
	 * Re-parses a text token to discover embedded HTML/XML tags within it,
	 * splitting the content into a sequence of tag and text AST nodes.
	 * Handles self-closing detection, depth tracking, void element recognition,
	 * and the raw-text element body short-circuit (HTML LS §13.1.2.6).
	 *
	 * Raw-text element handling only covers the elements listed in
	 * `rawTextElements` (default `['style', 'script']`). HTML LS *escapable* raw
	 * text elements — `<title>` and `<textarea>` — are intentionally NOT in the
	 * default. They allow character references (`&amp;` etc.) in their body, and
	 * decoding is not implemented in this short-circuit. A subclass that adds
	 * them via the `rawTextElements` option will see character references passed
	 * through verbatim.
	 *
	 * `@markuplint/astro-parser` is the only downstream caller that hands a full
	 * element raw (start tag + body + end tag) to this method, so it is the only
	 * package that exercises the raw-text branch — when changing that branch,
	 * its tests are the most sensitive regression signal.
	 *
	 * @param token - The child token containing the code fragment to re-parse
	 * @param options - Whether nameless fragments (JSX `<>`) are recognized, whether the fragment is the content of
	 *   a text that the language has already placed (`inPlacedText`), and which elements of the language have a raw text
	 *   besides those of `rawTextElements` (`isRawText`)
	 * @returns An array of tag and text AST nodes discovered in the code fragment. This method never gives up on
	 *   what it is given: a tag that cannot be read (a value that is not closed, for which `visitAttr` throws a
	 *   `ParserError`) is text, and what follows it is read again; a character after a solidus in a tag starts an
	 *   attribute, as the HTML tokenizer reads it.
	 * @see https://html.spec.whatwg.org/multipage/syntax.html#cdata-rcdata-restrictions
	 * @see https://github.com/markuplint/markuplint/issues/3825
	 */
	parseCodeFragment(
		token: ChildToken,
		options?: {
			readonly namelessFragment?: boolean;
			/**
			 * The fragment is the content of a text that the language has already placed in its parent: an end tag
			 * that no start tag of the fragment opens closes nothing (the language ignored it), so it does not move the
			 * nodes after it to an ancestor.
			 */
			readonly inPlacedText?: boolean;
			/**
			 * Whether what an element has is text up to its end tag, because the language writes it to the page as it is
			 * (`is:raw` of Astro), so that a `<` in it starts no tag that takes the end tag in.
			 */
			readonly isRawText?: (tag: MLASTElement) => boolean;
		},
	) {
		const nodes: (MLASTTag | MLASTText)[] = [];

		let raw = token.raw;
		let curOffset = token.offset;
		let curLine = token.line;
		let curCol = token.col;
		let depth = token.depth;

		const depthStack = new Map<
			// Tag name
			string,
			// Depth
			number
		>();

		// The elements of the fragment that are open, for the namespace of what is in them: a start tag of the fragment
		// is in the namespace that the open element of the fragment around it gives, not the one of the text's parent
		const openElements: {
			readonly name: string;
			// A component is no integration point, whatever its name
			readonly isComponent: boolean;
			readonly namespace: NamespaceURI;
			readonly encoding: string | null;
		}[] = [];

		while (raw) {
			const parsed = this.#parseTag(
				{
					raw,
					offset: curOffset,
					line: curLine,
					col: curCol,
					depth,
					parentNode: token.parentNode,
				},
				true,
				true,
				options?.namelessFragment ?? false,
			);

			if (parsed.__left) {
				const token = this.createToken(parsed.__left, curOffset, curLine, curCol);
				const textNode: MLASTText = {
					...token,
					type: 'text',
					depth,
					nodeName: '#text',
					parentNode: null,
					parentNodeUuid: null,
				};
				// The text that a tag which cannot be read leaves is one text with the text around it
				const previous = nodes.at(-1);
				if (previous?.type === 'text' && previous.offset + previous.raw.length === token.offset) {
					this.updateRaw(previous, previous.raw + token.raw);
				} else {
					nodes.push(textNode);
				}
				// What follows starts where the text ends, also when no tag follows it (the `<` of a tag that
				// cannot be read ends the text)
				({ offset: curOffset, line: curLine, col: curCol } = this.#getEndLocation(token));
			}

			raw = parsed.__right ?? '';

			if (!parsed.token) {
				continue;
			}

			const tag = parsed.token;

			({ offset: curOffset, line: curLine, col: curCol } = this.#getEndLocation(tag));

			let isSelfClose = tag.type === 'starttag' && tag.tagCloseChar.startsWith('/');
			const isVoidElement = detectVoidElement({ localName: tag.nodeName.toLowerCase() });

			switch (this.#selfCloseType) {
				case 'html': {
					isSelfClose = isVoidElement;
					break;
				}
				case 'html+xml': {
					isSelfClose = isSelfClose || isVoidElement;
					break;
				}
				case 'xml': {
					// eslint-disable-next-line no-self-assign
					isSelfClose = isSelfClose;
					break;
				}
			}

			if (tag.type === 'starttag') {
				const parent = openElements.at(-1);
				if (parent) {
					const namespace = getChildNamespace(
						tag.elementType === 'authored' ? null : tag.nodeName,
						parent.namespace,
						parent.isComponent ? null : parent.name,
						parent.encoding,
						this.#integrationPoints,
					);
					this.#setNamespace(tag, namespace);
				}
				// In foreign content `/>` closes the element (a self-closing flag that is acknowledged)
				if (tag.namespace !== 'http://www.w3.org/1999/xhtml' && tag.tagCloseChar.startsWith('/')) {
					isSelfClose = true;
				}
				if (!isSelfClose) {
					depthStack.set(tag.nodeName, depth);
				}
				// A void element of HTML has no content, whatever its tag says
				if (!isSelfClose && !(isVoidElement && tag.namespace === 'http://www.w3.org/1999/xhtml')) {
					openElements.push({
						name: tag.nodeName,
						isComponent: tag.elementType === 'authored',
						namespace: tag.namespace,
						encoding: getEncoding(tag),
					});
				}
			} else if (tag.type === 'endtag') {
				const name = tag.nodeName.toLowerCase();
				const index = openElements.findLastIndex(open => open.name.toLowerCase() === name);
				if (index !== -1) {
					openElements.splice(index);
				}
			}

			if (tag.raw) {
				if (tag.type === 'endtag') {
					if (depthStack.has(tag.nodeName)) {
						depth = depthStack.get(tag.nodeName)!;
						depthStack.delete(tag.nodeName);
					} else if (!options?.inPlacedText) {
						depth = Math.max(depth - 1, this.#defaultDepth);
					}
					this.updateLocation(tag, {
						depth,
					});
				} else if (!isSelfClose) {
					depth += 1;
				}

				// An end tag that an element of the tree already owns, inside a text that the language merged across it
				// (parse5 makes one text of `a</html>b` in `body`), is not made a second time
				if (tag.type === 'endtag' && this.isOwnedEndTag(tag, token.parentNode ?? null)) {
					continue;
				}

				nodes.push(tag);
			}

			/**
			 * Raw-text element body short-circuit (HTML Living Standard §13.1.2.6,
			 * Restrictions on the contents of raw text and escapable raw text
			 * elements. The spec section anchor is `cdata-rcdata-restrictions`,
			 * where RCDATA stands for 'Raw text + Character REF data' — the broader
			 * class that covers escapable raw text such as `<title>` / `<textarea>`).
			 *
			 * Per spec, the contents of `<script>` / `<style>` (and any caller-supplied
			 * raw-text element) are NOT re-tokenized as HTML — the only thing that
			 * terminates the body is `</tagName` followed by a tab/LF/FF/CR/space/`>`
			 * /`/`. Without this guard, fragments like `<script>const t = s.replace(
			 * /<br\s*\/?>/gi, " ");</script>` would feed the regex to `#parseTag`,
			 * which would try to parse `<br\s*\/?>` as a tag and throw on the
			 * backslash (#3825).
			 *
			 * This is dormant for `mdx-parser` because its upstream tokenizer rejects
			 * bare `<` in element body before reaching here, but the fix keeps
			 * `parseCodeFragment` honest for any future caller.
			 *
			 * @see https://html.spec.whatwg.org/multipage/syntax.html#cdata-rcdata-restrictions
			 * @see https://github.com/markuplint/markuplint/issues/3825
			 */
			if (tag.type === 'starttag' && !isSelfClose && (this.#isRawTextElement(tag) || options?.isRawText?.(tag))) {
				const closeTagPattern = this.#getRawTextCloseTagPattern(tag.nodeName);
				const match = closeTagPattern.exec(raw);
				if (match) {
					const bodyRaw = raw.slice(0, match.index);
					if (bodyRaw) {
						const bodyToken = this.createToken(bodyRaw, curOffset, curLine, curCol);
						const bodyNode: MLASTText = {
							...bodyToken,
							type: 'text',
							depth,
							nodeName: '#text',
							parentNode: null,
							parentNodeUuid: null,
						};
						nodes.push(bodyNode);
						({ offset: curOffset, line: curLine, col: curCol } = this.#getEndLocation(bodyToken));
					}
					raw = raw.slice(match.index);
				}
				// If no matching close tag is found, fall through to the generic loop
				// so the existing "unclosed tag" handling remains in effect.
			}
		}
		return nodes;
	}

	/**
	 * Updates the position and depth properties of an AST node.
	 *
	 * @param node - The AST node whose location should be updated
	 * @param props - The new position and depth values to apply (only provided values are changed)
	 */
	updateLocation(
		node: MLASTNodeTreeItem,
		props: Partial<Pick<MLASTNodeTreeItem, 'offset' | 'line' | 'col' | 'depth'>>,
	) {
		this.#childList.moved(node);
		Object.assign(node, {
			offset: props.offset ?? node.offset,
			line: props.line ?? node.line,
			col: props.col ?? node.col,
			depth: props.depth ?? node.depth,
		});
	}

	/**
	 * Set new raw code to target node.
	 *
	 * @param node target node
	 * @param raw new raw code
	 */
	updateRaw(node: MLASTToken, raw: string) {
		this.#childList.moved(node);
		Object.assign(node, {
			raw,
		});
	}

	/**
	 * Updates the node name and/or element type of an element or close tag AST node.
	 * Useful for renaming elements or changing their classification after initial parsing.
	 *
	 * @param el - The element or close tag AST node to update
	 * @param props - The properties to overwrite on the element
	 */
	updateElement(
		el: MLASTElement,
		props: Partial<Pick<MLASTElement, 'nodeName' | 'elementType' | 'renderedRawText'>>,
	): void;
	updateElement(el: MLASTElementCloseTag, props: Partial<Pick<MLASTElementCloseTag, 'nodeName'>>): void;
	updateElement(
		el: MLASTTag,
		props: Partial<Pick<MLASTElement, 'nodeName' | 'elementType' | 'renderedRawText'>>,
	): void {
		Object.assign(el, props);
	}

	/**
	 * Updates metadata properties on an HTML attribute AST node, such as marking
	 * it as a directive, dynamic value, or setting its potential name/value
	 * for preprocessor-specific attribute transformations.
	 *
	 * @param attr - The HTML attribute AST node to update
	 * @param props - The metadata properties to overwrite on the attribute
	 */
	updateAttr(
		attr: MLASTHTMLAttr,
		props: Partial<
			Pick<
				MLASTHTMLAttr,
				| 'isDynamicValue'
				| 'isDirective'
				| 'namesElement'
				| 'potentialName'
				| 'isValueOfPotentialName'
				| 'isUnescapedValue'
				| 'potentialValue'
				| 'valueType'
				| 'candidate'
				| 'isDuplicatable'
			>
		>,
	) {
		Object.assign(attr, props);
	}

	/**
	 * Determines the element type (e.g., "html", "web-component", "authored") for a
	 * given tag name, using the parser's authored element name distinguishing pattern.
	 *
	 * @param nodeName - The tag name to classify
	 * @param defaultPattern - A fallback pattern if no authored element name pattern is set: a regular
	 *   expression, a name, or a function (a parser of a language that decides by a rule passes
	 *   `name => this.isComponentName(name)`)
	 * @returns The element type classification
	 */
	detectElementType(nodeName: string, defaultPattern?: ParserAuthoredElementNameDistinguishing): ElementType {
		return detectElementType(nodeName, this.#authoredElementName, defaultPattern);
	}

	/**
	 * Whether a character can be the first of a tag name, where the tag scanner reads a `<` followed by it as a
	 * start tag. Anything else after a `<` leaves it as text (`a < b`, `<3`).
	 *
	 * The default is an ASCII letter, the rule of the HTML tokenizer ("tag open state") that most
	 * languages share. A parser of a language whose element names start otherwise overrides this
	 * (JSX: `$`, `_` and a letter of any script).
	 *
	 * @param char - The character that follows `<`
	 * @returns Whether it starts a tag name
	 * @see https://html.spec.whatwg.org/multipage/parsing.html#tag-open-state
	 */
	isTagNameStart(char: string): boolean {
		return /[a-z]/i.test(char);
	}

	/**
	 * Whether a name is a reference to a component, not the name of an element, judged by its form
	 * alone in the language this parser reads. The scanners of `pretenders` end a chain of what a
	 * component renders at a name they cannot resolve (`Tabs.Root`, a variable) and emit it as it is,
	 * and a pretender's target (`as.element`) is typed by it, so what the scanners and `ml-core` take
	 * for a component has to be the parser's own answer.
	 *
	 * The default is the form that most languages share: a capital initial or a `.` in a name that
	 * is not that of a custom element (the `isComponentName` function of `./decision.ts`). A parser of a language that
	 * names its components otherwise overrides this, as it overrides {@link detectElementType}; this
	 * class names no language. The user's `authoredElementName` is not part of the answer: it is
	 * the user's choice of what to call an authored element in a document, not the language's rule.
	 *
	 * @param name - A tag name as written, case kept
	 * @returns Whether the name is a component's
	 */
	isComponentName(name: string): boolean {
		return isComponentName(name);
	}

	/**
	 * Creates a new MLASTToken with a generated UUID.
	 * Accepts either a Token object or a raw string with explicit start coordinates.
	 *
	 * @param token - A Token object or raw string to create the AST token from
	 * @param offset - The zero-based byte offset where the token starts (required when token is a string)
	 * @param line - The one-based line number where the token starts (required when token is a string)
	 * @param col - The one-based column number where the token starts (required when token is a string)
	 * @returns An AST token with UUID, start position, and raw content
	 */
	createToken(token: Token): MLASTToken;
	createToken(token: string, offset: number, line: number, col: number): MLASTToken;
	createToken(token: string | Token, offset?: number, line?: number, col?: number): MLASTToken {
		const props =
			typeof token === 'string'
				? {
						raw: token,
						offset: offset ?? 0,
						line: line ?? 1,
						col: col ?? 1,
					}
				: token;

		return {
			uuid: randomUUID(),
			...props,
		};
	}

	/**
	 * Extracts a Token from the current raw code at the given byte offset range,
	 * computing the line and column from the source position.
	 *
	 * @param start - The starting byte offset (inclusive) in the raw code
	 * @param end - The ending byte offset (exclusive) in the raw code; if omitted, slices to the end
	 * @returns A Token containing the sliced raw content and its start position
	 */
	sliceFragment(start: number, end?: number): Token {
		const raw = this.rawCode.slice(start, end);
		return {
			raw,
			offset: start,
			...this.#positions.at(start),
		};
	}

	/**
	 * Calculates start and end byte offsets from line/column positions
	 * within the current raw source code.
	 *
	 * @param startLine - The starting line number (1-based)
	 * @param startCol - The starting column number (1-based)
	 * @param endLine - The ending line number (1-based)
	 * @param endCol - The ending column number (1-based)
	 * @returns The computed start and end byte offsets
	 */
	getOffsetsFromCode(startLine: number, startCol: number, endLine: number, endCol: number) {
		return {
			offset: this.#positions.offsetOf(startLine, startCol),
			endOffset: this.#positions.offsetOf(endLine, endCol),
		};
	}

	/**
	 * Walks through a node list depth-first, invoking the walker callback for each node.
	 * The walker receives the current node, the sequentially previous node, and the depth.
	 * Automatically recurses into child nodes of parent elements and preprocessor blocks.
	 * It goes through a copy of each list: a node that the walker adds to the list being walked is not visited.
	 *
	 * @template Node - The specific AST node type being walked
	 * @param nodeList - The list of nodes to walk
	 * @param walker - The callback invoked for each node during the walk
	 * @param depth - The current depth (starts at 0 for top-level calls)
	 */
	walk<Node extends MLASTNodeTreeItem>(nodeList: readonly Node[], walker: Walker<Node>, depth = 0) {
		const nodes = [...nodeList];
		for (const node of nodes) {
			walker(node, this.#walkMethodSequentailPrevNode, depth);
			this.#walkMethodSequentailPrevNode = node;
			if ('childNodes' in node && node.childNodes.length > 0) {
				this.walk(node.childNodes as Node[], walker, depth + 1);
			}
		}
		if (depth === 0) {
			this.#walkMethodSequentailPrevNode = null;
		}
	}

	/**
	 * Appends child nodes to a parent node, updating parent references and
	 * maintaining sorted order by source position. If a child already exists
	 * in the parent (by UUID), it is replaced in place rather than duplicated.
	 *
	 * @param parentNode - The parent node to append children to, or null (no-op)
	 * @param childNodes - The child nodes to append
	 */
	appendChild(parentNode: MLASTParentNode | null, ...childNodes: readonly MLASTChildNode[]) {
		if (!parentNode || childNodes.length === 0) {
			return;
		}

		// Neither the list that the parent has now nor the one that it gets is changed in place: something else may hold it
		this.#childList.close(parentNode);
		this.#childList.append(parentNode, childNodes);
		this.#childList.close(parentNode);
	}

	/**
	 * {@link Parser.appendChild} for the nodes that the parse adds to a parent one by one, in a time that does not grow
	 * with the number of the children that the parent has: the list is changed in place, until `appendChild` is called
	 * for the parent.
	 *
	 * A subclass that overrides `appendChild` sees every child.
	 */
	#appendChildInPlace(parentNode: MLASTParentNode | null, ...childNodes: readonly MLASTChildNode[]) {
		if (this.appendChild !== Parser.prototype.appendChild) {
			this.appendChild(parentNode, ...childNodes);
			return;
		}
		if (parentNode && childNodes.length > 0) {
			this.#childList.append(parentNode, childNodes);
		}
	}

	/**
	 * Replaces a child node within a parent's child list with one or more replacement nodes.
	 * If the old child is not found in the parent, the operation is a no-op.
	 * The parse itself does not call it; it is for subclasses.
	 *
	 * @param parentNode - The parent node containing the child to replace
	 * @param oldChildNode - The existing child node to be replaced
	 * @param replacementChildNodes - The replacement nodes to insert at the old child's position
	 */
	replaceChild(
		parentNode: MLASTParentNode,
		oldChildNode: MLASTChildNode,
		...replacementChildNodes: readonly MLASTChildNode[]
	) {
		const index = parentNode.childNodes.findIndex(childNode => childNode.uuid === oldChildNode.uuid);
		if (index === -1) {
			return;
		}
		const newChildNodes = parentNode.childNodes.toSpliced(index, 1, ...replacementChildNodes);
		Object.assign(parentNode, { childNodes: newChildNodes });
	}

	#arrayize(nodeTree: readonly MLASTNodeTreeItem[]) {
		let nodeList: MLASTNodeTreeItem[] = [];

		this.walk(nodeTree, node => {
			nodeList.push(node);
		});

		nodeList = this.#removeDeprecatedNode(nodeList);

		return nodeList;
	}

	#concatText(nodeList: readonly MLASTNodeTreeItem[]) {
		const newNodeList: MLASTNodeTreeItem[] = [];
		for (const node of nodeList) {
			const prevNode = newNodeList.at(-1) ?? null;
			if (
				prevNode?.type === 'text' &&
				prevNode?.nodeName === '#text' &&
				node.type === 'text' &&
				node.nodeName === '#text' &&
				// `<table><colgroup> x`: the space is in the `colgroup`, and the `x` is put before the table
				prevNode.parentNodeUuid === node.parentNodeUuid &&
				prevNode.offset + prevNode.raw.length === node.offset
			) {
				const newNode = this.#concatTextNodes(prevNode, node);
				newNodeList.pop();
				newNodeList.push(newNode);
				continue;
			}
			newNodeList.push(node);
		}
		return newNodeList;
	}

	#concatTextNodes(...nodes: readonly MLASTText[]) {
		if (nodes.length === 0) {
			throw new Error('Empty node list');
		}

		const firstNode = nodes.at(0)!;
		const lastNode = nodes.at(-1)!;

		if (firstNode.uuid === lastNode.uuid) {
			return firstNode;
		}

		// The data of the joined raw (`MLASTText#data`): when a node has it, the data of each node joined, a node without
		// it read as the tokenizer of HTML reads it
		const data = nodes.some(n => n.data !== undefined)
			? nodes.map(n => n.data ?? decodeEntities(n.raw)).join('')
			: undefined;
		const textNode: MLASTText = {
			...firstNode,
			uuid: randomUUID(),
			raw: nodes.map(n => n.raw).join(''),
			data,
		};
		if (data === undefined) {
			// No key, as a text node of the tokenizer of HTML has none
			delete (textNode as { data?: string }).data;
		}

		for (const node of nodes) {
			if (node.parentNode) {
				this.#removeChildren(node.parentNode, new Set([node]));
			}
		}

		this.#appendChildInPlace(textNode.parentNode ?? null, textNode);

		return textNode;
	}

	#convertIntoInvalidNode(node: MLASTChildNode): MLASTInvalid {
		if (node.type === 'invalid') {
			return node;
		}
		return {
			...node,
			type: 'invalid',
			nodeName: '#invalid',
			isBogus: true,
			kind: node.type,
		};
	}

	#createOffsetSpaces(options?: ParseOptions): string {
		const offsetOffset = Math.max(options?.offsetOffset ?? 0, 0);
		const offsetLine = Math.max((options?.offsetLine ?? 0) - 1, 0);
		const offsetColumn = Math.max((options?.offsetColumn ?? 0) - 1, 0);

		const offsetSpaces = ' '.repeat(offsetOffset - offsetLine - offsetColumn);
		const offsetLines = '\n'.repeat(offsetLine);
		const offsetColumns = ' '.repeat(offsetColumn);

		return offsetSpaces + offsetLines + offsetColumns;
	}

	#createRemnantNode(
		start: number,
		end: number | undefined,
		depth: number,
		parentNode: MLASTParentNode | null,
		exposeInvalidNode: boolean,
		exposeWhitespace: boolean,
	) {
		const codeFragment = this.sliceFragment(start, end);

		if (codeFragment.raw) {
			const inRemnant = this.#inRemnant;
			this.#inRemnant = true;
			let visited: readonly MLASTNodeTreeItem[];
			try {
				visited = this.visitText(
					{
						...codeFragment,
						depth: depth,
						parentNode: parentNode,
					},
					{ researchTags: true },
				);
			} finally {
				this.#inRemnant = inRemnant;
			}
			const remnantNodes = visited.filter(
				(node: MLASTNodeTreeItem): node is MLASTChildNode => 'parentNode' in node,
			);

			const exposed: MLASTChildNode[] = [];
			for (const node of remnantNodes) {
				// A node that the parser knows to be invalid has the parent that it is written in, which is not that
				// of the next node (`</b>` before the end tag of the `div` that it is in)
				if (node.type === 'invalid' || (node.type === 'endtag' && node.pairNodeUuid)) {
					if (exposeInvalidNode) {
						this.#appendChildInPlace(node.parentNode ?? null, node);
						exposed.push(node);
					}
					continue;
				}
				if (remnantNodes.length > 1) {
					this.#appendChildInPlace(parentNode, node);
					exposed.push(node);
					continue;
				}
				if (exposeInvalidNode && node.raw.trim() !== '') {
					this.#appendChildInPlace(parentNode, this.#convertIntoInvalidNode(node));
					exposed.push(node);
					continue;
				}
				if (exposeWhitespace && node.type === 'text' && node.raw.trim() === '') {
					this.#appendChildInPlace(parentNode, node);
					exposed.push(node);
				}
			}
			return exposed.length > 0 ? exposed : null;
		}
		return null;
	}

	#exposeRemnantNodes(nodeList: readonly MLASTNodeTreeItem[], invalidNode: boolean, whitespace: boolean) {
		if (!invalidNode && !whitespace) {
			return nodeList;
		}

		const newNodeList: MLASTNodeTreeItem[] = [];
		const elements = new Map(
			nodeList.flatMap(node =>
				node.type === 'starttag' && node.pairNodeUuid ? [[node.pairNodeUuid, node]] : [],
			),
		);
		/** What is before an end tag is in the element that the tag closes, and not beside the element */
		const getPlaceBefore = (node: MLASTNodeTreeItem): [depth: number, parentNode: MLASTParentNode | null] => {
			const element = node.type === 'endtag' ? elements.get(node.uuid) : undefined;
			return element ? [element.depth + 1, element] : [node.depth, node.parentNode ?? null];
		};
		// The raw of a block can have its children and what closes it (`<title>a</title>` in `<svelte:head>`), so what
		// is after the last child is a remnant only from the end of the block on. The innermost block is the last one.
		const blockEnds: number[] = [];
		const skipBlockEnds = (start: number, end: number) => {
			let remnantStart = start;
			while (blockEnds.length > 0 && blockEnds.at(-1)! <= end) {
				remnantStart = Math.max(remnantStart, blockEnds.pop()!);
			}
			return remnantStart;
		};
		for (const [i, node] of nodeList.entries()) {
			const sequentailPrevNode = nodeList[i - 1] ?? null;
			const prevEndOffset = skipBlockEnds(
				sequentailPrevNode ? sequentailPrevNode.offset + sequentailPrevNode.raw.length : 0,
				node.offset,
			);
			if (node.type === 'psblock' && node.childNodes.length > 0) {
				blockEnds.push(node.offset + node.raw.length);
			}

			// What is before the end tag of a raw text element is its content, not a remnant
			if (node.type !== 'endtag' || !this.#isRawTextElement(node)) {
				const remnantNodes =
					this.#createContentOfUnclosedRawText(newNodeList, prevEndOffset, node.offset) ??
					this.#createRemnantNode(
						prevEndOffset,
						node.offset,
						...getPlaceBefore(node),
						invalidNode,
						whitespace,
					);

				if (remnantNodes) {
					newNodeList.push(...remnantNodes);
				}
			}

			newNodeList.push(node);
		}

		const lastNode = newNodeList.at(-1);
		if (!lastNode) {
			return newNodeList;
		}

		const remnantStart = skipBlockEnds(lastNode.offset + lastNode.raw.length, Number.POSITIVE_INFINITY);
		const remnantNodes =
			this.#createContentOfUnclosedRawText(newNodeList, remnantStart) ??
			this.#createRemnantNode(
				remnantStart,
				undefined,
				...(this.#isOpenAtEnd(lastNode)
					? ([lastNode.depth + 1, lastNode] as const)
					: ([lastNode.depth, lastNode.parentNode ?? null] as const)),
				invalidNode,
				whitespace,
			);

		if (!remnantNodes) {
			return newNodeList;
		}

		newNodeList.push(...remnantNodes);

		return newNodeList;
	}

	/** Whether the source ends in the content of a node: a start tag that nothing closes, of an element that has content */
	#isOpenAtEnd(node: MLASTNodeTreeItem): node is MLASTElement {
		if (node.type !== 'starttag' || node.pairNodeUuid !== null) {
			return false;
		}
		const isSelfClosing = node.tagCloseChar.startsWith('/');
		if (node.namespace !== 'http://www.w3.org/1999/xhtml') {
			return !isSelfClosing;
		}
		return (
			!detectVoidElement({ localName: node.nodeName.toLowerCase() }) &&
			!(isSelfClosing && this.#selfCloseType !== 'html')
		);
	}

	/**
	 * The content of a raw text element that the source ends in, as a text of the element. The content of one that has
	 * an end tag is no node (see `visitChildren`): what is before the end tag tells where it is. Without an end tag,
	 * the source after the start tag would be a remnant, and a `<` in it a character that the author forgot to escape.
	 *
	 * @param nodeList - The nodes before the content
	 * @param start - Where the content starts
	 * @param end - Where the content ends. The end of the source by default
	 * @returns The text, or `null` when the last of the nodes is not a raw text element without an end tag
	 */
	#createContentOfUnclosedRawText(
		nodeList: readonly MLASTNodeTreeItem[],
		start: number,
		end?: number,
	): readonly MLASTChildNode[] | null {
		// The elements that the source omits (the `body` after a `style` in `head`) are in the list as well
		const element = nodeList.findLast(node => node.raw !== '');
		if (
			element?.type !== 'starttag' ||
			element.pairNodeUuid !== null ||
			!this.#isRawTextElement(element) ||
			(this.#selfCloseType !== 'html' && element.tagCloseChar.startsWith('/'))
		) {
			return null;
		}
		const content = this.sliceFragment(start, end);
		if (!content.raw) {
			return null;
		}
		const nodes = this.visitText({ ...content, depth: element.depth + 1, parentNode: element }).filter(
			(node): node is MLASTChildNode => 'parentNode' in node,
		);
		this.#appendChildInPlace(element, ...nodes);
		return nodes;
	}

	/**
	 * @param tag - A start tag that the fragment's own open elements put in a namespace
	 * @param namespace - That namespace
	 */
	#setNamespace(tag: MLASTTag, namespace: NamespaceURI) {
		Object.assign(tag, { namespace });
	}

	/**
	 * @param text - A part of a tag
	 * @returns The first character that is not white space of the language, if there is one
	 */
	#firstNonSpace(text: string): string | undefined {
		for (const char of text) {
			if (!this.#spaceChars.includes(char)) {
				return char;
			}
		}
		return undefined;
	}

	#getEndLocation(token: Token) {
		return {
			offset: token.offset + token.raw.length,
			line: getEndLine(token.raw, token.line),
			col: getEndCol(token.raw, token.col),
		} as const;
	}

	/**
	 * Whether an end tag found in the content of a text is one that an element of the language's tree already owns.
	 * A language may merge the text on both sides of an end tag into one text node (parse5 does for `a</html>b` in
	 * `body`); searching that text for tags must not make a second copy of the end tag. The default takes the `</html>`
	 * in a text of `body`; a parser that knows the end tags of its tree can tell it by the offset of the tag.
	 *
	 * @param tag - An end tag found in the content of a text
	 * @param textParent - The parent of the text
	 * @returns `true` if an element already owns it
	 */
	isOwnedEndTag(tag: MLASTTag, textParent: MLASTParentNode | null): boolean {
		// Without the end tags of the language's tree: the `</html>` in a text of `body`, which the HTML tree owns
		return tag.nodeName.toLowerCase() === 'html' && textParent?.nodeName.toLowerCase() === 'body';
	}

	/**
	 * Whether a node is a raw-text element (`rawTextElements`): an element of that name in the HTML namespace. The
	 * tree construction reads the content of `style` and `script` as raw text only in the HTML namespace; in SVG and
	 * MathML (foreign content) they are ordinary elements whose content is markup and text.
	 *
	 * @see https://html.spec.whatwg.org/multipage/parsing.html#parsing-main-inforeign
	 * @param node - A node; one that has no namespace (a parser that does not resolve one) is taken by its name
	 * @returns `true` if its content is raw text
	 */
	#isRawTextElement(node: MLASTNodeTreeItem | MLASTParentNode): boolean {
		if (!this.#rawTextElements.includes(node.nodeName.toLowerCase())) {
			return false;
		}
		const namespace = 'namespace' in node ? node.namespace : undefined;
		return namespace === undefined || namespace === 'http://www.w3.org/1999/xhtml';
	}

	/**
	 * The pattern matches `</tagName` followed by a tab/LF/FF/CR/space/`>`/`/`
	 * (HTML LS §13.1.2.6) ASCII-case-insensitively. Caching avoids recompiling the
	 * `RegExp` for every `<script>` / `<style>` start tag in large documents.
	 */
	#getRawTextCloseTagPattern(tagName: string): RegExp {
		const cached = this.#rawTextCloseTagPatternCache.get(tagName);
		if (cached) {
			return cached;
		}
		const escapedName = tagName.replaceAll(/[$()*+.?[\\\]^{|}]/g, '\\$&');
		// `regexp/strict` cannot statically verify a pattern built from the
		// dynamic `escapedName` interpolation; the escape above is the contract
		// that makes this safe for any caller-supplied `rawTextElements` value.
		// eslint-disable-next-line regexp/strict
		const pattern = new RegExp(`</${escapedName}(?=[\\t\\n\\f\\r >/])`, 'i');
		this.#rawTextCloseTagPatternCache.set(tagName, pattern);
		return pattern;
	}

	#isDescendantOf(node: MLASTNodeTreeItem, potentialAncestor: MLASTNodeTreeItem): boolean {
		let current: MLASTParentNode | null = 'parentNode' in node ? (node.parentNode ?? null) : null;
		while (current) {
			if (current === potentialAncestor) {
				return true;
			}
			current = current.parentNode ?? null;
		}
		return false;
	}

	/**
	 * An end tag that no start tag is paired with closes nothing. A ghost start tag can own an end tag (the source
	 * writes `</body>` for an omitted `<body>`), so it is looked at like any other.
	 */
	#orphanEndTagToBogusMark(nodeList: readonly MLASTNodeTreeItem[]) {
		const newNodeList: MLASTNodeTreeItem[] = [];
		// The uuids of the end tags that the start tags so far are paired with
		const ownedEndTags = new Set<string>();
		// An end tag that is one of the element in another branch (`visitEndTagOfBranch`) is not what the element is paired with
		const startTags = new Set<string>();
		for (let node of nodeList) {
			if (node.type === 'starttag') {
				startTags.add(node.uuid);
				if (node.pairNodeUuid) {
					ownedEndTags.add(node.pairNodeUuid);
				}
			}
			if (
				node.type === 'endtag' &&
				!ownedEndTags.has(node.uuid) &&
				!(node.pairNodeUuid && startTags.has(node.pairNodeUuid))
			) {
				node = this.#convertIntoInvalidNode(node);
			}
			newNodeList.push(node);
		}
		return newNodeList;
	}

	#pairing(startTag: MLASTElement, endTag: MLASTElementCloseTag) {
		Object.assign(startTag, { pairNode: endTag, pairNodeUuid: endTag.uuid });
		Object.assign(endTag, { pairNode: startTag, pairNodeUuid: startTag.uuid });
		this.#appendChildInPlace(startTag.parentNode ?? null, endTag);
	}

	#parseEndTag(token: ChildToken, namelessFragment: boolean): MLASTElementCloseTag {
		const parsed = this.#parseTag(token, true, false, namelessFragment);

		if (!parsed.token || parsed.token.type !== 'endtag') {
			throw new ParserError("Expected end tag but it's not end tag", token);
		}

		return parsed.token;
	}

	#parseStartTag(token: ChildToken, overwriteProps: Partial<MLASTElement>, namelessFragment: boolean): MLASTElement {
		const parsed = this.#parseTag(token, true, false, namelessFragment);

		if (!parsed.token || parsed.token.type !== 'starttag') {
			throw new ParserError("Expected start tag but it's not start tag", token);
		}

		const startTag: MLASTElement = {
			...parsed.token,
			...overwriteProps,
		};

		this.#appendChildInPlace(token.parentNode, startTag);
		return startTag;
	}

	/**
	 * Reads the first tag of the raw text of the token.
	 *
	 * @param token - The text that starts with the characters before the tag
	 * @param praseAttr - Whether the attributes are parsed
	 * @param failSafe - The text is searched for tags, not read as one: a tag that cannot be read does not throw, and
	 *   the `<` is returned with what precedes it as text (`__left`) and the rest of the text as `__right`
	 * @param namelessFragment - Whether a tag without a name (JSX `<>`) is recognized
	 */
	#parseTag(token: ChildToken, praseAttr: boolean, failSafe: boolean, namelessFragment: boolean) {
		const raw = token.raw;
		const depth = token.depth;
		const initialOffset = token.offset;
		const initialLine = token.line;
		const initialCol = token.col;

		let offset = initialOffset;
		let line = initialLine;
		let col = initialCol;

		let tagStartOffset = offset;
		let tagStartLine = line;
		let tagStartCol = col;

		let state: TagState = TagState.BeforeOpenTag;
		let beforeOpenTagChars = '';
		let tagName = '';
		let selfClosingSolidusChar = '';
		let isOpenTag = true;
		const attrs: MLASTAttr[] = [];

		const chars = new CharQueue(raw);
		while (chars.hasNext) {
			if (state === TagState.AfterOpenTag) {
				break;
			}

			const char = chars.shift()!;

			stateSwitch: switch (state) {
				case TagState.BeforeOpenTag: {
					if (char === '<') {
						const beforeOpenTag = this.createToken(beforeOpenTagChars, offset, line, col);
						({ offset, line, col } = this.#getEndLocation(beforeOpenTag));

						tagStartOffset = offset;
						tagStartLine = line;
						tagStartCol = col;

						// Add `<` length
						col += 1;
						offset += 1;

						state = TagState.FirstCharOfTagName;
						break;
					}
					beforeOpenTagChars += char;
					break;
				}
				case TagState.FirstCharOfTagName: {
					if (this.isTagNameStart(char)) {
						tagName += char;
						state = TagState.TagName;
						break;
					}
					if (char === '/') {
						isOpenTag = false;
						break;
					}
					// `</>` is one tag for the tokenizer, which drops it (missing-end-tag-name)
					if (char === '>' && (namelessFragment || !isOpenTag)) {
						state = TagState.AfterOpenTag;
						break;
					}
					chars.unshift(char);
					state = TagState.AfterOpenTag;
					break;
				}
				case TagState.TagName: {
					if (this.#spaceChars.includes(char)) {
						chars.unshift(char);
						if (!isOpenTag) {
							// Add `/` of `</`(close tag) length
							offset += 1;
							col += 1;
						}
						offset += tagName.length;
						col += tagName.length;
						state = TagState.Attrs;
						break;
					}

					if (char === '/') {
						chars.unshift(char);
						state = TagState.AfterAttrs;
						break;
					}

					if (char === '>') {
						state = TagState.AfterOpenTag;
						break;
					}

					tagName += char;
					break;
				}
				case TagState.Attrs: {
					if (!praseAttr) {
						state = TagState.AfterAttrs;
						break stateSwitch;
					}

					chars.unshift(char);
					let leftover = chars.rest();

					// The same characters as those that `TagState.AfterAttrs` skips: with others (`trim()` removes U+00A0),
					// each of the two states would give the same text back to the other without end
					for (;;) {
						const start = this.#firstNonSpace(leftover);
						if (start === undefined) {
							break;
						}
						if (start === '/' || start === '>') {
							chars.replaceRest(leftover);
							state = TagState.AfterAttrs;
							break stateSwitch;
						}

						let attr: ReturnType<Parser['visitAttr']>;
						try {
							attr = this.visitAttr({
								raw: leftover,
								offset,
								line,
								col,
							});
						} catch (error) {
							if (isFatalError(error)) {
								throw error;
							}
							// The text that is searched for tags (`failSafe`) is not a document that has to be well
							// formed: a tag that cannot be read, such as one that has a value that is not closed, is
							// text and what follows it is read again. The tokenizer drops such a tag together with
							// the rest of the input (eof-in-tag); keeping the rest is a deliberate departure, so that
							// one malformed fragment does not hide the markup after it.
							// @see https://html.spec.whatwg.org/multipage/parsing.html#attribute-value-(double-quoted)-state
							if (failSafe && error instanceof ParserError) {
								return {
									__left: beforeOpenTagChars + '<',
									__right: raw.slice(beforeOpenTagChars.length + 1),
								};
							}
							throw error;
						}

						// An override of `visitAttr` that reads nothing would get the same text again without end. That is a
						// defect of the parser, not of the document, so a fatal error is thrown, in `failSafe` too.
						if (leftover === attr.__rightText) {
							throw Object.assign(new SyntaxError(`Invalid attribute syntax: ${leftover}`), {
								line,
								col,
								raw: leftover,
							});
						}

						({ offset, line, col } = this.#getEndLocation(attr));

						leftover = attr.__rightText == null ? '' : `${attr.__rightText}`;

						delete attr.__rightText;

						attrs.push(attr);
					}

					// `leftover` was made of every character that was left: there is none after it
					chars.clear();

					break;
				}
				case TagState.AfterAttrs: {
					if (char === '>') {
						state = TagState.AfterOpenTag;
						break;
					}

					// A solidus is the start of `/>` only when `>` follows it at once: after any other character it is a
					// parse error and is dropped (unexpected-solidus-in-tag). See also `ParserOptions#spaceInSelfClosing`
					if (this.#spaceChars.includes(char)) {
						selfClosingSolidusChar =
							this.#spaceInSelfClosing && selfClosingSolidusChar ? selfClosingSolidusChar + char : '';
						break;
					}

					if (char === '/') {
						const rest = chars.rest();
						const comment = this.#commentsInTag ? /^(?:\*.*?\*\/|\/[^\n]*\n)/s.exec(rest)?.[0] : undefined;
						if (comment !== undefined) {
							selfClosingSolidusChar = '';
							chars.replaceRest(rest.slice(comment.length));
							break;
						}
						selfClosingSolidusChar = char;
						break;
					}

					if (!praseAttr) {
						break;
					}

					// A character that is not `>` after a solidus is an unexpected-solidus-in-tag parse error, and it
					// is read as the start of an attribute name: the tokenizer never gives up.
					// @see https://html.spec.whatwg.org/multipage/parsing.html#self-closing-start-tag-state
					selfClosingSolidusChar = '';
					chars.unshift(char);
					// The attribute starts where the characters that are read so far end: the name of the tag and the
					// solidus are not counted in `offset` yet
					({ offset, line, col } = this.#getEndLocation(
						this.createToken(
							raw.slice(0, raw.length - chars.rest().length),
							initialOffset,
							initialLine,
							initialCol,
						),
					));
					state = TagState.Attrs;
					break;
				}
			}
		}

		const leftover = chars.rest();

		const endsInName = !leftover && state === TagState.TagName;

		if (!failSafe && (endsInName || (!namelessFragment && tagName === ''))) {
			const tag = raw.slice(tagStartOffset - initialOffset);
			throw new ParserError(`${endsInName ? 'Invalid tag syntax' : 'No tag name'}: "${tag}"`, {
				line: tagStartLine,
				col: tagStartCol,
				raw: tag,
			});
		}

		const rawCodeFragment = raw.slice(beforeOpenTagChars.length, raw.length - leftover.length);

		if (!rawCodeFragment) {
			return {
				__left: beforeOpenTagChars,
				__right: leftover,
			};
		}

		const tagToken = this.createToken(rawCodeFragment, tagStartOffset, tagStartLine, tagStartCol);

		const isFragment = tagName === '';
		const elementType = this.detectElementType(tagName);

		const commons = {
			depth,
			nodeName: isFragment ? '#jsx-fragment' : tagName,
			parentNode: null,
			parentNodeUuid: null,
		};

		const tag: MLASTTag = isOpenTag
			? {
					...tagToken,
					...commons,
					type: 'starttag',
					elementType,
					// What a component renders is not known from its name, so an authored
					// element is not given the name: `<Svg>` and `<Math>` would enter
					// their namespaces, as `getNamespace` compares names in lowercase.
					namespace:
						'namespace' in token
							? (token.namespace as NamespaceURI)
							: this.#getNamespace(elementType === 'authored' ? null : tagName, token.parentNode),
					attributes: attrs,
					childNodes: [],
					pairNode: null,
					pairNodeUuid: null,
					tagOpenChar: '<',
					tagCloseChar: selfClosingSolidusChar + '>',
					blockBehavior: null,
					isGhost: false,
					isFragment,
				}
			: {
					...tagToken,
					...commons,
					type: 'endtag',
					pairNode: {} as MLASTElement,
					pairNodeUuid: null,
					tagOpenChar: '</',
					tagCloseChar: '>',
				};

		return {
			token: tag,
			__left: beforeOpenTagChars,
			__right: leftover,
		};
	}

	/** Takes the nodes, and the copies of them that are invalid nodes, out of the child nodes of their parent. */
	#removeChildren(parentNode: MLASTParentNode, nodes: ReadonlySet<MLASTNodeTreeItem>) {
		const uuids = new Set([...nodes].map(node => node.uuid));
		const childNodes = parentNode.childNodes.filter(
			child => !nodes.has(child) && !(child.type === 'invalid' && uuids.has(child.uuid)),
		);
		Object.assign(parentNode, { childNodes });
	}

	/**
	 * Keeps one node for each position and name. Two nodes are at one position when a parser reports a tag that it
	 * has already reported: an element that is open at `</body>` takes the white space after it, which makes the one
	 * text node that spans the end tag, and the tag that is found again in that text is the end tag of the element, a
	 * second time.
	 *
	 * The node that is kept is the one that has a pair (the tag that its parser reported, which the start tag points at), or
	 * the first one when no node has. A node that is not kept is taken out of its parent as well: a node that is in the
	 * tree and not in the list is one that nothing can map.
	 *
	 * Three kinds of node are never a second report of a tag, so they are all kept: the same node when it is in the tree
	 * twice (the second is only another way to it, and it is kept once), an element that has no source (`raw` is empty), and a
	 * node that has children. Several elements without a source can be at one position, as the first child of an
	 * element starts where its parent's start tag ends, and taking a node that has children out of the list would
	 * leave them under a parent that nothing can map.
	 *
	 * @disruptive
	 * @param nodeOrders [Disruptive change]
	 */
	#removeDeprecatedNode(nodeOrders: readonly MLASTNodeTreeItem[]) {
		const sorted = nodeOrders.toSorted(sortNodes);

		const seen = new Set<MLASTNodeTreeItem>();
		const dropped = new Set<number>();
		const kept = new Map<string, number>();
		for (const [index, node] of sorted.entries()) {
			if (seen.has(node)) {
				dropped.add(index);
				continue;
			}
			seen.add(node);
			const own =
				(node.type === 'starttag' && node.raw === '') || ('childNodes' in node && node.childNodes.length > 0);
			const id = own ? `own:${index}` : `${node.offset}::${node.nodeName}`;
			const current = kept.get(id);
			if (current === undefined) {
				kept.set(id, index);
			} else if (hasPair(node) && !hasPair(sorted[current] as MLASTNodeTreeItem)) {
				dropped.add(current);
				kept.set(id, index);
			} else {
				dropped.add(index);
			}
		}

		const keptNodes = new Set([...kept.values()].map(index => sorted[index]));
		const removed = new Map<MLASTParentNode, Set<MLASTNodeTreeItem>>();
		for (const index of dropped) {
			const node = sorted[index] as MLASTNodeTreeItem;
			// The same node that is in the tree twice is kept once, and it is not taken out of its parent
			if (keptNodes.has(node) || !node.parentNode) {
				continue;
			}
			const siblings = removed.get(node.parentNode) ?? new Set();
			removed.set(node.parentNode, siblings.add(node));
		}
		for (const [parentNode, nodes] of removed) {
			this.#removeChildren(parentNode, nodes);
		}
		return sorted.filter((_, index) => !dropped.has(index));
	}

	/** Removes the white space that stands for what is before the code (an embedded parse, a masked front matter) */
	#removeOffsetSpaces(nodeList: readonly MLASTNodeTreeItem[], options?: ParseOptions): readonly MLASTNodeTreeItem[] {
		const offsetOffset = options?.offsetOffset ?? 0;
		const offsetLine = options?.offsetLine ?? 1;
		const offsetColumn = options?.offsetColumn ?? 1;

		if (offsetOffset === 0) {
			return nodeList;
		}

		// Elements that the tree construction inserted before the first token have an empty raw; they are placed where
		// the code starts
		const index = nodeList.findIndex(node => node.raw !== '');
		for (const node of index === -1 ? nodeList : nodeList.slice(0, index)) {
			this.updateLocation(node, {
				offset: offsetOffset,
				line: offsetLine,
				col: offsetColumn,
			});
		}

		const firstNode = nodeList[index];

		if (!firstNode || firstNode.type !== 'text') {
			return nodeList;
		}

		const raw = firstNode.raw.slice(offsetOffset);

		if (!raw) {
			if (firstNode.parentNode) {
				this.#removeChildren(firstNode.parentNode, new Set([firstNode]));
			}
			return nodeList.toSpliced(index, 1);
		}

		// The data that the parser handed over (`MLASTText#data`) loses the same offset spaces, which are white space
		// and so one character each in the data as in the raw; data that does not start with them is dropped
		if (firstNode.data !== undefined) {
			const removed = firstNode.raw.slice(0, offsetOffset);
			if (firstNode.data.startsWith(removed)) {
				Object.assign(firstNode, { data: firstNode.data.slice(offsetOffset) });
			} else {
				delete (firstNode as { data?: string }).data;
			}
		}

		// The child nodes of the parent have a copy of a text that is invalid there
		const copies = firstNode.parentNode?.childNodes.filter(
			child => child !== firstNode && child.uuid === firstNode.uuid,
		);
		for (const node of [firstNode, ...(copies ?? [])]) {
			this.updateRaw(node, raw);
			this.updateLocation(node, {
				offset: offsetOffset,
				line: offsetLine,
				col: offsetColumn,
			});
		}

		return nodeList;
	}

	/**
	 * Puts back what a parse of one document keeps in the instance (the state of the subclass, the depth, the embedded
	 * parse errors). It runs when a parse ends, whether it returned or threw: the result of a document does not depend on
	 * what the same instance parsed before, and one instance (`parser` of `@markuplint/html-parser`) parses every file of
	 * a run. A parse of an instance is not entered again from within the same instance (`parse` throws
	 * `UnexpectedCallError`): the reset would take the state from the outer one.
	 */
	#reset() {
		this.state = structuredClone(this.#defaultState);
		this.#defaultDepth = 0;
		this.#embeddedParseErrors = [];
		this.#fragmentNamespaces.clear();
		this.#walkMethodSequentailPrevNode = null;
		this.#tagNames = null;
		this.#blocks = null;
		this.#flatStatements = [];
		this.#tagsOfStatements = new Set();
		this.#understoodBlocks = new Set();
	}

	/**
	 * Subclass hook for parsers that delegate to an embedded parse() call —
	 * e.g., `@markuplint/markdown-parser` parsing inline HTML blocks via a
	 * private `HtmlParser` instance, or `@markuplint/pug-parser` re-running
	 * each raw HTML line through `HtmlInPugParser`. Push the embedded
	 * document's `parseErrors` here so the top-level `parse()` can merge
	 * them into the outer `MLASTDocument.parseErrors`.
	 *
	 * If the embedded document has no `parseErrors`, this is a no-op.
	 *
	 * @param parseErrors - Parse errors collected by the embedded parser. May be `undefined`.
	 */
	protected accumulateParseErrors(parseErrors: readonly MLASTParseError[] | undefined): void {
		if (parseErrors && parseErrors.length > 0) {
			this.#embeddedParseErrors.push(...parseErrors);
		}
	}

	/**
	 * @internal Read-only snapshot of accumulated embedded parse errors.
	 * Used by {@link Parser.parse} to merge them with the top-level tokenize
	 * result. Subclasses should not call this directly — push via
	 * {@link Parser.accumulateParseErrors} instead.
	 */
	get embeddedParseErrors(): readonly MLASTParseError[] {
		return this.#embeddedParseErrors;
	}

	#setRawCode(rawCode: string, originalRawCode?: string) {
		this.#rawCode = rawCode;
		this.#positions = new PositionFinder(rawCode);
		this.#originalRawCode = originalRawCode ?? this.#originalRawCode;
	}

	/**
	 * Prevents text content from bleeding into adjacent elements that
	 * occupy a later (or overlapping) source range.
	 *
	 * Skips trimming when the text node is a descendant of the next node
	 * in the tree hierarchy, because synthetic parsers (e.g., Markdown)
	 * can produce child elements that share the same source range as their
	 * parent and therefore appear before the parent in offset-sorted order.
	 */
	#trimText(nodeList: readonly MLASTNodeTreeItem[]) {
		const newNodeList: MLASTNodeTreeItem[] = [];
		let prevNode: MLASTNodeTreeItem | null = null;
		for (const node of nodeList) {
			if (prevNode?.type === 'text' && node.raw.length > 0) {
				const prevNodeEndOffset = prevNode.offset + prevNode.raw.length;
				const nodeStartOffset = node.offset;
				if (prevNodeEndOffset > nodeStartOffset && !this.#isDescendantOf(prevNode, node)) {
					const prevNodeRaw = prevNode.raw;
					const prevNodeTrimmedRaw = prevNodeRaw.slice(0, nodeStartOffset - prevNode.offset);
					this.updateRaw(prevNode, prevNodeTrimmedRaw);
					// The data that the parser handed over is that of the whole raw (`MLASTText#data`)
					if (prevNode.data !== undefined) {
						delete (prevNode as { data?: string }).data;
					}
				}
			}
			newNodeList.push(node);
			prevNode = node;
		}
		return newNodeList;
	}
}

/** Whether a tag is paired with the tag that opens or closes it. */
function hasPair(node: MLASTNodeTreeItem): boolean {
	return 'pairNodeUuid' in node && node.pairNodeUuid != null;
}
