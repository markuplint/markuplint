import type { MLASTDocument } from '@markuplint/ml-ast';
import type { ParseOptions } from '@markuplint/parser-utils';

import { HtmlParser } from '@markuplint/html-parser';
import { NativeCodeError } from '@markuplint/js-native';
import { ParserError, PositionFinder, parseEmbedded } from '@markuplint/parser-utils';

import { findTemplateLiterals, type TemplateLiteralInfo } from './find-template-literals.js';

/** What the expressions of a template literal are found by */
type Template = Pick<TemplateLiteralInfo, 'htmlContent' | 'contentStart' | 'expressions'>;

const NO_TEMPLATE: Template = { htmlContent: '', contentStart: 0, expressions: [] };

/**
 * Parser for tagged template literals containing HTML.
 * Extracts HTML content from tagged template expressions (e.g., `html\`<div>...</div>\``)
 * and delegates HTML parsing to the standard HtmlParser with `${...}` expressions
 * masked as preprocessor-specific blocks. A template literal in an expression is parsed by itself when
 * it has one of the tags.
 *
 * JSX syntax is intentionally not supported: the source is read as TypeScript without it, so files
 * containing JSX (`.tsx`) fail to parse.
 * Use `@markuplint/jsx-parser` for JSX/TSX files.
 */
export class TaggedTemplateLiteralParser extends HtmlParser {
	readonly #tagNames: readonly string[];
	/**
	 * The template literal that is being parsed. An object, because `findBlocks` is made before `super()` returns, where
	 * there is no `this`.
	 */
	readonly #current: { template: Template };

	/**
	 * Creates a new parser for tagged template literals.
	 *
	 * @param tagNames - Tag function names to recognize as HTML templates (default: `['html']`).
	 *   For example, `['html', 'svg']` would match both `html\`...\`` and `svg\`...\``.
	 *   Member expressions are resolved to their property name, so `LitElement.html\`...\``
	 *   matches the tag name `'html'`.
	 */
	constructor(tagNames: readonly string[] = ['html']) {
		const current = { template: NO_TEMPLATE };
		super({
			ignoreTags: [
				{
					type: 'ttl-expression',
					// Not used, as `findBlocks` gives the blocks
					start: '${',
					end: '}',
					findBlocks: code => blocksOf(current.template, code),
				},
			],
			markupInCode: true,
		});
		this.#tagNames = tagNames;
		this.#current = current;
	}

	/**
	 * Parses a TypeScript/JavaScript source file, extracts tagged template literals
	 * matching the configured tag names, and parses their HTML content.
	 * Each `${...}` expression within the template is preserved as a
	 * `#ps:ttl-expression` preprocessor-specific block in the resulting AST.
	 *
	 * @param rawCode - The full TypeScript/JavaScript source code
	 * @param options - Parse options forwarded to the underlying HTML parser
	 * @returns The parsed AST document containing nodes from all matched template literals
	 * @throws {ParserError} When the source has a syntax error
	 * @throws {NativeCodeError} When the native code that reads the source cannot be loaded
	 */
	parse(rawCode: string, options?: ParseOptions): MLASTDocument {
		const positions = new PositionFinder(rawCode);

		let templateLiterals;
		try {
			templateLiterals = findTemplateLiterals(rawCode, this.#tagNames);
		} catch (error) {
			if (error instanceof NativeCodeError || error instanceof ParserError) {
				throw error;
			}
			// Not `isFatalError()`: as in `Parser#parse`, what the reading of a source fails with is an error of the source.
			// The stack of the module of WebAssembly ends with a `RangeError` for one that is nested deeply
			throw this.parseError(error);
		}

		if (templateLiterals.length === 0) {
			return {
				raw: rawCode,
				nodeList: [],
				isFragment: true,
			};
		}

		// Parse all matched template literals and merge their node lists.
		const allNodeLists: MLASTDocument['nodeList'][number][] = [];

		try {
			for (const tpl of templateLiterals) {
				this.#current.template = tpl;
				const place = { offset: tpl.contentStart, ...positions.at(tpl.contentStart) };

				const doc = parseEmbedded(tpl.htmlContent, place, (code, offsets) =>
					super.parse(code, { ...options, ...offsets }),
				);

				allNodeLists.push(...doc.nodeList);
			}
		} finally {
			// The parser lives on, and the source does not have to
			this.#current.template = NO_TEMPLATE;
		}

		return {
			raw: rawCode,
			nodeList: allNodeLists,
			isFragment: true,
		};
	}
}

/** The expressions of a template literal, in the code that it is parsed in. */
function blocksOf({ htmlContent, contentStart, expressions }: Template, code: string) {
	const movement = code.length - htmlContent.length - contentStart;
	return expressions.map(({ raw, start }) => ({
		index: start + movement,
		startTag: raw.slice(0, 2),
		taggedCode: raw.slice(2, -1),
		endTag: raw.slice(-1),
	}));
}

/**
 * Default singleton parser instance configured to match the `html` tag name.
 */
export const parser = new TaggedTemplateLiteralParser();
