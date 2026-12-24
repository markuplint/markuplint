import { HtmlParser } from '@markuplint/html-parser';

import { readStatements } from './statements.js';

/**
 * Parser for Mustache and Handlebars templates that extends the standard HTML parser.
 *
 * Configures the HTML parser to recognize Mustache/Handlebars tag variants as blocks, whose code is
 * not parsed, and reads which of them start and end a condition or a loop (`readStatements`):
 * - `{{! ... }}` and `{{!-- ... --}}` (comments)
 * - `{{{ ... }}}` (unescaped / triple-stache output)
 * - `{{ ... }}` (standard interpolation and block helpers)
 *
 * Handlebars is supported by the same configuration because it is a superset of Mustache
 * and uses the same delimiter syntax.
 *
 * @see https://markuplint.dev/docs/guides/beyond-html
 */
class MustacheParser extends HtmlParser {
	constructor() {
		super({
			// The entry order matters: more specific start delimiters must appear
			// before less specific ones because patterns are matched in array order.
			// If `{{!` or `{{{` came after `{{`, comments and triple-stache output
			// would be misclassified as `mustache-tag`.
			ignoreTags: [
				{
					// The comment of Handlebars that may have a `}}` in it. Without its own end, it is one of Mustache
					type: 'mustache-comment',
					start: /\{\{~?!--(?=[\s\S]*?--~?\}\})/,
					end: /--~?\}\}/,
					renderedText: [],
				},
				{
					type: 'mustache-comment',
					start: /\{\{~?!/,
					end: '}}',
					renderedText: [],
				},
				{
					type: 'mustache-unescaped',
					start: '{{{',
					end: '}}}',
					renderedText: [null],
				},
				{
					type: 'mustache-tag',
					start: '{{',
					end: '}}',
					readStatements,
				},
			],
		});
	}
}

/**
 * Singleton Mustache/Handlebars parser instance for use by the markuplint engine.
 */
export const parser = new MustacheParser();
