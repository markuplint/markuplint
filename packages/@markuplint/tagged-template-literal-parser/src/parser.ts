import type { MLASTDocument } from '@markuplint/ml-ast';
import type { ParseOptions } from '@markuplint/parser-utils';

import { HtmlParser } from '@markuplint/html-parser';
import { NativeCodeError } from '@markuplint/js-native';
import { ParserError, PositionFinder, parseEmbedded } from '@markuplint/parser-utils';

import { findTemplateLiterals } from './find-template-literals.js';

/**
 * Parser for tagged template literals containing HTML.
 * Extracts HTML content from tagged template expressions (e.g., `html\`<div>...</div>\``)
 * and delegates HTML parsing to the standard HtmlParser with `${...}` expressions
 * masked as preprocessor-specific blocks.
 *
 * JSX syntax is intentionally not supported: the source is read as TypeScript without it, so files
 * containing JSX (`.tsx`) fail to parse.
 * Use `@markuplint/jsx-parser` for JSX/TSX files.
 */
export class TaggedTemplateLiteralParser extends HtmlParser {
	readonly #tagNames: readonly string[];

	/**
	 * Creates a new parser for tagged template literals.
	 *
	 * @param tagNames - Tag function names to recognize as HTML templates (default: `['html']`).
	 *   For example, `['html', 'svg']` would match both `html\`...\`` and `svg\`...\``.
	 *   Member expressions are resolved to their property name, so `LitElement.html\`...\``
	 *   matches the tag name `'html'`.
	 */
	constructor(tagNames: readonly string[] = ['html']) {
		super({
			// Known limitation: an expression that has a `}` in it (e.g. `${{ key: value }}`) is split there
			ignoreTags: [
				{
					type: 'ttl-expression',
					start: '${',
					end: '}',
				},
			],
			markupInCode: true,
		});
		this.#tagNames = tagNames;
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

		for (const tpl of templateLiterals) {
			const place = { offset: tpl.contentStart, ...positions.at(tpl.contentStart) };

			const doc = parseEmbedded(tpl.htmlContent, place, (code, offsets) =>
				super.parse(code, { ...options, ...offsets }),
			);

			allNodeLists.push(...doc.nodeList);
		}

		return {
			raw: rawCode,
			nodeList: allNodeLists,
			isFragment: true,
		};
	}
}

/**
 * Default singleton parser instance configured to match the `html` tag name.
 */
export const parser = new TaggedTemplateLiteralParser();
