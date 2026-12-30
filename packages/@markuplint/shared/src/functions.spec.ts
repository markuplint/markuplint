import { describe, test, expect } from 'vitest';

import { InvalidRegexLiteralError, isFatalError } from './errors/index.js';
import {
	toNoEmptyStringArrayFromStringOrArray,
	decodeAttrValue,
	decodeEntities,
	branchesToPatterns,
	regexParser,
	asciiLowerCase,
	splitOnAsciiWhitespace,
	getKnownTokens,
	mayBeSameText,
	trimAsciiWhitespace,
	hasText,
	isValidInteger,
	isValidFloatingPointNumber,
	parseDimensionValue,
	parseFloatingPointNumberValue,
	condenseWhiteSpace,
	readText,
	readTextOfForeignElement,
	endsInCDATASection,
	normalizeNewlines,
	replaceWhiteSpaceAt,
	keepsWhiteSpaceOfAstro,
} from './functions.js';

test('toArrayFromStringOrArray', () => {
	expect(toNoEmptyStringArrayFromStringOrArray('')).toStrictEqual([]);
	expect(toNoEmptyStringArrayFromStringOrArray('a')).toStrictEqual(['a']);
	expect(toNoEmptyStringArrayFromStringOrArray(['a'])).toStrictEqual(['a']);
	expect(toNoEmptyStringArrayFromStringOrArray(['a', 'b'])).toStrictEqual(['a', 'b']);
	expect(toNoEmptyStringArrayFromStringOrArray(['', ''])).toStrictEqual([]);
});

test('decodeEntities', () => {
	expect(decodeEntities('&#8226;')).toBe('\u2022');
	expect(decodeEntities('&bull;')).toBe('\u2022');
	expect(decodeEntities('&bullet;')).toBe('\u2022');
	expect(decodeEntities('&#8227;')).toBe('\u2023');
	expect(decodeEntities('&#8259;')).toBe('\u2043');
	expect(decodeEntities('&hybull;')).toBe('\u2043');
});

test.each([
	['&#xD800;', '\uFFFD'],
	['&#55296;', '\uFFFD'],
	['&#xdfff;', '\uFFFD'],
	['&#57343;', '\uFFFD'],
	['&#xD7FF;', '\uD7FF'],
	['&#xE000;', '\uE000'],
	['&#x1F600;', '\u{1F600}'],
])('decodeEntities makes U+FFFD of a reference to a surrogate, as the tokenizer does: %j', (text, decoded) => {
	expect(decodeEntities(text)).toBe(decoded);
});

test.each([
	['&lang;&rang;', '\u27E8\u27E9'],
	['&langle;&rangle;', '\u27E8\u27E9'],
	['&lang &rang', '&lang &rang'],
	['&Lang;&LANG;', '\u27EA&LANG;'],
	['&amp;lang;', '&lang;'],
	['\u2329&#x2329;\u232A&#x232A;', '\u2329\u2329\u232A\u232A'],
])('decodeEntities gives the characters of the table of HTML, not those of HTML 4: %j', (text, decoded) => {
	expect(decodeEntities(text)).toBe(decoded);
});

test.each([
	['&#x10FFFF;', '\u{10FFFF}'],
	['&#X10ffffg', '\u{10FFFF}g'],
	['&#1114111;', '\u{10FFFF}'],
	['&#x10FFFE;', '\u{10FFFE}'],
	['&#x110000;', '\uFFFD'],
	['&#1114112;', '\uFFFD'],
	['&#x0010FFFF;', '\u{10FFFF}'],
	['&amp;#x10FFFF;', '&#x10FFFF;'],
])(
	'decodeEntities reads 0x10FFFF as the last code point, and only a greater number as out of range: %j',
	(text, decoded) => {
		expect(decodeEntities(text)).toBe(decoded);
	},
);

test('branchesToPatterns', () => {
	expect(branchesToPatterns([])).toStrictEqual([[]]);
	expect(branchesToPatterns([1])).toStrictEqual([[1]]);
	expect(branchesToPatterns([1, [2]])).toStrictEqual([[1, 2]]);
	expect(branchesToPatterns([1, [2, 3]])).toStrictEqual([
		[1, 2],
		[1, 3],
	]);
	expect(branchesToPatterns([1, [2, 3], 4])).toStrictEqual([
		[1, 2, 4],
		[1, 3, 4],
	]);
	expect(branchesToPatterns([1, [2, undefined], 3])).toStrictEqual([
		[1, 2, 3],
		[1, 3],
	]);
	expect(branchesToPatterns([1, [2, 3], [4, 5]])).toStrictEqual([
		[1, 2, 4],
		[1, 3, 4],
		[1, 2, 5],
		[1, 3, 5],
	]);
	expect(branchesToPatterns([1, [2, 3], [4, 5], 6])).toStrictEqual([
		[1, 2, 4, 6],
		[1, 3, 4, 6],
		[1, 2, 5, 6],
		[1, 3, 5, 6],
	]);
	expect(
		branchesToPatterns([
			[1, 2],
			[3, 4],
		]),
	).toStrictEqual([
		[1, 3],
		[2, 3],
		[1, 4],
		[2, 4],
	]);
	expect(
		branchesToPatterns([
			[1, 2],
			[3, 4],
			[5, 6],
		]),
	).toStrictEqual([
		[1, 3, 5],
		[2, 3, 5],
		[1, 4, 5],
		[2, 4, 5],
		[1, 3, 6],
		[2, 3, 6],
		[1, 4, 6],
		[2, 4, 6],
	]);
	expect(branchesToPatterns([1, [], 2])).toStrictEqual([[1, 2]]);
});

test('regexParser', () => {
	expect(regexParser('/[a-z]/')).toBeInstanceOf(RegExp);
	expect(regexParser('/[a-z]/')!.source).toBe('[a-z]');
	expect(regexParser('/[a-z]/')!.flags).toBe('');
	expect(regexParser('/[a-z]/g')!.flags).toBe('g');
	expect(regexParser('/[a-z]/i')!.flags).toBe('i');
	expect(regexParser('/[a-z]/u')!.flags).toBe('u');
	expect(regexParser('/[a-z]/y')!.flags).toBe('y');
	expect(regexParser('/[a-z]/m')!.flags).toBe('m');
	expect(regexParser('/[a-z]/s')!.flags).toBe('s');
	expect(regexParser('/[a-z]/d')!.flags).toBe('d');
	expect(regexParser('//')).toBeNull();
	expect(regexParser('/')).toBeNull();
	expect(regexParser('/[a-z]')).toBeNull();
	expect(regexParser('[a-z]/')).toBeNull();
	expect(regexParser(' ')).toBeNull();
	expect(regexParser(' // ')).toBeNull();
});

test('regexParser reads the v flag, takes a letter that is not a flag for a plain string, and throws for what RegExp rejects', () => {
	expect(regexParser('/[a-z]/v')!.flags).toBe('v');
	expect(regexParser('/[a-z]/dgimsy')!.flags).toBe('dgimsy');
	expect(regexParser('/a/x')).toBeNull();
	expect(regexParser('/a/I')).toBeNull();
	expect(() => regexParser('/a/gg')).toThrow(InvalidRegexLiteralError);
	expect(() => regexParser('/a/uv')).toThrow(InvalidRegexLiteralError);
	expect(() => regexParser('/[/')).toThrow(InvalidRegexLiteralError);
});

test('regexParser throws an error that is not fatal, and names the literal and the reason', () => {
	let thrown: unknown;
	try {
		regexParser('/[/');
	} catch (error) {
		thrown = error;
	}
	expect(thrown).toBeInstanceOf(InvalidRegexLiteralError);
	expect(isFatalError(thrown)).toBe(false);
	expect((thrown as InvalidRegexLiteralError).literal).toBe('/[/');
	expect((thrown as InvalidRegexLiteralError).message).toMatch(/^Invalid regular expression literal "\/\[\/": /);
	expect((thrown as InvalidRegexLiteralError).cause).toBeInstanceOf(SyntaxError);
});

test('asciiLowerCase', () => {
	expect(asciiLowerCase('ARIA-Label')).toBe('aria-label');
	expect(asciiLowerCase('viewBox')).toBe('viewbox');
	// Nothing to fold: the same string
	expect(asciiLowerCase('data-x')).toBe('data-x');
	expect(asciiLowerCase('')).toBe('');
	// Only A-Z fold: U+212A KELVIN SIGN is not an ASCII `K`, and a non-ASCII upper-case letter stays
	const kelvin = String.fromCodePoint(8490);
	expect(asciiLowerCase(`x-${kelvin}`)).toBe(`x-${kelvin}`);
	expect(asciiLowerCase('\u00C9A')).toBe('\u00C9a');
});

test('splitOnAsciiWhitespace', () => {
	expect(splitOnAsciiWhitespace('a b')).toStrictEqual(['a', 'b']);
	expect(splitOnAsciiWhitespace(' \t\n\f\r a \t\n\f\r b \t\n\f\r ')).toStrictEqual(['a', 'b']);
	expect(splitOnAsciiWhitespace('')).toStrictEqual([]);
	expect(splitOnAsciiWhitespace(' \t ')).toStrictEqual([]);
	// U+000B (vertical tab) is not ASCII white space
	expect(splitOnAsciiWhitespace('a\u000Bb')).toStrictEqual(['a\u000Bb']);
	// Only the five ASCII white space characters separate: U+00A0, U+2028 and U+FEFF stay in a token
	expect(splitOnAsciiWhitespace('a\u00A0b c')).toStrictEqual(['a\u00A0b', 'c']);
	expect(splitOnAsciiWhitespace('\u00A0a\u2028 \uFEFFb')).toStrictEqual(['\u00A0a\u2028', '\uFEFFb']);
});

test('trimAsciiWhitespace', () => {
	const nbsp = String.fromCodePoint(160);
	expect(trimAsciiWhitespace(' \t\n\f\ra b\r\f\n\t ')).toBe('a b');
	expect(trimAsciiWhitespace('')).toBe('');
	// `String#trim` removes U+00A0, which is part of the value as the HTML syntax reads it
	expect(trimAsciiWhitespace(`${nbsp}a${nbsp}`)).toBe(`${nbsp}a${nbsp}`);
	// U+000B is removed by `String#trim`, and is not ASCII white space
	expect(trimAsciiWhitespace('\u000Ba\u000B')).toBe('\u000Ba\u000B');
	expect(trimAsciiWhitespace(`  a${' '.repeat(5)}b  `)).toBe(`a${' '.repeat(5)}b`);
	expect(trimAsciiWhitespace(' \t\n\f\r ')).toBe('');
});

test('hasText', () => {
	const nonAscii = '\u00A0\u2028\uFEFF';
	expect(hasText(null)).toBe(false);
	expect(hasText()).toBe(false);
	expect(hasText('')).toBe(false);
	expect(hasText(' \t\n\f\r ')).toBe(false);
	expect(hasText('a')).toBe(true);
	// `String#trim` takes these for white space, but they are characters of the value
	expect(hasText(nonAscii)).toBe(true);
	expect(hasText('\u000B')).toBe(true);
});

test.each(['0', '1', '-1', '05', '1234567890123456789012'])('isValidInteger: %j is valid', value => {
	expect(isValidInteger(value)).toBe(true);
});

test.each(['', '-', '+1', '1.0', '1.', '.5', '1e2', '1a', 'a1', ' 1', '1 ', '1\n', '\u00A01', '1\u00A0', '１', '0x10'])(
	'isValidInteger: %j is not valid',
	value => {
		expect(isValidInteger(value)).toBe(false);
	},
);

test.each(['0', '1', '-1', '05', '1.5', '5.0', '.5', '-.5', '1e2', '1E+2', '1.5e-3', '.5e1'])(
	'isValidFloatingPointNumber: %j is valid',
	value => {
		expect(isValidFloatingPointNumber(value)).toBe(true);
	},
);

test.each([
	'',
	'-',
	'--1',
	'+1',
	'1.',
	'.',
	'-.',
	'1e',
	'1e+',
	'1e2.5',
	'1.5.5',
	'1a',
	'a1',
	' 1',
	'1 ',
	'1\n',
	'\u00A01',
	'1\u00A0',
	'１',
	'0x10',
	'NaN',
	'Infinity',
])('isValidFloatingPointNumber: %j is not valid', value => {
	expect(isValidFloatingPointNumber(value)).toBe(false);
});

describe('decodeAttrValue', () => {
	test.each([
		['a&amp;b', 'a&b'],
		['&#116;rue', 'true'],
		['&#x20;', ' '],
		['&amp', '&'],
		['&notit', '&notit'],
		['&not=', '&not='],
		['&not;it', '\u00ACit'],
		['&not it', '\u00AC it'],
		['&notin;', '\u2209'],
		['&unknown;', '&unknown;'],
		['&#xD800;', '\uFFFD'],
		['a & b', 'a & b'],
		['', ''],
		['&lang;a&rang;', '\u27E8a\u27E9'],
		['&lang=', '&lang='],
		['&#x10FFFF;', '\u{10FFFF}'],
		['&#x110000;', '\uFFFD'],
	])('decodes %j as an HTML attribute value', (raw, value) => {
		expect(decodeAttrValue(raw).value).toBe(value);
	});

	test.each([
		['a&amp;b', 'a&b'],
		['&amp', '&amp'],
		['&apos;', "'"],
		['&NotEqualTilde;', '&NotEqualTilde;'],
		['&#116;', 't'],
		['&#116', '&#116'],
		['&#X41;', '&#X41;'],
		['&#x41;', 'A'],
		['&#128;', '\u0080'],
		['&#1114112;', '&#1114112;'],
		['&lang;a&rang;', '\u2329a\u232A'],
		['&#x10FFFF;', '\u{10FFFF}'],
	])('decodes %j as a JSX string attribute', (raw, value) => {
		expect(decodeAttrValue(raw, 'jsx').value).toBe(value);
	});

	test.each([
		['a&amp;b', 'a&b'],
		['&amp', '&amp'],
		['&NotEqualTilde;', '\u2242\u0338'],
		['&check;', '\u2713'],
		['&#116', '&#116'],
		['&#128;', '\u20AC'],
		['&#1;', '\u0001'],
		['&#xFFFF;', '\uFFFF'],
		['&#xD800;', '\uFFFD'],
		['&#x110000;', '\uFFFD'],
		['&#0;', '\uFFFD'],
		['&#x41;', 'A'],
		['&lang;a&rang;', '\u27E8a\u27E9'],
		['&lang', '&lang'],
		['&copyx;', '\u00A9x;'],
		['&notit;', '\u00ACit;'],
		['&copyx', '&copyx'],
		['&copy=;', '&copy=;'],
		['&langx;', '&langx;'],
		['&#x10FFFF;', '\u{10FFFF}'],
	])('decodes %j as an MDX string attribute', (raw, value) => {
		expect(decodeAttrValue(raw, 'mdx').value).toBe(value);
	});

	test('does not decode when the language does not', () => {
		expect(decodeAttrValue('a&amp;b', 'none').value).toBe('a&amp;b');
	});

	test('keeps where each character of the value is in the source', () => {
		const { value, offsets } = decodeAttrValue('&#110;oopener bogus');
		expect(value).toBe('noopener bogus');
		expect([offsets[9], offsets[14]]).toStrictEqual([14, 19]);
		expect([offsets[0], offsets[1]]).toStrictEqual([0, 6]);
	});

	test('keeps where a reference to a character of two code units is', () => {
		expect(decodeAttrValue('&lang;&#x10FFFF;a')).toStrictEqual({
			value: '\u27E8\u{10FFFF}a',
			offsets: [0, 6, 6, 16, 17],
		});
	});

	test('maps a value without a reference to itself', () => {
		expect(decodeAttrValue('ab')).toStrictEqual({ value: 'ab', offsets: [0, 1, 2] });
	});
});

describe('readText', () => {
	const textOf = (pieces: ReturnType<typeof readText>) => pieces.map(({ text }) => text).join('');

	test('a text without a reference is one piece, and an empty one is none', () => {
		expect(readText('ab')).toStrictEqual([{ text: 'ab', start: 0, end: 2 }]);
		expect(readText('')).toStrictEqual([]);
		expect(readText('', 'jsx')).toStrictEqual([]);
	});

	test('each reference is a piece of its own', () => {
		expect(readText('a&amp;&lt;b')).toStrictEqual([
			{ text: 'a', start: 0, end: 1 },
			{ text: '&', start: 1, end: 6 },
			{ text: '<', start: 6, end: 10 },
			{ text: 'b', start: 10, end: 11 },
		]);
	});

	// What the tokenizer of HTML does with a reference in a text differs from what it does in an attribute value
	test.each([
		['&notit', '\u00ACit'],
		['&not=', '\u00AC='],
		['&notin;', '\u2209'],
		['&amp', '&'],
		['&unknown;', '&unknown;'],
		['&#xD800;', '\uFFFD'],
		['&#128;', '\u20AC'],
		['&NotEqualTilde;', '\u2242\u0338'],
		['a & b && c', 'a & b && c'],
		['\n a\r\n b\t', '\n a\r\n b\t'],
	])('reads %j as HTML does', (raw, text) => {
		expect(textOf(readText(raw))).toBe(text);
		expect(textOf(readText(raw))).toBe(decodeEntities(raw));
	});

	test.each([
		// The set of names of XHTML, and a semicolon is needed
		['&amp; &hellip; &apos;', "& \u2026 '"],
		['&amp &check;', '&amp &check;'],
		// The spaces and the tabs beside a line break are dropped with it, and the lines are joined by a space
		['\n\t\ta\n\n\t\tb \t\n\t', 'a b'],
		['a\r\n b\rc', 'a b c'],
		// Those that stand beside none are kept
		[' a\tb ', ' a\tb '],
		[' a\n', ' a'],
		['\n a ', 'a '],
		[' \t', ' \t'],
		['\n \t', ''],
		[' \n ', ''],
		// The compilers do not agree on these at the end of a line. None that one of them keeps is dropped
		['\u3000a\n\u3000b\u00A0\nc', '\u3000a \u3000b\u00A0 c'],
		['a&#32;\n&#9;b', 'a  \tb'],
		// A reference to a line break ends no line
		['a&#10; b', 'a\n b'],
	])('reads %j as JSX does', (raw, text) => {
		expect(textOf(readText(raw, 'jsx'))).toBe(text);
	});

	test('the space that joins two lines of JSX is that of the line break and of the white space beside it', () => {
		expect(readText('\n\ta&lt; \n\n\tb\n', 'jsx')).toStrictEqual([
			{ text: 'a', start: 2, end: 3 },
			{ text: '<', start: 3, end: 7 },
			{ text: ' ', start: 7, end: 11 },
			{ text: 'b', start: 11, end: 12 },
		]);
	});

	// The time for each grows with its length. With the square of it, this would take a minute
	test('a long text', () => {
		const spaces = ' '.repeat(200_000);
		expect(textOf(readText(`a${spaces}b${spaces}\n${spaces}c`, 'jsx'))).toBe(`a${spaces}b c`);
		const lines = 'a\n'.repeat(100_000);
		expect(textOf(readText(lines, 'jsx'))).toHaveLength(199_999);
		const letters = `&${'a'.repeat(200_000)}`;
		expect(textOf(readText(letters))).toBe(letters);
	});
});

describe('readText of the other languages', () => {
	const textOf = (pieces: ReturnType<typeof readText>) => pieces.map(({ text }) => text).join('');

	test.each([
		['\n  a &lt;\n  b\n', 'a < b'],
		['a &nbsp;\n b', 'a \u00A0 b'],
		['a&#32;\nb', 'a  b'],
		['a\u3000\n\u3000b', 'a\u3000 \u3000b'],
		['a  b', 'a  b'],
		['\n\n', ''],
		['  ', '  '],
	])('of Astro puts the lines of %j together as %j', (raw, text) => {
		expect(textOf(readText(raw, 'astro'))).toBe(text);
	});

	test.each([
		['\n  a\n  b\n', ' a b '],
		['a\r\n\f\tb', 'a b'],
		['a&#10; &#32;b', 'a b'],
		['a&nbsp; \u3000b', 'a\u00A0 \u3000b'],
		['', ''],
	])('of Vue puts each run of white space of %j in one space: %j', (raw, text) => {
		expect(textOf(readText(raw, 'vue'))).toBe(text);
	});

	test('of Vue says where each part is written', () => {
		expect(readText('a &#32;\nb', 'vue')).toStrictEqual([
			{ text: 'a', start: 0, end: 1 },
			{ text: ' ', start: 1, end: 8 },
			{ text: 'b', start: 8, end: 9 },
		]);
	});
});

test('readText of Astro writes a tab that is written as a space', () => {
	expect(
		readText('a\tb&#9;c', 'astro')
			.map(({ text }) => text)
			.join(''),
	).toBe('a b\tc');
});

test.each([
	['html', 'div', false, [false, false]],
	['html', 'pre', false, [true, true]],
	['html', 'div', true, [true, true]],
	['authored', 'Card', false, [true, false]],
	['authored', 'pre', false, [true, false]],
	['web-component', 'my-card', false, [true, false]],
	['html', 'motion.div', false, [true, false]],
	['html', 'font-face', false, [true, false]],
	['html', '#jsx-fragment', false, [false, false]],
])('keepsWhiteSpaceOfAstro of <%s %s> (is:raw: %s): as parent and further out %j', (elementType, name, isRaw, kept) => {
	const element = { elementType, name, isRaw };
	expect([keepsWhiteSpaceOfAstro(element, true), keepsWhiteSpaceOfAstro(element, false)]).toStrictEqual(kept);
});

describe('readTextOfForeignElement', () => {
	test('a section is as written, and the text around it is decoded', () => {
		expect(readTextOfForeignElement('a&lt;<![CDATA[b&lt;]]>&amp;')).toStrictEqual([
			{ text: 'a', start: 0, end: 1 },
			{ text: '<', start: 1, end: 5 },
			{ text: 'b&lt;', start: 14, end: 19 },
			{ text: '&', start: 22, end: 27 },
		]);
	});

	test.each([
		['an empty section', '<![CDATA[]]>', false, ''],
		['two sections', '<![CDATA[a]]><![CDATA[b]]>', false, 'ab'],
		['a start of a section in a section', '<![CDATA[a<![CDATA[b]]>', false, 'a<![CDATA[b'],
		['a section that is not closed', 'a<![CDATA[&lt;', false, 'a&lt;'],
		['an end of a section that is not open', 'a]]>&lt;', false, 'a]]><'],
		['a text that starts in a section', '&lt;]]>&lt;', true, '&lt;<'],
		['a text that is in a section', '&lt;', true, '&lt;'],
		['no text', '', true, ''],
	])('%s', (_, raw, startsInSection, text) => {
		const pieces = readTextOfForeignElement(raw, startsInSection);
		expect(pieces.map(piece => piece.text).join('')).toBe(text);
	});
});

test.each([
	['a', false, false],
	['a', true, true],
	['<![CDATA[a', false, true],
	['<![CDATA[a]]>', false, false],
	['a]]>', true, false],
	['a]]><![CDATA[b', true, true],
])('endsInCDATASection: %s, which starts in one: %s', (raw, startsInSection, expected) => {
	expect(endsInCDATASection(raw, startsInSection)).toBe(expected);
});

describe('replaceWhiteSpaceAt', () => {
	const pieces = [{ text: '\n a \t', start: 10, end: 15 }];

	test('removes the white space at the start', () => {
		expect(replaceWhiteSpaceAt(pieces, 'start', '')).toStrictEqual([
			{ text: 'a', start: 12, end: 13 },
			{ text: ' \t', start: 13, end: 15 },
		]);
	});

	test('puts one space for the white space at the end, which says where that is written', () => {
		expect(replaceWhiteSpaceAt(pieces, 'end', ' ')).toStrictEqual([
			{ text: '\n ', start: 10, end: 12 },
			{ text: 'a', start: 12, end: 13 },
			{ text: ' ', start: 13, end: 15 },
		]);
	});

	test('takes the white space of several pieces as one run', () => {
		// The second is a character reference (`&#32;`)
		const run = [
			{ text: ' ', start: 0, end: 1 },
			{ text: ' ', start: 1, end: 6 },
			{ text: 'a', start: 6, end: 7 },
		];
		expect(replaceWhiteSpaceAt(run, 'start', ' ')).toStrictEqual([
			{ text: ' ', start: 0, end: 6 },
			{ text: 'a', start: 6, end: 7 },
		]);
	});

	test('takes no other white space than that of the compiler of Svelte', () => {
		const other = [{ text: '\u3000a\f', start: 0, end: 3 }];
		expect(replaceWhiteSpaceAt(other, 'start', '')).toBe(other);
		expect(replaceWhiteSpaceAt(other, 'end', '')).toBe(other);
	});
});

describe('condenseWhiteSpace', () => {
	test('leaves the offsets of a piece that is not where it is written', () => {
		expect(condenseWhiteSpace([{ text: 'a\n\nb', start: 0, end: 9 }])).toStrictEqual([
			{ text: 'a b', start: 0, end: 9 },
		]);
	});
});

describe('parseFloatingPointNumberValue', () => {
	test.each([
		['2', 2],
		[' 2 ', 2],
		['\t+2', 2],
		['2.', 2],
		['2px', 2],
		['-.5', -0.5],
		['1e2', 100],
		['\u00A02', null],
		['', null],
		['px', null],
	])('reads %j as %j', (value, expected) => {
		expect(parseFloatingPointNumberValue(value)).toBe(expected);
	});
});

describe('parseDimensionValue', () => {
	test.each([
		['100', { value: 100, isPercentage: false }],
		[' 100px', { value: 100, isPercentage: false }],
		['50.5', { value: 50.5, isPercentage: false }],
		['100%', { value: 100, isPercentage: true }],
		['\u00A0100', null],
		['-1', null],
		['', null],
	])('reads %j as %j', (value, expected) => {
		expect(parseDimensionValue(value)).toStrictEqual(expected);
	});
});

describe('normalizeNewlines', () => {
	test.each([
		[
			'a\r\nb',
			['a', '\n', 'b'],
			[
				[0, 1],
				[1, 3],
				[3, 4],
			],
		],
		[
			'a\rb\nc',
			['a', '\n', 'b\nc'],
			[
				[0, 1],
				[1, 2],
				[2, 5],
			],
		],
		[
			'a&#13;\nb',
			['a', '\r', '\nb'],
			[
				[0, 1],
				[1, 6],
				[6, 8],
			],
		],
	])('has one LF for each newline of %j, and keeps what a reference gives', (raw, texts, ranges) => {
		const pieces = normalizeNewlines(readText(raw));
		expect(pieces.map(({ text }) => text)).toStrictEqual(texts);
		expect(pieces.map(({ start, end }) => [start, end])).toStrictEqual(ranges);
	});
});

test.each([
	[['a b-', ' d', ''], ['a']],
	[
		['a ', ' b'],
		['a', 'b'],
	],
	[['a', 'b'], []],
	[['', ''], []],
	[['', '\ta\n', ''], ['a']],
	[['a\u00A0b ', ''], ['a\u00A0b']],
	[['a b'], ['a', 'b']],
	[[], []],
])('getKnownTokens: %j', (knownTexts, expected) => {
	expect(getKnownTokens(knownTexts)).toStrictEqual(expected);
});

test.each([
	[['a'], ['a'], true],
	[['a'], ['b'], false],
	[['a-1'], ['a-', ''], true],
	[['a-'], ['a-', ''], true],
	[['a'], ['a-', ''], false],
	[['x'], ['a-', ''], false],
	// No character is of two texts
	[['aba'], ['ab', 'ba'], false],
	[['a/1/c/2'], ['a/', '/c/', ''], true],
	[['a/1/d/2'], ['a/', '/c/', ''], false],
	[['a1cb'], ['a', 'cb', 'b'], false],
	[['-'], ['', 'a', ''], false],
	[['a-', ''], ['a-', ''], true],
	[['a-', ''], ['', '-b'], true],
	[['a-', ''], ['a-b-', ''], true],
	[['a-', ''], ['b-', ''], false],
	[['', '-a'], ['', '-b'], false],
])('mayBeSameText: %j and %j', (a, b, expected) => {
	expect(mayBeSameText(a, b)).toBe(expected);
	expect(mayBeSameText(b, a)).toBe(expected);
});
