import type { MLASTTextPiece } from '@markuplint/ml-ast';

import { readText } from '@markuplint/shared';

/** `null` is for something that the code does not tell (`MLASTPreprocessorSpecificBlock#renderedText`). */
type Pieces = readonly (MLASTTextPiece | null)[];

/**
 * What a language renders of the values that its expressions give. Each of them shows a string and a number, and nothing
 * for `null` and `undefined`.
 */
export type RenderedValues = {
	/** The booleans that are shown as words */
	readonly shownBooleans: readonly boolean[];
	/** Whether a list renders each of its items, one after another */
	readonly rendersItems: boolean;
	/** Whether the character references are decoded before the code is read, as in an interpolation of Vue */
	readonly decodesReferences?: true;
};

/** An escape sequence, or a line break that a template literal gives as a LF. `\U` and `\X` are `U` and `X`. */
const ESCAPE = /\\(?:u\{[\dA-Fa-f]+\}|u[\dA-Fa-f]{4}|x[\dA-Fa-f]{2}|\r\n|[\s\S])|\r\n?/gu;

/** What a character after a backslash gives, when it is not the character itself. */
const ESCAPED: Readonly<Record<string, string>> = {
	'0': '\0',
	b: '\b',
	f: '\f',
	n: '\n',
	r: '\r',
	t: '\t',
	v: '\v',
	// A line continuation
	'\n': '',
	'\r': '',
	'\r\n': '',
	'\u2028': '',
	'\u2029': '',
};

/**
 * Reads the text that an expression in braces renders among the children of an element
 * (`MLASTPreprocessorSpecificBlock#renderedText`).
 *
 * Only a string that is itself the result is read: one that is compared, that is a key, or that a function is given
 * (`t('key')`, a callback of `map`) may never be rendered as it is. Nothing is evaluated.
 *
 * The Rust parser of JSX reads the same of the syntax tree of Oxc (`crates/markuplint-jsx-parser/src/braces.rs`), so a
 * change of what counts as rendered here is one there.
 *
 * @see https://react.dev/learn/conditional-rendering
 * @param expression - The expression as a node of ESTree, with its place as `range` or as `start` and `end`, which are
 *   positions in `source`. The elements of a template literal may come with their delimiters or without them
 * @param source - The code that the positions are of
 * @param offset - The position that the pieces are counted from, that of the block
 * @param values - What the language renders
 * @returns The text, or `undefined` when the code does not tell any
 */
export function readRenderedText(
	expression: any,
	source: string,
	offset: number,
	values: RenderedValues,
): Pieces | undefined {
	const piece = (text: string, start: number, end: number): Pieces =>
		text === '' ? [] : [{ text, start: start - offset, end: end - offset }];

	/** A run of characters that no escape sequence is in */
	const readRun = (start: number, end: number): Pieces => {
		const raw = source.slice(start, end);
		return values.decodesReferences
			? readText(raw).map(part => ({
					text: part.text,
					start: start + part.start - offset,
					end: start + part.end - offset,
				}))
			: piece(raw, start, end);
	};

	/**
	 * Reads what is between the delimiters of a string literal, or of a part of a template literal. Every escape is a valid
	 * one of a strict script: the parser throws for another one, and a tagged template, which may have some, is not read.
	 */
	const readString = (start: number, end: number): Pieces => {
		const raw = source.slice(start, end);
		const pieces: (MLASTTextPiece | null)[] = [];
		let runStart = 0;
		for (const { 0: escape, index } of raw.matchAll(ESCAPE)) {
			pieces.push(...readRun(start + runStart, start + index));
			runStart = index + escape.length;
			pieces.push(...piece(charsOf(escape), start + index, start + runStart));
		}
		pieces.push(...readRun(start + runStart, end));
		return pieces;
	};

	/**
	 * @param node - An expression whose value is the result, or a part of it
	 * @param isInString - Whether its value is made a string first, where `null` is the word `null`
	 */
	const read = (node: any, isInString: boolean, isTruthy = false): Pieces => {
		// What gives the value of the expression before `||` is rendered only when it is truthy
		if (isTruthy && node.type === 'Literal' && !node.value) {
			return [];
		}
		switch (node.type) {
			case 'JSXEmptyExpression': {
				return [];
			}
			case 'Literal': {
				const [start, end] = rangeOf(node);
				const { value } = node;
				if (typeof value === 'string') {
					// A quote that is written as a character reference is not one that the source has
					return /^["']$/.test(source[start] ?? '') && source[end - 1] === source[start]
						? readString(start + 1, end - 1)
						: [null];
				}
				if (typeof value === 'number') {
					return piece(String(value), start, end);
				}
				if (typeof value === 'boolean') {
					if (isInString) {
						return [null];
					}
					return values.shownBooleans.includes(value) ? piece(String(value), start, end) : [];
				}
				return !isInString && node.raw === 'null' ? [] : [null];
			}
			case 'Identifier': {
				return !isInString && node.name === 'undefined' ? [] : [null];
			}
			case 'TemplateLiteral': {
				// Acorn gives an element of the template without its delimiters, espree and typescript-estree with them
				const hasDelimiters = rangeOf(node.quasis[0])[0] === rangeOf(node)[0];
				return node.quasis.flatMap((quasi: any, i: number) => {
					const [start, end] = rangeOf(quasi);
					const substitution = node.expressions[i];
					return [
						// "`" or "}" before the characters, "`" or "${" after them
						...(hasDelimiters ? readString(start + 1, end - (quasi.tail ? 1 : 2)) : readString(start, end)),
						...(substitution ? read(substitution, true) : []),
					];
				});
			}
			case 'BinaryExpression': {
				return isString(node) ? [...read(node.left, true), ...read(node.right, true)] : [null];
			}
			case 'ConditionalExpression': {
				return [
					null,
					...read(node.consequent, isInString, isTruthy),
					null,
					...read(node.alternate, isInString, isTruthy),
					null,
				];
			}
			case 'LogicalExpression': {
				return [
					null,
					// What is before `&&` is rendered only when it is falsy
					...(node.operator === '&&' ? [] : read(node.left, isInString, isTruthy || node.operator === '||')),
					null,
					...read(node.right, isInString, isTruthy),
					null,
				];
			}
			case 'ArrayExpression': {
				return isInString || !values.rendersItems
					? [null]
					: node.elements.flatMap((item: any) => [
							null,
							...(item && item.type !== 'SpreadElement' ? read(item, false) : []),
							null,
						]);
			}
			case 'SequenceExpression': {
				return read(node.expressions.at(-1), isInString, isTruthy);
			}
			case 'ParenthesizedExpression':
			case 'TSAsExpression':
			case 'TSNonNullExpression':
			case 'TSSatisfiesExpression':
			case 'TSTypeAssertion': {
				return read(node.expression, isInString, isTruthy);
			}
			default: {
				return [null];
			}
		}
	};

	const pieces = read(expression, false).filter((part, i, parts) => part !== null || parts[i - 1] !== null);
	return pieces.length > 0 && pieces.every(part => part === null) ? undefined : pieces;
}

function rangeOf(node: any): readonly [number, number] {
	return node.range ?? [node.start, node.end];
}

function charsOf(escape: string): string {
	if (!escape.startsWith('\\')) {
		return '\n';
	}
	const codePoint = /^\\(?:u\{(.+)\}|u(.{4})|x(.{2}))$/u.exec(escape);
	if (codePoint) {
		return String.fromCodePoint(Number.parseInt(codePoint[1] ?? codePoint[2] ?? codePoint[3] ?? '', 16));
	}
	const char = escape.slice(1);
	return ESCAPED[char] ?? char;
}

/** Whether an expression is known to give a string, so that `+` puts it together with the other side. */
function isString(node: any): boolean {
	switch (node.type) {
		case 'Literal': {
			return typeof node.value === 'string';
		}
		case 'TemplateLiteral': {
			return true;
		}
		case 'BinaryExpression': {
			// The left side is the longer one: `a + b + c` is `(a + b) + c`
			return node.operator === '+' && (isString(node.right) || isString(node.left));
		}
		case 'ConditionalExpression': {
			return isString(node.consequent) && isString(node.alternate);
		}
		case 'ParenthesizedExpression':
		case 'TSAsExpression':
		case 'TSNonNullExpression':
		case 'TSSatisfiesExpression':
		case 'TSTypeAssertion': {
			return isString(node.expression);
		}
		default: {
			return false;
		}
	}
}
