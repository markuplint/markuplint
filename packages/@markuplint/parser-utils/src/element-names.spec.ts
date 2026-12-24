import { readFileSync } from 'node:fs';

import { describe, expect, test } from 'vitest';

import { isElementName } from './element-names.js';

describe('isElementName', () => {
	test('knows every element that the spec data has', () => {
		const { specs } = JSON.parse(readFileSync(new URL('../../html-spec/index.json', import.meta.url), 'utf8')) as {
			readonly specs: readonly { readonly name: string }[];
		};
		const names = specs.map(({ name }) => name.replace(/^(?:svg|mml):/, ''));
		expect(names.length).toBeGreaterThan(200);
		expect(names.filter(name => !isElementName(name))).toStrictEqual([]);
	});

	test.each(['li', 'LI', 'h1', 'foreignObject', 'my-element', 'mtable'])(
		'is true for the name of an element: %s',
		name => {
			expect(isElementName(name)).toBe(true);
		},
	);

	test.each(['', 'h', 't', 'my-', 'my', 'x', 'constructor'])('is false for what is only a part of one: %j', name => {
		expect(isElementName(name)).toBe(false);
	});
});
