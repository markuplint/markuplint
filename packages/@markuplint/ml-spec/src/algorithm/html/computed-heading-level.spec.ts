import { createJSDOMElement, markAttrAsDynamic } from '@markuplint/test-tools';
import { describe, expect, test } from 'vitest';

import {
	getComputedHeadingLevel,
	getComputedHeadingOffset,
	getPossibleHeadingLevels,
} from './computed-heading-level.js';

describe('getComputedHeadingOffset', () => {
	test('is 0 when no ancestor has headingoffset', () => {
		const h1 = createJSDOMElement('<div><h1></h1></div>', 'h1');
		expect(getComputedHeadingOffset(h1)).toBe(0);
	});

	test('accumulates headingoffset from inclusive ancestors', () => {
		const h1 = createJSDOMElement('<section headingoffset="2"><h1></h1></section>', 'h1');
		expect(getComputedHeadingOffset(h1)).toBe(2);
	});

	test('includes the heading element own headingoffset', () => {
		const h1 = createJSDOMElement('<h1 headingoffset="1"></h1>');
		expect(getComputedHeadingOffset(h1)).toBe(1);
	});

	test('sums nested offsets', () => {
		const h1 = createJSDOMElement(
			'<div headingoffset="1"><section headingoffset="2"><h1></h1></section></div>',
			'h1',
		);
		expect(getComputedHeadingOffset(h1)).toBe(3);
	});

	test('stops after processing an ancestor with headingreset', () => {
		const h1 = createJSDOMElement(
			'<div headingoffset="3"><section headingreset headingoffset="1"><h1></h1></section></div>',
			'h1',
		);
		expect(getComputedHeadingOffset(h1)).toBe(1);
	});

	test('treats a parse failure of headingoffset as zero', () => {
		const h1 = createJSDOMElement('<section headingoffset="abc"><h1></h1></section>', 'h1');
		expect(getComputedHeadingOffset(h1)).toBe(0);
	});

	test('treats a missing headingoffset value as zero contribution', () => {
		const h1 = createJSDOMElement('<section headingoffset><h1></h1></section>', 'h1');
		expect(getComputedHeadingOffset(h1)).toBe(0);
	});

	test('crosses from a shadow root to its host', () => {
		const host = createJSDOMElement('<div headingoffset="2"></div>');
		const shadowRoot = host.attachShadow({ mode: 'open' });
		const h1 = host.ownerDocument.createElement('h1');
		shadowRoot.append(h1);
		expect(getComputedHeadingOffset(h1)).toBe(2);
	});

	test('does not leave the content of a template into the host tree', () => {
		const template = createJSDOMElement(
			'<div headingoffset="4"><template><h1></h1></template></div>',
			'template',
		) as HTMLTemplateElement;
		const h1 = template.content.querySelector('h1');
		expect(h1).not.toBeNull();
		expect(getComputedHeadingOffset(h1!)).toBe(0);
	});

	test('ignores headingoffset on a non-HTML ancestor', () => {
		const h1 = createJSDOMElement(
			'<section headingoffset="1"><svg headingoffset="4"><foreignObject><h1></h1></foreignObject></svg></section>',
			'h1',
		);
		expect(getComputedHeadingOffset(h1)).toBe(1);
	});

	test('headingreset on the heading itself stops outer offsets', () => {
		const h1 = createJSDOMElement('<div headingoffset="5"><h1 headingreset></h1></div>', 'h1');
		expect(getComputedHeadingOffset(h1)).toBe(0);
	});

	test('author-range overflow still adds when parsing succeeds', () => {
		const h1 = createJSDOMElement('<div headingoffset="100"><h1></h1></div>', 'h1');
		expect(getComputedHeadingOffset(h1)).toBe(100);
	});
});

describe('getComputedHeadingLevel', () => {
	test('is the native rank when there is no offset', () => {
		expect(getComputedHeadingLevel(createJSDOMElement('<h3></h3>'))).toBe(3);
	});

	test('adds the computed offset to the native rank', () => {
		const h1 = createJSDOMElement('<section headingoffset="2"><h1></h1></section>', 'h1');
		expect(getComputedHeadingLevel(h1)).toBe(3);
	});

	test('adds the heading own offset', () => {
		expect(getComputedHeadingLevel(createJSDOMElement('<h1 headingoffset="1"></h1>'))).toBe(2);
	});

	test('caps the result at 9', () => {
		const h6 = createJSDOMElement('<div headingoffset="8"><h6></h6></div>', 'h6');
		expect(getComputedHeadingLevel(h6)).toBe(9);
	});

	test('caps author-range overflow at 9', () => {
		const h1 = createJSDOMElement('<div headingoffset="100"><h1></h1></div>', 'h1');
		expect(getComputedHeadingLevel(h1)).toBe(9);
	});

	test('headingreset on the heading itself keeps the native rank', () => {
		const h1 = createJSDOMElement('<div headingoffset="5"><h1 headingreset></h1></div>', 'h1');
		expect(getComputedHeadingLevel(h1)).toBe(1);
	});

	test('returns null for a non-heading element', () => {
		expect(getComputedHeadingLevel(createJSDOMElement('<section></section>'))).toBeNull();
	});

	test('does not take aria-level as an input', () => {
		expect(getComputedHeadingLevel(createJSDOMElement('<h1 aria-level="5"></h1>'))).toBe(1);
	});

	test('returns null for an element whose local name is a key of the object prototype', () => {
		expect(getComputedHeadingLevel(createJSDOMElement('<constructor></constructor>'))).toBeNull();
		// A name the HTML parser cannot give (it folds the case), passed as an element of its own
		const proto = {
			localName: '__proto__',
			namespaceURI: 'http://www.w3.org/1999/xhtml',
			parentElement: null,
			getAttribute: () => null,
			hasAttribute: () => false,
		};
		expect(getComputedHeadingLevel(proto)).toBeNull();
	});
});

describe('getPossibleHeadingLevels', () => {
	const dynamic = markAttrAsDynamic;
	const range = (from: number) => Array.from({ length: 10 - from }, (_, i) => from + i);

	test('is the computed heading level alone when every value is known', () => {
		const h2 = createJSDOMElement(
			'<div headingoffset="1"><section headingreset headingoffset="2"><h2></h2></section></div>',
			'h2',
		);
		// 2 of the rank and 2 of the reset section; the offset above the reset is not counted
		expect(getPossibleHeadingLevels(h2)).toStrictEqual([4]);
	});

	test('is null for an element that is not an HTML h1-h6', () => {
		expect(getPossibleHeadingLevels(createJSDOMElement('<p></p>'))).toBeNull();
	});

	test('a dynamic headingoffset may give any offset, so the level is from the rank to 9', () => {
		const h3 = createJSDOMElement('<section headingoffset="n"><h3></h3></section>', 'h3');
		dynamic(h3.parentElement!, 'headingoffset');
		expect(getPossibleHeadingLevels(h3)).toStrictEqual(range(3));
		// The algorithm of the HTML Standard as the markup is written: the text of the code is not a number
		expect(getComputedHeadingLevel(h3)).toBe(3);
	});

	test('a known offset above a dynamic one raises the lowest level', () => {
		const h2 = createJSDOMElement(
			'<div headingoffset="1"><section headingoffset="n"><h2></h2></section></div>',
			'h2',
		);
		dynamic(h2.parentElement!, 'headingoffset');
		expect(getPossibleHeadingLevels(h2)).toStrictEqual(range(3));
	});

	test('a dynamic headingoffset on the heading itself', () => {
		const h2 = createJSDOMElement('<h2 headingoffset="n"></h2>');
		dynamic(h2, 'headingoffset');
		expect(getPossibleHeadingLevels(h2)).toStrictEqual(range(2));
	});

	test('a dynamic headingreset gives the levels with and without the reset', () => {
		const h1 = createJSDOMElement(
			'<div headingoffset="1"><section headingreset="c"><h1></h1></section></div>',
			'h1',
		);
		dynamic(h1.parentElement!, 'headingreset');
		expect(getPossibleHeadingLevels(h1)).toStrictEqual([1, 2]);
	});

	test('a dynamic headingreset with no offset above it leaves the level known', () => {
		const h1 = createJSDOMElement('<div><section headingreset="c"><h1></h1></section></div>', 'h1');
		dynamic(h1.parentElement!, 'headingreset');
		expect(getPossibleHeadingLevels(h1)).toStrictEqual([1]);
	});

	test('a known headingreset below a dynamic headingoffset stops the walk before it', () => {
		const h1 = createJSDOMElement('<div headingoffset="n"><section headingreset><h1></h1></section></div>', 'h1');
		dynamic(h1.parentElement!.parentElement!, 'headingoffset');
		expect(getPossibleHeadingLevels(h1)).toStrictEqual([1]);
	});

	test('a dynamic headingoffset on the host of a shadow root', () => {
		const host = createJSDOMElement('<div headingoffset="n"></div>');
		dynamic(host, 'headingoffset');
		const h4 = host.ownerDocument.createElement('h4');
		host.attachShadow({ mode: 'open' }).append(h4);
		expect(getPossibleHeadingLevels(h4)).toStrictEqual(range(4));
	});

	test('an attribute of an element that is not in the HTML namespace is not read, whether its value is known or not', () => {
		const h1 = createJSDOMElement('<h1></h1>');
		const svg = h1.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'g');
		svg.setAttribute('headingoffset', 'n');
		dynamic(svg, 'headingoffset');
		svg.append(h1);
		expect(getPossibleHeadingLevels(h1)).toStrictEqual([1]);
	});

	test('a dynamic headingoffset and a dynamic headingreset on the same element', () => {
		const h1 = createJSDOMElement(
			'<div headingoffset="2"><section headingreset="c" headingoffset="n"><h1></h1></section></div>',
			'h1',
		);
		dynamic(h1.parentElement!, 'headingreset');
		dynamic(h1.parentElement!, 'headingoffset');
		expect(getPossibleHeadingLevels(h1)).toStrictEqual(range(1));
	});

	test('a known offset that alone gives level 9 leaves no other level', () => {
		const h1 = createJSDOMElement(
			'<div headingoffset="20"><section headingoffset="n"><h1></h1></section></div>',
			'h1',
		);
		dynamic(h1.parentElement!, 'headingoffset');
		expect(getPossibleHeadingLevels(h1)).toStrictEqual([9]);
	});

	test('the levels of an h6 under a dynamic offset stop at 9', () => {
		const h6 = createJSDOMElement('<section headingoffset="n"><h6></h6></section>', 'h6');
		dynamic(h6.parentElement!, 'headingoffset');
		expect(getPossibleHeadingLevels(h6)).toStrictEqual([6, 7, 8, 9]);
	});
});
