// @ts-ignore
import { tokenize } from 'espree';

import { findMatchingBrace } from './find-matching-brace.js';

/**
 * Finds the brace that closes the one that a value of code starts with, when a parser of JavaScript cannot read the code
 * to its end, as with the types of TypeScript (`{(n: number) => n}`).
 *
 * The code up to a closing brace is split into tokens to tell whether the braces of the tokens match there, so that a
 * brace in a string, a regular expression, a comment or a text of JSX is not counted. The brace that
 * {@link findMatchingBrace} finds by the characters is tried first, as it is the one of most code, and then each in turn.
 * The tokenizer does not read all of TypeScript (`x! / 2` is taken for the start of a regular expression), where the
 * brace of the characters is what is left.
 *
 * @param code - The code, which starts with `{`
 * @returns The index of the closing brace, or `-1` when there is none
 */
export function findClosingBrace(code: string): number {
	const matched = findMatchingBrace(code, 0);
	// The tokens match at no brace before the one where they close the first brace, so that the order of the tries does
	// not change what is found
	if (matched !== -1 && closesFirstBrace(code.slice(0, matched + 1))) {
		return matched;
	}
	for (let end = code.indexOf('}'); end !== -1; end = code.indexOf('}', end + 1)) {
		if (closesFirstBrace(code.slice(0, end + 1))) {
			return end;
		}
	}
	return matched;
}

function closesFirstBrace(code: string): boolean {
	let tokens: readonly { readonly type: string; readonly value: string }[];
	try {
		tokens = tokenize(code, { ecmaVersion: 'latest', ecmaFeatures: { jsx: true } });
	} catch (error) {
		// Not `isFatalError()`: espree reports the author's code by a `SyntaxError`, which here means that the code is not
		// closed at this brace
		if (error instanceof SyntaxError) {
			return false;
		}
		throw error;
	}
	let depth = 0;
	// espree gives the brace of a `${}` that the code ends in the middle of as one of its own, so a template that is not
	// closed tells that the code goes on
	let openTemplates = 0;
	const isClosedOnce = tokens.every(({ type, value }, i) => {
		if (type === 'Punctuator' && (value === '{' || value === '}')) {
			depth += value === '{' ? 1 : -1;
		} else if (type === 'Template') {
			openTemplates += Number(value.startsWith('`')) - Number(value.endsWith('`'));
		}
		return (depth === 0) === (i === tokens.length - 1);
	});
	return isClosedOnce && openTemplates === 0;
}
