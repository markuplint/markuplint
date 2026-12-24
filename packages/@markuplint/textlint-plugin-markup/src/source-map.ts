/** Offsets in UTF-16 code units; the end is not included. */
export type TextRange = readonly [start: number, end: number];

/** A part of the projected text, and the part of the source that gives it. */
export type Segment = {
	/** In the projected text */
	readonly range: TextRange;
	/** In the source, or `null` for a text of the block that the source does not have (`ProseChunk`) */
	readonly source: TextRange | null;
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
	/**
	 * Whether it is not known to be a paragraph of sentences: it is only a part of one, or it is the words of a label
	 * (`isPartial` and `isLabel` of `ProseBlock`)
	 */
	readonly isPartial: boolean;
	/** See `ProseBlock` */
	readonly fragment?: number;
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
 * range meets. The characters that the projection puts between two blocks are in no segment.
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
	 * A range that has a character of the source comes from the characters it has, whatever else is in it. One that has
	 * none is about a text that the source does not have, and nothing in the file is wrong.
	 *
	 * textlint gives the range of a point one character. A point can be the end of the text of a node (that a sentence
	 * has no full stop is reported there, or at the last character), where the projected text has a character that the
	 * source does not have, or none at all. The point is then the one after the last character that the source has of the
	 * block.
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
			blocks.add(block);
			if (!source) {
				continue;
			}
			sourceStart = Math.min(sourceStart, isExact ? source[0] + Math.max(start - range[0], 0) : source[0]);
			sourceEnd = Math.max(sourceEnd, isExact ? source[1] - Math.max(range[1] - end, 0) : source[1]);
		}
		if (sourceStart <= sourceEnd) {
			return { range: [sourceStart, sourceEnd], blocks: [...blocks] };
		}
		return end - start <= 1 ? this.#originOfEnd(start, end - start) : null;
	}

	/**
	 * Where a point comes from that is at the end of a block: after its last character, or at it when the source does not
	 * have it.
	 */
	#originOfEnd(point: number, length: number): Origin | null {
		const next = this.#indexOfFirstEndingAfter(point);
		const isAtLast = this.#segments[next]?.range[1] === point + 1;
		const last = isAtLast ? next : next - 1;
		const segment = this.#segments[last];
		if (!segment || segment.range[1] < point || this.#segments[last + 1]?.block === segment.block) {
			return null;
		}
		const { block } = segment;
		for (let i = last; this.#segments[i]?.block === block; i--) {
			const { source } = this.#segments[i]!;
			if (source) {
				return { range: [source[1], source[1] + length], blocks: [block] };
			}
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
