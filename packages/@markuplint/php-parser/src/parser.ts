import type { StatementEvent } from '@markuplint/parser-utils';

import { HtmlParser } from '@markuplint/html-parser';
import { braceCodeRendersNothing, readBraceStatements } from '@markuplint/parser-utils';

/**
 * @param code - The code between `<?php` and `?>`
 * @returns What the code does to the statements of the template
 */
const readStatements = (code: string) => readBraceStatements(code, 'php');

/**
 * A function in an echo tag may go on after the tag (`<?= item(function () { ?>…<?php }) ?>`), and the tag renders what the
 * call returns as well.
 *
 * @param code - The code between `<?=` and `?>`
 * @returns What the code does to the statements of the template
 */
const readStatementsOfEcho = (code: string): readonly StatementEvent[] => {
	const events = readStatements(code);
	return events.length > 0 ? [...events, { kind: 'output' }] : [];
};

/**
 * @param code - The code between `<?php` and `?>`
 * @returns `true` when nothing comes from the code: `$a = 1;`
 */
const rendersNothing = (code: string) => braceCodeRendersNothing(code, 'php');

/**
 * Parser for PHP templates that extends the standard HTML parser.
 *
 * Configures the HTML parser to recognize PHP tag variants as blocks, whose code is
 * not parsed, and reads which of them start and end a condition or a loop (`readStatements`):
 * - `<?php ... ?>` (standard PHP code blocks; also matches unclosed tags at EOF)
 * - `<?= ... ?>` (short echo / output tags)
 * - `<? ... ?>` (short open tags; also matches unclosed tags at EOF)
 *
 * Where a block ends is told by its delimiter alone, so a `?>` inside a PHP string literal or comment terminates
 * the block early.
 *
 * @see https://markuplint.dev/docs/guides/beyond-html
 */
class PHPParser extends HtmlParser {
	constructor() {
		super({
			// Ordered from most specific to least specific: the generic `<?` pattern
			// (php-short-tag) must remain last, otherwise it would match before
			// `<?php` and `<?=` and misclassify those tags.
			ignoreTags: [
				{
					type: 'php-tag',
					start: '<?php',
					end: /\?>|$/,
					readStatements,
					rendersNothing,
				},
				{
					type: 'php-echo',
					// Plain `?>` without the `|$` EOF fallback: echo tags are always
					// expected to be closed within the template.
					start: '<?=',
					end: '?>',
					renderedText: [null],
					readStatements: readStatementsOfEcho,
				},
				{
					type: 'php-short-tag',
					start: '<?',
					end: /\?>|$/,
					readStatements,
					rendersNothing,
				},
			],
		});
	}
}

/**
 * Singleton PHP parser instance for use by the markuplint engine.
 */
export const parser = new PHPParser();
