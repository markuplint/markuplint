// @ts-ignore
import { tokenize } from 'espree';

import { isVoidElement } from '@markuplint/ml-spec';

import { findMatchingBrace } from './find-matching-brace.js';

/**
 * Finds the brace that closes the one that a value of code starts with. The code is of JavaScript or TypeScript, with JSX or
 * the HTML of Astro in it, and goes on after the value.
 *
 * It is found by the tokens, so that a brace in a string, a regular expression, a comment or a text of JSX is not counted.
 * A parser does not tell it: one of JavaScript stops at the types of TypeScript (`{(n: number) => n}`), and reads on where
 * the value and what is after it make one expression (`{...a} in {...b}`).
 *
 * The code is read as JSX first. What starts with type parameters (`<T>(a: T) => a`) fails as an element, and is read
 * without JSX after that, which is what a file of TypeScript without JSX allows.
 *
 * When the tokens tell nothing, as in code that is no JavaScript, the result is the brace that {@link findMatchingBrace}
 * finds by the characters.
 *
 * @param code - The code, which starts with `{`
 * @returns The index of the closing brace, or `-1` when there is none
 */
export function findClosingBrace(code: string): number {
	if (!code.startsWith('{')) {
		return -1;
	}
	// The code as it is comes after, because what is rewritten may be in a regular expression, which it makes invalid
	// (`/(<!--).*-->/`)
	for (const write of [asJavaScript, asIs]) {
		for (const jsx of [true, false]) {
			const end = findByTokens(code, jsx, write);
			if (end !== undefined) {
				return end;
			}
		}
	}
	return findMatchingBrace(code, 0);
}

const FIRST_LENGTH = 64;

/** What espree gives with the option `range`. */
type Token = { readonly type: string; readonly value: string; readonly range: readonly [number, number] };

/**
 * More and more of the code is split into tokens, as there is no telling how far it is code. What is before a token does not
 * depend on what is after it, so the first brace that closes is the same however much is read. The length doubles until the
 * tokens fail for good, and what is left between is halved, so the time grows with the length of the value.
 */
function findByTokens(code: string, jsx: boolean, write: (code: string) => string): number | undefined {
	/** Nothing closes up to here. */
	let open = 0;
	/** The tokens do not fail for good up to here, as far as known. */
	let limit = code.length;
	let length = FIRST_LENGTH;
	while (open < limit) {
		length = Math.min(length, limit);
		let written = write(code.slice(0, length));
		let result = readTokens(written, jsx);
		while (typeof result === 'object') {
			const { failedAt } = result;
			written =
				jsx && written[failedAt] === '>'
					? // HTML has it in a text, and JSX does not
						`${written.slice(0, failedAt)} ${written.slice(failedAt + 1)}`
					: // The token there may only be cut. Those before it are whole
						written.slice(0, failedAt);
			result = readTokens(written, jsx);
		}
		if (typeof result === 'number') {
			return result;
		}
		if (result === 'open') {
			open = length;
			length *= 2;
		} else {
			limit = length - 1;
			length = Math.ceil((open + limit) / 2);
		}
	}
	return undefined;
}

/**
 * @returns The index of the brace that closes the first one, `open` when none does, or where a token fails: `unknown` when
 *   the tokenizer does not say it
 */
function readTokens(code: string, jsx: boolean): number | 'open' | 'unknown' | { readonly failedAt: number } {
	let tokens: readonly Token[];
	try {
		tokens = tokenize(code, { ecmaVersion: 'latest', ecmaFeatures: { jsx }, range: true }) as Token[];
	} catch (error) {
		// Not `isFatalError()`: espree reports the author's code by a `SyntaxError`, and fails with a `TypeError` at an end
		// tag of JSX that closes nothing, which its parser would have refused before
		if (error instanceof SyntaxError && 'index' in error && typeof error.index === 'number') {
			return { failedAt: Math.min(error.index, code.length - 1) };
		}
		if (error instanceof TypeError) {
			return 'unknown';
		}
		throw error;
	}
	let depth = 0;
	for (const { type, value, range } of tokens) {
		if (type === 'Punctuator') {
			if (value === '{') {
				depth++;
			} else if (value === '}') {
				if (depth === 0) {
					return range[0];
				}
				depth--;
			}
		} else if (type === 'Template') {
			// The braces of `${}` are in the tokens of the texts around it. When the code ends right after the closing one,
			// that is a token of its own
			depth += Number(value.endsWith('${')) - Number(value.startsWith('}'));
		}
	}
	return 'open';
}

/**
 * The first brace becomes a parenthesis: after a brace, `{ a: 1 }` and `function () {}` would be statements, and a slash
 * after them the start of a regular expression.
 */
function asIs(code: string): string {
	return code.replace('{', '(');
}

/**
 * Writes the code so that the tokenizer takes each `/` and `<` for what it is, which it tells by the token before, and finds
 * an end for each start tag. No character moves.
 *
 * - A comment and a void element of HTML (`<br>`) have no end in JSX, and Astro takes them.
 * - `await` is a name to it, after which a slash divides (`await /a/.exec(b)`). An expression comes after `throw`, too, and
 *   it can take the place of the word in a name or a regular expression (`/[a-await]/`).
 * - Without the `await` of `for await (…)`, the parenthesis is that of a statement.
 * - The `!` of TypeScript in `x! / 2` is an operator to it. JavaScript has a `!` there only after a keyword or the
 *   parenthesis of a statement (`return!/a/`), after which the slash means the same without the `!`, and at the start of a
 *   line.
 * - `<T,>(a: T) => a` and `<T extends A>(a: T) => a` start an element to it. These are how TypeScript writes type parameters
 *   in a file with JSX.
 *
 * Known limitation: in the statements of a function, an object or a function after the colon of `a ? b : {}` is a statement to
 * it. This matters only where it is divided.
 */
function asJavaScript(code: string): string {
	return blankVoidElements(asIs(code).replaceAll(COMMENT, blank))
		.replaceAll(/(?<=\bfor\s+)await(?=\s*\()/g, blank)
		.replaceAll('await', 'throw')
		.replaceAll(/(?<=[\p{ID_Continue}$)\]])!(?=\s*[/<])/gu, blank)
		.replaceAll(TYPE_PARAMETERS, blank);
}

function blank(code: string): string {
	return ' '.repeat(code.length);
}

/** One without an end is cut, as Astro takes no such one. */
const COMMENT = /<!--.*?(?:-->|$)/gs;

const TYPE_PARAMETERS =
	/<\s*(?:const\s+)?[\p{ID_Start}$_][\p{ID_Continue}$]*(?:\s*,|\s+extends\s)(?:[^"'<>`{}]|<[^"'<>`{}]*>)*>(?=\s*\()/gu;

const START_OF_TAG = /<([a-z]+)(?=[\s/>{])/g;

/** Those with a slash at the end as well, which makes no difference. */
function blankVoidElements(code: string): string {
	let result = '';
	let last = 0;
	for (const { index, 1: localName = '' } of code.matchAll(START_OF_TAG)) {
		const end = index < last || !isVoidElement({ localName }) ? -1 : findEndOfTag(code, index);
		if (end !== -1) {
			result += code.slice(last, index) + blank(code.slice(index, end + 1));
			last = end + 1;
		}
	}
	return result + code.slice(last);
}

function findEndOfTag(code: string, start: number): number {
	for (let i = start; i !== -1 && i < code.length; i++) {
		const char = code[i];
		if (char === '>') {
			return i;
		}
		if (char === '"' || char === "'") {
			i = code.indexOf(char, i + 1);
		} else if (char === '{') {
			const length = findClosingBrace(code.slice(i));
			i = length === -1 ? -1 : i + length;
		}
		if (i === -1) {
			return -1;
		}
	}
	return -1;
}
