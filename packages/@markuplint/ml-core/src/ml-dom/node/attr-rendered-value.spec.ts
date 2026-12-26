import type { MLParser } from '@markuplint/ml-ast';
import type { Pretender } from '@markuplint/ml-config';

import { parser as jsxParser } from '@markuplint/jsx-parser';
import { describe, expect, test } from 'vitest';

import { createTestDocument } from '../../test/index.js';

function altOf(source: string, parser?: MLParser, pretenders?: readonly Pretender[]) {
	const document = createTestDocument(source, {
		...(parser && { parser }),
		...(pretenders && { pretenders }),
	});
	const element = document.querySelector('img, Image')!;
	return element.getAttributeNode('alt')!;
}

describe('MLAttr#renderedValue', () => {
	test.each([
		['<img alt="ab">', [{ text: 'ab', start: 0, end: 2 }]],
		[
			'<img alt="a&amp;b">',
			[
				{ text: 'a', start: 0, end: 1 },
				{ text: '&', start: 1, end: 6 },
				{ text: 'b', start: 6, end: 7 },
			],
		],
		[
			'<img alt="&#x1F600;x">',
			[
				{ text: '\u{1F600}', start: 0, end: 9 },
				{ text: 'x', start: 9, end: 10 },
			],
		],
		['<img alt="">', []],
		['<img alt>', []],
	])('of %j is the value, piece by piece', (source, pieces) => {
		const alt = altOf(source);
		expect(alt.renderedValue).toStrictEqual(pieces);
		expect(alt.renderedValue?.map(piece => piece.text).join('')).toBe(alt.value);
	});

	test('of a string of JSX is decoded as JSX does', () => {
		expect(altOf('<img alt="a&amp;b" />', jsxParser).renderedValue).toStrictEqual([
			{ text: 'a', start: 0, end: 1 },
			{ text: '&', start: 1, end: 6 },
			{ text: 'b', start: 6, end: 7 },
		]);
	});

	test('of a literal that is written as code is one piece', () => {
		const alt = altOf('<img alt={"x y"} />', jsxParser);
		expect(alt.renderedValue).toStrictEqual([{ text: 'x y', start: 0, end: alt.valueNode!.raw.length }]);
	});

	test('of code that is not a literal is not known', () => {
		expect(altOf('<img alt={x} />', jsxParser).renderedValue).toBeNull();
	});

	test('of an attribute that a pretender makes is not in the markup', () => {
		const alt = altOf('<Image label="x" />', jsxParser, [
			{ selector: 'Image', as: { element: 'img', attrs: [{ name: 'alt', value: { fromAttr: 'label' } }] } },
		]);
		expect(alt.value).toBe('x');
		expect(alt.renderedValue).toBeNull();
	});
});
