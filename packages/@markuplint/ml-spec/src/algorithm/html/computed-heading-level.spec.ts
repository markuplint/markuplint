import {
	createJSDOMElement,
	markAttrAsDynamic,
	markElementAsMayHaveUnknownAttribute,
	markTreeAsFragment,
	markTreeAsTemplateContent,
} from '@markuplint/test-tools';
import { describe, expect, test } from 'vitest';

import {
	getComputedHeadingLevel,
	getComputedHeadingOffset,
	getPossibleHeadingLevelPairs,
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

describe('an offset that the markup does not tell', () => {
	const dynamic = markAttrAsDynamic;

	test('an ancestor that may set any attribute gives every offset', () => {
		const h2 = createJSDOMElement('<section><h2></h2></section>', 'h2');
		markElementAsMayHaveUnknownAttribute(h2.parentElement!);
		expect(getPossibleHeadingLevels(h2)).toStrictEqual([2, 3, 4, 5, 6, 7, 8, 9]);
	});

	test('an ancestor that may set another attribute only gives none', () => {
		const h2 = createJSDOMElement('<section><h2></h2></section>', 'h2');
		markElementAsMayHaveUnknownAttribute(h2.parentElement!, ['class']);
		expect(getPossibleHeadingLevels(h2)).toStrictEqual([2]);
	});

	test('the heading itself may set the offset', () => {
		const h2 = createJSDOMElement('<h2></h2>');
		markElementAsMayHaveUnknownAttribute(h2);
		expect(getPossibleHeadingLevels(h2)).toStrictEqual([2, 3, 4, 5, 6, 7, 8, 9]);
	});

	test('a written offset that the ancestor may override is not known', () => {
		const h1 = createJSDOMElement('<section headingoffset=1><h1></h1></section>', 'h1');
		markElementAsMayHaveUnknownAttribute(h1.parentElement!, ['headingoffset']);
		expect(getPossibleHeadingLevels(h1)).toStrictEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
	});

	test('an ancestor that may set headingreset may stop the walk', () => {
		const h1 = createJSDOMElement('<div headingoffset=3><section><h1></h1></section></div>', 'h1');
		markElementAsMayHaveUnknownAttribute(h1.parentElement!, ['headingreset']);
		expect(getPossibleHeadingLevels(h1)).toStrictEqual([1, 4]);
	});

	test('the top of a fragment gives every offset', () => {
		const h2 = createJSDOMElement('<h2></h2>');
		markTreeAsFragment(h2);
		expect(getPossibleHeadingLevels(h2)).toStrictEqual([2, 3, 4, 5, 6, 7, 8, 9]);
	});

	test('a known headingreset stops the walk before the top of a fragment', () => {
		const h2 = createJSDOMElement('<section headingreset><h2></h2></section>', 'h2');
		markTreeAsFragment(h2);
		expect(getPossibleHeadingLevels(h2)).toStrictEqual([2]);
	});

	test('a fragment read as a document of its own has no offset from outside', () => {
		const h2 = createJSDOMElement('<h2></h2>');
		markTreeAsFragment(h2);
		expect(getPossibleHeadingLevels(h2, { fragmentAsDocument: true })).toStrictEqual([2]);
	});

	test('a tree that is not a fragment has no offset from outside', () => {
		const h2 = createJSDOMElement('<h2></h2>');
		expect(getPossibleHeadingLevels(h2)).toStrictEqual([2]);
	});

	test('the content of a template element gives every offset', () => {
		const h2 = createJSDOMElement('<h2></h2>');
		markTreeAsTemplateContent(h2);
		expect(getPossibleHeadingLevels(h2)).toStrictEqual([2, 3, 4, 5, 6, 7, 8, 9]);
	});

	test('the content of a template element read as a document of its own has no offset from outside', () => {
		const h2 = createJSDOMElement('<h2></h2>');
		markTreeAsTemplateContent(h2);
		expect(getPossibleHeadingLevels(h2, { fragmentAsDocument: true })).toStrictEqual([2]);
	});

	describe('getPossibleHeadingLevelPairs', () => {
		const pairs = (lead: Element, heading: Element, options?: { fragmentAsDocument?: boolean }) =>
			getPossibleHeadingLevelPairs(lead, heading, options)?.map(([a, b]) => `${a}:${b}`);

		test('is null when one of them is not a heading', () => {
			const root = createJSDOMElement('<div><div></div><h2></h2></div>');
			expect(getPossibleHeadingLevelPairs(root.querySelector('div')!, root.querySelector('h2')!)).toBeNull();
		});

		test('known levels give one pair', () => {
			const root = createJSDOMElement('<section headingoffset=1><h1></h1><h3></h3></section>');
			expect(pairs(root.querySelector('h1')!, root.querySelector('h3')!)).toStrictEqual(['2:4']);
		});

		test('an unknown offset that both share is taken out', () => {
			const root = createJSDOMElement('<section><h1></h1><h3></h3></section>');
			markElementAsMayHaveUnknownAttribute(root);
			expect(pairs(root.querySelector('h1')!, root.querySelector('h3')!)).toStrictEqual(['1:3']);
		});

		test('a dynamic offset that both share is taken out', () => {
			const root = createJSDOMElement('<section headingoffset=n><h1></h1><h3></h3></section>');
			dynamic(root, 'headingoffset');
			expect(pairs(root.querySelector('h1')!, root.querySelector('h3')!)).toStrictEqual(['1:3']);
		});

		test('the top of a fragment is shared', () => {
			const root = createJSDOMElement('<div><h1></h1><h3></h3></div>');
			markTreeAsFragment(root);
			expect(pairs(root.querySelector('h1')!, root.querySelector('h3')!)).toStrictEqual(['1:3']);
		});

		test('a known offset above the shared one adds to both', () => {
			const root = createJSDOMElement('<div headingoffset=2><section><h1></h1><h3></h3></section></div>');
			markElementAsMayHaveUnknownAttribute(root.querySelector('section')!, ['headingoffset']);
			expect(pairs(root.querySelector('h1')!, root.querySelector('h3')!)).toStrictEqual(['3:5']);
		});

		test('an unknown offset that only one of them has is not shared', () => {
			const root = createJSDOMElement('<div><h1></h1><section><h3></h3></section></div>');
			markElementAsMayHaveUnknownAttribute(root.querySelector('section')!);
			expect(pairs(root.querySelector('h1')!, root.querySelector('h3')!)).toStrictEqual([
				'1:3',
				'1:4',
				'1:5',
				'1:6',
				'1:7',
				'1:8',
				'1:9',
			]);
		});

		test('an unknown offset above only the lead is not shared when the heading has a reset', () => {
			const root = createJSDOMElement('<section><h1></h1><div headingreset><h3></h3></div></section>');
			markElementAsMayHaveUnknownAttribute(root);
			expect(pairs(root.querySelector('h1')!, root.querySelector('h3')!)).toStrictEqual([
				'1:3',
				'2:3',
				'3:3',
				'4:3',
				'5:3',
				'6:3',
				'7:3',
				'8:3',
				'9:3',
			]);
		});

		test('an unknown headingreset that both share is one fact', () => {
			const root = createJSDOMElement('<div headingoffset=3><section><h1></h1><h3></h3></section></div>');
			markElementAsMayHaveUnknownAttribute(root.querySelector('section')!, ['headingreset']);
			expect(pairs(root.querySelector('h1')!, root.querySelector('h3')!)).toStrictEqual(['1:3', '4:6']);
		});

		test('a fragment read as a document of its own has no shared offset', () => {
			const root = createJSDOMElement('<div><h1></h1><h3></h3></div>');
			markTreeAsFragment(root);
			expect(
				pairs(root.querySelector('h1')!, root.querySelector('h3')!, { fragmentAsDocument: true }),
			).toStrictEqual(['1:3']);
		});

		test('only the ancestor that both have is shared', () => {
			const root = createJSDOMElement('<div><section><h1></h1></section><h3></h3></div>');
			markElementAsMayHaveUnknownAttribute(root, ['headingoffset']);
			markElementAsMayHaveUnknownAttribute(root.querySelector('section')!, ['headingoffset']);
			expect(pairs(root.querySelector('h1')!, root.querySelector('h3')!)).toStrictEqual([
				'1:3',
				'2:3',
				'3:3',
				'4:3',
				'5:3',
				'6:3',
				'7:3',
				'8:3',
				'9:3',
			]);
		});

		test('a known headingreset at the top of the shared ancestors ends the walk of both', () => {
			const root = createJSDOMElement(
				'<div headingoffset="3" headingreset><section><h1></h1><h3></h3></section></div>',
			);
			markElementAsMayHaveUnknownAttribute(root.querySelector('section')!, ['headingoffset']);
			expect(pairs(root.querySelector('h1')!, root.querySelector('h3')!)).toStrictEqual(['4:6']);
		});

		test('an unknown headingreset between the heading and the shared ancestor leaves the shared offset independent', () => {
			const root = createJSDOMElement('<section><h1></h1><div><h3></h3></div></section>');
			markElementAsMayHaveUnknownAttribute(root, ['headingoffset']);
			markElementAsMayHaveUnknownAttribute(root.querySelector('div')!, ['headingreset']);
			expect(pairs(root.querySelector('h1')!, root.querySelector('h3')!)).toStrictEqual([
				'1:3',
				'2:3',
				'3:3',
				'4:3',
				'5:3',
				'6:3',
				'7:3',
				'8:3',
				'9:3',
			]);
		});

		test('a known offset of 8 above the shared one makes both level 9', () => {
			const root = createJSDOMElement('<section headingoffset="8"><div><h1></h1><h3></h3></div></section>');
			markElementAsMayHaveUnknownAttribute(root.querySelector('div')!, ['headingoffset']);
			expect(pairs(root.querySelector('h1')!, root.querySelector('h3')!)).toStrictEqual(['9:9']);
		});
	});
});
