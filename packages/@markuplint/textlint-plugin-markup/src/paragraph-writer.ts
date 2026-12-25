import type { Layer } from './layer.js';
import type { TextEnd } from './sentence.js';
import type { CodeBlock, Container, MarkLayer } from './structure.js';
import type { RenderedText } from './white-space.js';

import { NO_TEXT, addToEnd, hasSentence } from './sentence.js';
import { outOfList } from './structure.js';
import { collapseWhiteSpace, hasCharacter, keepWhiteSpace } from './white-space.js';

/** Characters of a text, and the characters of the source that give them. */
export type ProseChunk = (
	| {
			/** The offset of `raw` in the source */
			readonly start: number;
			/** As the source writes it */
			readonly raw: string;
			/** As it is read, with the character references decoded and the white space collapsed */
			readonly text: string;
	  }
	| {
			/**
			 * What a reader sees there and the source does not have: the marks around a `q`, or a text of a component. A
			 * block has some text of the source beside it
			 */
			readonly text: string;
			readonly start?: undefined;
			readonly raw?: undefined;
	  }
) & {
	/** What the elements around it say of it. It is absent when they say nothing */
	readonly mark?: MarkLayer;
	/** Whether it is the end of a line that the author wants there (`br`). The text is a LF */
	readonly isBreak?: true;
};

/** Text that is read without a break, in the order it is read. */
export type ProseBlock = {
	readonly chunks: readonly ProseChunk[];
	/**
	 * Whether the block is known not to be a whole paragraph, or not known to be one: something that is not told
	 * stands in the paragraph (an expression, an image, a component), or it is not in an element whose text forms
	 * paragraphs (the label of a button). A word in it can be judged, but not how long its sentence is or whether it
	 * ends with a full stop.
	 */
	readonly isPartial: boolean;
	/**
	 * Whether the block is a whole paragraph by its place alone, and reads as the words of a label: it has no sentence,
	 * and no element says what it is ({@link Place.isNamed}). The HTML Standard sees a paragraph in the words of a cell and
	 * of a caption all the same, and the markup does not tell them from a sentence without its full stop.
	 */
	readonly isLabel?: true;
	/** The level of the heading that the block is in, as the markup has it: 3 for a `h3`, whatever comes before it */
	readonly headingLevel?: HeadingLevel;
	/** It is there when the block is code, and no paragraph */
	readonly codeBlock?: CodeBlock;
	/** What the block is in, such as an item of a list */
	readonly container?: Layer<Container>;
	/**
	 * The fragment of a document that the block is of, by a number. Two blocks with another one are not known to be
	 * shown together: they are of two roots of JSX, or of two branches of an expression. It is absent when the source is
	 * a whole document, of which every block is shown.
	 */
	readonly fragment?: number;
};

/** The levels that an element of HTML can give to a heading. */
export type HeadingLevel = 1 | 2 | 3 | 4 | 5 | 6;

/** Where a text stands: what the elements around it make of it. */
export type Place = {
	/** Whether a text here is known to be a block, or a part of one: a paragraph, a heading, code */
	readonly isKnownBlock: boolean;
	/**
	 * Whether content that is not phrasing content can stand here, so that a paragraph ends before it and another one
	 * starts after it. Elsewhere it is an error of the markup, which a paragraph may go on after
	 */
	readonly takesBlocks: boolean;
	/**
	 * Whether an element says what a text here is, and a rule can know it: a paragraph (`p`), a heading, an item of a list,
	 * a quotation, code
	 */
	readonly isNamed: boolean;
	/** See {@link ProseBlock.headingLevel} */
	readonly headingLevel: HeadingLevel | undefined;
	/** See {@link ProseBlock.codeBlock} */
	readonly codeBlock: CodeBlock | null;
	/** What a text here is in, along with other paragraphs. A list alone is the place of an item, and not of a text */
	readonly container: Layer<Container> | null;
	/** What the elements around a text here say of its words */
	readonly mark: MarkLayer | null;
	/** Whether the white space is shown as it is written */
	readonly isPreformatted: boolean;
	/** The `lang` that a text here has, when the markup tells one */
	readonly language: string | undefined;
	/** The number of the `q` that a text here is in */
	readonly quoteDepth: number;
};

type PlacedText = RenderedText & { readonly place: Place };

/**
 * Puts the texts of a document together to paragraphs.
 *
 * It is told what is read, in the order it is read: a text ({@link ParagraphWriter.write}), a place where the text is
 * not told ({@link ParagraphWriter.cut}) or changes what it is ({@link ParagraphWriter.split}), and the end of a
 * paragraph ({@link ParagraphWriter.end}). A paragraph gives a block for each of its parts, and when it has more than
 * one, or something that is not told, every one of them is partial. A part that has nothing of the source gives none.
 */
export class ParagraphWriter {
	/** See {@link ProseBlock.fragment}. It is that of the text that is written until the paragraph ends */
	fragment: number | undefined;

	#blocks: ProseBlock[] = [];
	#parts: PlacedText[][] = [[]];
	#isCut = false;
	#textEnd: TextEnd = NO_TEXT;
	/** The blocks that come after those of the paragraph */
	#asides: ProseBlock[] = [];

	/**
	 * @param fragment - The fragment that the first text is of
	 */
	constructor(fragment: number | undefined) {
		this.fragment = fragment;
	}

	/** The blocks of the paragraphs that have ended. */
	get blocks(): readonly ProseBlock[] {
		return this.#blocks;
	}

	/**
	 * @param rendered - A text of the paragraph
	 * @param place - Where it stands
	 */
	write(rendered: RenderedText, place: Place) {
		this.#parts.at(-1)!.push({ ...rendered, mark: place.mark, place });
		this.#textEnd = rendered.isBreak ? NO_TEXT : addToEnd(this.#textEnd, rendered.text);
	}

	/** The text before and the text after are of one paragraph, and are not read as one. */
	split() {
		if (this.#parts.at(-1)!.length > 0) {
			this.#parts.push([]);
		}
	}

	/** Something of the paragraph is not told here. */
	cut() {
		this.split();
		this.#isCut = true;
	}

	/**
	 * Reads what is no part of the paragraph that it stands in, which goes on as if it was not there. Its blocks come
	 * after those of this one.
	 *
	 * @param read - Writes the text, in a place that is no known block ({@link Place.isKnownBlock})
	 */
	setAside(read: () => void) {
		const blocks = this.#blocks;
		const parts = this.#parts;
		const isCut = this.#isCut;
		const textEnd = this.#textEnd;
		const asides = this.#asides;
		this.#blocks = [];
		this.#parts = [[]];
		this.#isCut = false;
		this.#textEnd = NO_TEXT;
		this.#asides = [];
		read();
		this.end();
		for (const block of this.#blocks) {
			asides.push(block);
		}
		this.#asides = asides;
		this.#blocks = blocks;
		this.#parts = parts;
		this.#isCut = isCut;
		this.#textEnd = textEnd;
	}

	/**
	 * Whether the line of the paragraph ends with a sentence so far, whatever stands between it and what comes next: white
	 * space, the end of a link that the sentence is in, something that is not told. What starts a new line (`br`) is not
	 * about the sentence before.
	 */
	endsWithSentence(): boolean {
		return this.#textEnd.isSentence;
	}

	/** What comes next is of another paragraph. */
	end() {
		const parts = this.#parts.filter(texts => texts.some(({ text }) => hasCharacter(text)));
		const isPartial =
			parts.length > 1 ||
			this.#isCut ||
			parts.flat().some(({ text, place }) => hasCharacter(text) && !place.isKnownBlock);
		for (const texts of parts) {
			if (texts.some(({ text, start }) => start !== undefined && hasCharacter(text))) {
				this.#blocks.push(this.#toBlock(texts, isPartial));
			}
		}
		for (const block of this.#asides) {
			this.#blocks.push(block);
		}
		this.#parts = [[]];
		this.#isCut = false;
		this.#textEnd = NO_TEXT;
		this.#asides = [];
	}

	#toBlock(texts: readonly PlacedText[], isPartial: boolean): ProseBlock {
		const { fragment } = this;
		// The elements that the texts of one part are in are phrasing elements, which do not change this
		const { isNamed, headingLevel, codeBlock, isPreformatted, ...place } = texts[0]!.place;
		const chunks = isPreformatted ? keepWhiteSpace(texts, codeBlock !== null) : collapseWhiteSpace(texts);
		const isLabel = !isPartial && !isNamed && !hasSentence(chunks.map(({ text }) => text).join(''));
		const container = outOfList(place.container);
		return {
			chunks,
			isPartial,
			...(isLabel ? { isLabel } : {}),
			...(headingLevel === undefined ? {} : { headingLevel }),
			...(codeBlock ? { codeBlock } : {}),
			...(container ? { container } : {}),
			...(fragment === undefined ? {} : { fragment }),
		};
	}
}
