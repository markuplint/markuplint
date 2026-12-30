import type {
	AttrNameRoute,
	AttrValueDecoding,
	DuplicateAttrPrecedence,
	ElementType,
	EndTagType,
	IntegrationPoints,
	ExpressionLanguage,
	LiteralValueDeclaration,
	MLASTParentNode,
	MLASTParseError,
	MLASTPreprocessorSpecificBlock,
	ParserOptions as ConfigParserOptions,
	TextReading,
} from '@markuplint/ml-ast';

/**
 * Configuration options for initializing a Parser instance,
 * controlling how the parser handles tags, attributes, and whitespace.
 */
export type ParserOptions = {
	readonly booleanish?: boolean;
	readonly attrExpressionLanguage?: ExpressionLanguage;
	readonly literalValues?: LiteralValueDeclaration;
	readonly templateContent?: 'separate-tree' | 'in-place';
	readonly slotElement?: 'html' | 'framework';
	readonly hasChildrenProp?: boolean;
	readonly endTagType?: EndTagType;
	readonly ignoreTags?: readonly IgnoreTag[];
	readonly maskChar?: string;
	readonly tagNameCaseSensitive?: boolean;
	readonly componentNameVariants?: boolean;
	readonly attrNameCaseSensitive?: boolean;
	readonly attrNameRoute?: AttrNameRoute;
	readonly duplicateAttrPrecedence?: DuplicateAttrPrecedence;
	readonly componentDuplicateAttrPrecedence?: DuplicateAttrPrecedence;
	readonly attrValueDecoding?: AttrValueDecoding;
	readonly componentAttrValueDecoding?: AttrValueDecoding;
	readonly textReading?: TextReading;
	readonly integrationPoints?: IntegrationPoints;
	readonly markupInCode?: boolean;
	readonly selfCloseType?: SelfCloseType;
	/**
	 * Whether white space can be between the solidus and the `>` that close a tag (`<a / >`), as in a language in which each
	 * of the two is a token (JSX). In HTML such a solidus closes nothing.
	 *
	 * @see https://html.spec.whatwg.org/multipage/parsing.html#self-closing-start-tag-state
	 */
	readonly spaceInSelfClosing?: boolean;
	/**
	 * Whether a comment of JavaScript can be between the attributes of a tag (`/*` up to its end, or `// b` up to the end
	 * of the line), as in Astro and Svelte. It is no attribute. In HTML each word of it is one.
	 */
	readonly commentsInTag?: boolean;
	/**
	 * The characters that separate the attributes of a tag, and its name from them. They end a value without quotes as
	 * well, unless {@link Parser.visitAttr} is told the characters that do. The ASCII white space without it, as in HTML,
	 * where any other character (U+00A0) starts the name of an attribute.
	 *
	 * @see https://html.spec.whatwg.org/multipage/parsing.html#before-attribute-name-state
	 */
	readonly spaceChars?: readonly string[];
	readonly rawTextElements?: readonly string[];
	/**
	 * What {@link Parser.parse} does with a leading U+FEFF (BOM) before tokenization.
	 * The HTML Standard skips it, so it is not content.
	 *
	 * - `'mask'`: it becomes one space. For a tokenizer that takes the BOM for text
	 *   (parse5) or counts from the character after it (`svelte/compiler`) and that
	 *   does not read a leading space as meaning anything.
	 * - `'strip'`: the tokenizer is given the source without it, and the positions
	 *   are moved one character later afterwards. For a tokenizer that strips the
	 *   BOM itself (`pug-lexer`, `remark`) or reads a leading space as meaning
	 *   something (Pug's indentation, a Markdown front matter), where `'mask'`
	 *   would change the tree.
	 *
	 * Leave it unset when the tokenizer already handles a BOM correctly.
	 */
	readonly leadingBom?: 'mask' | 'strip';
};

/**
 * Options passed to a single parse invocation, extending the base config parser options
 * with offset positioning and depth control for embedded code fragments.
 *
 * For the many parts of one source, use {@link parseEmbedded}: with the offsets alone, each parse reads white space as
 * long as the source before the part.
 */
export type ParseOptions = ConfigParserOptions & {
	readonly offsetOffset?: number;
	readonly offsetLine?: number;
	readonly offsetColumn?: number;
	readonly depth?: number;
};

/**
 * The result of tokenizing raw source code, containing the AST nodes
 * and metadata about whether the parsed content is a document fragment.
 *
 * @template N - The AST node type produced by the tokenizer
 * @template State - The parser state type carried through tokenization
 */
export type Tokenized<N extends {} = {}, State extends unknown = null> = {
	readonly ast: N[];
	readonly isFragment: boolean;
	readonly state?: State;
	/**
	 * Non-fatal parser conformance errors collected during tokenisation.
	 * Optional — parsers that have no equivalent surface (e.g., raw regex
	 * tokenizers) simply omit it. Propagated unchanged onto
	 * `MLASTDocument.parseErrors` by {@link Parser.parse}.
	 */
	readonly parseErrors?: readonly MLASTParseError[];
};

/**
 * A minimal source token representing a raw string fragment
 * along with its starting position in the source code.
 */
export type Token = {
	readonly raw: string;
	readonly offset: number;
	readonly line: number;
	readonly col: number;
};

/**
 * A token that belongs to a parent node in the AST, extending the base Token
 * with nesting depth and a reference to the enclosing parent node.
 */
export type ChildToken = Token & {
	readonly depth: number;
	readonly parentNode: MLASTParentNode | null;
};

/**
 * Determines how self-closing tags (e.g., `<br />`) are interpreted.
 *
 * - `"html"`: Only void elements are treated as self-closing (HTML spec behavior)
 * - `"xml"`: The self-closing solidus (`/`) determines self-closing behavior
 * - `"html+xml"`: Either void elements or the self-closing solidus cause self-closing
 */
export type SelfCloseType = 'html' | 'xml' | 'html+xml';

/**
 * Represents a tagged code block (e.g., template expressions or preprocessor directives)
 * that was extracted from the source during the ignore-block phase.
 */
export type Code = {
	readonly type: string;
	readonly renderedText?: IgnoreTag['renderedText'];
	readonly rendersUnknownElement?: IgnoreTag['rendersUnknownElement'];
	readonly rendersNothing?: boolean;
	readonly index: number;
	readonly startTag: string;
	readonly taggedCode: string;
	readonly endTag: string | null;
	resolved: boolean;
};

/**
 * Defines a pattern for identifying blocks of code that should be masked
 * (replaced with placeholder characters) before parsing, such as template
 * language expressions or preprocessor directives.
 */
export type IgnoreTag = {
	/**
	 * What the block is called in the tree (`#ps:<type>`). A type that ends in `-comment` is a comment of the language,
	 * which renders nothing: the rules do not take it for something that may change what is around it
	 * (`MLBlock#rendersNothing` of `@markuplint/ml-core`), and in a tag it is no attribute.
	 */
	readonly type: string;
	readonly start: Readonly<RegExp> | string;
	readonly end: Readonly<RegExp> | string;
	/**
	 * Gives the blocks in the order of the code, none of them in another, for a language in which `start` and `end` do not
	 * tell them: the `}` that ends a `${a}` can be another one than the first. The two patterns are not used then.
	 *
	 * @param code - The code that is parsed, without the masks of other tags. The white space for the offset of an embedded
	 *   source is before it
	 */
	readonly findBlocks?: (code: string) => Iterable<Pick<Code, 'index' | 'startTag' | 'taggedCode' | 'endTag'>>;
	/**
	 * What every block of the tag renders, whatever its code is (`MLASTPreprocessorSpecificBlock#renderedText`): `[]`
	 * for a comment, `[null]` for an output. Without it, {@link readStatements} tells it, or else the block may be the
	 * start or the end of a condition around what is beside it (`<% if (a) { %>` … `<% } %>`).
	 */
	readonly renderedText?: MLASTPreprocessorSpecificBlock['renderedText'];
	/**
	 * `false` when the language writes what a block of the tag gives as a text, so that no element comes from it
	 * (`MLASTPreprocessorSpecificBlock#rendersUnknownElement`).
	 */
	readonly rendersUnknownElement?: MLASTPreprocessorSpecificBlock['rendersUnknownElement'];
	/**
	 * Whether the code between the start and the end renders nothing and has no part in what is around it (`<% a = 1 %>`,
	 * `{% set a = 1 %}`). `false` when it may render something, as far as the code tells: a function that is called may write
	 * to the output in some languages.
	 */
	readonly rendersNothing?: (code: string) => boolean;
	/**
	 * Reads what the code between the start and the end does to the statements of the language, for
	 * `MLASTDocument#flatStatements`. Without it, the block has no part in one.
	 */
	readonly readStatements?: (code: string) => readonly StatementEvent[];
};

/**
 * What a part of the code of a block does to the statements of a template language. One block may do several
 * (`<?php endwhile; else: ?>`), in the order of its code. A code that has nothing to do with a statement gives none.
 *
 * - `open`: a statement starts, and with it its first branch. It ends at the `close` of the same `name`
 *   - without a `type`, it is one whose branches are not read; it is there so that its end is not taken for the end of
 *     another one
 *   - `mayBranch`: one without a `type` whose branches are read when it has a next one, as it then renders one of them. What
 *     is before the `else` may be repeated (`{{#list items}}…{{else}}…{{/list}}`)
 *   - `mayHaveNoEnd`: the same tag is used with an end and without one (`{% set %}`)
 *   - `isRaw`: what is in it is text
 *   - `isInCode`: it starts nothing of the markup itself, and may be around what does: the `(` of `xs.forEach(x => {`
 *   - `givesContent`: what is in it is given to code that may render something around it, or render it in another place
 *     (`<%= content_tag(:li) do %>`, `{% call item() %}`). Not for code that is known to render its content in place
 *   - `pair`: two statements with the same `pair`, an `each` and an `if`, one right after the other, are the two
 *     branches of one (`{{#a}}…{{/a}}{{^a}}…{{/a}}`)
 * - `next`: the next branch of the innermost statement starts. `else` is the one for when no other is rendered.
 *   With a `name`, it is one of a statement of that name only
 *   - `mayFallInto`: the branch before it goes on in it, unless it has a `leave`
 * - `leave`: the code leaves the branch (`break`)
 * - `close`: the innermost statement ends
 * - `output`: the code may render something itself, beside what it does to the statements (`<?php the_title(); if ($a): ?>`)
 * - `unknown`: the code may start, go on with or end a statement
 */
export type StatementEvent =
	| {
			readonly kind: 'open';
			readonly name: string;
			readonly type?: 'if' | 'each' | 'switch';
			readonly expression?: string;
			readonly mayBranch?: boolean;
			readonly mayHaveNoEnd?: boolean;
			readonly isRaw?: boolean;
			readonly isInCode?: boolean;
			readonly givesContent?: boolean;
			readonly pair?: string;
	  }
	| {
			readonly kind: 'next';
			readonly type: 'if:elseif' | 'switch:case' | 'else';
			readonly expression?: string;
			readonly name?: string;
			readonly mayFallInto?: boolean;
	  }
	| { readonly kind: 'leave' }
	| { readonly kind: 'close'; readonly name: string }
	| { readonly kind: 'output' }
	| { readonly kind: 'unknown' };

/** The name of a tag that has a block of a template language in it, or directly after it */
export type TagNameWithBlock = {
	/** The offset of the `<` */
	readonly tagStart: number;
	readonly isEndTag: boolean;
	/** The offset of the first character of the name */
	readonly start: number;
	/** The offset after the name. A block that starts there stands for attributes */
	readonly end: number;
	/** Whether the name has a block in it, so that what element it is is not known */
	readonly hasBlock: boolean;
	/** What the name starts with before the block, in lower case (`h` of `<h<%= level %>>`) */
	readonly literal: string;
	/** What two names are compared by: how a block is spaced and the case of the letters make no difference */
	readonly key: string;
};

/**
 * The result of masking ignore-tagged code blocks in the source, preserving
 * the original source alongside the replaced version and a stack of extracted codes.
 */
export type IgnoreBlock = {
	readonly source: string;
	readonly replaced: string;
	readonly stack: readonly Code[];
	readonly maskChar: string;
	/** The names of the tags that have a block in or directly after them, by the offset of the tag. Absent when no tag has */
	readonly tagNames?: ReadonlyMap<number, TagNameWithBlock>;
	/** The offsets of the blocks that have nothing but tags of `MLASTDocument#flatStatements`, which render nothing */
	readonly tagsOfStatements?: ReadonlySet<number>;
};

/**
 * Defines a pair of quote delimiters and the value type they enclose,
 * used when parsing attribute values with non-standard quoting
 * (e.g., JSX expression braces or template literals).
 */
export type QuoteSet = {
	readonly start: string;
	readonly end: string;
	readonly type: ValueType;
	readonly parser?: CustomParser;
};

/**
 * A function that attempts to parse a code string, throwing a SyntaxError
 * if the code is invalid. Used by the safe script parser to determine
 * the boundary of valid script content.
 */
export type CustomParser = (code: string) => void;

/**
 * The semantic type of an attribute value, distinguishing between
 * plain string values and script/expression values.
 */
export type ValueType = 'string' | 'script';

/**
 * The name of an element that is not the one of its tag but a string that the code gives, as in `<component is="p">` of Vue
 * and `<svelte:element this="p">` of Svelte.
 */
export type ValueName = {
	/** The name that the string gives, in the case of the string */
	readonly name: string;
	/** The type of an element of that name */
	readonly elementType: ElementType;
	/** Tells the attribute that gives the name, by its own ({@link MLASTHTMLAttr.namesElement}) */
	readonly attrName?: RegExp;
};
