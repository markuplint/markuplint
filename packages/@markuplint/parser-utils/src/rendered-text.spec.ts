// @ts-ignore
import { parse } from 'espree';
import { describe, expect, test } from 'vitest';

import { readRenderedText } from './rendered-text.js';
import type { RenderedValues } from './rendered-text.js';

const JSX: RenderedValues = { shownBooleans: [], rendersItems: true };

/** What the code in braces renders */
function read(code: string, values: RenderedValues = JSX) {
	const source = `{${code}}`;
	// The nodes are read as `readRenderedText` takes them, which tells no type of them
	const program: any = parse(`(${code})`, { ecmaVersion: 'latest', range: true });
	return readRenderedText(program.body[0].expression, source, 0, values);
}

const textsOf = (code: string, values?: RenderedValues) => read(code, values)?.map(piece => piece && piece.text);

describe('readRenderedText', () => {
	test.each([
		['"a"', ['a']],
		["'a' + 'b'", ['a', 'b']],
		['2 + "a"', ['2', 'a']],
		['`a${2}b`', ['a', '2', 'b']],
		['`a${x}b`', ['a', null, 'b']],
		['x && "a"', [null, 'a', null]],
		['x ? "a" : "b"', [null, 'a', null, 'b', null]],
		['x || "a"', [null, 'a', null]],
		['(x, "a")', ['a']],
		['["a", "b"]', [null, 'a', null, 'b', null]],
		['null', []],
		['undefined', []],
		['""', []],
		['true', []],
		['false', []],
	])('%s renders %j', (code, texts) => {
		expect(textsOf(code)).toStrictEqual(texts);
	});

	test.each([['x'], ['f("a")'], ['x === "a"'], ['{ a: "b" }'], ['/a/'], ['1n'], ['() => "a"'], ['1 + 2']])(
		'the code of %s tells no text',
		code => {
			expect(read(code)).toBeUndefined();
		},
	);

	test.each([
		['true', [true], ['true']],
		['false', [true], []],
		['true', [true, false], ['true']],
		['false', [true, false], ['false']],
	])('%s as %j are shown is %j', (code, shownBooleans, texts) => {
		expect(textsOf(code, { shownBooleans, rendersItems: true })).toStrictEqual(texts);
	});

	// What is before `||` is rendered only when it is truthy
	test.each([
		['false || "a"', [null, 'a', null]],
		['0 || "a"', [null, 'a', null]],
		['(x ? false : "b") || "a"', [null, 'b', null, 'a', null]],
		['true || "a"', [null, 'true', null, 'a', null]],
		['false ?? "a"', [null, 'false', null, 'a', null]],
		['x || false', [null, 'false', null]],
	])('%s renders %j where booleans are shown', (code, texts) => {
		expect(textsOf(code, { shownBooleans: [true, false], rendersItems: true })).toStrictEqual(texts);
	});

	test('a list is not read where the items are not rendered one after another', () => {
		expect(read('["a"]', { shownBooleans: [], rendersItems: false })).toBeUndefined();
	});

	test('says where each character is written', () => {
		expect(read(String.raw`'a\nb'`)).toStrictEqual([
			{ text: 'a', start: 2, end: 3 },
			{ text: '\n', start: 3, end: 5 },
			{ text: 'b', start: 5, end: 6 },
		]);
	});

	test('decodes the character references where the compiler does', () => {
		expect(read('"a&amp;b"', { ...JSX, decodesReferences: true })).toStrictEqual([
			{ text: 'a', start: 2, end: 3 },
			{ text: '&', start: 3, end: 8 },
			{ text: 'b', start: 8, end: 9 },
		]);
		expect(textsOf('"a&amp;b"')).toStrictEqual(['a&amp;b']);
	});

	test('reads an element of a template literal that comes without its delimiters, as acorn gives it', () => {
		// The nodes of `{`a${2}b`}` as acorn has them: the elements are the characters alone
		const source = '{`a${2}b`}';
		const expression = {
			type: 'TemplateLiteral',
			start: 1,
			end: 9,
			quasis: [
				{ type: 'TemplateElement', start: 2, end: 3, tail: false },
				{ type: 'TemplateElement', start: 7, end: 8, tail: true },
			],
			expressions: [{ type: 'Literal', start: 5, end: 6, value: 2, raw: '2' }],
		};
		expect(readRenderedText(expression, source, 0, JSX)).toStrictEqual([
			{ text: 'a', start: 2, end: 3 },
			{ text: '2', start: 5, end: 6 },
			{ text: 'b', start: 7, end: 8 },
		]);
	});

	test('counts from the offset of the block', () => {
		const source = 'xx{"a"}';
		const expression = { type: 'Literal', start: 3, end: 6, value: 'a', raw: '"a"' };
		expect(readRenderedText(expression, source, 2, JSX)).toStrictEqual([{ text: 'a', start: 2, end: 3 }]);
	});
});
