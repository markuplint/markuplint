import type { List } from './types.schema.js';

import { test, expect, describe } from 'vitest';

import { checkList as _checkList } from './list.js';
import { defs } from './defs.js';
import { cssDefs } from './css-defs.js';

const checkList = (value: string, type: List) => _checkList(value, type, { ...defs, ...cssDefs });

test('Zero space', () => {
	const type: List = { token: 'Zero', separator: 'space' };
	expect(checkList('0', type).matched).toBe(true);
	expect(checkList(' 0 ', type).matched).toBe(true);
	expect(checkList(' 0 0', type).matched).toBe(true);
	expect(checkList(' 0 0 ', type).matched).toBe(true);
	expect(checkList('0 0 0 ', type).matched).toBe(true);
	expect(checkList('0 0 0 0', type).matched).toBe(true);
	expect(checkList('0 0 0    0', type).matched).toBe(true);
	expect(checkList('1', type).matched).toBe(false);
	expect(checkList(' 1 ', type).matched).toBe(false);
	expect(checkList(' 1 0', type).matched).toBe(false);
	expect(checkList(' 1 0 ', type).matched).toBe(false);
	expect(checkList('0 1 0 ', type).matched).toBe(false);
	expect(checkList('0 1 0 0', type).matched).toBe(false);
	expect(checkList('0 1 0    0', type).matched).toBe(false);
});

test('Zero comma', () => {
	const type: List = { token: 'Zero', separator: 'comma' };
	expect(checkList('0', type).matched).toBe(true);
	expect(checkList(' 0 ', type).matched).toBe(true);
	expect(checkList(' 0 0', type).matched).toBe(false);
	expect(checkList(' 0,0', type).matched).toBe(true);
	expect(checkList(' 0,,0 ', type).matched).toBe(false);
	expect(checkList('0 0 0 ', type).matched).toBe(false);
	expect(checkList(' 0,0,0,0 ', type).matched).toBe(true);
	expect(checkList('0, 0, 0 , 0', type).matched).toBe(true);
	expect(checkList('0,0,0,0,', type).matched).toBe(false);
	expect(checkList(',0,0,0,0', type).matched).toBe(false);
});

test('Zero comma (disallowToSurroundBySpaces)', () => {
	const type: List = { token: 'Zero', separator: 'comma', disallowToSurroundBySpaces: true };
	expect(checkList('0', type).matched).toBe(true);
	expect(checkList(' 0 ', type).matched).toBe(false);
	expect(checkList(' 0 0', type).matched).toBe(false);
	expect(checkList(' 0,0', type).matched).toBe(false);
	expect(checkList(' 0,,0 ', type).matched).toBe(false);
	expect(checkList('0 0 0 ', type).matched).toBe(false);
	expect(checkList(' 0,0,0,0 ', type).matched).toBe(false);
	expect(checkList('0, 0, 0 , 0', type).matched).toBe(false);
	expect(checkList('0,0,0,0', type).matched).toBe(true);
	expect(checkList('0,0,0,0,', type).matched).toBe(false);
	expect(checkList(',0,0,0,0', type).matched).toBe(false);
});

test('Location of the token', () => {
	const type: List = { token: 'Accept', separator: 'comma' };
	expect(checkList('x/y;a=b', type)).toStrictEqual({
		candidate: 'x/y',
		column: 4,
		expects: [{ type: 'format', value: 'MIME Type with no parameters' }],
		length: 4,
		line: 1,
		matched: false,
		offset: 3,
		raw: ';a=b',
		reason: 'extra-token',
		partName: 'the content of the list',
		ref: 'https://html.spec.whatwg.org/multipage/input.html#attr-input-accept',
	});
	expect(checkList('x/y,x/y;a=b', type)).toStrictEqual({
		candidate: 'x/y',
		column: 8,
		expects: [{ type: 'format', value: 'MIME Type with no parameters' }],
		length: 4,
		line: 1,
		matched: false,
		offset: 7,
		raw: ';a=b',
		reason: 'extra-token',
		partName: 'the content of the list',
		ref: 'https://html.spec.whatwg.org/multipage/input.html#attr-input-accept',
	});
	expect(checkList('x/y\n,\nx/y;a=b', type)).toStrictEqual({
		candidate: 'x/y',
		column: 4,
		expects: [{ type: 'format', value: 'MIME Type with no parameters' }],
		length: 4,
		line: 3,
		matched: false,
		offset: 9,
		raw: ';a=b',
		reason: 'extra-token',
		partName: 'the content of the list',
		ref: 'https://html.spec.whatwg.org/multipage/input.html#attr-input-accept',
	});
});

test('Expected comma', () => {
	const type: List = { token: 'Accept', separator: 'comma' };
	expect(checkList('x/y,', type)).toStrictEqual({
		column: 4,
		expects: undefined,
		length: 1,
		line: 1,
		matched: false,
		offset: 3,
		raw: ',',
		reason: 'extra-token',
		ref: null,
	});
	expect(checkList('x/y,,x/y', type)).toStrictEqual({
		column: 5,
		expects: undefined,
		length: 1,
		line: 1,
		matched: false,
		offset: 4,
		raw: ',',
		reason: 'unexpected-comma',
		ref: null,
	});
});

test('Missing comma', () => {
	const type: List = { token: 'Accept', separator: 'comma' };
	expect(checkList('a/b,x/y a/z', type)).toStrictEqual({
		column: 9,
		candidate: ',a/z',
		expects: undefined,
		length: 3,
		line: 1,
		matched: false,
		offset: 8,
		raw: 'a/z',
		reason: 'missing-comma',
		ref: null,
	});
});

describe('Issues', () => {
	test('#391', () => {
		const type: List = {
			token: {
				enum: ['a', 'b'],
			},
			separator: 'space',
			unique: true,
		};

		expect(checkList('a', type).matched).toBe(true);
		expect(checkList('a b', type).matched).toBe(true);
		expect(checkList('a   b', type).matched).toBe(true);
		expect(checkList('a   b c', type).matched).toBe(false);
		expect(checkList('a a', type).matched).toBe(false);
		expect(checkList('b', type).matched).toBe(true);
		expect(checkList('b a', type).matched).toBe(true);
		expect(checkList('b a c', type).matched).toBe(false);
		expect(checkList('c', type).matched).toBe(false);
	});
});

describe('conflicts', () => {
	const type: List = {
		token: { enum: ['a', 'b', 'c', 'd', 'x'] },
		separator: 'space',
		unique: true,
		conflicts: [
			{ keyword: 'b', with: ['a'] },
			{ keyword: 'c', with: ['a', 'd'] },
		],
	};
	const caseSensitive: List = { ...type, token: { enum: ['a', 'b', 'c', 'd', 'A'] }, caseInsensitive: false };
	const conflict = (offset: number, column: number, raw: string, withKeyword: string) => ({
		matched: false,
		reason: 'illegal-combination',
		partName: 'the content of the list',
		expects: [{ type: 'common', value: `"${raw}" to be absent when "${withKeyword}" is present` }],
		ref: null,
		raw,
		offset,
		length: 1,
		line: 1,
		column,
	});

	test('a keyword beside a keyword it conflicts with is reported, in either order', () => {
		expect(checkList('a b', type)).toStrictEqual(conflict(2, 3, 'b', 'a'));
		expect(checkList('b a', type)).toStrictEqual(conflict(0, 1, 'b', 'a'));
	});

	test('a keyword alone or beside other keywords is not reported', () => {
		expect(checkList('a', type).matched).toBe(true);
		expect(checkList('b', type).matched).toBe(true);
		expect(checkList('b c', type).matched).toBe(true);
		expect(checkList('a d', type).matched).toBe(true);
	});

	test('any keyword of `with` is enough', () => {
		expect(checkList('d c', type)).toStrictEqual(conflict(2, 3, 'c', 'd'));
	});

	test('the keyword named is the first of `with` found in the value', () => {
		expect(checkList('d a c', type)).toStrictEqual(conflict(4, 5, 'c', 'd'));
	});

	test('the entries are checked in their order', () => {
		expect(checkList('c a b', type)).toStrictEqual(conflict(4, 5, 'b', 'a'));
	});

	test('keywords are compared ASCII case-insensitively unless the list is case-sensitive', () => {
		expect(checkList('A b', type)).toStrictEqual(conflict(2, 3, 'b', 'a'));
		// The reported token is named as the value spells it
		expect(checkList('a B', type)).toStrictEqual(conflict(2, 3, 'B', 'a'));
		expect(checkList('a b', caseSensitive)).toStrictEqual(conflict(2, 3, 'b', 'a'));
		expect(checkList('A b', caseSensitive).matched).toBe(true);
		// Only ASCII letters are folded (U+212A KELVIN SIGN is not "k")
		expect(
			checkList('\u212Aa b', {
				token: { enum: ['\u212Aa', 'b'] },
				separator: 'space',
				conflicts: [{ keyword: 'b', with: ['ka'] }],
			}).matched,
		).toBe(true);
	});

	test('a keyword does not conflict with itself', () => {
		expect(checkList('b', { ...type, conflicts: [{ keyword: 'b', with: ['b'] }] }).matched).toBe(true);
	});

	test('a comma-separated list is read the same way', () => {
		expect(
			checkList('a, b', {
				token: { enum: ['a', 'b'] },
				separator: 'comma',
				conflicts: [{ keyword: 'b', with: ['a'] }],
			}),
		).toStrictEqual(conflict(3, 4, 'b', 'a'));
	});

	test('a duplicate is reported before a conflict, and a conflict before an unknown keyword', () => {
		expect(checkList('a a b', type)).toStrictEqual({
			matched: false,
			reason: 'duplicated',
			partName: 'the content of the list',
			expects: undefined,
			ref: null,
			raw: 'a',
			offset: 2,
			length: 1,
			line: 1,
			column: 3,
		});
		expect(checkList('a b z', type)).toStrictEqual(conflict(2, 3, 'b', 'a'));
	});
});

describe('number', () => {
	const number = (min: number, max: number, offset: number, raw: string) => ({
		matched: false,
		reason: { type: 'out-of-range-length-list', gte: min, lte: max },
		partName: 'the content of the list',
		expects: undefined,
		ref: null,
		raw,
		offset,
		length: raw.length,
		line: 1,
		column: offset + 1,
	});
	const empty = (raw: string) => ({
		matched: false,
		reason: 'empty-token',
		expects: undefined,
		ref: null,
		raw,
		offset: 0,
		length: raw.length,
		line: 1,
		column: 1,
	});
	const twoToThree: List = { token: 'Number', separator: 'space', number: { min: 2, max: 3 } };

	test('the number of items is between min and max', () => {
		expect(checkList('1', twoToThree)).toStrictEqual(number(2, 3, 0, '1'));
		expect(checkList('1 2', twoToThree)).toStrictEqual({ matched: true });
		expect(checkList('1 2 3', twoToThree)).toStrictEqual({ matched: true });
		expect(checkList('1 2 3 4', twoToThree)).toStrictEqual(number(2, 3, 6, '4'));
		expect(checkList('1 2 3 4 5', twoToThree)).toStrictEqual(number(2, 3, 6, '4'));
	});

	test('the white space around the items is no item', () => {
		expect(checkList('  1  2  ', twoToThree)).toStrictEqual({ matched: true });
		expect(checkList(' 1 ', twoToThree)).toStrictEqual(number(2, 3, 0, ' 1 '));
	});

	test('the commas are no items', () => {
		const type: List = { ...twoToThree, separator: 'comma' };
		expect(checkList('1,2', type)).toStrictEqual({ matched: true });
		expect(checkList('1, 2, 3', type)).toStrictEqual({ matched: true });
		expect(checkList('1', type)).toStrictEqual(number(2, 3, 0, '1'));
		expect(checkList('1, 2, 3, 4', type)).toStrictEqual(number(2, 3, 9, '4'));
	});

	test.each(['', '  '])('an empty list has no item: "%s"', value => {
		expect(checkList(value, twoToThree)).toStrictEqual(empty(value));
		expect(checkList(value, { ...twoToThree, number: 'oneOrMore' })).toStrictEqual(empty(value));
		expect(checkList(value, { ...twoToThree, number: 'zeroOrMore' })).toStrictEqual({ matched: true });
		expect(checkList(value, { ...twoToThree, number: { min: 0, max: 1 } })).toStrictEqual({ matched: true });
	});

	test('allowEmpty that is given decides for an empty list', () => {
		expect(checkList('', { ...twoToThree, allowEmpty: true })).toStrictEqual({ matched: true });
		expect(checkList('1', { ...twoToThree, allowEmpty: true })).toStrictEqual(number(2, 3, 0, '1'));
		expect(checkList('', { ...twoToThree, number: 'oneOrMore', allowEmpty: true })).toStrictEqual({
			matched: true,
		});
		expect(checkList('', { ...twoToThree, number: { min: 0, max: 1 }, allowEmpty: false })).toStrictEqual(
			empty(''),
		);
	});

	test('no number of items is too many without a max', () => {
		expect(checkList('1 2 3 4 5', { ...twoToThree, number: 'oneOrMore' })).toStrictEqual({ matched: true });
		expect(checkList('1 2 3 4 5', { ...twoToThree, number: 'zeroOrMore' })).toStrictEqual({ matched: true });
	});

	test('a duplicate is reported before the number, and the number before an item of another type', () => {
		expect(checkList('1 1 2 3', { ...twoToThree, unique: true })).toStrictEqual({
			matched: false,
			reason: 'duplicated',
			partName: 'the content of the list',
			expects: undefined,
			ref: null,
			raw: '1',
			offset: 2,
			length: 1,
			line: 1,
			column: 3,
		});
		expect(checkList('1 2 3 foo', twoToThree)).toStrictEqual(number(2, 3, 6, 'foo'));
	});
});
