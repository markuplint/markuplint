import { HtmlParser } from '@markuplint/html-parser';

import { readStatements, rendersNothing } from './statements.js';

/**
 * Parser for Liquid templates that extends the standard HTML parser.
 *
 * Configures the HTML parser to recognize Liquid tag variants as blocks, whose code is
 * not parsed, and reads which of them start and end a condition or a loop (`readStatements`):
 * - `{% ... %}` (block tags such as if, for, assign)
 * - `{{ ... }}` (output / variable interpolation)
 *
 * @see https://markuplint.dev/docs/guides/beyond-html
 */
class LiquidParser extends HtmlParser {
	constructor() {
		super({
			// The `type` value becomes the `#ps:<type>` node name in the AST;
			// renaming a type is a breaking change for downstream consumers
			// that match on these node names.
			ignoreTags: [
				{
					type: 'liquid-block',
					start: '{%',
					end: '%}',
					readStatements,
					rendersNothing,
				},
				{
					type: 'liquid-output',
					start: '{{',
					end: '}}',
					renderedText: [null],
				},
			],
		});
	}
}

/**
 * Singleton Liquid parser instance for use by the markuplint engine.
 */
export const parser = new LiquidParser();
