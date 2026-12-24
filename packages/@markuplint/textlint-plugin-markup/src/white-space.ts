import type { MarkupNode } from './markup.js';
import type { ProseChunk } from './paragraph-writer.js';

import { eastAsianWidthType } from 'get-east-asian-width';

/** Characters that a node renders. */
export type RenderedText = SourceText | AddedText;

/** Characters of the source, and the part of it that gives them. */
type SourceText = {
	/** The text, or the expression in braces */
	readonly node: MarkupNode;
	readonly text: string;
	/** An offset in the `raw` of the node, as `end` is */
	readonly start: number;
	readonly end: number;
};

/** Characters that are shown, and that the source does not have: a component renders them, or a style sheet does. */
type AddedText = {
	/** What they are shown for: the text of the component, or the element that has the style */
	readonly node: MarkupNode;
	readonly text: string;
	readonly start?: undefined;
	readonly end?: undefined;
};

/** White space between two characters, which can go through several nodes. */
type WhiteSpace = {
	/** The part of it in the first of the nodes, which is what a space of the text comes from */
	source: RenderedText;
	/** The last of the nodes so far */
	node: MarkupNode;
	/** Whether the part in the last node has a line break */
	hasLineBreak: boolean;
	/** Whether the part in a node before it has none, and is therefore a space whatever stands beside it */
	hasSpace: boolean;
};

/**
 * The white space that is not shown as it is written. A single space is, and is left where it is, but at an end of a
 * text, where the text of the next node may go on with another one.
 */
const COLLAPSIBLE = /[\t\n\f\r ]{2,}|[\t\n\f\r]|^ | $/g;

/** The ASCII white space, which HTML collapses: U+3000 at the start of a Japanese paragraph is a character of it. */
const LEADING_WHITESPACE = /^[\t\n\f\r ]+/;
// Without the lookbehind, each character of a run in the middle of the text would be tried as the first one of the end
const TRAILING_WHITESPACE = /(?<![\t\n\f\r ])[\t\n\f\r ]+$/;

/**
 * Whether a text has a character that is shown, or takes a place.
 *
 * @param text - A text
 * @returns `false` when it is empty, or has nothing but the white space that a style sheet collapses
 */
export function hasCharacter(text: string): boolean {
	return /[^\t\n\f\r ]/.test(text);
}

/**
 * Reads the texts of one paragraph, or of a part of one, as the style sheet of a browser shows them: the white space at
 * both ends is not there, and any other run of it is one space, or nothing.
 *
 * The run goes on through the tags. When every node that has a part of it has a line break there, the run is the fold of
 * a source, and the characters beside it tell whether it is a space ({@link isFoldOfOneText}). A part without a line
 * break is a space that the author wrote.
 *
 * @see https://drafts.csswg.org/css-text-4/#white-space-phase-1
 * @param texts - In the order they are read
 * @returns The characters that are shown
 */
export function collapseWhiteSpace(texts: readonly RenderedText[]): readonly ProseChunk[] {
	const chunks = new ChunkList();
	let whiteSpace: WhiteSpace | null = null;

	const write = (characters: RenderedText) => {
		if (characters.text === '') {
			return;
		}
		if (
			whiteSpace &&
			chunks.last &&
			(whiteSpace.hasSpace || !whiteSpace.hasLineBreak || !isFoldOfOneText(chunks.last.text, characters.text))
		) {
			chunks.append({ ...whiteSpace.source, text: ' ' });
		}
		whiteSpace = null;
		chunks.append(characters);
	};

	for (const rendered of texts) {
		let index = 0;
		for (const { 0: run, index: start } of rendered.text.matchAll(COLLAPSIBLE)) {
			write(partOf(rendered, index, start));
			index = start + run.length;
			whiteSpace = addTo(whiteSpace, partOf(rendered, start, index));
		}
		write(partOf(rendered, index, rendered.text.length));
	}
	return chunks.toArray();
}

/**
 * Reads the texts of an element that shows the white space as it is written (`pre`). Only that at both ends is left out,
 * and a line break is a LF, which is what the parser of HTML makes of the others.
 *
 * @see https://html.spec.whatwg.org/multipage/parsing.html#preprocessing-the-input-stream
 * @param texts - In the order they are read
 * @returns The characters that are shown
 */
export function keepWhiteSpace(texts: readonly RenderedText[]): readonly ProseChunk[] {
	const chunks = new ChunkList();
	for (const rendered of texts) {
		let index = 0;
		for (const { 0: lineBreak, index: start } of rendered.text.matchAll(/\r\n?/g)) {
			chunks.append(partOf(rendered, index, start));
			index = start + lineBreak.length;
			chunks.append({ ...partOf(rendered, start, index), text: '\n' });
		}
		chunks.append(partOf(rendered, index, rendered.text.length));
	}
	return trim(chunks.toArray());
}

/** The chunks of a text. Those that follow each other in the source, and change nothing of it, are put together. */
class ChunkList {
	readonly #chunks: ProseChunk[] = [];
	#isLastExact = false;

	get last(): ProseChunk | undefined {
		return this.#chunks.at(-1);
	}

	append({ node, text, start, end }: RenderedText) {
		if (text === '') {
			return;
		}
		if (start === undefined) {
			this.#chunks.push({ text });
			return;
		}
		const last = this.last;
		const offset = node.startOffset + start;
		const raw = node.raw.slice(start, end);
		const isExact = raw === text;
		if (last && last.start !== undefined && isExact === this.#isLastExact) {
			if (isExact && last.start + last.raw.length === offset) {
				this.#replaceLast({ start: last.start, raw: last.raw + raw, text: last.text + text });
				return;
			}
			if (!isExact && last.start === offset && last.raw.length === raw.length) {
				// Two parts of a text of which nothing but the whole is known to come from the source
				this.#replaceLast({ start: offset, raw, text: last.text + text });
				return;
			}
		}
		this.#chunks.push({ start: offset, raw, text });
		this.#isLastExact = isExact;
	}

	#replaceLast(chunk: ProseChunk) {
		this.#chunks[this.#chunks.length - 1] = chunk;
	}

	toArray(): readonly ProseChunk[] {
		return this.#chunks;
	}
}

/** When the text is not what the source has, all that is known is that the whole of the one gives the whole of the other. */
function partOf(rendered: RenderedText, from: number, to: number): RenderedText {
	const { node, text, start, end } = rendered;
	if (from === 0 && to === text.length) {
		return rendered;
	}
	const part = text.slice(from, to);
	if (start === undefined) {
		return { node, text: part };
	}
	return node.raw.startsWith(part, start + from) && end - start === text.length
		? { node, text: part, start: start + from, end: start + to }
		: { node, text: part, start, end };
}

function addTo(whiteSpace: WhiteSpace | null, part: RenderedText): WhiteSpace {
	const { node, text, end } = part;
	const hasLineBreak = /[\n\r]/.test(text);
	if (!whiteSpace) {
		return { source: part, node, hasLineBreak, hasSpace: false };
	}
	if (whiteSpace.node !== node) {
		return { ...whiteSpace, node, hasLineBreak, hasSpace: whiteSpace.hasSpace || !whiteSpace.hasLineBreak };
	}
	const { source } = whiteSpace;
	return {
		...whiteSpace,
		source: source.node === node && source.start !== undefined && end !== undefined ? { ...source, end } : source,
		hasLineBreak: whiteSpace.hasLineBreak || hasLineBreak,
	};
}

const ZERO_WIDTH_SPACE = '\u200B';

/** The characters that show nothing, such as a variation selector, are not what stands beside a line break. */
const FIRST_SHOWN = /^\p{Default_Ignorable_Code_Point}*(\P{Default_Ignorable_Code_Point})/u;
const LAST_SHOWN = /(\P{Default_Ignorable_Code_Point})\p{Default_Ignorable_Code_Point}*$/u;

/** Korean has spaces between its words, though its characters are as wide as those of Japanese. */
const KOREAN = /[\p{Script=Hangul}\u20A9]/u;

/**
 * Whether a line break between two texts only folds the source, so that nothing is shown for it.
 *
 * CSS leaves to the browser which line breaks are a space. Chrome makes one of each. This follows Firefox, which drops
 * those that stand between two characters of a language without spaces between its words (or beside a punctuation mark of
 * one), as a space there is not what the author of a folded text means. Unlike Firefox, it does not ask for the language
 * of the element, which a fragment does not have, and it looks through the tags, so that a word is the same wherever
 * a tag stands.
 *
 * @see https://drafts.csswg.org/css-text-4/#line-break-transform
 * @see https://github.com/mozilla-firefox/firefox/blob/main/layout/generic/nsTextFrameUtils.cpp#TransformWhiteSpaces
 * @see https://github.com/mozilla-firefox/firefox/blob/main/intl/unicharutil/util/nsUnicharUtils.cpp#IsSegmentBreakSkipChar
 * @param before - The text before the line break
 * @param after - The text after it
 */
function isFoldOfOneText(before: string, after: string): boolean {
	if (before.endsWith(ZERO_WIDTH_SPACE) || after.startsWith(ZERO_WIDTH_SPACE)) {
		return true;
	}
	const last = LAST_SHOWN.exec(before)?.[1];
	const first = FIRST_SHOWN.exec(after)?.[1];
	if (last === undefined || first === undefined || KOREAN.test(last) || KOREAN.test(first)) {
		return false;
	}
	return (isWideLetter(last) && isWideLetter(first)) || isWidePunctuation(last) || isWidePunctuation(first);
}

function isWide(character: string): boolean {
	return ['fullwidth', 'halfwidth', 'wide'].includes(eastAsianWidthType(character.codePointAt(0)!));
}

function isWideLetter(character: string): boolean {
	return isWide(character) && !/\p{Emoji}/u.test(character);
}

function isWidePunctuation(character: string): boolean {
	return isWide(character) && /[\p{Punctuation}\u3000\uFF5E]/u.test(character);
}

function trim(chunks: readonly ProseChunk[]): readonly ProseChunk[] {
	let first = 0;
	let last = chunks.length;
	while (first < last && !hasCharacter(chunks[first]!.text)) {
		first++;
	}
	while (last > first && !hasCharacter(chunks[last - 1]!.text)) {
		last--;
	}
	const trimmed = chunks.slice(first, last);
	const start = trimmed.at(0);
	if (start) {
		trimmed[0] = trimStart(start);
	}
	const end = trimmed.at(-1);
	if (end) {
		trimmed[trimmed.length - 1] = trimEnd(end);
	}
	return trimmed;
}

function trimStart(chunk: ProseChunk): ProseChunk {
	const text = chunk.text.replace(LEADING_WHITESPACE, '');
	if (chunk.start === undefined) {
		return { text };
	}
	const raw = chunk.raw.replace(LEADING_WHITESPACE, '');
	return { start: chunk.start + chunk.raw.length - raw.length, raw, text };
}

function trimEnd(chunk: ProseChunk): ProseChunk {
	const text = chunk.text.replace(TRAILING_WHITESPACE, '');
	return chunk.start === undefined ? { text } : { ...chunk, raw: chunk.raw.replace(TRAILING_WHITESPACE, ''), text };
}
