import { findClosingBrace } from '@markuplint/parser-utils';

/**
 * Finds where a template literal ends. What is in its `${}` may have a backtick of its own (`` `a${b ? `c` : ''}` ``).
 *
 * @param raw - The code
 * @param start - The index of the backtick that starts the literal
 * @returns The index of the backtick that ends it, or `-1` when it has no end
 */
function findTemplateLiteralEnd(raw: string, start: number): number {
	for (let i = start + 1; i < raw.length; i++) {
		if (raw[i] === '\\') {
			i++;
		} else if (raw[i] === '`') {
			return i;
		} else if (raw[i] === '$' && raw[i + 1] === '{') {
			const end = findClosingBrace(raw.slice(i + 1));
			if (end === -1) {
				return -1;
			}
			i += 1 + end;
		}
	}
	return -1;
}

/**
 * Splits the code of the attributes of a tag at the value of the first one, when that is a template literal
 * (`` class=`a ${b}` ``). A backtick starts a literal only as the first character of the value.
 *
 * @param raw - The code from the end of the tag name, or of the attribute before it
 * @returns What is before the literal (`class=`), the literal with its backticks, and the rest; `null` when the value is
 *   not a template literal
 * @see https://docs.astro.build/en/reference/astro-syntax/#dynamic-attributes
 */
export function splitTemplateLiteralAttribute(raw: string): { head: string; literal: string; leftover: string } | null {
	const head = /^\s*[^\s"'/=>{][^\s/=>]*\s*=\s*(?=`)/.exec(raw)?.[0];
	if (head === undefined) {
		return null;
	}
	const end = findTemplateLiteralEnd(raw, head.length);
	return end === -1 ? null : { head, literal: raw.slice(head.length, end + 1), leftover: raw.slice(end + 1) };
}
