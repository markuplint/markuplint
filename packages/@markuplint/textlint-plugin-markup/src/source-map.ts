import { findFirstIndex } from './search.js';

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
	/**
	 * Whether the words are those of another place, which a diagnostic about them alone is told at (`ProseChunk`)
	 */
	readonly isBorrowed?: true;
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
	/** See `ProseBlock` */
	readonly isName?: true;
};

/** Where a range of the projected text comes from. */
export type Origin = {
	/** The smallest range of the source that holds everything that the range comes from */
	readonly range: TextRange;
	/**
	 * The last character of the block in the source, when the range is the point after it. What the source has at that
	 * point is another thing, such as a tag or a comment, and the point is not about it. When the source writes that
	 * character in another way (`&amp;`), it is the whole of what the source has for the text of the segment
	 */
	readonly lastCharacter?: TextRange;
	/** The blocks that the range is about, in the order of the projected text */
	readonly blocks: readonly SegmentBlock[];
};

/** What has to be known of the projected text besides its segments. */
export type WholeText = {
	readonly length: number;
	/** Where each comment starts in the source, by where its node starts in the projected text */
	readonly comments: ReadonlyMap<number, number>;
};

/**
 * The way back from the projected text to the source.
 *
 * It keeps a segment for each run of characters, not for each character, and a lookup reads only the segments that the
 * range meets. The comments, and the characters that the projection puts between two nodes, are in no segment.
 */
export class SourceMap {
	readonly #segments: readonly Segment[];
	readonly #length: number;
	readonly #comments: ReadonlyMap<number, number>;

	/**
	 * @param segments - In the order of the projected text, no two of them overlapping. The order in the source can be
	 *   another one: what HTML moves out of a table is read before it
	 * @param text - Absent for a text without comments, which starts with the first segment and ends with the last one
	 */
	constructor(segments: readonly Segment[], text?: WholeText) {
		this.#segments = segments;
		this.#length = text?.length ?? segments.at(-1)?.range[1] ?? 0;
		this.#comments = text?.comments ?? new Map();
	}

	/**
	 * Tells the range that a directive in a comment gives (`textlint-disable`) from any other one. Such a range starts
	 * where the node of the comment does, and ends where that of another comment starts, or with the text when there is
	 * none. The range of a comment itself is no such one (`project` of `projection.ts`).
	 *
	 * @param range - A range of the projected text
	 * @returns What is between the two in the source, or `null` for another range. A comment in a paragraph has its node
	 *   after it, so that this is not what the range of the projected text comes from
	 */
	betweenComments([start, end]: TextRange): TextRange | null {
		const from = this.#comments.get(start);
		const to = end === this.#length ? Number.POSITIVE_INFINITY : this.#comments.get(end);
		return from === undefined || to === undefined ? null : [from, to];
	}

	/**
	 * A range that has a character of the source comes from the characters it has, whatever else is in it. One that has
	 * none is about a text that the source does not have, and nothing in the file is wrong, or it is about a comment, which
	 * is no text of the page.
	 *
	 * textlint gives the range of a point one character. A point can be the end of the text of a node (that a sentence
	 * has no full stop is reported there, or at the last character), where the projected text has a character that the
	 * source does not have, or none at all. The point is then the one after the last character that the source has of the
	 * block.
	 *
	 * A range of words that are all those of another place (`isBorrowed`) is about that place, where they are read as
	 * well, so that it comes from nothing here.
	 *
	 * @param range - A range of the projected text
	 * @returns Where it comes from, or `null` when nothing in the source gives it
	 */
	originOf(range: TextRange): Origin | null {
		const [start, end] = this.#moveToBlock(range);
		const first = this.#indexOfFirstEndingAfter(start);
		const blocks = new Set<SegmentBlock>();
		let sourceStart = Number.POSITIVE_INFINITY;
		let sourceEnd = Number.NEGATIVE_INFINITY;
		let isBorrowedOnly = true;
		for (let i = first; i < this.#segments.length; i++) {
			const { range, source, isExact, block, isBorrowed } = this.#segments[i]!;
			if (range[0] >= end && range[0] !== start) {
				break;
			}
			blocks.add(block);
			if (!source) {
				continue;
			}
			isBorrowedOnly &&= !!isBorrowed;
			sourceStart = Math.min(sourceStart, isExact ? source[0] + Math.max(start - range[0], 0) : source[0]);
			sourceEnd = Math.max(sourceEnd, isExact ? source[1] - Math.max(range[1] - end, 0) : source[1]);
		}
		if (sourceStart <= sourceEnd) {
			return isBorrowedOnly ? null : { range: [sourceStart, sourceEnd], blocks: [...blocks] };
		}
		return end - start <= 1 ? this.#originOfEnd(start, end - start) : null;
	}

	/**
	 * A point at an end of the text is about the document. It starts with its first block and ends with its last one,
	 * whatever comments are around them, so the point is moved there.
	 */
	#moveToBlock([start, end]: TextRange): TextRange {
		const first = this.#segments[0];
		const last = this.#segments.at(-1);
		if (!first || !last || end - start > 1) {
			return [start, end];
		}
		let point = start;
		if (start === 0) {
			point = first.range[0];
		} else if (start === this.#length || start === this.#length - 1) {
			point = Math.min(start, last.range[1]);
		}
		return [point, point + end - start];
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
			const { source, isExact, isBorrowed } = this.#segments[i]!;
			if (source) {
				// The end of the words of another place is told there
				if (isBorrowed) {
					return null;
				}
				const [, sourceEnd] = source;
				return {
					range: [sourceEnd, sourceEnd + length],
					lastCharacter: isExact ? [sourceEnd - 1, sourceEnd] : source,
					blocks: [block],
				};
			}
		}
		return null;
	}

	#indexOfFirstEndingAfter(offset: number): number {
		return findFirstIndex(this.#segments.length, index => this.#segments[index]!.range[1] > offset);
	}
}
