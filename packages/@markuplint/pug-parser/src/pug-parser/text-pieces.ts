import type { PugAST } from '../types.js';
import type { PugSource } from './pug-source.js';
import type lexer from 'pug-lexer';

/**
 * A part of a text: what Pug outputs for it, and where it is in the code. The two have the same characters, except at a
 * line break: Pug outputs one character for it, and the code has the indentation of the next line and its `|` there.
 */
export type TextPiece = {
	readonly text: string;
	readonly offset: number;
	readonly endOffset: number;
	/** Whether it is in a block of text (`p.`), as opposed to a line of its own (`| a`) or the line of a tag (`p a`) */
	readonly inTextBlock: boolean;
};

/**
 * Finds the pieces of a text of pug-parser, which has the place of its first character only.
 *
 * pug-parser makes a text of each `text` token and of each line break between two of them, and one text of all of the
 * lines that start with `<` and follow one another.
 *
 * @param node - The text
 * @param source - The code and its tokens
 * @returns The pieces, in the order of the code
 */
export function getTextPieces(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: PugAST.Text,
	source: PugSource,
): readonly TextPiece[] {
	const types = node.isHtml ? ['text-html'] : node.val === '\n' ? ['newline'] : ['text'];
	const first = source.tokenAt(node.line, node.column ?? 0, types);
	if (!first) {
		throw new Error('Parse error: Not found pair of token and AST node.');
	}
	const inTextBlock = source.isInTextBlock(first);

	if (first.type === 'newline') {
		return [getLineBreak(first, source, inTextBlock)];
	}
	if (!node.isHtml) {
		return getPiecesOfToken(first, source, inTextBlock);
	}

	const pieces: TextPiece[] = [];
	let rest = node.val.split('\n').length;
	for (let token: lexer.Token | null = first; token && rest > 0; token = source.nextOf(token)) {
		if (token.type !== 'text-html') {
			continue;
		}
		const piecesOfLine = getPiecesOfToken(token, source, inTextBlock);
		const lastEnd = pieces.at(-1)?.endOffset;
		if (lastEnd !== undefined) {
			pieces.push({ text: '\n', offset: lastEnd, endOffset: source.rangeOf(token).offset, inTextBlock });
		}
		pieces.push(...piecesOfLine);
		rest--;
	}
	return pieces;
}

/** The line break, from the end of what is before it (blank lines are skipped) to the start of what is after it */
function getLineBreak(newline: lexer.Token, source: PugSource, inTextBlock: boolean): TextPiece {
	let before: lexer.Token | null = newline;
	while (before?.type === 'newline') {
		before = source.previousOf(before);
	}
	const after = source.nextOf(newline) ?? newline;
	return {
		text: '\n',
		offset: before ? source.rangeOf(before).endOffset : 0,
		endOffset: source.rangeOf(after).offset,
		inTextBlock,
	};
}

/** The text of one token. Pug outputs `\#{` and `\#[` without the backslash. */
function getPiecesOfToken(token: lexer.Token, source: PugSource, inTextBlock: boolean): readonly TextPiece[] {
	const { offset, endOffset } = source.rangeOf(token);
	const raw = source.code.slice(offset, endOffset);
	const val = 'val' in token && typeof token.val === 'string' ? token.val : raw;
	const pieces: TextPiece[] = [];
	let start = 0;
	for (let i = 0, j = 0; i < raw.length; i++) {
		if (raw[i] === val[j]) {
			j++;
			continue;
		}
		if (start < i) {
			pieces.push({ text: raw.slice(start, i), offset: offset + start, endOffset: offset + i, inTextBlock });
		}
		start = i + 1;
	}
	if (start < raw.length || pieces.length === 0) {
		// A text that starts with an interpolation has an empty token before it
		pieces.push({ text: raw.slice(start), offset: offset + start, endOffset, inTextBlock });
	}
	return pieces;
}
