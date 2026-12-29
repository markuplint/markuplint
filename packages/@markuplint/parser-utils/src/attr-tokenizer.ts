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

const spaces = defaultSpaces as ReadonlyArray<string>;

const EQUAL = '=';

/**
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

				if (valueType === 'string' && quoteSet[quoteTypeIndex]?.expressionInBraces && char === '{') {
					const rest = `{${chars.rest()}`;
					const end = findClosingBrace(rest);
					if (end !== -1) {
						attrValue += rest.slice(0, end + 1);
						chars.replaceRest(rest.slice(end + 1));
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
					chars.replaceRest(value.slice(end + quote.end.length));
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
		leftover,
	};
}
