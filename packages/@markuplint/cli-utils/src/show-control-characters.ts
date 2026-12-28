// eslint-disable-next-line no-control-regex
const CONTROL = /\r(?!\n)|[\u0000-\u0008\v\f\u000E-\u001F\u007F-\u009F]/g;

/**
 * Replaces the control characters of a text that comes from a document. A terminal obeys them: one of them moves the
 * cursor or starts a sequence that changes colors.
 *
 * Tabs and line breaks stay. The length of the text stays too, so an index in the text is valid in the result.
 *
 * @param text - The text to print
 * @returns The text with the symbols of the characters (`␛`), or `�` for those that have none (U+0080 to U+009F)
 */
export function showControlCharacters(text: string) {
	return text.replaceAll(CONTROL, char => {
		if (char === '\u007F') {
			return '\u2421';
		}
		return char < ' ' ? String.fromCodePoint(0x24_00 + char.codePointAt(0)!) : '\uFFFD';
	});
}
