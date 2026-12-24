import { HtmlParser } from '@markuplint/html-parser';

import { readStatements } from './statements.js';

/**
 * Parser for EJS (Embedded JavaScript) templates that extends the standard HTML parser.
 *
 * Configures the HTML parser to recognize all EJS tag variants as blocks, whose code is
 * not parsed, and reads which of them start and end a condition or a loop (`readStatements`):
 * - `<%_ ... %>` (whitespace-slurping scriptlets)
 * - `<%= ... %>` (escaped output)
 * - `<%- ... %>` (unescaped output)
 * - `<%# ... %>` (comments)
 * - `<% ... %>` (plain scriptlets)
 *
 * @see https://markuplint.dev/docs/guides/beyond-html
 */
class EJSParser extends HtmlParser {
	constructor() {
		super({
			// Patterns are matched in order, so the entries are ordered from
			// most specific to least specific; the catch-all `ejs-scriptlet`
			// pattern must remain last, otherwise it would match the more
			// specific tag variants first.
			ignoreTags: [
				{
					type: 'ejs-whitespace-slurping',
					start: '<%_',
					end: '%>',
					readStatements,
				},
				{
					type: 'ejs-output-value',
					start: '<%=',
					end: '%>',
					renderedText: [null],
				},
				{
					type: 'ejs-output-unescaped',
					start: '<%-',
					end: '%>',
					renderedText: [null],
				},
				{
					type: 'ejs-comment',
					start: '<%#',
					end: '%>',
					renderedText: [],
				},
				{
					type: 'ejs-scriptlet',
					// The negative lookahead `(?!%)` excludes `<%%`, EJS's literal
					// escape sequence, which must remain a literal text node.
					start: /<%(?!%)/,
					end: '%>',
					readStatements,
				},
			],
		});
	}
}

/**
 * Singleton EJS parser instance for use by the markuplint engine.
 */
export const parser = new EJSParser();
