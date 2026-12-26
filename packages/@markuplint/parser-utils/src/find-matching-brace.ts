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
 * Finds the brace that closes the one at `start`, by the characters alone: braces in strings, template literals and
 * comments are not counted.
 *
 * Known limitation: regular-expression literals are not recognised, as `/` is always taken for a division, so a brace
 * in one is counted. It is intentionally a minimal matcher rather than a lexer of JavaScript: when an edge case is
 * reported, the branches of strings, comments and escapes are extended.
 *
 * @param raw - The code
 * @param start - The index of the opening brace
 * @returns The index of the brace that closes it, or `-1` when the character at `start` is not `{` or nothing closes it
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
