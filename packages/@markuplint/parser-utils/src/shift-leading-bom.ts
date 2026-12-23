import { movePositions } from './move-positions.js';

/**
 * Moves every position found in `value` one character later, in place: the
 * positions a tokenizer reports for a source whose leading BOM it did not see.
 *
 * A parser whose library strips the BOM itself (`pug-lexer`, `remark`) counts
 * from the character after it. Parsing the source without the BOM keeps `raw`
 * and the slices consistent, and this puts the positions back where the source
 * that `fix` edits has them. The BOM itself belongs to no node, as the HTML
 * Standard skips it.
 *
 * The column moves only for a position on the first line, the one the BOM is on.
 *
 * @param value - A node list, a node, a token or a list of parse errors (see {@link movePositions})
 * @param length - How many characters later the positions move
 * @see https://html.spec.whatwg.org/multipage/parsing.html#the-input-byte-stream
 * > A leading Byte Order Mark (BOM) causes the character encoding argument to be ignored and will itself be skipped.
 */
export function shiftPositions(value: unknown, length = 1): void {
	movePositions(value, { offset: length, line: 0, col: length, firstLine: 1 });
}
