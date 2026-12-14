/**
 * A processing instruction of the HTML syntax, which parse5 does not know: it reads `<?start name="feed"?>` as a
 * bogus comment (`?start name="feed"?`), at the same place in the tree. The HTML Standard has the tokenizer make a
 * processing instruction of it, and the `template` element that patches content (`<template for>`) looks for the
 * `<?start>`, `<?end>` and `<?marker>` instructions of the same `name`.
 *
 * @see https://html.spec.whatwg.org/multipage/syntax.html#processing-instructions
 * @see https://html.spec.whatwg.org/multipage/parsing.html#processing-instruction-target-state
 */
export type ProcessingInstruction = {
	readonly target: string;
	/**
	 * The pseudo-attributes of the data, which is what the `name` of the instruction is read from. Empty when the
	 * data is not a series of pseudo-attributes (the instruction stays, with no attribute).
	 */
	readonly attributes: ReadonlyMap<string, string>;
};

const NO_ATTRIBUTES: ReadonlyMap<string, string> = new Map();

/**
 * The code points that XML allows in a name.
 *
 * @see https://www.w3.org/TR/xml/#NT-Name
 */
const NON_ASCII_START_CHARS =
	'\\u00C0-\\u00D6\\u00D8-\\u00F6\\u00F8-\\u02FF\\u0370-\\u037D\\u037F-\\u1FFF\\u200C\\u200D\\u2070-\\u218F\\u2C00-\\u2FEF\\u3001-\\uD7FF\\uF900-\\uFDCF\\uFDF0-\\uFFFD\\u{10000}-\\u{EFFFF}';
const NAME_START_CHARS = `:A-Z_a-z${NON_ASCII_START_CHARS}`;
const NAME_CHARS = `:\\w\\-.\\u00B7\\u0300-\\u036F\\u203F\\u2040${NON_ASCII_START_CHARS}`;
const NAME = new RegExp(`[${NAME_START_CHARS}][${NAME_CHARS}]*`, 'uy');

const XML_WHITE_SPACE = /[\t\n\r ]+/y;
const TARGET = /^[A-Z_][\w-]*/i;

/**
 * Reads the source of one token as a processing instruction.
 *
 * It is one when the source starts with `<?` and is closed by `>` (a processing instruction that the end of the
 * source cuts off is an `eof-in-processing-instruction` error, and is no token), and has a target of ASCII
 * alphanumerics, `-` and `_` that starts with an ASCII alpha or `_` and is none of `xml` and `xml-stylesheet`
 * (ASCII case-insensitively). A token that does not meet these is a comment.
 *
 * @see https://html.spec.whatwg.org/multipage/syntax.html#processing-instructions
 * @param raw - The source of a token that parse5 made a comment of
 * @returns The target and the pseudo-attributes, or null when the source is not a processing instruction
 */
export function readProcessingInstruction(raw: string): ProcessingInstruction | null {
	if (!raw.startsWith('<?') || !raw.endsWith('>')) {
		return null;
	}
	const inner = raw.slice(2, -1);
	const target = TARGET.exec(inner)?.[0];
	if (target == null) {
		return null;
	}
	const lower = target.toLowerCase();
	if (lower === 'xml' || lower === 'xml-stylesheet') {
		return null;
	}
	let rest = inner.slice(target.length);
	// What follows the target is white space, or `?` (the data state), or nothing
	if (rest !== '' && !/^[\t\n\f\r ?]/.test(rest)) {
		return null;
	}
	// The `?` of `?>` is not a part of the data
	if (rest.endsWith('?')) {
		rest = rest.slice(0, -1);
	}
	const data = rest.replace(/^[\t\n\f\r ]+/, '');
	return { target, attributes: readPseudoAttributes(data) };
}

/**
 * The rules for parsing pseudo-attributes from a string: `PseudoAtt? (S PseudoAtt)* S?`, where a `PseudoAtt` is a
 * name, an equal sign and a value in quotes, and the value holds neither `<` nor `&` except as a character
 * reference or one of the five predefined entities. A name that repeats, a reference to a character that XML does
 * not allow, and anything else that the production does not match, make the result an error (no pseudo-attribute).
 *
 * @see https://www.w3.org/TR/xml-stylesheet/#pseudo-attributes
 * @param data - The data of the instruction, without the white space after its target
 * @returns The pseudo-attributes, or none when the result is an error
 */
function readPseudoAttributes(data: string): ReadonlyMap<string, string> {
	const attributes = new Map<string, string>();
	let pos = 0;
	while (pos < data.length) {
		const spaces = sticky(XML_WHITE_SPACE, data, pos);
		if (attributes.size > 0 && spaces === '') {
			return NO_ATTRIBUTES;
		}
		pos += spaces.length;
		if (pos >= data.length) {
			break;
		}
		const name = sticky(NAME, data, pos);
		if (name === '' || attributes.has(name)) {
			return NO_ATTRIBUTES;
		}
		pos += name.length;
		pos += sticky(XML_WHITE_SPACE, data, pos).length;
		if (data[pos] !== '=') {
			return NO_ATTRIBUTES;
		}
		pos++;
		pos += sticky(XML_WHITE_SPACE, data, pos).length;
		const quote = data[pos];
		if (quote !== '"' && quote !== "'") {
			return NO_ATTRIBUTES;
		}
		const close = data.indexOf(quote, pos + 1);
		if (close === -1) {
			return NO_ATTRIBUTES;
		}
		const value = decodeValue(data.slice(pos + 1, close));
		if (value == null) {
			return NO_ATTRIBUTES;
		}
		attributes.set(name, value);
		pos = close + 1;
	}
	return attributes;
}

const PREDEFINED_ENTITIES: ReadonlyMap<string, string> = new Map([
	['amp', '&'],
	['lt', '<'],
	['gt', '>'],
	['quot', '"'],
	['apos', "'"],
]);

/**
 * @param value - A value without its quotes
 * @returns The value with its references replaced, or null when it holds `<`, a bare `&`, an undefined entity or a
 *   reference to a character that XML does not allow
 */
function decodeValue(value: string): string | null {
	if (value.includes('<')) {
		return null;
	}
	let valid = true;
	const decoded = value.replaceAll(/&(?:#x([0-9A-Fa-f]+)|#(\d+)|([A-Za-z]+));/g, (match, hex, dec, entity) => {
		if (entity) {
			const replaced = PREDEFINED_ENTITIES.get(entity as string);
			if (replaced == null) {
				valid = false;
				return match;
			}
			return replaced;
		}
		const codePoint = Number.parseInt((hex ?? dec) as string, hex ? 16 : 10);
		if (!isXmlChar(codePoint)) {
			valid = false;
			return match;
		}
		return String.fromCodePoint(codePoint);
	});
	// What is left of `&` is not a reference
	return valid && !withoutReferences(value).includes('&') ? decoded : null;
}

/**
 * @param value - A value that has the references in it
 * @returns The value without them
 */
function withoutReferences(value: string): string {
	return value.replaceAll(/&(?:#x[0-9A-Fa-f]+|#\d+|[A-Za-z]+);/g, '');
}

const XML_CHAR = /^[\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]$/u;

/**
 * @see https://www.w3.org/TR/xml/#NT-Char
 * @param codePoint - A code point
 * @returns Whether XML allows it as a character
 */
function isXmlChar(codePoint: number): boolean {
	// `String.fromCodePoint` throws for a value outside of Unicode, which a reference can write
	return codePoint <= 1_114_111 && XML_CHAR.test(String.fromCodePoint(codePoint));
}

/**
 * @param pattern - A sticky pattern
 * @param text - The text
 * @param pos - Where the match has to start
 * @returns The match at the position, or the empty string
 */
function sticky(pattern: RegExp, text: string, pos: number): string {
	pattern.lastIndex = pos;
	return pattern.exec(text)?.[0] ?? '';
}

/**
 * Whether a `<?` of the source starts a processing instruction. parse5 does not know one: it reports the `?` as a
 * parse error (`unexpected-question-mark-instead-of-tag-name`) and reads a bogus comment, while the Standard reads
 * a processing instruction, which is not a parse error.
 *
 * @see https://html.spec.whatwg.org/multipage/parsing.html#tag-open-state
 * @param source - The source
 * @param offset - The offset of the `?` that the parse error points at
 * @returns Whether the token that starts at the `<` before it is a processing instruction that ends in the source
 */
export function isProcessingInstructionAt(source: string, offset: number): boolean {
	if (source[offset - 1] !== '<') {
		return false;
	}
	const end = source.indexOf('>', offset);
	return end !== -1 && readProcessingInstruction(source.slice(offset - 1, end + 1)) !== null;
}
