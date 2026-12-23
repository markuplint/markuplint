import { test, expect } from 'vitest';

import { Token, TokenCollection } from './index.js';
test('parse', () => {
	expect(new TokenCollection(' a  b   c    ').toJSON()).toStrictEqual([
		{
			offset: 0,
			type: 13,
			value: ' ',
		},
		{
			offset: 1,
			type: 1,
			value: 'a',
		},
		{
			offset: 2,
			type: 13,
			value: '  ',
		},
		{
			offset: 4,
			type: 1,
			value: 'b',
		},
		{
			offset: 5,
			type: 13,
			value: '   ',
		},
		{
			offset: 8,
			type: 1,
			value: 'c',
		},
		{
			offset: 9,
			type: 13,
			value: '    ',
		},
	]);
});

test('parse comma separator', () => {
	expect(new TokenCollection('a,, ,b,cde', { separator: 'comma' }).toJSON()).toStrictEqual([
		{
			offset: 0,
			type: 1,
			value: 'a',
		},
		{
			offset: 1,
			type: 18,
			value: ',',
		},
		{
			offset: 2,
			type: 18,
			value: ',',
		},
		{
			offset: 3,
			type: 13,
			value: ' ',
		},
		{
			offset: 4,
			type: 18,
			value: ',',
		},
		{
			offset: 5,
			type: 1,
			value: 'b',
		},
		{
			offset: 6,
			type: 18,
			value: ',',
		},
		{
			offset: 7,
			type: 1,
			value: 'cde',
		},
	]);
});

test('A comma is an ident if the comma is not a separator', () => {
	expect(new TokenCollection('a ,cde , f').toJSON()).toStrictEqual([
		{
			offset: 0,
			type: 1,
			value: 'a',
		},
		{
			offset: 1,
			type: 13,
			value: ' ',
		},
		{
			offset: 2,
			type: 1,
			value: ',cde',
		},
		{
			offset: 6,
			type: 13,
			value: ' ',
		},
		{
			offset: 7,
			type: 1,
			value: ',',
		},
		{
			offset: 8,
			type: 13,
			value: ' ',
		},
		{
			offset: 9,
			type: 1,
			value: 'f',
		},
	]);
});

test('getConsecutiveToken', () => {
	expect(new TokenCollection('a,b,c', { separator: 'comma' }).getConsecutiveToken(Token.Comma)).toBeFalsy();
	expect(new TokenCollection('a,,b', { separator: 'comma' }).getConsecutiveToken(Token.Comma)).toBeTruthy();
	expect(new TokenCollection('a,,b', { separator: 'comma' }).getConsecutiveToken(Token.Comma)?.offset).toBe(2);
});

test('fromPatterns', () => {
	const patterns = [/\+|-/, /\d{2}/, /:?/, /\d{2}/];
	expect(TokenCollection.fromPatterns('+00:00', patterns).map(t => t.value)).toStrictEqual(['+', '00', ':', '00']);
	expect(TokenCollection.fromPatterns('+0000', patterns).map(t => t.value)).toStrictEqual(['+', '00', '', '00']);
	expect(TokenCollection.fromPatterns('+00/00', patterns).map(t => t.value)).toStrictEqual([
		'+',
		'00',
		'',
		'',
		'/00',
	]);
});

test('fromPatterns takes a match that is not at the start for no match', () => {
	// The text before the match belongs to no pattern, so the rest is one token
	expect(TokenCollection.fromPatterns('ab12', [/\d+/]).map(t => [t.offset, t.value])).toStrictEqual([
		[0, ''],
		[0, 'ab12'],
	]);
	expect(TokenCollection.fromPatterns('1x2y', [/\d+/, /y/]).map(t => [t.offset, t.value])).toStrictEqual([
		[0, '1'],
		[1, ''],
		[1, 'x2y'],
	]);
	// A pattern after it is matched with the same rest
	expect(TokenCollection.fromPatterns('ab12', [/\d+/, /[a-z]+/]).map(t => [t.offset, t.value])).toStrictEqual([
		[0, ''],
		[0, 'ab'],
		[2, '12'],
	]);
	expect(
		TokenCollection.fromPatterns('1wxy2d', [/\d+/, /[a-z](?=\d|$)/], { repeat: true }).map(t => [
			t.offset,
			t.value,
		]),
	).toStrictEqual([
		[0, '1'],
		[1, ''],
		[1, 'wxy2d'],
	]);
});
