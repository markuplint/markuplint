import type { MLASTDocument } from '@markuplint/ml-ast';
import type { ParseOptions } from '@markuplint/parser-utils';

import { HtmlParser } from '@markuplint/html-parser';
import { ParserError, PositionFinder, parseEmbedded } from '@markuplint/parser-utils';

import { findTemplateLiterals } from './find-template-literals.js';

/**
 * Parser for tagged template literals containing HTML.
 * Extracts HTML content from tagged template expressions (e.g., `html\`<div>...</div>\``)
 * and delegates HTML parsing to the standard HtmlParser with `${...}` expressions
 * masked as preprocessor-specific blocks.
 *
 * JSX syntax is intentionally not supported: the underlying TypeScript parser
 * runs with `jsx: false`, so files containing JSX (`.tsx`) fail to parse.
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
			// Known limitation: this masking uses simple start/end delimiter matching,
			// so expressions containing nested `}` characters (e.g. `${{ key: value }}`)
			// may be incorrectly split. findTemplateLiterals extracts precise expression
			// positions via the AST, but that information is not yet used to replace
			// this delimiter-based mechanism.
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
	 */
	parse(rawCode: string, options?: ParseOptions): MLASTDocument {
		const positions = new PositionFinder(rawCode);

		let templateLiterals;
		try {
			templateLiterals = findTemplateLiterals(rawCode, this.#tagNames);
		} catch (error) {
			if (error instanceof Error && 'location' in error) {
				const loc = error.location as { start?: { offset: number } };
				if (loc.start) {
					// Its `line` and `column` are not used: the column is 0-based, and a CR without an LF, U+2028
					// and U+2029 start a line
					throw new ParserError(error.message, positions.at(loc.start.offset));
				}
			}
			throw error;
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
