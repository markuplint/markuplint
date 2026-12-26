import { HtmlParser } from '@markuplint/html-parser';

import { readStatements, rendersNothing } from './statements.js';

/**
 * Parser for Smarty templates that extends the standard HTML parser.
 *
 * Configures the HTML parser to recognize Smarty tag variants as blocks, whose code is
 * not parsed, and reads which of them start and end a condition or a loop (`readStatements`):
 * - `{literal} ... {/literal}` (literal blocks passed through without parsing)
 * - `{* ... *}` (Smarty comments)
 * - `{ ... }` (general Smarty scriptlet tags for variables, functions, and modifiers)
 *
 * @see https://markuplint.dev/docs/guides/beyond-html
 */
class SmartyParser extends HtmlParser {
	constructor() {
		super({
			// Patterns are matched in order, so the entries are ordered from
			// most specific to least specific; `{literal}` and `{*` must come
			// before the catch-all `{` pattern, otherwise the generic
			// `smarty-scriptlet` pattern would match them first.
			ignoreTags: [
				{
					type: 'smarty-literal',
					start: '{literal}',
					end: '{/literal}',
					renderedText: [null],
				},
				{
					type: 'smarty-comment',
					start: '{*',
					end: '*}',
					renderedText: [],
				},
				{
					type: 'smarty-scriptlet',
					start: '{',
					end: '}',
					readStatements,
					rendersNothing,
				},
			],
		});
	}
}

/**
 * Singleton Smarty parser instance for use by the markuplint engine.
 */
export const parser = new SmartyParser();
