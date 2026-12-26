import { HtmlParser } from '@markuplint/html-parser';

import { readStatements, rendersNothing } from './statements.js';

/**
 * Parser for Nunjucks templates that extends the standard HTML parser.
 *
 * Configures the HTML parser to recognize Nunjucks tag variants as blocks, whose code is
 * not parsed, and reads which of them start and end a condition or a loop (`readStatements`):
 * - `{% ... %}` (block tags such as if, for, macro)
 * - `{{ ... }}` (output / variable interpolation)
 * - `{# ... #}` (comments)
 *
 * @see https://markuplint.dev/docs/guides/beyond-html
 */
class NunjucksParser extends HtmlParser {
	constructor() {
		super({
			// Patterns are masked in declaration order, so if a future pattern
			// shares a common prefix with another, the more specific pattern
			// must be listed first.
			ignoreTags: [
				{
					type: 'nunjucks-block',
					start: '{%',
					end: '%}',
					readStatements,
					rendersNothing,
				},
				{
					type: 'nunjucks-output',
					start: '{{',
					end: '}}',
					renderedText: [null],
				},
				{
					type: 'nunjucks-comment',
					start: '{#',
					end: '#}',
					renderedText: [],
				},
			],
		});
	}
}

/**
 * Singleton Nunjucks parser instance for use by the markuplint engine.
 */
export const parser = new NunjucksParser();
