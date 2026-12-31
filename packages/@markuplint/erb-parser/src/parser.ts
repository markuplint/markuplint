import { HtmlParser } from '@markuplint/html-parser';

import { readStatements, rendersNothing } from './statements.js';

/**
 * Parser for ERB (Embedded Ruby) templates that extends the standard HTML parser.
 *
 * Configures the HTML parser to recognize ERB tag variants as blocks, whose code is
 * not parsed, and reads which of them start and end a condition or a loop (`readStatements`):
 * - `<%= ... %>` (Ruby expression output)
 * - `<%# ... %>` (comments)
 * - `<% ... %>` (Ruby code execution)
 *
 * Note: trim_mode (`%`-prefixed lines) is not currently supported.
 *
 * @see https://markuplint.dev/docs/guides/beyond-html
 */
class ERubyParser extends HtmlParser {
	constructor() {
		super({
			// Patterns are matched in order, so the more specific patterns
			// (`<%=`, `<%#`) must precede the general `<%` pattern; otherwise
			// `<%` would match expression and comment tags first.
			ignoreTags: [
				{
					type: 'erb-ruby-expression',
					start: '<%=',
					end: '%>',
					renderedText: [null],
					// A helper of Rails takes a block: `<%= form_with do |f| %>`
					readStatements,
				},
				{
					type: 'erb-comment',
					start: '<%#',
					end: '%>',
					renderedText: [],
				},
				{
					type: 'erb-ruby-code',
					// The negative lookahead `(?!%)` excludes `<%%`, ERB's escaped
					// delimiter syntax, which must remain a literal text node.
					start: /<%(?!%)/,
					end: '%>',
					readStatements,
					rendersNothing,
				},
				// Not supported yet: the lines of code of `trim_mode` with `%`.
				// If you need it: https://github.com/markuplint/markuplint/issues?q=is%3Aissue+label%3AUnsupported+trim_mode
				// {
				// 	type: 'erb-ruby-code-line',
				// 	start: /(?:^|\n)\s*%(?!%)/,
				// 	end: /\n|$/
				// }
			],
		});
	}
}

/**
 * Singleton ERB parser instance for use by the markuplint engine.
 */
export const parser = new ERubyParser();
