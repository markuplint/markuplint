import type { ParseOptions, Token } from './types.js';
import type { MLASTDocument } from '@markuplint/ml-ast';

import { movePositions } from './move-positions.js';
import { ParserError } from './parser-error.js';

type Place = Pick<Token, 'offset' | 'line' | 'col'>;

/**
 * Parses a code that is a part of a larger source (an HTML block of Markdown, a template literal), and gives the
 * positions in that source.
 *
 * `Parser#parse` with `offsetOffset`, `offsetLine` and `offsetColumn` gives the same, but it puts as much white space
 * before the code as the source has characters there, and the tokenizer reads all of it. That is fine for the one
 * template of a file; for each of the many parts of a source, the time grows with the square of its size. This has the
 * code parsed after two characters of white space at most and moves the positions the rest of the way afterwards.
 *
 * The code is parsed with another instance than the one that is parsing the larger source: a parse of an instance is
 * not entered again from within that instance (`Parser#parse` throws an `UnexpectedCallError`).
 *
 * The white space is not left out: a parser reads a code at an offset as no start of a source (a BOM is a character
 * there). It has a line break when the source has one before the code, and a space when the code is not at the
 * start of a line: pug-lexer reads white space on the first line otherwise than on the lines after it.
 *
 * @param rawCode - The part
 * @param place - Where the part starts in the source
 * @param parse - Parses the code with a parser for the language of the part; the offsets are options to pass on to its
 *   `parse`
 * @returns The document of the part, with the positions in the source
 * @throws What `parse` throws; the line and the column of a {@link ParserError} are those in the source
 */
export function parseEmbedded(
	rawCode: string,
	place: Place,
	parse: (
		rawCode: string,
		offsets: Required<Pick<ParseOptions, 'offsetOffset' | 'offsetLine' | 'offsetColumn'>>,
	) => MLASTDocument,
): MLASTDocument {
	// `0` is a line or a column that is not known: the first one, as `Parser#parse` reads its offset options
	const placeLine = Math.max(place.line, 1);
	const placeCol = Math.max(place.col, 1);
	const line = Math.min(placeLine, 2);
	const col = Math.min(placeCol, 2);
	const near: Place = { offset: line - 1 + (col - 1), line, col };
	const movement = {
		offset: place.offset - near.offset,
		line: placeLine - near.line,
		col: placeCol - near.col,
		firstLine: near.line,
	};

	try {
		const document = parse(rawCode, {
			offsetOffset: near.offset,
			offsetLine: near.line,
			offsetColumn: near.col,
		});
		movePositions([document.nodeList, document.parseErrors], movement);
		return document;
	} catch (error) {
		// A line of `0` is a position that is not known. The error is thrown on in any case.
		if (error instanceof ParserError && error.line > 0) {
			Object.assign(error, {
				line: error.line + movement.line,
				...(error.line === movement.firstLine && error.col > 0 ? { col: error.col + movement.col } : {}),
			});
		}
		throw error;
	}
}
