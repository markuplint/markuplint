import type { PermittedContentPattern } from '@markuplint/ml-spec';

import { describe, expect, test } from 'vitest';

import { flattenTransparent } from './flatten-transparent.js';

type Contents = PermittedContentPattern[];

const a: PermittedContentPattern = { transparent: ':not(a)' };
const b: PermittedContentPattern = { transparent: ':not(b)' };
const i: PermittedContentPattern = { require: 'i' };
const u: PermittedContentPattern = { optional: 'u' };

describe('flattenTransparent', () => {
	test.each<[string, Contents]>([
		['no entry', [i, { choice: [[i], [u]] }]],
		['an entry at the top', [i, a]],
		['an entry in a group that may repeat', [{ zeroOrMore: [a] }, { require: [b], max: 2 }]],
	])('the model itself is given back: %s', (_, contents) => {
		const models = flattenTransparent(contents);
		expect(models).toHaveLength(1);
		expect(models[0]).toBe(contents);
	});

	test.each<[string, Contents, Contents[]]>([
		[
			'a choice',
			[i, { choice: [[a], [i]] }, u],
			[
				[i, a, u],
				[i, i, u],
			],
		],
		['a choice in a choice', [{ choice: [[{ choice: [[a], [u]] }], [i]] }], [[a], [u], [i]]],
		['a choice without the entry stays', [{ choice: [[i], [u]] }, { require: [a] }], [[{ choice: [[i], [u]] }, a]]],
		['a group', [{ require: [i, a] }], [[i, a]]],
		['a group that may be left out', [{ optional: [a] }], [[a], []]],
		['two entries, one after the other', [{ require: [a] }, b, i], [[{ transparent: ':not(a), :not(b)' }, i]]],
		['two entries with another between them', [{ require: [a] }, i, b], [[a, i, b]]],
		[
			'two entries of a choice and of the top',
			[{ choice: [[a], [i]] }, b],
			[[{ transparent: ':not(a), :not(b)' }], [i, b]],
		],
	])('%s', (_, contents, expected) => {
		expect(flattenTransparent(contents)).toStrictEqual(expected);
	});

	test('the models are the same objects each time', () => {
		const contents: Contents = [{ choice: [[a], [i]] }];
		expect(flattenTransparent(contents)).toBe(flattenTransparent(contents));
	});

	test('a model that stands for too many stays as it is', () => {
		const choices = (count: number): Contents => Array.from({ length: count }, () => ({ choice: [[a], [i]] }));
		expect(flattenTransparent(choices(6))).toHaveLength(64);
		const contents = choices(7);
		expect(flattenTransparent(contents)).toStrictEqual([contents]);
		expect(flattenTransparent(choices(40))).toHaveLength(1);
	});
});
