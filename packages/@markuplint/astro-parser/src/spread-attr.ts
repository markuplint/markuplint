import { findMatchingBrace } from '@markuplint/parser-utils';

export { findMatchingBrace } from '@markuplint/parser-utils';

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
			i = findMatchingBrace(raw, i + 1);
			if (i === -1) {
				return -1;
			}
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

/**
 * Splits a token that starts with a spread attribute (`{...x}`) at the brace that closes it, by the characters alone,
 * and keeps it away from the script parser of the attribute values: that one does not read the types of TypeScript
 * (`{...x as any}`), and takes a valid start of JavaScript past the closing brace into the HTML that follows
 * (`{...props}>{label}` is a `>` expression to it), which loses where the spread ends and the expressions after it.
 *
 * It can go, with the step of `visitAttr` that calls it, when the script parser of `@markuplint/parser-utils` reads
 * TypeScript and stops at the closing brace.
 *
 * @see https://github.com/markuplint/markuplint/issues/3824
 * @see https://github.com/markuplint/markuplint/issues/3856
 */
export function extractSpreadAttribute(
	raw: string,
): { leadingSpace: string; spreadRaw: string; leftover: string } | null {
	const leadingMatch = /^\s*/.exec(raw);
	const leadingSpace = leadingMatch?.[0] ?? '';
	const remaining = raw.slice(leadingSpace.length);

	// eslint-disable-next-line regexp/strict
	if (!/^{\s*\.{3}[^.]/.test(remaining)) {
		return null;
	}

	const end = findMatchingBrace(remaining, 0);
	if (end < 0) return null;

	return {
		leadingSpace,
		spreadRaw: remaining.slice(0, end + 1),
		leftover: remaining.slice(end + 1),
	};
}
