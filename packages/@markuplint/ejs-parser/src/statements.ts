import type { StatementEvent } from '@markuplint/parser-utils';

import { braceCodeRendersNothing, readBraceStatements } from '@markuplint/parser-utils';

/**
 * Reads what a scriptlet of EJS does to the statements of the template.
 *
 * @param code - The code between `<%` and `%>`, or `<%_` and `%>`
 * @returns What the code does
 * @see https://ejs.co/docs/
 */
export function readStatements(code: string): readonly StatementEvent[] {
	// `-%>` and `_%>` trim the white space after the block
	return readBraceStatements(code.replace(/[-_]$/, ''), 'js');
}

/**
 * Reads what an output tag of EJS does to the statements of the template. A function in it may go on after the tag
 * (`<%- item(() => { %>…<% }) %>`), and the tag renders what the call returns as well.
 *
 * @param code - The code between `<%=` and `%>`, or `<%-` and `%>`
 * @returns What the code does
 */
export function readStatementsOfOutput(code: string): readonly StatementEvent[] {
	const events = readStatements(code);
	return events.length > 0 ? [...events, { kind: 'output' }] : [];
}

/**
 * Whether a scriptlet of EJS renders nothing: `<% const a = 1 %>`.
 *
 * The `include` without brackets is the one of EJS 2. A name alone (`<% a %>`) does nothing in EJS, but it does in other languages that have these delimiters, so it is not told.
 *
 * @param code - The code between `<%` and `%>`, or `<%_` and `%>`
 * @returns `true` when nothing comes from the code
 */
export function rendersNothing(code: string): boolean {
	const source = code.replace(/[-_]$/, '');
	return !/^\s*[\w$.]+[\s;]*$/.test(source) && !/^\s*include\b/.test(source) && braceCodeRendersNothing(source, 'js');
}
