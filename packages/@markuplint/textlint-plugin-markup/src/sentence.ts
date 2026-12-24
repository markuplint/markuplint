/** What can stand between the end of a sentence and the end of the text: the brackets and the quotation marks that close. */
const CLOSING = String.raw`[\p{Close_Punctuation}\p{Final_Punctuation}"']*`;

/** The full stop of Japanese and Chinese. The full-width one of a decimal, or of the number of a chapter, is none. */
const IDEOGRAPHIC_FULL_STOP = /[。｡]|(?<!\p{Number})．/u;

const ENDS_WITH_SENTENCE = new RegExp(String.raw`\p{Sentence_Terminal}${CLOSING}$`, 'u');

const ONLY_CLOSING = new RegExp(`^${CLOSING}$`, 'u');

const SENTENCE_BEFORE_SPACE = new RegExp(String.raw`\p{Sentence_Terminal}${CLOSING}\s`, 'u');

const JAPANESE_OR_CHINESE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;

/**
 * Whether a text has a sentence that ends in it, wherever that is.
 *
 * A mark that is a part of a word as well (`3.5`, `example.com`, `Yahoo!`) ends a sentence only at the end of the text,
 * or before a space. In a text of Japanese the space is no evidence: it is put around a word of another language.
 *
 * @param text - A text
 * @returns `false` for the words of a label, such as those of a cell or of a caption
 */
export function hasSentence(text: string): boolean {
	return (
		IDEOGRAPHIC_FULL_STOP.test(text) ||
		ENDS_WITH_SENTENCE.test(text) ||
		(SENTENCE_BEFORE_SPACE.test(text) && !JAPANESE_OR_CHINESE.test(text))
	);
}

/**
 * Whether a text says something by itself, and is not only marks and white space.
 *
 * @param text - A text
 * @returns `true` when it has a letter or a number
 */
export function hasWord(text: string): boolean {
	return /[\p{Letter}\p{Number}]/u.test(text);
}

/** What the end of a text is. */
export type TextEnd = {
	/**
	 * Whether a sentence ends where the text ends: its last character, but for white space and for the brackets and the
	 * quotation marks that close, ends a sentence
	 */
	readonly isSentence: boolean;
	/** Whether white space is the last of it, after which a mark closes nothing */
	readonly isSpace: boolean;
};

/** The end of a text that has nothing yet. */
export const NO_TEXT: TextEnd = { isSentence: false, isSpace: false };

/**
 * The end of a text that is put together of pieces. It is told from the piece that comes last and from the end before it,
 * so that no piece is read again, however many there are.
 *
 * @param before - The end of the pieces before
 * @param piece - The piece that comes after them
 * @returns The end of the text with the piece
 */
export function addToEnd(before: TextEnd, piece: string): TextEnd {
	const text = piece.trimEnd();
	if (text === '') {
		return { ...before, isSpace: before.isSpace || piece !== '' };
	}
	return {
		isSentence: ONLY_CLOSING.test(text) ? before.isSentence && !before.isSpace : ENDS_WITH_SENTENCE.test(text),
		isSpace: text !== piece,
	};
}
