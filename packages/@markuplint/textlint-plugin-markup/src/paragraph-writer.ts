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
	/**
	 * Whether the words are those of another place, where they are read as well: the elements that `aria-labelledby`
	 * refers to. A diagnostic about them alone is told there
	 */
	readonly isBorrowed?: true;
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
	/**
	 * Whether the block reads a paragraph with the accessible names in the place of what a reader sees there. The one
	 * before it has what is seen, so that a diagnostic which both have is told once, and a rule counts no text twice:
	 * it is of its own fragment
	 */
	readonly isName?: true;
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
	/** Whether it is in an element with `aria-hidden="true"`, whose words no name is read with */
	readonly isAriaHidden: boolean;
};

/** Which of the two readings of a paragraph a text is written to: what is seen, or what the names say. */
export type Reading = 'name' | 'visible';

type PlacedText = RenderedText & {
	readonly place: Place;
	/** Whether it is the accessible name of an element, and not a text of the content */
	readonly isOfName?: true;
};

/** What the paragraph has in one reading of it. */
type Stream = {
	parts: PlacedText[][];
	isCut: boolean;
	textEnd: TextEnd;
};

/**
 * Puts the texts of a document together to paragraphs.
 *
 * It is told what is read, in the order it is read: a text ({@link ParagraphWriter.write}), a place where the text is
 * not told ({@link ParagraphWriter.cut}) or changes what it is ({@link ParagraphWriter.split}), and the end of a
 * paragraph ({@link ParagraphWriter.end}). A paragraph gives a block for each of its parts, and when it has more than
 * one, or something that is not told, every one of them is partial. A part that has nothing of the source gives none.
 *
 * A paragraph that has a name which is not what a reader sees there has two readings ({@link ParagraphWriter.readAs}):
 * what is seen, and what the names say. Its blocks are those of the first, followed by those of the second that are
 * not the same.
 */
export class ParagraphWriter {
	/** See {@link ProseBlock.fragment}. It is that of the text that is written until the paragraph ends */
	fragment: number | undefined;

	#blocks: ProseBlock[] = [];
	/** What is seen, which every paragraph has */
	#visible: Stream = emptyStream();
	/** What the names say, when it is not the same as what is seen */
	#name: Stream | null = null;
	/** Which reading is written to. Both, when it is `null` */
	#reading: Reading | null = null;
	/** The blocks that come after those of the paragraph */
	#asides: ProseBlock[] = [];
	/** The fragments of the blocks that the names say, which are no others' */
	#lastNameFragment = 0;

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
	 * @param isOfName - Whether it is the accessible name of an element
	 */
	write(rendered: RenderedText, place: Place, isOfName = false) {
		const text = { ...rendered, mark: place.mark, place, ...(isOfName ? { isOfName: true as const } : {}) };
		for (const stream of this.#streams()) {
			stream.parts.at(-1)!.push(text);
			stream.textEnd = rendered.isBreak ? NO_TEXT : addToEnd(stream.textEnd, rendered.text);
		}
	}

	/**
	 * Writes to one of the two readings of the paragraph, which starts to have two. In a reading of one of them, what
	 * is asked for the other is not written: a name replaces all that the element holds.
	 *
	 * @param reading - Which reading is written to
	 * @param read - Writes the text
	 */
	readAs(reading: Reading, read: () => void) {
		if (this.#reading !== null) {
			if (this.#reading === reading) {
				read();
			}
			return;
		}
		this.#name ??= copyStream(this.#visible);
		this.#reading = reading;
		read();
		this.#reading = null;
	}

	/** The text before and the text after are of one paragraph, and are not read as one. */
	split() {
		for (const stream of this.#streams()) {
			if (stream.parts.at(-1)!.length > 0) {
				stream.parts.push([]);
			}
		}
	}

	/** Something of the paragraph is not told here. */
	cut() {
		this.split();
		for (const stream of this.#streams()) {
			stream.isCut = true;
		}
	}

	/**
	 * Reads what is no part of the paragraph that it stands in, which goes on as if it was not there. Its blocks come
	 * after those of this one.
	 *
	 * @param read - Writes the text
	 */
	setAside(read: () => void) {
		const blocks = this.#blocks;
		const visible = this.#visible;
		const name = this.#name;
		const reading = this.#reading;
		const asides = this.#asides;
		this.#blocks = [];
		this.#visible = emptyStream();
		this.#name = null;
		this.#reading = null;
		this.#asides = [];
		read();
		this.end();
		for (const block of this.#blocks) {
			asides.push(block);
		}
		this.#asides = asides;
		this.#blocks = blocks;
		this.#visible = visible;
		this.#name = name;
		this.#reading = reading;
	}

	/**
	 * Whether the line of the paragraph ends with a sentence so far, whatever stands between it and what comes next: white
	 * space, the end of a link that the sentence is in, something that is not told. What starts a new line (`br`) is not
	 * about the sentence before.
	 */
	endsWithSentence(): boolean {
		return this.#streams()[0]!.textEnd.isSentence;
	}

	/** What comes next is of another paragraph. */
	end() {
		const visible = this.#partsOf(this.#visible.parts);
		this.#addBlocks(visible, this.#visible.isCut);
		if (this.#name) {
			// No name is read with the words that `aria-hidden` hides
			const parts = this.#name.parts.map(texts => texts.filter(({ place }) => !place.isAriaHidden));
			const names = this.#partsOf(parts);
			const isNew = names.map(texts => !visible.some(other => isSame(other, texts)));
			this.#addBlocks(names, this.#name.isCut, isNew);
		}
		for (const block of this.#asides) {
			this.#blocks.push(block);
		}
		this.#visible = emptyStream();
		this.#name = null;
		this.#asides = [];
	}

	#streams(): readonly Stream[] {
		if (this.#reading === 'visible') {
			return [this.#visible];
		}
		if (this.#reading === 'name') {
			this.#name ??= emptyStream();
			return [this.#name];
		}
		return this.#name ? [this.#visible, this.#name] : [this.#visible];
	}

	#partsOf(parts: readonly PlacedText[][]): readonly PlacedText[][] {
		return parts.filter(texts => texts.some(({ text }) => hasCharacter(text)));
	}

	/**
	 * @param parts - The parts of one reading
	 * @param isCut - Whether something of the paragraph is not told
	 * @param isName - For the reading of the names, whether each part is one that what is seen does not have
	 */
	#addBlocks(parts: readonly PlacedText[][], isCut: boolean, isName?: readonly boolean[]) {
		const isPartial =
			parts.length > 1 ||
			isCut ||
			parts.flat().some(({ text, place }) => hasCharacter(text) && !place.isKnownBlock);
		for (const [i, texts] of parts.entries()) {
			if (isName && !isName[i]) {
				continue;
			}
			if (texts.some(({ text, start }) => start !== undefined && hasCharacter(text))) {
				this.#blocks.push(this.#toBlock(texts, isPartial, !!isName));
			}
		}
	}

	#toBlock(texts: readonly PlacedText[], isPartial: boolean, isName: boolean): ProseBlock {
		// The elements that the texts of one part are in are phrasing elements, which do not change this
		const { isNamed, headingLevel, codeBlock, isPreformatted, ...place } = texts[0]!.place;
		const chunks = isPreformatted ? keepWhiteSpace(texts, codeBlock !== null) : collapseWhiteSpace(texts);
		// An element says what its own words are. A name is none of them: that of what is in a heading is no heading, and
		// an image that is all a paragraph has gives it words that are no sentence
		const isNameOnly = texts.every(({ text, isOfName }) => isOfName || !hasCharacter(text));
		const isSaid = isNamed && !isNameOnly && !(isName && headingLevel !== undefined);
		const isLabel = !isPartial && !isSaid && !hasSentence(chunks.map(({ text }) => text).join(''));
		const container = outOfList(place.container);
		const fragment = isName ? --this.#lastNameFragment : this.fragment;
		return {
			chunks,
			isPartial,
			...(isLabel ? { isLabel } : {}),
			// A heading has its text once: a second one would be a heading of its own to a rule that counts them
			...(headingLevel === undefined || isName ? {} : { headingLevel }),
			...(codeBlock ? { codeBlock } : {}),
			...(container ? { container } : {}),
			...(fragment === undefined ? {} : { fragment }),
			...(isName ? { isName } : {}),
		};
	}
}

function emptyStream(): Stream {
	return { parts: [[]], isCut: false, textEnd: NO_TEXT };
}

function copyStream({ parts, isCut, textEnd }: Stream): Stream {
	return { parts: parts.map(texts => [...texts]), isCut, textEnd };
}

/** Whether two parts have the same texts, which the two readings share when nothing replaces them. */
function isSame(a: readonly PlacedText[], b: readonly PlacedText[]): boolean {
	return a.length === b.length && a.every((text, i) => text === b[i]);
}
