import type { SourceRange } from './types.js';
import type { MLASTParseErrorCode } from '@markuplint/ml-ast';
import type { Tokenizer } from 'parse5';

import { ErrorCodes } from 'parse5';

/** The errors that are a character reference as a whole, wherever in it or after it parse5 is when it finds them. */
const REFERENCE_ERRORS: ReadonlySet<MLASTParseErrorCode> = new Set([
	'unknown-named-character-reference',
	'missing-semicolon-after-character-reference',
	'absence-of-digits-in-numeric-character-reference',
	'null-character-reference',
	'character-reference-outside-unicode-range',
	'surrogate-character-reference',
	'noncharacter-character-reference',
	'control-character-reference',
]);

/** The errors that are one character, by where it is: the one that parse5 is at (`0`), or the one before it (`-1`). */
const CHARACTER_ERRORS: ReadonlyMap<MLASTParseErrorCode, 0 | -1> = new Map([
	['unexpected-character-in-attribute-name', 0],
	['unexpected-character-in-unquoted-attribute-value', 0],
	['unexpected-equals-sign-before-attribute-name', 0],
	['unexpected-null-character', 0],
	['control-character-in-input-stream', 0],
	['noncharacter-in-input-stream', 0],
	['surrogate-in-input-stream', 0],
	['unexpected-solidus-in-tag', -1],
	['end-tag-with-trailing-solidus', -1],
]);

/** What ends a word: white space, and what has a meaning in the syntax of HTML */
const WORD_END = /[\s<>"'/=&]/;

/**
 * Finds the text that a parse error is about. The HTML Standard says what an error is and not where a conformance
 * checker shows it, and parse5 tells most of them with an empty range at the character it is at, which is after the
 * text: at the `=` for the second `id` of `<p id="a" id="b">`.
 *
 * - A character reference is the error itself, from its `&` to its last character
 * - So is a character that is not allowed where it is
 * - Any other error has the word that it is in or after: the name of an attribute or a tag, a keyword of a doctype. It
 *   is a guess that claims nothing of the meaning, and it is empty between two characters that end a word
 *
 * No text goes over a line break, except that of an error that parse5 gives a range (a whole tag).
 *
 * @param rawCode - The source
 * @param code - The code of the error
 * @param range - Where parse5 tells it
 * @returns The range of the text
 */
export function findParseErrorRange(rawCode: string, code: MLASTParseErrorCode, range: SourceRange): SourceRange {
	const { startOffset, endOffset } = range;
	if (endOffset > startOffset) {
		return { startOffset, endOffset };
	}
	if (REFERENCE_ERRORS.has(code)) {
		const start = rawCode.lastIndexOf('&', startOffset - 1);
		const isEnded = rawCode[startOffset - 1] === ';' || rawCode[startOffset] !== ';';
		return { startOffset: start, endOffset: isEnded ? startOffset : startOffset + 1 };
	}
	const place = CHARACTER_ERRORS.get(code);
	if (place !== undefined) {
		const start = startOffset + place;
		// A character out of the BMP has two code units
		const [char] = rawCode.slice(start, start + 2);
		return { startOffset: start, endOffset: start + (char?.length ?? 1) };
	}
	const start = findWordStart(rawCode, startOffset);
	return {
		startOffset: start,
		endOffset: start + extractRawForParseError(rawCode, startOffset, endOffset).length,
	};
}

/**
 * Whether an error is of a character reference to which what is after it may still belong: a number without a semicolon
 * (`&#x26`). A name is not one: that a name has no semicolon is an error whatever is after it.
 *
 * @param rawCode - The source
 * @param code - The code of the error
 * @param range - The range that {@link findParseErrorRange} gives it
 * @returns `true` if the character after the range decides which character the reference is
 */
export function isUnfinishedNumber(rawCode: string, code: MLASTParseErrorCode, range: SourceRange) {
	return (
		REFERENCE_ERRORS.has(code) &&
		rawCode.startsWith('&#', range.startOffset) &&
		rawCode[range.endOffset - 1] !== ';'
	);
}

/**
 * @param rawCode - The source
 * @param startOffset - Where the error starts
 * @param endOffset - Where the error ends
 * @returns The text of the range, or the word around `startOffset` when the range is empty. What of the word is after it
 *   ends after 32 characters, so that a long text does not make a long excerpt
 */
export function extractRawForParseError(rawCode: string, startOffset: number, endOffset: number): string {
	if (endOffset > startOffset) {
		return rawCode.slice(startOffset, endOffset);
	}
	let end = startOffset;
	const max = Math.min(rawCode.length, startOffset + 32);
	while (end < max && !WORD_END.test(rawCode[end] ?? '')) {
		end++;
	}
	return rawCode.slice(findWordStart(rawCode, startOffset), end);
}

function findWordStart(rawCode: string, offset: number) {
	let start = offset;
	while (start > 0 && !WORD_END.test(rawCode[start - 1] ?? '')) {
		start--;
	}
	return start;
}

/** What of the tokenizer of parse5 is read here; its types have these members as `protected` */
type TokenizerInternals = Pick<Tokenizer, 'preprocessor'> & {
	readonly entityStartPos: number;
	_err(code: ErrorCodes, cpOffset?: number): void;
	_isCharacterReferenceInAttribute(): boolean;
	_stateCharacterReference(): void;
};

/**
 * Makes the tokenizer tell an ambiguous ampersand of an attribute value (`<a href="?a=1&b;">`), as it does one of a
 * text. The Standard allows neither:
 *
 * > Attribute values are a mixture of text and character references, except with the additional restriction that the text cannot contain an ambiguous ampersand.
 *
 * parse5 goes to the ambiguous ampersand state in a text only. As that state appends the characters to the value as any
 * other state does, all that is missing is the error.
 *
 * `&notit;` is one as well, though the tokenizer of the Standard has no error for it: a name that only starts with one of
 * a reference without a semicolon (`&not`) is left as it is in a value, and an ambiguous ampersand is one whose characters
 * match no name.
 *
 * @param tokenizer - The tokenizer, which has read nothing yet and is changed
 * @see https://html.spec.whatwg.org/multipage/syntax.html#attributes-2
 * @see https://html.spec.whatwg.org/multipage/syntax.html#syntax-ambiguous-ampersand
 */
export function reportAmbiguousAmpersandsInValues(tokenizer: Tokenizer) {
	const internals = tokenizer as unknown as TokenizerInternals;
	const readReference = internals._stateCharacterReference.bind(tokenizer);
	internals._stateCharacterReference = () => {
		const isInValue = internals._isCharacterReferenceInAttribute();
		readReference();
		const { html, pos } = internals.preprocessor;
		// The tokenizer is back at the `&` when the characters are no reference
		if (!isInValue || pos !== internals.entityStartPos) {
			return;
		}
		const ambiguous = /&[\da-z]+;/iy;
		ambiguous.lastIndex = pos;
		const length = ambiguous.exec(html)?.[0].length;
		if (length !== undefined) {
			internals._err(ErrorCodes.unknownNamedCharacterReference, length - 1);
		}
	};
}
