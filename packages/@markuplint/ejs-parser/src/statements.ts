import type { StatementEvent } from '@markuplint/parser-utils';

import { readBraceStatements } from '@markuplint/parser-utils';

/**
 * Reads what a scriptlet of EJS does to the statements of the template.
 *
 * @param code - The code between `<%` and `%>`, or `<%_` and `%>`
 * @returns What the code does
 * @see https://ejs.co/#docs
 */
export function readStatements(code: string): readonly StatementEvent[] {
	// `-%>` and `_%>` trim the white space after the block
	return readBraceStatements(code.replace(/[-_]$/, ''), 'js');
}
