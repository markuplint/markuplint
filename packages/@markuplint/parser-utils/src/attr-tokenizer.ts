import type { CustomParser, QuoteSet, ValueType } from './types.js';

import { CharQueue } from './char-queue.js';
import { defaultSpaces } from './const.js';
import { AttrState } from './enums.js';
import { findClosingBrace } from './find-closing-brace.js';
import { safeScriptParser } from './script-parser.js';

const defaultQuoteSet: ReadonlyArray<QuoteSet> = [
	{ start: '"', end: '"', type: 'string' },
	{ start: "'", end: "'", type: 'string' },
];

const EQUAL = '=';

/**
 * The characters that end a value without quotes, except as its first character, in a language that has expressions in
 * values. They are those of `regex_invalid_unquoted_attribute_value` in the compiler of Svelte, and change with it.
 *
 * @see https://github.com/sveltejs/svelte/blob/main/packages/svelte/src/compiler/phases/1-parse/state/element.js
 */
const END_OF_VALUE_WITH_EXPRESSIONS = /^(?:\/>|[\s"'<=>`])/;

/**
 * Reads the attribute that a source starts with.
 *
 * @param raw - The source, from the attribute on
 * @param quoteSet - The quotes of a value, and what is in them: a string or code
 * @param startState - Where to start, for an attribute that has no name
 * @param noQuoteValueType - What a value without quotes is
 * @param endOfUnquotedValueChars - The characters that end a value without quotes
 * @param hasExpressions - Whether `{…}` in a value that is a string is an expression, in which no character ends the value
 *   (`expressionRanges` of the result tells where they are). A `{` that nothing closes is a character. A value without
 *   quotes then ends where the compiler of Svelte ends it, at `/>` too, and one that goes on after an expression
 *   (`a={b}c`) is a string without quotes
 * @param spaces - The characters that separate attributes
 * @returns The parts of the attribute, with `expressionRanges` when the value has expressions in it, and `leftover`, the
 *   source after the attribute
 * @see https://html.spec.whatwg.org/multipage/parsing.html#tag-name-state
 * @see https://html.spec.whatwg.org/multipage/parsing.html#before-attribute-name-state
 * @see https://html.spec.whatwg.org/multipage/parsing.html#attribute-name-state
 * @see https://html.spec.whatwg.org/multipage/parsing.html#attribute-value-(unquoted)-state
 */
export function attrTokenizer(
	raw: string,
	quoteSet = defaultQuoteSet,
	startState = AttrState.BeforeName,
	noQuoteValueType: ValueType = 'string',
	// Default follows the spec referenced above: only whitespace and `>` terminate
	// the value. `/` is handled by the outer tag tokenizer (before/after attribute
	// name state), not here.
	endOfUnquotedValueChars: ReadonlyArray<string> = [...defaultSpaces, '>'],
	hasExpressions = false,
	spaces: ReadonlyArray<string> = defaultSpaces,
) {
	let state: AttrState = startState;
	let spacesBeforeAttrName = '';
	let attrName = '';
	let spacesBeforeEqual = '';
	let equal = '';
	let spacesAfterEqual = '';
	let quoteTypeIndex = -1;
	let quoteStart = '';
	let attrValue = '';
	let valueType: ValueType = noQuoteValueType;
	let parser: CustomParser | undefined;
	let quoteEnd = '';
	const expressionRanges: { start: number; end: number }[] = [];
	// To look for the end of each of them again would take the square of the length
	let hasUnclosedBrace = false;

	// If the `quoteSet` contains a `script` type quotation mark and an attribute starts with that quotation mark,
	// the attribute name and equals sign are considered omitted.
	const scriptStartChars = quoteSet.filter(quote => quote.type === 'script').map(quote => quote.start);
	if (scriptStartChars.some(scriptStartChar => raw.trimStart().startsWith(scriptStartChar))) {
		state = AttrState.BeforeValue;
	}

	const isBeforeValueStarted = state === AttrState.BeforeValue;

	const chars = new CharQueue(raw);

	while (chars.hasNext) {
		if (state === AttrState.AfterValue) {
			break;
		}

		const char = chars.shift()!;

		switch (state) {
			case AttrState.BeforeName: {
				if (char === '>') {
					chars.unshift(char);
					state = AttrState.AfterValue;
					break;
				}

				if (char === '/') {
					chars.unshift(char);
					state = AttrState.AfterValue;
					break;
				}

				if (spaces.includes(char)) {
					spacesBeforeAttrName += char;
					break;
				}
				attrName += char;
				state = AttrState.Name;
				break;
			}
			case AttrState.Name: {
				if (char === '>') {
					chars.unshift(char);
					state = AttrState.AfterValue;
					break;
				}
				if (char === '/') {
					chars.unshift(char);
					state = AttrState.AfterValue;
					break;
				}
				if (spaces.includes(char)) {
					spacesBeforeEqual += char;
					state = AttrState.Equal;
					break;
				}
				if (char === EQUAL) {
					equal += char;
					state = AttrState.BeforeValue;
					break;
				}
				attrName += char;
				break;
			}
			case AttrState.Equal: {
				if (spaces.includes(char)) {
					spacesBeforeEqual += char;
					break;
				}
				if (char === EQUAL) {
					equal += char;
					state = AttrState.BeforeValue;
					break;
				}

				// End of attribute
				chars.unshift(spacesBeforeEqual, char);
				spacesBeforeEqual = '';

				state = AttrState.AfterValue;
				break;
			}
			case AttrState.BeforeValue: {
				if (endOfUnquotedValueChars.includes(char) && spaces.includes(char)) {
					if (isBeforeValueStarted) {
						spacesBeforeAttrName += char;
						break;
					}
					spacesAfterEqual += char;
					break;
				}

				quoteTypeIndex = quoteSet.findIndex(quote => quote.start === char);
				const quote = quoteSet[quoteTypeIndex];
				if (quote) {
					quoteStart = quote.start;
					valueType = quote.type;
					parser = quote.parser;
					state = AttrState.Value;
					break;
				}

				chars.unshift(char);
				state = AttrState.Value;
				break;
			}
			case AttrState.Value: {
				if (!quoteSet[quoteTypeIndex] && endOfUnquotedValueChars.includes(char)) {
					chars.unshift(char);
					state = AttrState.AfterValue;
					break;
				}

				if (char === quoteSet[quoteTypeIndex]?.end) {
					quoteEnd = char;
					state = AttrState.AfterValue;
					break;
				}

				if (hasExpressions && valueType === 'string') {
					if (
						quoteTypeIndex === -1 &&
						attrValue !== '' &&
						END_OF_VALUE_WITH_EXPRESSIONS.test(char === '/' ? char + chars.rest() : char)
					) {
						chars.unshift(char);
						state = AttrState.AfterValue;
						break;
					}
					const expression: string = char === '{' && !hasUnclosedBrace ? char + chars.rest() : '';
					const end = findClosingBrace(expression);
					hasUnclosedBrace ||= expression !== '' && end === -1;
					if (end !== -1) {
						expressionRanges.push({ start: attrValue.length, end: attrValue.length + end + 1 });
						attrValue += expression.slice(0, end + 1);
						chars.replaceRest(expression.slice(end + 1));
						break;
					}
				}

				if (valueType === 'script') {
					chars.unshift(char);
					const rest = chars.rest();
					const quote = quoteSet[quoteTypeIndex];
					const isInBraces = quote?.start === '{' && quote.end === '}';
					// `findClosingBrace` tells which brace ends the value, whatever the code is
					const validScript = isInBraces && !parser ? '' : safeScriptParser(rest, parser).validScript;
					if (validScript !== '') {
						attrValue += validScript;
						chars.skip([...validScript].length);
						break;
					}

					// Reading on from the same place would never end
					if (!quote) {
						// Nothing but the characters that end a value without quotes ends it
						chars.skip(1);
						attrValue += char;
						break;
					}
					const value = `${quote.start}${attrValue}${rest}`;
					const end = isInBraces ? findClosingBrace(value) : -1;
					if (end === -1) {
						throw new SyntaxError(`Unclosed attribute value: ${raw}`);
					}
					attrValue = value.slice(quote.start.length, end);
					quoteEnd = quote.end;
					const afterValue = value.slice(end + quote.end.length);
					chars.replaceRest(afterValue);
					if (
						hasExpressions &&
						equal !== '' &&
						afterValue !== '' &&
						!END_OF_VALUE_WITH_EXPRESSIONS.test(afterValue)
					) {
						// The value goes on after the expression (`a={b}c`): a string without quotes, which the expression is a part of
						attrValue = quoteStart + attrValue + quoteEnd;
						expressionRanges.push({ start: 0, end: attrValue.length });
						quoteStart = '';
						quoteEnd = '';
						quoteTypeIndex = -1;
						valueType = 'string';
						break;
					}
					state = AttrState.AfterValue;
					break;
				}

				attrValue += char;
				break;
			}
		}
	}

	if (state === AttrState.Value && quoteTypeIndex !== -1) {
		throw new SyntaxError(`Unclosed attribute value: ${raw}`);
	}

	const leftover = chars.rest();

	return {
		spacesBeforeAttrName,
		attrName,
		spacesBeforeEqual,
		equal,
		spacesAfterEqual,
		quoteStart,
		attrValue,
		quoteEnd,
		...(expressionRanges.length > 0 ? { expressionRanges } : {}),
		leftover,
	};
}
