import type { Token } from './types.js';

/**
 * Finds the lines and the columns of offsets in one text, and the offsets of lines and columns.
 *
 * `getPosition` and `getOffsetsFromCode` read the text from its start each time, so a parser that calls them for each
 * node of a document takes a time that grows with the square of the size. This looks for the line breaks once, at the
 * first call.
 *
 * `at` gives the place that `getPosition` gives for any offset, one out of the text and one that is no integer too:
 * both take the offset as `String#slice(0, offset)` does.
 */
export class PositionFinder {
	readonly #code: string;
	#lineStarts: readonly number[] | null = null;

	/**
	 * @param code - The text that the offsets are in
	 */
	constructor(code: string) {
		this.#code = code;
	}

	/**
	 * @param offset - The offset in the text (0-based)
	 * @returns The line and the column of the offset (1-based), named as in {@link Token}
	 */
	at(offset: number): Pick<Token, 'line' | 'col'> {
		const lineStarts = this.#getLineStarts();
		const { length } = this.#code;
		const integer = Math.trunc(offset) || 0;
		const end = integer < 0 ? Math.max(length + integer, 0) : Math.min(integer, length);

		// The last line that starts at the offset or before it
		let low = 0;
		let high = lineStarts.length - 1;
		while (low < high) {
			const middle = Math.ceil((low + high) / 2);
			if (lineStarts[middle]! <= end) {
				low = middle;
			} else {
				high = middle - 1;
			}
		}

		return { line: low + 1, col: end - lineStarts[low]! + 1 };
	}

	/**
	 * The other way around, with what `getOffsetsFromCode` gives for a line out of the text as well: a line after the
	 * last one starts after the line break that the last one would have.
	 *
	 * @param line - The line (1-based)
	 * @param col - The column in it (1-based)
	 * @returns The offset (0-based)
	 */
	offsetOf(line: number, col: number) {
		const lineStarts = this.#getLineStarts();
		const lineStart = line <= 1 ? 0 : (lineStarts[line - 1] ?? this.#code.length + 1);
		return lineStart + col - 1;
	}

	#getLineStarts() {
		return (this.#lineStarts ??= findLineStarts(this.#code));
	}
}

function findLineStarts(code: string) {
	const lineStarts = [0];
	let lineBreak = code.indexOf('\n', 0);
	while (lineBreak !== -1) {
		lineStarts.push(lineBreak + 1);
		lineBreak = code.indexOf('\n', lineBreak + 1);
	}
	return lineStarts;
}
