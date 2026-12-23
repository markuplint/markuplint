/** Offsets in UTF-16 code units; the end is not included. */
export type TextRange = readonly [start: number, end: number];

/** A part of the projected text, and the part of the source that gives it. */
export type Segment = {
	/** In the projected text */
	readonly range: TextRange;
	/** In the source */
	readonly source: TextRange;
	/**
	 * Whether the two are the same characters, so that an offset in the one gives the offset in the other. When they
	 * are not (a character reference is written with other characters than it gives), all that is known is that the
	 * whole of the one gives the whole of the other.
	 */
	readonly isExact: boolean;
	/** The block that the text is of; the segments of one block share the object */
	readonly block: SegmentBlock;
};

/** What has to be known of a block to choose the diagnostics that are kept in it. */
export type SegmentBlock = {
	/** See `ProseBlock` */
	readonly isPartial: boolean;
};

/** Where a range of the projected text comes from. */
export type Origin = {
	/** The smallest range of the source that holds everything that the range comes from */
	readonly range: TextRange;
	/** The blocks that the range is about, in the order of the projected text */
	readonly blocks: readonly SegmentBlock[];
};

/**
 * The way back from the projected text to the source.
 *
 * It keeps a segment for each run of characters, not for each character, and a lookup reads only the segments that the
 * range meets. The characters that the projection adds, which stand between two blocks, are in no segment: this is how
 * they are told from those that the source has.
 */
export class SourceMap {
	readonly #segments: readonly Segment[];

	/**
	 * @param segments - In the order of the projected text, no two of them overlapping. The order in the source can be
	 *   another one: what HTML moves out of a table is read before it
	 */
	constructor(segments: readonly Segment[]) {
		this.#segments = segments;
	}

	/**
	 * A range that has a character of the source comes from the characters it has, whatever else is in it.
	 *
	 * textlint gives the range of a point one character. A point can be the end of the text of a node (that a sentence
	 * has no full stop is reported there), where the projected text has a character that the source does not have, or
	 * none at all. The point is then the one after the last character of the text.
	 *
	 * @param range - A range of the projected text
	 * @returns Where it comes from, or `null` when nothing in the source gives it
	 */
	originOf([start, end]: TextRange): Origin | null {
		const first = this.#indexOfFirstEndingAfter(start);
		const blocks = new Set<SegmentBlock>();
		let sourceStart = Number.POSITIVE_INFINITY;
		let sourceEnd = Number.NEGATIVE_INFINITY;
		for (let i = first; i < this.#segments.length; i++) {
			const { range, source, isExact, block } = this.#segments[i]!;
			if (range[0] >= end && range[0] !== start) {
				break;
			}
			sourceStart = Math.min(sourceStart, isExact ? source[0] + Math.max(start - range[0], 0) : source[0]);
			sourceEnd = Math.max(sourceEnd, isExact ? source[1] - Math.max(range[1] - end, 0) : source[1]);
			blocks.add(block);
		}
		if (blocks.size > 0) {
			return { range: [sourceStart, sourceEnd], blocks: [...blocks] };
		}

		const previous = this.#segments[first - 1];
		if (end - start <= 1 && previous?.range[1] === start) {
			const point = previous.source[1];
			return { range: [point, point + end - start], blocks: [previous.block] };
		}
		return null;
	}

	#indexOfFirstEndingAfter(offset: number): number {
		let low = 0;
		let high = this.#segments.length;
		while (low < high) {
			const middle = Math.floor((low + high) / 2);
			if (this.#segments[middle]!.range[1] > offset) {
				high = middle;
			} else {
				low = middle + 1;
			}
		}
		return low;
	}
}
