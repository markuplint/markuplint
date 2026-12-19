import type { UnmatchedResult, UnmatchedResultReason } from '../types.js';

import { Token } from '../token/index.js';

/**
 * The type of a Bare Item.
 *
 * @see https://www.rfc-editor.org/rfc/rfc9651#name-items
 */
export type StructuredFieldBareItemType =
	| 'integer'
	| 'decimal'
	| 'string'
	| 'token'
	| 'byte-sequence'
	| 'boolean'
	| 'date'
	| 'display-string';

/** An Item of an Inner List: its Bare Item's type and text (its Parameters excluded). */
export interface StructuredFieldInnerListItem {
	readonly type: StructuredFieldBareItemType;
	readonly token: Token;
}

/**
 * A Parameter: its key, and its value's type and text; a Parameter written
 * without a value is the Boolean `true`, and its text is then the key's.
 */
export interface StructuredFieldParameter {
	readonly key: string;
	readonly type: StructuredFieldBareItemType;
	readonly token: Token;
}

/**
 * A top-level member of a Structured Field List, with the part of the value
 * it was parsed from (its Parameters included). An Inner List also has its
 * Items and its own Parameters.
 */
export type StructuredFieldListMember =
	| { readonly kind: 'item'; readonly token: Token }
	| {
			readonly kind: 'inner-list';
			readonly token: Token;
			readonly items: readonly StructuredFieldInnerListItem[];
			readonly parameters: readonly StructuredFieldParameter[];
	  };

/** The members of the List, or the first failure. */
export type StructuredFieldListResult =
	| { readonly ok: true; readonly members: readonly StructuredFieldListMember[] }
	| { readonly ok: false; readonly unmatched: UnmatchedResult };

/**
 * Parses `value` as a Structured Field List, following the parsing algorithm
 * of RFC 9651 (Structured Field Values for HTTP) step by step, and returns its
 * top-level members, or the first point where the algorithm fails.
 *
 * > Convert input_bytes into an ASCII string input_string; if conversion fails, fail parsing.
 *
 * > Discard any leading SP characters from input_string.
 *
 * Every construct of RFC 9651 is read, Date and Display String included
 * (RFC 8941 lacked them). The values of top-level Items and of Parameters are
 * checked but not returned, as no caller needs them yet; an Inner List's
 * Items and Parameters come back with their types.
 *
 * How a failure is reported: LF or CR where the algorithm does not take it
 * gives `unexpected-newline`, SP or TAB `unexpected-space`; two members with
 * no `,` between them give `missing-comma`, a second `,` `unexpected-comma`;
 * input that ends inside a construct or after a trailing `,` gives
 * `missing-token` at the end; any other character the algorithm does not take
 * there gives `unexpected-token` on it; a number, Date, Byte Sequence or
 * Display String whose characters are right but whose whole is not (too many
 * digits, no or too many fraction digits, a Decimal Date, base64 that cannot
 * be decoded, bytes that are not UTF-8) gives `syntax-error` on it.
 *
 * @see https://www.rfc-editor.org/rfc/rfc9651#name-parsing-structured-fields
 */
export function parseStructuredFieldList(value: string): StructuredFieldListResult {
	let pos = 0;
	let failure: UnmatchedResult | null = null;

	/** Records the failure (the first one only) and returns `false`. */
	const fail = (reason: UnmatchedResultReason, start: number, end: number): false => {
		failure ??= new Token(value.slice(start, end), start, value).unmatched({ reason });
		return false;
	};
	/** Fails on the character at `pos`, or at the end when there is none. */
	const failHere = (): false => {
		if (pos >= value.length) return fail('missing-token', value.length, value.length);
		const char = value[pos]!;
		const width = String.fromCodePoint(value.codePointAt(pos)!).length;
		const reason: UnmatchedResultReason =
			char === '\n' || char === '\r'
				? 'unexpected-newline'
				: char === ' ' || char === '\t'
					? 'unexpected-space'
					: 'unexpected-token';
		return fail(reason, pos, pos + width);
	};
	const peek = () => value[pos];
	const isDigit = (c: string | undefined) => c !== undefined && c >= '0' && c <= '9';
	const isAlpha = (c: string | undefined) => c !== undefined && /^[A-Z]$/i.test(c);
	const isLcAlpha = (c: string | undefined) => c !== undefined && c >= 'a' && c <= 'z';
	/** {@link failHere} for a parser that returns `null` on failure. */
	const failNull = (): null => {
		failHere();
		return null;
	};
	const discardSP = () => {
		while (peek() === ' ') pos++;
	};
	const discardOWS = () => {
		while (peek() === ' ' || peek() === '\t') pos++;
	};

	/**
	 * Integer or Decimal; `null` on failure.
	 *
	 * > If input_number contains more than 12 characters, fail parsing.
	 *
	 * > If type is "integer" and input_number contains more than 15 characters, fail parsing.
	 *
	 * > If type is "decimal" and input_number contains more than 16 characters, fail parsing.
	 *
	 * > If the final character of input_number is ".", fail parsing.
	 *
	 * > If the number of characters after "." in input_number is greater than three, fail parsing.
	 *
	 * @see https://www.rfc-editor.org/rfc/rfc9651#name-parsing-an-integer-or-decim
	 */
	const parseNumber = (): 'integer' | 'decimal' | null => {
		const start = pos;
		if (peek() === '-') pos++;
		if (!isDigit(peek())) return failNull();
		let isDecimal = false;
		let digits = '';
		while (pos < value.length) {
			const char = value[pos]!;
			if (isDigit(char)) {
				digits += char;
			} else if (!isDecimal && char === '.') {
				if (digits.length > 12) return fail('syntax-error', start, pos) || null;
				digits += char;
				isDecimal = true;
			} else {
				break;
			}
			pos++;
			if (digits.length > (isDecimal ? 16 : 15)) return fail('syntax-error', start, pos) || null;
		}
		if (isDecimal) {
			const fraction = digits.slice(digits.indexOf('.') + 1);
			if (fraction.length === 0 || fraction.length > 3) return fail('syntax-error', start, pos) || null;
		}
		return isDecimal ? 'decimal' : 'integer';
	};

	/** @see https://www.rfc-editor.org/rfc/rfc9651#name-parsing-a-string */
	const parseString = (): boolean => {
		pos++;
		for (;;) {
			if (pos >= value.length) return failHere();
			const char = value[pos]!;
			if (char === '\\') {
				pos++;
				if (value[pos] !== '"' && value[pos] !== '\\') return failHere();
			} else if (char === '"') {
				pos++;
				return true;
			} else if (char < ' ' || char > '~') {
				return failHere();
			}
			pos++;
		}
	};

	/**
	 * Token; the first character is checked by the caller. `tchar` is RFC
	 * 9110's.
	 *
	 * @see https://www.rfc-editor.org/rfc/rfc9651#name-parsing-a-token
	 * @see https://www.rfc-editor.org/rfc/rfc9110#name-tokens
	 */
	const parseToken = (): boolean => {
		pos++;
		while (pos < value.length && /^[\w!#$%&'*+.^`|~:/-]$/.test(value[pos]!)) pos++;
		return true;
	};

	/**
	 * Byte Sequence. The base64 between the colons must be decodable once
	 * padded: `=` only at the end, no length of 4n+1 characters, and no more
	 * `=` than padding needs. A missing `=` and non-zero pad bits are accepted.
	 *
	 * > Let binary_content be the result of base64-decoding [RFC4648] b64_content, synthesizing padding if necessary (note the requirements about recipient behavior below).
	 *
	 * > parsers SHOULD NOT fail when non-zero pad bits are present, unless they cannot be configured to do so.
	 *
	 * @see https://www.rfc-editor.org/rfc/rfc9651#name-parsing-a-byte-sequence
	 */
	const parseByteSequence = (): boolean => {
		const start = pos;
		pos++;
		const end = value.indexOf(':', pos);
		if (end === -1) return fail('missing-token', value.length, value.length);
		const content = value.slice(pos, end);
		const bad = /[^\d+/=A-Z]/i.exec(content);
		if (bad) {
			pos += bad.index;
			return failHere();
		}
		const padding = /=*$/.exec(content)![0].length;
		const data = content.length - padding;
		const needed = [0, -1, 2, 1][data % 4]!;
		if (content.slice(0, data).includes('=') || needed === -1 || padding > needed) {
			return fail('syntax-error', start, end + 1);
		}
		pos = end + 1;
		return true;
	};

	/** @see https://www.rfc-editor.org/rfc/rfc9651#name-parsing-a-boolean */
	const parseBoolean = (): boolean => {
		pos++;
		if (peek() !== '0' && peek() !== '1') return failHere();
		pos++;
		return true;
	};

	/**
	 * > If output_date is a Decimal, fail parsing.
	 *
	 * @see https://www.rfc-editor.org/rfc/rfc9651#name-parsing-a-date
	 */
	const parseDate = (): boolean => {
		const start = pos;
		pos++;
		const type = parseNumber();
		if (type === null) return false;
		return type === 'decimal' ? fail('syntax-error', start, pos) : true;
	};

	/**
	 * > If char is in the range %x00-1f or %x7f-ff (i.e., it is not in VCHAR or SP), fail parsing.
	 *
	 * > Fail parsing if decoding fails.
	 *
	 * @see https://www.rfc-editor.org/rfc/rfc9651#name-parsing-a-display-string
	 */
	const parseDisplayString = (): boolean => {
		const start = pos;
		pos++;
		if (peek() !== '"') return failHere();
		pos++;
		const bytes: number[] = [];
		for (;;) {
			if (pos >= value.length) return failHere();
			const char = value[pos]!;
			if (char < ' ' || char > '~') return failHere();
			if (char === '%') {
				for (const offset of [1, 2]) {
					if (!/^[\da-f]$/.test(value[pos + offset] ?? '')) {
						pos += offset;
						return failHere();
					}
				}
				bytes.push(Number.parseInt(value.slice(pos + 1, pos + 3), 16));
				pos += 3;
				continue;
			}
			pos++;
			if (char === '"') break;
			bytes.push(char.codePointAt(0)!);
		}
		return isUtf8(bytes) ? true : fail('syntax-error', start, pos);
	};

	/** @see https://www.rfc-editor.org/rfc/rfc9651#name-parsing-a-bare-item */
	const parseBareItem = (): StructuredFieldBareItemType | null => {
		const char = peek();
		if (char === '-' || isDigit(char)) return parseNumber();
		const type: StructuredFieldBareItemType | null =
			char === '"'
				? 'string'
				: char === '*' || isAlpha(char)
					? 'token'
					: char === ':'
						? 'byte-sequence'
						: char === '?'
							? 'boolean'
							: char === '@'
								? 'date'
								: char === '%'
									? 'display-string'
									: null;
		if (type === null) return failNull();
		const ok = {
			string: parseString,
			token: parseToken,
			'byte-sequence': parseByteSequence,
			boolean: parseBoolean,
			date: parseDate,
			'display-string': parseDisplayString,
		}[type]();
		return ok ? type : null;
	};

	/**
	 * > If the first character of input_string is not lcalpha or "*", fail parsing.
	 *
	 * @see https://www.rfc-editor.org/rfc/rfc9651#name-parsing-parameters
	 * @see https://www.rfc-editor.org/rfc/rfc9651#name-parsing-a-key
	 */
	const parseParameters = (): StructuredFieldParameter[] | null => {
		const parameters: StructuredFieldParameter[] = [];
		while (peek() === ';') {
			pos++;
			discardSP();
			if (!isLcAlpha(peek()) && peek() !== '*') return failNull();
			const keyStart = pos;
			while (isLcAlpha(peek()) || isDigit(peek()) || /^[_.*-]$/.test(peek() ?? '')) pos++;
			const key = value.slice(keyStart, pos);
			if (peek() === '=') {
				pos++;
				const valueStart = pos;
				const type = parseBareItem();
				if (type === null) return null;
				parameters.push({ key, type, token: new Token(value.slice(valueStart, pos), valueStart, value) });
			} else {
				parameters.push({ key, type: 'boolean', token: new Token(key, keyStart, value) });
			}
		}
		return parameters;
	};

	/**
	 * An Item or an Inner List; `null` on failure.
	 *
	 * @see https://www.rfc-editor.org/rfc/rfc9651#name-parsing-an-item-or-inner-li
	 * @see https://www.rfc-editor.org/rfc/rfc9651#name-parsing-an-inner-list
	 */
	const parseMember = (): StructuredFieldListMember | null => {
		const start = pos;
		if (peek() === '(') {
			pos++;
			const items: StructuredFieldInnerListItem[] = [];
			for (;;) {
				discardSP();
				if (pos >= value.length) return failNull();
				if (peek() === ')') {
					pos++;
					const parameters = parseParameters();
					if (parameters === null) return null;
					return {
						kind: 'inner-list',
						token: new Token(value.slice(start, pos), start, value),
						items,
						parameters,
					};
				}
				const itemStart = pos;
				const type = parseBareItem();
				if (type === null) return null;
				items.push({ type, token: new Token(value.slice(itemStart, pos), itemStart, value) });
				if (parseParameters() === null) return null;
				if (peek() !== ' ' && peek() !== ')') return failNull();
			}
		}
		if (parseBareItem() === null || parseParameters() === null) return null;
		return { kind: 'item', token: new Token(value.slice(start, pos), start, value) };
	};

	const failed = (): StructuredFieldListResult => ({ ok: false, unmatched: failure! });

	const nonAscii = /\P{ASCII}/u.exec(value);
	if (nonAscii) {
		pos = nonAscii.index;
		failHere();
		return failed();
	}

	discardSP();
	const members: StructuredFieldListMember[] = [];
	/** @see https://www.rfc-editor.org/rfc/rfc9651#name-parsing-a-list */
	while (pos < value.length) {
		const member = parseMember();
		if (member === null) return failed();
		members.push(member);
		const afterMember = pos;
		discardOWS();
		if (pos >= value.length) break;
		if (peek() !== ',') {
			// White space before what can start another member is a missing
			// `,`. White space before `;` is not taken (Parameters follow
			// their member directly), so it is the white space that is
			// reported; anything else is reported as it is.
			if (pos > afterMember && /^[\d"%(*:?@A-Z-]$/i.test(peek()!)) {
				fail('missing-comma', pos, pos + 1);
			} else {
				if (pos > afterMember && peek() === ';') pos = afterMember;
				failHere();
			}
			return failed();
		}
		pos++;
		discardOWS();
		if (pos >= value.length) {
			failHere();
			return failed();
		}
		if (peek() === ',') {
			fail('unexpected-comma', pos, pos + 1);
			return failed();
		}
	}
	return { ok: true, members };
}

/**
 * Whether `bytes` is well-formed UTF-8: the table of RFC 3629 §4 (no overlong
 * forms, no surrogates, nothing above U+10FFFF). The byte values are written
 * in decimal (0x80 = 128, 0xBF = 191, 0xC2 = 194, …): oxlint and oxfmt
 * disagree on the case of a hex literal.
 *
 * @see https://www.rfc-editor.org/rfc/rfc3629#section-4
 */
function isUtf8(bytes: readonly number[]): boolean {
	let i = 0;
	while (i < bytes.length) {
		const lead = bytes[i]!;
		if (lead < 128) {
			i++;
			continue;
		}
		const [length, min, max] =
			lead >= 194 && lead <= 223
				? [2, 128, 191]
				: lead === 224
					? [3, 160, 191]
					: lead === 237
						? [3, 128, 159]
						: lead >= 225 && lead <= 239
							? [3, 128, 191]
							: lead === 240
								? [4, 144, 191]
								: lead === 244
									? [4, 128, 143]
									: lead >= 241 && lead <= 243
										? [4, 128, 191]
										: [0, 0, 0];
		if (length === 0 || i + length > bytes.length) return false;
		const second = bytes[i + 1]!;
		if (second < min || second > max) return false;
		for (let j = 2; j < length; j++) {
			const next = bytes[i + j]!;
			if (next < 128 || next > 191) return false;
		}
		i += length;
	}
	return true;
}
