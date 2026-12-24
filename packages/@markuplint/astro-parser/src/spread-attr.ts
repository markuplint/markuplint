function countPrecedingBackslashes(raw: string, i: number): number {
	let n = 0;
	let j = i - 1;
	while (j >= 0 && raw[j] === '\\') {
		n++;
		j--;
	}
	return n;
}

/**
 * Why this exists: `safeScriptParser` (espree-based) does not understand
 * TypeScript syntax such as `{...x as any}` and may also extend a "valid JS
 * prefix" past the spread's closing brace into surrounding HTML
 * (e.g. `{...props}>{label}` is parsed as a binary `>` expression),
 * misclassifying both the spread end and any expression-child siblings.
 * See https://github.com/markuplint/markuplint/issues/3824 (v4) and
 * https://github.com/markuplint/markuplint/issues/3856 (dev/v5).
 *
 * Known limitation: regular-expression literals containing braces
 * (e.g. `{...x.match(/}/) ? a : b}`) are not recognised — `/` is always
 * treated as a division operator. Such patterns are vanishingly rare in
 * Astro spread attributes; rewrite via a variable indirection if needed.
 *
 * This is intentionally a minimal brace matcher, not a full JavaScript
 * lexer: when a new edge case is reported, extend the string / comment /
 * escape branches with the minimum change rather than introducing a lexer.
 *
 * Retraction condition: if parser-utils' `script-parser.ts` is upgraded to
 * handle TypeScript syntax and to stop extending past the spread's closing
 * `}`, this module and the `visitAttr()` pre-pass in `parser.ts` can be
 * removed and the base parser path restored.
 */
export function findMatchingBrace(raw: string, start: number): number {
	if (raw[start] !== '{') return -1;

	let depth = 0;
	let inString: '"' | "'" | '`' | null = null;
	const templateBraceStack: number[] = [];

	for (let i = start; i < raw.length; i++) {
		const c = raw[i];

		if (inString) {
			if (inString === '`') {
				if (c === '`' && countPrecedingBackslashes(raw, i) % 2 === 0) {
					inString = null;
				} else if (c === '$' && raw[i + 1] === '{') {
					templateBraceStack.push(depth);
					inString = null;
					depth++;
					i++;
				}
			} else if (c === inString && countPrecedingBackslashes(raw, i) % 2 === 0) {
				inString = null;
			}
			continue;
		}

		if (c === '/' && raw[i + 1] === '/') {
			while (i < raw.length && raw[i] !== '\n') i++;
			continue;
		}

		if (c === '/' && raw[i + 1] === '*') {
			i += 2;
			while (i < raw.length - 1 && !(raw[i] === '*' && raw[i + 1] === '/')) i++;
			i++;
			continue;
		}

		if (c === '"' || c === "'" || c === '`') {
			inString = c;
			continue;
		}

		if (c === '{') {
			depth++;
		} else if (c === '}') {
			depth--;
			if (depth === 0) return i;
			if (templateBraceStack.length > 0 && depth === templateBraceStack.at(-1)) {
				templateBraceStack.pop();
				inString = '`';
			}
		}
	}

	return -1;
}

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
 * Exported so the brace-matching logic can be unit-tested independently of
 * the parser pipeline.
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
