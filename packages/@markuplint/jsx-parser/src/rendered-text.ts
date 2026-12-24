import type { MLASTTextPiece } from '@markuplint/ml-ast';
import type { TSESTree } from '@typescript-eslint/types';

/** `null` is for something that the code does not tell (`MLASTPreprocessorSpecificBlock#renderedText`). */
type Pieces = readonly (MLASTTextPiece | null)[];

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
 * The scan of components reads the same of the syntax tree of TypeScript (`src/jsx/get-contents.ts` of
 * `@markuplint/pretenders`), and the Rust parser of that of Oxc (`crates/markuplint-jsx-parser/src/braces.rs`), so a change
 * of what counts as rendered here is one there.
 *
 * @see https://react.dev/learn/conditional-rendering
 * @param container - The expression in braces
 * @param source - The code that the ranges of the nodes are of
 * @returns The text, or `undefined` when the code does not tell any
 */
export function readRenderedText(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	container: TSESTree.JSXExpressionContainer,
	source: string,
): Pieces | undefined {
	const offset = container.range[0];

	const piece = (text: string, start: number, end: number): Pieces =>
		text === '' ? [] : [{ text, start: start - offset, end: end - offset }];

	/**
	 * Reads what is between the delimiters of a string literal, or of a part of a template literal. Every escape is a valid
	 * one of a strict script: the parser throws for another one, and a tagged template, which may have some, is not read.
	 */
	const readString = (start: number, end: number): Pieces => {
		const raw = source.slice(start, end);
		const pieces: (MLASTTextPiece | null)[] = [];
		let runStart = 0;
		for (const { 0: escape, index } of raw.matchAll(ESCAPE)) {
			pieces.push(...piece(raw.slice(runStart, index), start + runStart, start + index));
			runStart = index + escape.length;
			pieces.push(...piece(charsOf(escape), start + index, start + runStart));
		}
		pieces.push(...piece(raw.slice(runStart), start + runStart, end));
		return pieces;
	};

	/**
	 * @param expression - An expression whose value is the result, or a part of it
	 * @param isInString - Whether its value is made a string first, where `null` is the word `null`
	 */
	const read = (
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		expression: TSESTree.Expression | TSESTree.JSXEmptyExpression | TSESTree.PrivateIdentifier,
		isInString: boolean,
	): Pieces => {
		switch (expression.type) {
			case 'JSXEmptyExpression': {
				return [];
			}
			case 'Literal': {
				const { value, raw } = expression;
				const [start, end] = expression.range;
				if (typeof value === 'string') {
					return readString(start + 1, end - 1);
				}
				if (typeof value === 'number') {
					return piece(String(value), start, end);
				}
				return !isInString && (typeof value === 'boolean' || raw === 'null') ? [] : [null];
			}
			case 'Identifier': {
				return !isInString && expression.name === 'undefined' ? [] : [null];
			}
			case 'TemplateLiteral': {
				return expression.quasis.flatMap(({ range: [start, end], tail }, i) => {
					const substitution = expression.expressions[i];
					return [
						// The range has the delimiters in it: "`" or "}" before the characters, "`" or "${" after them
						...readString(start + 1, end - (tail ? 1 : 2)),
						...(substitution ? read(substitution, true) : []),
					];
				});
			}
			case 'BinaryExpression': {
				return isString(expression)
					? [...read(expression.left, true), ...read(expression.right, true)]
					: [null];
			}
			case 'ConditionalExpression': {
				return [
					null,
					...read(expression.consequent, isInString),
					null,
					...read(expression.alternate, isInString),
					null,
				];
			}
			case 'LogicalExpression': {
				return [
					null,
					// What is before `&&` is rendered only when it is falsy
					...(expression.operator === '&&' ? [] : read(expression.left, isInString)),
					null,
					...read(expression.right, isInString),
					null,
				];
			}
			case 'ArrayExpression': {
				return isInString
					? [null]
					: expression.elements.flatMap(item => [
							null,
							...(item && item.type !== 'SpreadElement' ? read(item, false) : []),
							null,
						]);
			}
			case 'SequenceExpression': {
				return read(expression.expressions.at(-1)!, isInString);
			}
			case 'TSAsExpression':
			case 'TSNonNullExpression':
			case 'TSSatisfiesExpression': {
				return read(expression.expression, isInString);
			}
			default: {
				return [null];
			}
		}
	};

	const pieces = read(container.expression, false).filter((part, i, parts) => part !== null || parts[i - 1] !== null);
	return pieces.length > 0 && pieces.every(part => part === null) ? undefined : pieces;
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
function isString(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	expression: TSESTree.Expression | TSESTree.PrivateIdentifier,
): boolean {
	switch (expression.type) {
		case 'Literal': {
			return typeof expression.value === 'string';
		}
		case 'TemplateLiteral': {
			return true;
		}
		case 'BinaryExpression': {
			// The left side is the longer one: `a + b + c` is `(a + b) + c`
			return expression.operator === '+' && (isString(expression.right) || isString(expression.left));
		}
		case 'ConditionalExpression': {
			return isString(expression.consequent) && isString(expression.alternate);
		}
		case 'TSAsExpression':
		case 'TSNonNullExpression':
		case 'TSSatisfiesExpression': {
			return isString(expression.expression);
		}
		default: {
			return false;
		}
	}
}
