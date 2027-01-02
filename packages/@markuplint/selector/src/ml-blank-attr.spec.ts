import specs from '@markuplint/html-spec';
import { createJSDOMElement } from '@markuplint/test-tools';
import { describe, expect, test } from 'vitest';

import { createSelector } from './create-selector.js';
import { InvalidSelectorError } from './invalid-selector-error.js';
import { Selector } from './selector.js';

function matches(html: string, selector = ':ml-blank-attr(alt)', withSpecs = true) {
	return createSelector(selector, withSpecs ? specs : undefined).match(createJSDOMElement(html)) !== false;
}

describe(':ml-blank-attr()', () => {
	test.each(['<img alt="">', '<img alt>', '<img alt="  ">', '<img alt="&#9;&#10;&#12;&#13;&#32;">'])(
		'matches a value that holds ASCII white space alone: %s',
		html => {
			expect(matches(html)).toBe(true);
		},
	);

	test.each(['<img>', '<img alt="a">', '<img alt="  a  ">', '<img alt="&nbsp;">', '<img alt="&#x3000;">'])(
		'does not match an absent attribute or a value that holds a character: %s',
		html => {
			expect(matches(html)).toBe(false);
		},
	);

	test('compares the attribute name of an HTML element as ASCII case-insensitive', () => {
		expect(matches('<img alt=" ">', ':ml-blank-attr(ALT)')).toBe(true);
	});

	test('needs no spec', () => {
		expect(matches('<img alt=" ">', 'img:ml-blank-attr(alt)', false)).toBe(true);
	});

	test.each([
		':ml-blank-attr',
		':ml-blank-attr()',
		':ml-blank-attr(alt, title)',
		':ml-blank-attr([alt])',
		':ml-blank-attr(a b)',
		':ml-blank-attr(alt i)',
		':ml-blank-attr(alt s)',
		':ml-blank-attr(alt="")',
	])('rejects an argument that is not one attribute name: %s', selector => {
		expect(() => createSelector(selector)).toThrow(InvalidSelectorError);
	});

	test.each([
		['a value known only when it is rendered', { value: 'x', dynamicValue: true }, false, 'unknown'],
		[
			'no known part holds a character',
			{ value: 'x', dynamicValue: true, knownTexts: [' ', ''] },
			false,
			'unknown',
		],
		['a known part holds a character', { value: 'x', dynamicValue: true, knownTexts: [' ', 'a'] }, false, false],
		['a blank value that code may override', { value: ' ' }, true, 'unknown'],
		['no attribute, which code may set', null, true, 'unknown'],
		['a blank value that code cannot override', { value: ' ' }, false, true],
	] as const)('is decided as far as the markup tells: %s', (_, attribute, mayBeSetByCode, expected) => {
		const el = {
			nodeType: 1,
			nodeName: 'IMG',
			localName: 'img',
			id: '',
			namespaceURI: 'http://www.w3.org/1999/xhtml',
			classList: { contains: () => false },
			parentNode: null,
			parentElement: null,
			previousElementSibling: null,
			nextElementSibling: null,
			children: [],
			attributes: attribute ? [{ localName: 'alt', namespaceURI: null, ...attribute }] : [],
			attributeMayBeSetByCode: () => mayBeSetByCode,
		} as never;
		const result = new Selector(':ml-blank-attr(alt)').matchWithUnknown(el);
		expect(result === false ? false : typeof result === 'object' && 'unknown' in result ? 'unknown' : true).toBe(
			expected,
		);
	});
});
