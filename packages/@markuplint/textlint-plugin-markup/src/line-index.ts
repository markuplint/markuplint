/** A position as `loc` of TxtAST has it: the first line is 1, and the first column is 0. */
export type Position = {
	readonly line: number;
	readonly column: number;
};

/**
 * The lines of a text, to give the position of an offset without reading the text again.
 *
 * A line ends with LF, CR or CRLF, as in TxtAST. `PositionFinder` of `@markuplint/parser-utils` is not used because a
 * CR alone ends no line for it, so the positions of a text that has one would not be those that textlint gives.
 */
export class LineIndex {
	readonly #lineStarts: readonly number[];

	/**
	 * @param text - The text that the offsets are of
	 */
	constructor(text: string) {
		const lineStarts = [0];
		for (const { index, 0: lineEnd } of text.matchAll(/\r\n?|\n/g)) {
			lineStarts.push(index + lineEnd.length);
		}
		this.#lineStarts = lineStarts;
	}

	/**
	 * @param offset - An offset in the text
	 * @returns The position of the offset; one past the end of the text is on its last line
	 */
	at(offset: number): Position {
		// The last line that starts at the offset or before it
		let low = 0;
		let high = this.#lineStarts.length - 1;
		while (low < high) {
			const middle = Math.ceil((low + high) / 2);
			if (this.#lineStarts[middle]! <= offset) {
				low = middle;
			} else {
				high = middle - 1;
			}
		}
		return { line: low + 1, column: offset - this.#lineStarts[low]! };
	}
}
