import type { Nullable } from './types.js';

import { decode as decodeHtmlEntities, decodeEntity } from 'html-entities';

import { InvalidRegexLiteralError } from './errors/regex-literal-error.js';

/**
 * Converts a given value of string, string array, null, or undefined
 * into an array of non-empty strings.
 *
 * If a string is provided, it wraps it into an array. If null or undefined
 * is provided, an empty array is returned.
 *
 * @param value The input value to be converted to a non-empty string array.
 * @returns The resulting array of non-empty strings derived from the input value.
 */
export function toNoEmptyStringArrayFromStringOrArray(
	value: string | readonly string[] | null | undefined,
): readonly string[] {
	const array = typeof value === 'string' ? [value] : (value ?? []);
	return array.filter(noEmptyFilter);
}

/**
 * Converts a given value of an item or an array of items into
 * an array of non-nullable items.
 *
 * @template T The type of the items in the input value.
 * @param value The input value to be converted to a non-nullable item array.
 * @returns The resulting array of non-nullable items derived from the input value.
 */
export function toNonNullableArrayFromItemOrArray<T>(value: T | readonly T[]): readonly NonNullable<T>[] {
	const array: T[] = Array.isArray(value) ? (value as T[]) : [value as T];
	// @ts-ignore
	return array.filter(nonNullableFilter);
}

/**
 * A filter function for use with the `Array.filter` method,
 * which determines if the given string item is non-empty.
 *
 * @param item The string item to be checked for non-emptiness.
 * @returns Returns true if the item is a non-empty string, otherwise false.
 */
export function noEmptyFilter(item: string): item is string {
	return item !== '';
}

/**
 * A filter function for use with the Array.filter method,
 * which determines if the given item is non-nullable.
 *
 * @template T The type of the items in the array.
 * @param item The item to be checked for non-nullability.
 * @returns Returns true if the item is non-nullable, otherwise false.
 */
export function nonNullableFilter<T>(item: Nullable<T>): item is T {
	return item != null;
}

/**
 * The references that HTML and HTML 4 give different characters, with those of HTML. The range of the dependency
 * admits versions of `html-entities` that have the characters of HTML 4 (U+2329 and U+232A) at its `html5` level. It
 * can go, with the numbers that {@link decodeEntities} reads itself, once the range admits only versions without that.
 *
 * JSX does not read it: the two are U+2329 and U+232A in XHTML 1.0, whose names JSX has ({@link decodeXHTMLReference}).
 *
 * @see https://html.spec.whatwg.org/multipage/named-characters.html#named-character-references
 */
const ANGLE_BRACKETS: ReadonlyMap<string, string> = new Map([
	['&lang;', '\u27E8'],
	['&rang;', '\u27E9'],
]);

/**
 * Decodes the provided text by replacing HTML entities
 * with their corresponding characters.
 *
 * The characters are those that the HTML Standard gives a reference, whichever version of `html-entities` is installed.
 *
 * Unknown entities are left as they are.
 *
 * @param text The input text containing HTML entities to be decoded.
 * @returns The decoded text with HTML entities replaced by their corresponding characters.
 */
export function decodeEntities(text: string) {
	if (!text.includes('&')) {
		return text;
	}
	// The numbers that a version of `html-entities` may read otherwise: a surrogate is U+FFFD, not a lone surrogate, and
	// 0x10FFFF is a code point, as only a greater number is out of range.
	// @see https://html.spec.whatwg.org/multipage/parsing.html#numeric-character-reference-end-state
	const prepared = text
		.replaceAll(/&#(x[\dA-F]+|\d+);?/gi, (reference, digits: string) => {
			const code = /^x/i.test(digits) ? Number.parseInt(digits.slice(1), 16) : Number.parseInt(digits, 10);
			// U+D800 to U+DFFF
			if (code >= 55_296 && code <= 57_343) {
				return '\uFFFD';
			}
			return code === 1_114_111 ? '\u{10FFFF}' : reference;
		})
		.replaceAll(/&[lr]ang;/g, reference => ANGLE_BRACKETS.get(reference) ?? reference);
	return decodeHtmlEntities(prepared, { level: 'html5' });
}

/**
 * How the character references of an attribute value are decoded (`AttrValueDecoding` of `@markuplint/ml-ast`, which
 * this package does not depend on, says which language does which): `html` as the HTML tokenizer decodes an attribute
 * value, `jsx` as JSX decodes a string attribute (the names of XHTML with their characters, a semicolon required),
 * `mdx` as MDX does (those of HTML, a semicolon required), and `none` not at all.
 */
export type AttrValueDecoding = 'html' | 'jsx' | 'mdx' | 'none';

/**
 * An attribute value with its character references decoded, and where each of its characters is in the source.
 */
export interface DecodedAttrValue {
	/** The value */
	readonly value: string;
	/**
	 * The offset in the source of each code unit of the value, and the length of the source after the last: the code
	 * units of a reference are at the start of the reference, so a range `[start, end)` of the value is the range
	 * `[offsets[start], offsets[end])` of the source.
	 */
	readonly offsets: readonly number[];
}

/**
 * The numbers that `parseEntities` reads as another character (`characterReferenceInvalid`), as the table of the
 * numeric character reference end state of HTML does.
 *
 * @see https://github.com/wooorm/character-reference-invalid/blob/main/index.js#characterReferenceInvalid
 * @see https://html.spec.whatwg.org/multipage/parsing.html#numeric-character-reference-end-state
 */
const MDX_INVALID_REFERENCE: Readonly<Record<number, string>> = {
	0: '\uFFFD',
	128: '\u20AC',
	130: '\u201A',
	131: '\u0192',
	132: '\u201E',
	133: '\u2026',
	134: '\u2020',
	135: '\u2021',
	136: '\u02C6',
	137: '\u2030',
	138: '\u0160',
	139: '\u2039',
	140: '\u0152',
	142: '\u017D',
	145: '\u2018',
	146: '\u2019',
	147: '\u201C',
	148: '\u201D',
	149: '\u2022',
	150: '\u2013',
	151: '\u2014',
	152: '\u02DC',
	153: '\u2122',
	154: '\u0161',
	155: '\u203A',
	156: '\u0153',
	158: '\u017E',
	159: '\u0178',
};

/**
 * Decodes the character references of an attribute value as written in the source, keeping where each character of
 * the value is in it.
 *
 * In the HTML syntax a named reference that does not end with a semicolon is not decoded in an attribute value when
 * the next character is `=` or an ASCII alphanumeric (`title="&notit"` is `&notit`), as the named character reference
 * state says:
 *
 * > If the character reference was consumed as part of an attribute, and the last character matched is not a U+003B SEMICOLON character (;), and the next input character is either a U+003D EQUALS SIGN character (=) or an ASCII alphanumeric, then, for historical reasons, flush code points consumed as a character reference and switch to the return state.
 *
 * @see https://html.spec.whatwg.org/multipage/parsing.html#named-character-reference-state
 * @see https://react.github.io/jsx/#sec-HTMLCharacterReference
 * @see https://github.com/syntax-tree/mdast-util-mdx-jsx/blob/main/lib/index.js#exitMdxJsxTagAttributeValueLiteral
 * @see https://github.com/wooorm/parse-entities/blob/main/lib/index.js#parseEntities
 * @param raw - The value as written, without its quotes
 * @param decoding - How the language decodes it
 * @returns The value and the offsets of its characters in `raw`
 */
export function decodeAttrValue(raw: string, decoding: AttrValueDecoding = 'html'): DecodedAttrValue {
	if (decoding === 'none' || !raw.includes('&')) {
		return { value: raw, offsets: Array.from({ length: raw.length + 1 }, (_, i) => i) };
	}
	let value = '';
	const offsets: number[] = [];
	const append = (chars: string, offset: number) => {
		value += chars;
		for (let i = 0; i < chars.length; i++) {
			offsets.push(offset);
		}
	};
	let index = 0;
	while (index < raw.length) {
		const reference = raw[index] === '&' ? readReference(raw, index, decoding, true) : null;
		if (reference) {
			append(reference.chars, index);
			index += reference.length;
			continue;
		}
		append(raw[index] ?? '', index);
		index++;
	}
	offsets.push(raw.length);
	return { value, offsets };
}

/**
 * How a text between the tags is read (`TextReading` of `@markuplint/ml-ast`, which this package does not depend on,
 * says which language does which): `html` as the HTML tokenizer reads one in the data state, `jsx` as JSX reads a
 * `JSXText`, `astro` as the compiler of Astro 7 does (the references of HTML, and the lines of JSX), `vue` as the
 * compiler of Vue does (the references of HTML, and each run of white space is one space), and `svelte` as the compiler
 * of Svelte does (as HTML; what it removes depends on what is beside the text).
 */
export type TextReading = 'html' | 'jsx' | 'astro' | 'vue' | 'svelte';

/**
 * The elements of HTML and MathML whose white space the compiler of Astro 7 leaves as it is written, with all that is in
 * them, `script` and `style` included, which it does not compress.
 *
 * The list is what `@astrojs/compiler-rs` does with `compressHTML: 'jsx'`, which no document says.
 */
const ELEMENTS_KEPT_BY_ASTRO: ReadonlySet<string> = new Set([
	'iframe',
	'listing',
	'math',
	'noembed',
	'noframes',
	'plaintext',
	'pre',
	'script',
	'style',
	'textarea',
	'title',
	'xmp',
]);

/**
 * Whether an element around a text is why the compiler of Astro 7 leaves the white space of the text as it is written:
 * the element shows it, has `is:raw`, or is a component with the text directly in it. A custom element and `<Fragment>`
 * are components to the compiler, and so is any name with a `-` or a `.`, though markuplint may take one for an element
 * of the language: a reserved name of SVG and MathML (`font-face`), or a name that the `authoredElementName` of the user
 * does not have.
 *
 * @param element - The element as it is written
 * @param isParent - Whether the text is directly in it
 */
export function keepsWhiteSpaceOfAstro(
	element: { readonly elementType: string; readonly name: string; readonly isRaw: boolean },
	isParent: boolean,
): boolean {
	const { elementType, name, isRaw } = element;
	// `<>`, which markuplint names `#jsx-fragment`, is no component
	const isNamedAsComponent = !name.startsWith('#') && /[-.]/.test(name);
	if (isParent && (elementType !== 'html' || isNamedAsComponent)) {
		return true;
	}
	return isRaw || (elementType === 'html' && ELEMENTS_KEPT_BY_ASTRO.has(name));
}

/**
 * A part of a text, and the part of its source that gives it (`MLASTTextPiece` of `@markuplint/ml-ast` has the same
 * shape).
 *
 * The two are the same characters, and each of them is where it is written, or the whole of the one gives the whole of
 * the other: a character reference, a line break of JSX.
 */
export interface TextPiece {
	readonly text: string;
	/** The offset in the source where the part starts */
	readonly start: number;
	/** The offset in the source where the part ends (exclusive) */
	readonly end: number;
}

/**
 * Reads a text between the tags piece by piece, so that each character can be found again in the source.
 *
 * JSX puts the lines of a text together: the spaces and the tabs beside a line break are dropped with it, an empty line
 * is dropped, and the others are joined by a space. The compilers do not agree on the other white space beside a line
 * break: TypeScript and esbuild drop U+3000 and U+00A0, which Babel keeps, and Babel drops the space of `&#32;`, which
 * they keep. Only what all of them drop is dropped here. The compiler of Astro 7 (`compressHTML: 'jsx'`) joins the lines
 * in the same way, but writes a tab as a space, and leaves the references for the browser, so that `&#10;` is a line feed
 * of the text.
 *
 * The compiler of Vue (`whitespace: 'condense'`) puts each run of white space in one space, after it has decoded the
 * references. What it removes as a whole text depends on what is beside the text, which is not told here. The same is so
 * for the compiler of Svelte, which is read as HTML here.
 *
 * @see https://html.spec.whatwg.org/multipage/parsing.html#data-state
 * @see https://docs.astro.build/en/reference/configuration-reference/#compresshtml
 * @see https://github.com/vuejs/core/blob/main/packages/compiler-core/src/parser.ts#condenseWhitespace
 * @see https://github.com/babel/babel/blob/main/packages/babel-types/src/utils/react/cleanJSXElementLiteralChild.ts#cleanJSXElementLiteralChild
 * @see https://github.com/microsoft/TypeScript/blob/main/src/compiler/transformers/jsx.ts#fixupWhitespaceAndDecodeEntities
 * @param raw - The text as written
 * @param reading - How the language reads it
 * @returns The pieces that have a character, in the order of the source. Two of them have a gap between them in the
 *   source only where the language drops something
 */
export function readText(raw: string, reading: TextReading = 'html'): readonly TextPiece[] {
	const pieces: TextPiece[] = [];
	const decoding = reading === 'jsx' ? 'jsx' : 'html';
	if (reading !== 'jsx' && reading !== 'astro') {
		readCharacters(raw, 0, decoding, pieces);
		return reading === 'vue' ? condenseWhiteSpace(pieces) : pieces;
	}
	let previousEnd: number | null = null;
	for (const [start, end] of linesOfJSXText(raw)) {
		if (previousEnd !== null) {
			pieces.push({ text: ' ', start: previousEnd, end: start });
		}
		readCharacters(raw.slice(start, end), start, decoding, pieces);
		previousEnd = end;
	}
	return reading === 'astro' ? pieces.map(piece => writeTabsAsSpaces(piece)) : pieces;
}

const CDATA_OPEN = '<![CDATA[';
const CDATA_CLOSE = ']]>';

/**
 * Reads a text of an element that is not in the HTML namespace (SVG, MathML), where a CDATA section is its characters as
 * written, without its delimiters, up to the end of the source when it is not closed. The text around the sections is
 * decoded. The parser makes one text of the character tokens of several sections and the text between them.
 *
 * @see https://html.spec.whatwg.org/multipage/parsing.html#cdata-section-state
 * @param raw - The text as written
 * @param startsInSection - Whether the text starts in a section that is opened before it
 * @returns The pieces that have a character, in the order of the source
 */
export function readTextOfForeignElement(raw: string, startsInSection = false): readonly TextPiece[] {
	const pieces: TextPiece[] = [];
	for (const { isInSection, start, end } of splitAtCDATASections(raw, startsInSection)) {
		if (isInSection) {
			pieces.push({ text: raw.slice(start, end), start, end });
		} else {
			readCharacters(raw.slice(start, end), start, 'html', pieces);
		}
	}
	return pieces;
}

/**
 * @param raw - A text of an element that is not in the HTML namespace, as written
 * @param startsInSection - Whether the text starts in a CDATA section that is opened before it
 * @returns The ranges of it that are in a section and those that are not, without the delimiters and without empty ones
 */
export function splitAtCDATASections(
	raw: string,
	startsInSection = false,
): readonly { readonly isInSection: boolean; readonly start: number; readonly end: number }[] {
	const ranges: { isInSection: boolean; start: number; end: number }[] = [];
	let isInSection = startsInSection;
	for (let start = 0; start < raw.length; isInSection = !isInSection) {
		const delimiter = isInSection ? CDATA_CLOSE : CDATA_OPEN;
		const index = raw.indexOf(delimiter, start);
		const end = index === -1 ? raw.length : index;
		if (start < end) {
			ranges.push({ isInSection, start, end });
		}
		start = end + delimiter.length;
	}
	return ranges;
}

/**
 * @param raw - A text of an element that is not in the HTML namespace, as written
 * @param startsInSection - Whether the text starts in a CDATA section that is opened before it
 * @returns Whether a section is open at the end of it: what the last delimiter does
 */
export function endsInCDATASection(raw: string, startsInSection = false): boolean {
	const open = raw.lastIndexOf(CDATA_OPEN);
	const close = raw.lastIndexOf(CDATA_CLOSE);
	return open === close ? startsInSection : open > close;
}

/** A tab that is written in the source is a space. What a character reference gives stays. */
function writeTabsAsSpaces(piece: TextPiece): TextPiece {
	const { text, start, end } = piece;
	return end - start === text.length && text.includes('\t')
		? { text: text.replaceAll('\t', ' '), start, end }
		: piece;
}

/**
 * Puts `replacement` where the white space is that a text starts or ends with. White space is what the compiler of Svelte
 * takes for it: a space, a tab, a CR and an LF.
 *
 * @see https://github.com/sveltejs/svelte/blob/main/packages/svelte/src/compiler/phases/patterns.js
 * @param pieces - The pieces of a text, as {@link readText} gives them
 * @param edge - Which end of the text
 * @param replacement - `''` to remove the white space, or `' '` to put one space in its place
 * @returns The pieces. A space says the part of the source that the white space is written in
 */
export function replaceWhiteSpaceAt(
	pieces: readonly TextPiece[],
	edge: 'start' | 'end',
	replacement: '' | ' ',
): readonly TextPiece[] {
	const parts = pieces.flatMap(partsKeptAtWhiteSpace);
	const isWhiteSpace = (part: TextPiece | undefined) => !!part && /^[\t\n\r ]+$/.test(part.text);
	let count = 0;
	while (isWhiteSpace(parts.at(edge === 'start' ? count : -1 - count))) {
		count++;
	}
	if (count === 0) {
		return pieces;
	}
	const run = edge === 'start' ? parts.slice(0, count) : parts.slice(-count);
	const written = replacement ? [{ text: replacement, start: run[0]!.start, end: run.at(-1)!.end }] : [];
	return edge === 'start' ? [...written, ...parts.slice(count)] : [...parts.slice(0, -count), ...written];
}

/** The parts of a piece that are white space, and the parts between them, each with its own characters. */
function partsKeptAtWhiteSpace(piece: TextPiece): readonly TextPiece[] {
	const { text, start, end } = piece;
	// Characters that are not where they are written cannot be told apart in the source
	if (end - start !== text.length) {
		return [piece];
	}
	return [...text.matchAll(/[\t\n\r ]+|[^\t\n\r ]+/g)].map(({ 0: part, index }) => ({
		text: part,
		start: start + index,
		end: start + index + part.length,
	}));
}

/**
 * The pieces with one LF for each CR and LF, and for each CR alone, as the input stream of HTML has them before it is
 * tokenized. A parser can hand over the text of a node in that form, which what is read from the source has to be equal
 * to. What a character reference gives is not changed.
 *
 * @see https://html.spec.whatwg.org/multipage/parsing.html#preprocessing-the-input-stream
 * @param pieces - The pieces that {@link readText} gives
 * @returns The pieces, divided where a line ends with a CR
 */
export function normalizeNewlines(pieces: readonly TextPiece[]): readonly TextPiece[] {
	return pieces.flatMap(piece => {
		const { text, start, end } = piece;
		// Characters that are not where they are written are what a reference gives
		if (end - start !== text.length || !text.includes('\r')) {
			return [piece];
		}
		return [...text.matchAll(/(\r\n?)|[^\r]+/g)].map(({ 0: part, 1: newline, index }) => ({
			text: newline === undefined ? part : '\n',
			start: start + index,
			end: start + index + part.length,
		}));
	});
}

/**
 * Puts each run of the white space of HTML in one space, as the compiler of Vue does. A run can go on through several
 * pieces: a character reference is a part of it.
 *
 * @see https://github.com/vuejs/core/blob/main/packages/compiler-core/src/parser.ts#condense
 * @param pieces - The pieces of a text, as HTML reads it
 * @returns The pieces with the runs in one space each. A space says the part of the source that the run is written in
 */
export function condenseWhiteSpace(pieces: readonly TextPiece[]): readonly TextPiece[] {
	const result: TextPiece[] = [];
	for (const piece of pieces.flatMap(partsAtWhiteSpace)) {
		const last = result.at(-1);
		if (piece.text === ' ' && last?.text === ' ') {
			result[result.length - 1] = { text: ' ', start: last.start, end: piece.end };
		} else {
			result.push(piece);
		}
	}
	return result;
}

/** The parts of a piece that are white space, each of which is one space, and the parts between them. */
function partsAtWhiteSpace({ text, start, end }: TextPiece): readonly TextPiece[] {
	// Characters that are not where they are written cannot be told apart in the source
	if (end - start !== text.length) {
		return [{ text: text.replaceAll(/[\t\n\f\r ]+/g, ' '), start, end }];
	}
	return [...text.matchAll(/([\t\n\f\r ]+)|[^\t\n\f\r ]+/g)].map(({ 0: part, 1: whiteSpace, index }) => ({
		text: whiteSpace === undefined ? part : ' ',
		start: start + index,
		end: start + index + part.length,
	}));
}

/**
 * The lines of a `JSXText` that JSX leaves something of, without what it drops at their ends.
 */
function* linesOfJSXText(raw: string): Generator<readonly [start: number, end: number]> {
	const lineBreak = /\r\n?|\n/g;
	const isSpaceOrTab = (index: number) => raw[index] === ' ' || raw[index] === '\t';
	let lineStart = 0;
	let found: RegExpExecArray | null;
	do {
		found = lineBreak.exec(raw);
		let start = lineStart;
		let end = found?.index ?? raw.length;
		while (lineStart > 0 && start < end && isSpaceOrTab(start)) {
			start++;
		}
		while (found && start < end && isSpaceOrTab(end - 1)) {
			end--;
		}
		if (start < end) {
			yield [start, end];
		}
		lineStart = lineBreak.lastIndex;
	} while (found);
}

/**
 * Appends the pieces of a text that no line break is joined in: a run of characters, or a character reference.
 *
 * @param raw - The text as written
 * @param offset - Where it starts in the source
 * @param decoding - How its references are decoded
 * @param pieces - What the pieces are appended to
 */
function readCharacters(
	raw: string,
	offset: number,
	decoding: AttrValueDecoding,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	pieces: TextPiece[],
) {
	const append = (text: string, start: number, end: number) => {
		if (start < end) {
			pieces.push({ text, start: offset + start, end: offset + end });
		}
	};
	let runStart = 0;
	let index = raw.indexOf('&');
	while (index !== -1) {
		const reference = readReference(raw, index, decoding, false);
		if (!reference) {
			index = raw.indexOf('&', index + 1);
			continue;
		}
		append(raw.slice(runStart, index), runStart, index);
		runStart = index + reference.length;
		append(reference.chars, index, runStart);
		index = raw.indexOf('&', runStart);
	}
	append(raw.slice(runStart), runStart, raw.length);
}

/**
 * @param raw - The value, or the text, as written
 * @param index - The offset of a `&` in it
 * @param decoding - How the language decodes it
 * @param isInAttribute - Whether it is in an attribute value, where HTML does not decode every reference
 * @returns The characters of the reference that starts there and its length in `raw`, or null if none starts there
 */
function readReference(
	raw: string,
	index: number,
	decoding: AttrValueDecoding,
	isInAttribute: boolean,
): { readonly chars: string; readonly length: number } | null {
	const rest = raw.slice(index);
	if (decoding === 'jsx') {
		// JSX takes the code point as it is, with a lower-case `x` and a semicolon (`unescapeStringLiteralText`)
		const jsxNumeric = /^&#(?:x([\dA-Fa-f]+)|(\d+));/.exec(rest);
		if (jsxNumeric) {
			const code = jsxNumeric[1] === undefined ? Number(jsxNumeric[2]) : Number.parseInt(jsxNumeric[1], 16);
			return code <= 1_114_111 ? { chars: String.fromCodePoint(code), length: jsxNumeric[0].length } : null;
		}
	}
	if (decoding === 'mdx') {
		// MDX decodes a string attribute with `parseEntities` (`nonTerminated: false`): a semicolon is required, a
		// surrogate or a number out of range is U+FFFD, a number of the table of invalid references of HTML
		// (`characterReferenceInvalid`: 0 and most of 0x80 to 0x9F, as Windows-1252) is its character, and any
		// other number is its code point
		const mdxNumeric = /^&#(?:X([\dA-F]+)|(\d+));/i.exec(rest);
		if (mdxNumeric) {
			const code = mdxNumeric[1] === undefined ? Number(mdxNumeric[2]) : Number.parseInt(mdxNumeric[1], 16);
			const chars =
				(code >= 55_296 && code <= 57_343) || code > 1_114_111
					? '\uFFFD'
					: (MDX_INVALID_REFERENCE[code] ?? String.fromCodePoint(code));
			return { chars, length: mdxNumeric[0].length };
		}
	}
	const numeric = /^&#(?:X[\dA-F]+|\d+);?/i.exec(rest);
	if (numeric) {
		// JSX and MDX require the semicolon, and read it above
		if (decoding !== 'html') {
			return null;
		}
		return { chars: decodeEntities(numeric[0]), length: numeric[0].length };
	}
	// The longest name (`CounterClockwiseContourIntegral;`) has 32 characters, and the list of the names does not change
	// @see https://html.spec.whatwg.org/multipage/named-characters.html
	const run = /^&[A-Z][\dA-Z]{0,31};?/i.exec(rest)?.[0];
	if (!run) {
		return null;
	}
	if (decoding !== 'html' && !run.endsWith(';')) {
		return null;
	}
	if (decoding === 'jsx') {
		const chars = decodeXHTMLReference(run);
		return chars === run ? null : { chars, length: run.length };
	}
	// The longest name that the run starts with. In MDX, `parseEntities` looks for it as well when the name before the
	// semicolon is unknown (`&copyx;` is `©x;`)
	for (let length = run.length; length > 1; length--) {
		const candidate = run.slice(0, length);
		const chars = decodeHTMLReference(candidate);
		if (chars === candidate) {
			continue;
		}
		const next = raw[index + length] ?? '';
		if (isInAttribute && decoding === 'html' && !candidate.endsWith(';') && /^[\d=A-Z]$/i.test(next)) {
			return null;
		}
		return { chars, length };
	}
	return null;
}

/**
 * @param reference - One named reference, as written
 * @returns Its characters in the table of HTML, or the reference when the table does not have it
 */
function decodeHTMLReference(reference: string): string {
	return ANGLE_BRACKETS.get(reference) ?? decodeEntity(reference, { level: 'html5' });
}

/**
 * @param reference - One named reference, as written
 * @returns Its characters in XHTML 1.0, or the reference when XHTML does not have it. The `html4` level has the names
 *   of XHTML: those of HTML 4 and `apos`
 */
function decodeXHTMLReference(reference: string): string {
	return decodeEntity(reference, { level: 'html4' });
}

/**
 * Decodes the provided URL string (href) using
 * the `decodeURIComponent` function.
 *
 * If a `URIError` is encountered,
 * the original href is returned. Any other errors are propagated.
 *
 * @param href The URL string to be decoded.
 * @returns The decoded URL string or the original href if a `URIError` occurs.
 */
export function decodeHref(href: string) {
	try {
		return decodeURIComponent(href);
	} catch (error: unknown) {
		if (error instanceof URIError) {
			return href;
		}
		throw error;
	}
}

/**
 * Converts an array of branches into an array of patterns.
 *
 * @example
 * ```ts
 * branchesToPatterns([1, [2, 3]]) // [[1, 2], [1, 3]]
 * branchesToPatterns([1, [2, 3], 4]) // [[1, 2, 4], [1, 3, 4]]
 * branchesToPatterns([1, [2, undefined], 3]) // [[1, 2, 3], [1, 3]]
 * branchesToPatterns([1, [2, 3], [4, 5], 6]) // [[1, 2, 4, 6], [1, 3, 4, 6], [1, 2, 5, 6], [1, 3, 5, 6]]
 * branchesToPatterns([1, [], 2]) // [[1, 2]]
 * ```
 *
 * @template T The type of elements in the branches array.
 * @param branches The array of branches to convert.
 * @returns The array of patterns generated from the branches.
 */
export function branchesToPatterns<T>(branches: ReadonlyArray<Nullable<T> | ReadonlyArray<Nullable<T>>>): T[][] {
	let patterns: T[][] = [[]];
	for (const branch of branches) {
		const items = (Array.isArray(branch) ? branch : [branch]) as readonly Nullable<T>[];
		if (items.length === 1) {
			// Added in place: a copy of the patterns for each branch would take the square of the number of the branches
			const [item] = items;
			if (item != null) {
				for (const pattern of patterns) {
					pattern.push(item);
				}
			}
		} else if (items.length > 1) {
			patterns = items.flatMap(item =>
				patterns.map(pattern => (item == null ? [...pattern] : [...pattern, item])),
			);
		}
	}
	return patterns;
}

/**
 * Computes the line and column of a position within a code fragment.
 *
 * @param rawCodeFragment - The full raw source text
 * @param startOffset - The zero-based byte offset to compute the position of
 * @returns An object containing one-based `line` and `column`
 */
export function getPosition(rawCodeFragment: string, startOffset: number) {
	const lines = rawCodeFragment.slice(0, startOffset).split('\n');
	const line = lines.length;
	const column = (lines.at(-1) ?? '').length + 1;
	return { line, column } as const;
}

/**
 * Reads a string in the form of a regular expression literal, `/pattern/flags`, as that regular
 * expression. It is the one reader of this notation: a configuration value that accepts it (a
 * pattern of `attr-order`, a key of `parser` / `specs`, `pretenders` options, `regexSelector`, ...)
 * reads the flags the same way, whichever package reads it.
 *
 * The flags are `d`, `g`, `i`, `m`, `s`, `u`, `v` and `y`. A string that is not in this form
 * (it has no leading solidus, an empty pattern, or a letter that is not a flag after the last
 * solidus) is a plain string, and gets `null`. A pattern or a combination of flags that the
 * `RegExp` constructor rejects throws `InvalidRegexLiteralError`: it is the fault of the configuration
 * that holds the literal, so it is not the `SyntaxError` that `isFatalError` takes for a bug of markuplint.
 *
 * `g` and `y` make `test()` / `exec()` stateful (`lastIndex`): a caller that keeps the returned
 * regular expression and tests it more than once has to reset `lastIndex`, or read a new one each
 * time.
 *
 * @param regexpLikeString - The string to read.
 * @returns The regular expression, or `null` for a plain string.
 * @throws {InvalidRegexLiteralError} When the pattern or the flags are not valid.
 */
export function regexParser(regexpLikeString: string): RegExp | null {
	if (!regexpLikeString.startsWith('/')) {
		// Early return if the string does not start with a slash.
		return null;
	}
	const match = regexpLikeString.match(/^\/(?<pattern>.+)\/(?<flags>[dgimsuvy]*)$/);
	if (!match) {
		return null;
	}
	const { pattern, flags } = match.groups!;
	if (!pattern) {
		return null;
	}
	try {
		return new RegExp(pattern, flags);
	} catch (error: unknown) {
		// The `SyntaxError` of `RegExp` is the fault of the literal that the user wrote, not of
		// markuplint, so it is not a fatal error; anything else is re-thrown as it is
		if (error instanceof SyntaxError) {
			throw new InvalidRegexLiteralError(regexpLikeString, { cause: error });
		}
		throw error;
	}
}

/**
 * Lower-cases only the ASCII letters `A-Z` of a name, as the HTML syntax does when it reads an
 * attribute name.
 * `toLowerCase` also folds letters outside ASCII, such as U+212A KELVIN SIGN into `k`, which turns
 * two names the DOM keeps apart into one. Decide *whether* to fold by the syntax and the element
 * (see `MLAttr#nameKey` of `@markuplint/ml-core`); this only does the folding.
 *
 * @see https://html.spec.whatwg.org/multipage/parsing.html#attribute-name-state
 * @param name - A name as written
 * @returns The name with `A-Z` lower-cased, the same string when there is nothing to fold
 */
export function asciiLowerCase(name: string): string {
	// Most names are lower case already, so skip the replace (and its allocation) for them.
	return /[A-Z]/.test(name) ? name.replaceAll(/[A-Z]/g, c => c.toLowerCase()) : name;
}

/**
 * Splits a string into its tokens on ASCII white space only (U+0009, U+000A, U+000C, U+000D, U+0020),
 * dropping the empty ones.
 * `split(/\s+/)` also splits on U+00A0, U+2028, U+FEFF and the other non-ASCII white space, which
 * turns one token of a space-separated list (an ID reference list, `class`, `role`) into several.
 *
 * @see https://infra.spec.whatwg.org/#split-on-ascii-whitespace
 * @see https://infra.spec.whatwg.org/#ascii-whitespace
 * @param value - A string as written
 * @returns The tokens; `[]` for a string that is white space only
 */
export function splitOnAsciiWhitespace(value: string): string[] {
	return value.split(/[\t\n\f\r ]+/).filter(Boolean);
}

/**
 * The tokens that a list has whatever the parts of it that are not known are: those that white space or an end of the
 * list separates from each of these parts. Of `a b-{c} d{e}` it is `a`.
 *
 * @param knownTexts - The texts before, between and after the parts that are not known (`a b-`, ` d` and an empty one)
 * @returns The tokens
 */
export function getKnownTokens(knownTexts: readonly string[]): string[] {
	// U+0000 stands for a part that is not known: neither a document of HTML nor a selector has one
	return splitOnAsciiWhitespace(knownTexts.join('\0')).filter(token => !token.includes('\0'));
}

/**
 * Whether two strings may be the same, of which only some texts are known. A string that is known is one text.
 *
 * @param a - The texts before, between and after the parts of a string that are not known
 * @param b - Those of the other
 * @returns `false` if they differ whatever the parts that are not known are
 */
export function mayBeSameText(a: readonly string[], b: readonly string[]): boolean {
	const [known, texts] = a.length === 1 ? [a[0], b] : [b.length === 1 ? b[0] : undefined, a];
	const first = texts[0] ?? '';
	const last = texts.at(-1) ?? '';
	if (known === undefined) {
		const [firstOfB = ''] = b;
		const lastOfB = b.at(-1) ?? '';
		return (
			(first.startsWith(firstOfB) || firstOfB.startsWith(first)) &&
			(last.endsWith(lastOfB) || lastOfB.endsWith(last))
		);
	}
	if (texts.length === 1) {
		return known === first;
	}
	const end = known.length - last.length;
	let index = first.length;
	if (index > end || !known.startsWith(first) || !known.endsWith(last)) {
		return false;
	}
	for (const text of texts.slice(1, -1)) {
		const found = known.indexOf(text, index);
		if (found === -1 || found + text.length > end) {
			return false;
		}
		index = found + text.length;
	}
	return true;
}

/**
 * ASCII white space: U+0009, U+000A, U+000C, U+000D and U+0020.
 *
 * @see https://infra.spec.whatwg.org/#ascii-whitespace
 */
const ASCII_WHITESPACE: ReadonlySet<string> = new Set(['\t', '\n', '\f', '\r', ' ']);

/**
 * Trims ASCII white space only (U+0009, U+000A, U+000C, U+000D, U+0020).
 * `String#trim` also removes U+00A0, U+FEFF and the other non-ASCII white space, which are part of a
 * value as the HTML syntax reads it.
 *
 * @see https://infra.spec.whatwg.org/#strip-leading-and-trailing-ascii-whitespace
 * @param value - A string as written
 * @returns The string without the ASCII white space at both ends
 */
export function trimAsciiWhitespace(value: string): string {
	// Two scans from the ends, not a regular expression with an `$` alternative, which scans the rest of
	// a long run of white space in the middle of the string again from each of its positions.
	let start = 0;
	let end = value.length;
	while (start < end && ASCII_WHITESPACE.has(value.charAt(start))) {
		start++;
	}
	while (end > start && ASCII_WHITESPACE.has(value.charAt(end - 1))) {
		end--;
	}
	return value.slice(start, end);
}

/**
 * Whether a value holds a character other than ASCII white space (U+0009, U+000A, U+000C, U+000D, U+0020).
 * `null` and `undefined` (an absent attribute) hold none. U+00A0, U+FEFF, U+2028 and the other
 * non-ASCII white space are characters, so a value made of them only has text.
 *
 * @see https://infra.spec.whatwg.org/#ascii-whitespace
 * @param value - A string as written, or an absent value
 * @returns `true` if the value is a string that is not empty after {@link trimAsciiWhitespace}
 */
export function hasText(value?: string | null): boolean {
	return value != null && trimAsciiWhitespace(value) !== '';
}

/**
 * Whether the whole of a string is a valid integer.
 * `Number.parseInt` and `Number.parseFloat` skip leading non-ASCII white space (U+00A0, …) and ignore what
 * follows the number, so they take `\u00A05` and `5abc` for 5.
 *
 * WAI-ARIA defines no syntax for its `integer` value type. The HTML microsyntax stands in for it, as it does
 * for the numbers of HTML attributes, so `+5` and `5.0` are not integers.
 *
 * > A string is a valid integer if it consists of one or more ASCII digits, optionally prefixed with a U+002D HYPHEN-MINUS character (-).
 *
 * @see https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#signed-integers
 * @see https://w3c.github.io/aria/#valuetype_integer
 * @param value - A string as written; it is not trimmed
 * @returns `true` if the string is a valid integer
 */
export function isValidInteger(value: string): boolean {
	return /^-?\d+$/.test(value);
}

/**
 * Whether the whole of a string is a valid floating-point number: `5.0`, `05` and `.5` are, `5.` and `+5` are not.
 * WAI-ARIA defines no syntax for its `number` value type. The HTML microsyntax stands in for it, as it does
 * for the numbers of HTML attributes.
 *
 * > A string is a valid floating-point number if it consists of:
 *
 * @see https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#valid-floating-point-number
 * @see https://w3c.github.io/aria/#valuetype_number
 * @param value - A string as written; it is not trimmed
 * @returns `true` if the string is a valid floating-point number
 */
export function isValidFloatingPointNumber(value: string): boolean {
	return /^-?(?:\d+|\d*\.\d+)(?:E[+-]?\d+)?$/i.test(value);
}

/**
 * The number that a browser reads from a value by the rules for parsing floating-point number values: ASCII white
 * space before it is skipped, and what follows the number is ignored (`" 2 "` and `"2px"` are 2). U+00A0 is not ASCII
 * white space, so `"\u00A02"` has no number.
 *
 * @see https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#rules-for-parsing-floating-point-number-values
 * @param value - A string as written
 * @returns The number, or null when the value has none
 */
export function parseFloatingPointNumberValue(value: string): number | null {
	const number = /^[\t\n\f\r ]*([+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:E[+-]?\d+)?)/i.exec(value)?.[1];
	if (number === undefined) {
		return null;
	}
	const n = Number(number);
	return Number.isFinite(n) ? n : null;
}

/**
 * The dimension that a browser reads from a value by the rules for parsing dimension values (`width` and `height` of
 * an image): ASCII white space before it is skipped, and what follows the number is ignored but a `%`, which makes it
 * a percentage (`" 100"` and `"100px"` are the length 100, `"100%"` the percentage 100). U+00A0 is not ASCII white
 * space, so `"\u00A0100"` has no number.
 *
 * @see https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#rules-for-parsing-dimension-values
 * @param value - A string as written
 * @returns The number and whether it is a percentage, or null when the value has none
 */
export function parseDimensionValue(value: string): { readonly value: number; readonly isPercentage: boolean } | null {
	const match = /^[\t\n\f\r ]*(\d+(?:\.\d+)?)(%)?/.exec(value);
	return match?.[1] === undefined ? null : { value: Number(match[1]), isPercentage: match[2] === '%' };
}
