import type { MLElement } from '../../ml-dom/node/element.js';

import { describe, expect, test } from 'vitest';

import { elementOf } from '../element-of.js';

import {
	getComputedHeadingLevel,
	getComputedHeadingOffset,
	getPossibleHeadingLevelPairs,
	getPossibleHeadingLevels,
} from '@markuplint/ml-spec';

function must<T>(value: T | null | undefined): T {
	if (value == null) {
		throw new Error('The value is missing');
	}
	return value;
}

/**
 * An element of a document that is not a fragment (`<!doctype html>`), so the walk has nothing above its top.
 * Without a selector, the first element of the body.
 */
function doc(html: string, selector = 'body > *') {
	return elementOf(`<!doctype html>${html}`, selector);
}

/**
 * An element of a JSX file, for a value known only at run time (`headingoffset={n}`) and an attribute that code may
 * set (`{...props}`). A JSX file is a part of a page (`MLDocument#isFragment`), so the markup is put in an element
 * with a known `headingreset`: the walk stops there, and nothing above adds an offset, as in a document. Without a
 * selector, the first element of the markup.
 */
async function jsx(html: string, selector?: string) {
	const wrapper = elementOf(`<div headingreset>${html}</div>`, undefined, {
		parser: (await import('@markuplint/jsx-parser')).parser,
	});
	return selector ? must(wrapper.querySelector(selector)) : must(wrapper.childElements[0]);
}

/**
 * The first element in the trees of the element, its shadow roots included.
 */
function deep(el: MLElement<any, any>, selector: string) {
	return must(el.deepQuerySelectorAll(selector)[0]);
}

describe('getComputedHeadingOffset', () => {
	test('is 0 when no ancestor has headingoffset', () => {
		const h1 = doc('<div><h1></h1></div>', 'h1');
		expect(getComputedHeadingOffset(h1)).toBe(0);
	});

	test('accumulates headingoffset from inclusive ancestors', () => {
		const h1 = doc('<section headingoffset="2"><h1></h1></section>', 'h1');
		expect(getComputedHeadingOffset(h1)).toBe(2);
	});

	test('includes the heading element own headingoffset', () => {
		const h1 = doc('<h1 headingoffset="1"></h1>', 'h1');
		expect(getComputedHeadingOffset(h1)).toBe(1);
	});

	test('sums nested offsets', () => {
		const h1 = doc('<div headingoffset="1"><section headingoffset="2"><h1></h1></section></div>', 'h1');
		expect(getComputedHeadingOffset(h1)).toBe(3);
	});

	test('stops after processing an ancestor with headingreset', () => {
		const h1 = doc(
			'<div headingoffset="3"><section headingreset headingoffset="1"><h1></h1></section></div>',
			'h1',
		);
		expect(getComputedHeadingOffset(h1)).toBe(1);
	});

	test('treats a parse failure of headingoffset as zero', () => {
		const h1 = doc('<section headingoffset="abc"><h1></h1></section>', 'h1');
		expect(getComputedHeadingOffset(h1)).toBe(0);
	});

	test('treats a missing headingoffset value as zero contribution', () => {
		const h1 = doc('<section headingoffset><h1></h1></section>', 'h1');
		expect(getComputedHeadingOffset(h1)).toBe(0);
	});

	test('crosses from a shadow root to its host', () => {
		const host = doc('<div headingoffset="2"><template shadowrootmode="open"><h1></h1></template></div>', 'div');
		const h1 = deep(host, 'h1');
		expect(getComputedHeadingOffset(h1)).toBe(2);
	});

	test('does not leave the content of a template into the host tree', () => {
		const template = doc('<div headingoffset="4"><template><h1></h1></template></div>', 'template');
		const h1 = must(template.content).querySelector('h1');
		expect(h1).not.toBeNull();
		expect(getComputedHeadingOffset(h1!)).toBe(0);
	});

	test('ignores headingoffset on a non-HTML ancestor', () => {
		const h1 = doc(
			'<section headingoffset="1"><svg headingoffset="4"><foreignObject><h1></h1></foreignObject></svg></section>',
			'h1',
		);
		expect(getComputedHeadingOffset(h1)).toBe(1);
	});

	test('headingreset on the heading itself stops outer offsets', () => {
		const h1 = doc('<div headingoffset="5"><h1 headingreset></h1></div>', 'h1');
		expect(getComputedHeadingOffset(h1)).toBe(0);
	});

	test('author-range overflow still adds when parsing succeeds', () => {
		const h1 = doc('<div headingoffset="100"><h1></h1></div>', 'h1');
		expect(getComputedHeadingOffset(h1)).toBe(100);
	});
});

describe('getComputedHeadingLevel', () => {
	test('is the native rank when there is no offset', () => {
		expect(getComputedHeadingLevel(doc('<h3></h3>'))).toBe(3);
	});

	test('adds the computed offset to the native rank', () => {
		const h1 = doc('<section headingoffset="2"><h1></h1></section>', 'h1');
		expect(getComputedHeadingLevel(h1)).toBe(3);
	});

	test('adds the heading own offset', () => {
		expect(getComputedHeadingLevel(doc('<h1 headingoffset="1"></h1>'))).toBe(2);
	});

	test('caps the result at 9', () => {
		const h6 = doc('<div headingoffset="8"><h6></h6></div>', 'h6');
		expect(getComputedHeadingLevel(h6)).toBe(9);
	});

	test('caps author-range overflow at 9', () => {
		const h1 = doc('<div headingoffset="100"><h1></h1></div>', 'h1');
		expect(getComputedHeadingLevel(h1)).toBe(9);
	});

	test('headingreset on the heading itself keeps the native rank', () => {
		const h1 = doc('<div headingoffset="5"><h1 headingreset></h1></div>', 'h1');
		expect(getComputedHeadingLevel(h1)).toBe(1);
	});

	test('returns null for a non-heading element', () => {
		expect(getComputedHeadingLevel(doc('<section></section>'))).toBeNull();
	});

	test('does not take aria-level as an input', () => {
		expect(getComputedHeadingLevel(doc('<h1 aria-level="5"></h1>'))).toBe(1);
	});

	test('returns null for an element whose local name is a key of the object prototype', () => {
		expect(getComputedHeadingLevel(doc('<constructor></constructor>'))).toBeNull();
		// A name the HTML parser cannot give (it folds the case), passed as an element of its own
		const proto = {
			localName: '__proto__',
			namespaceURI: 'http://www.w3.org/1999/xhtml',
			parentElement: null,
			getAttrValue: () => null,
			hasAttr: () => false,
			getAttrNode: () => null,
			mayHaveUnknownAttribute: () => false,
			getRootNode(): unknown {
				return proto;
			},
		};
		expect(getComputedHeadingLevel(proto)).toBeNull();
	});
});

describe('getPossibleHeadingLevels', () => {
	const range = (from: number) => Array.from({ length: 10 - from }, (_, i) => from + i);

	test('is the computed heading level alone when every value is known', () => {
		const h2 = doc(
			'<div headingoffset="1"><section headingreset headingoffset="2"><h2></h2></section></div>',
			'h2',
		);
		// 2 of the rank and 2 of the reset section; the offset above the reset is not counted
		expect(getPossibleHeadingLevels(h2)).toStrictEqual([4]);
	});

	test('is null for an element that is not an HTML h1-h6', () => {
		expect(getPossibleHeadingLevels(doc('<p></p>'))).toBeNull();
	});

	test('a dynamic headingoffset may give any offset, so the level is from the rank to 9', async () => {
		const h3 = await jsx('<section headingoffset={n}><h3></h3></section>', 'h3');
		expect(getPossibleHeadingLevels(h3)).toStrictEqual(range(3));
		// The algorithm of the HTML Standard as the markup is written: the text of the code is not a number
		expect(getComputedHeadingLevel(h3)).toBe(3);
	});

	test('a known offset above a dynamic one raises the lowest level', async () => {
		const h2 = await jsx('<div headingoffset="1"><section headingoffset={n}><h2></h2></section></div>', 'h2');
		expect(getPossibleHeadingLevels(h2)).toStrictEqual(range(3));
	});

	test('a dynamic headingoffset on the heading itself', async () => {
		const h2 = await jsx('<h2 headingoffset={n}></h2>');
		expect(getPossibleHeadingLevels(h2)).toStrictEqual(range(2));
	});

	test('a dynamic headingreset gives the levels with and without the reset', async () => {
		const h1 = await jsx('<div headingoffset="1"><section headingreset={c}><h1></h1></section></div>', 'h1');
		expect(getPossibleHeadingLevels(h1)).toStrictEqual([1, 2]);
	});

	test('a dynamic headingreset with no offset above it leaves the level known', async () => {
		const h1 = await jsx('<div><section headingreset={c}><h1></h1></section></div>', 'h1');
		expect(getPossibleHeadingLevels(h1)).toStrictEqual([1]);
	});

	test('a known headingreset below a dynamic headingoffset stops the walk before it', async () => {
		const h1 = await jsx('<div headingoffset={n}><section headingreset><h1></h1></section></div>', 'h1');
		expect(getPossibleHeadingLevels(h1)).toStrictEqual([1]);
	});

	test('a dynamic headingoffset on the host of a shadow root', async () => {
		const host = await jsx('<div headingoffset={n}><template shadowrootmode="open"><h4></h4></template></div>');
		const h4 = deep(host, 'h4');
		expect(getPossibleHeadingLevels(h4)).toStrictEqual(range(4));
	});

	test('an attribute of an element that is not in the HTML namespace is not read, whether its value is known or not', async () => {
		const h1 = await jsx('<svg><g headingoffset={n}><foreignObject><h1></h1></foreignObject></g></svg>', 'h1');
		expect(getPossibleHeadingLevels(h1)).toStrictEqual([1]);
	});

	test('a dynamic headingoffset and a dynamic headingreset on the same element', async () => {
		const h1 = await jsx(
			'<div headingoffset="2"><section headingreset={c} headingoffset={n}><h1></h1></section></div>',
			'h1',
		);
		expect(getPossibleHeadingLevels(h1)).toStrictEqual(range(1));
	});

	test('a known offset that alone gives level 9 leaves no other level', async () => {
		const h1 = await jsx('<div headingoffset="20"><section headingoffset={n}><h1></h1></section></div>', 'h1');
		expect(getPossibleHeadingLevels(h1)).toStrictEqual([9]);
	});

	test('the levels of an h6 under a dynamic offset stop at 9', async () => {
		const h6 = await jsx('<section headingoffset={n}><h6></h6></section>', 'h6');
		expect(getPossibleHeadingLevels(h6)).toStrictEqual([6, 7, 8, 9]);
	});
});

/*
 * An element that code may set every attribute of is one with a spread attribute (`{...props}`). One that code may set
 * only some attributes of is one whose value of those is known only at run time (`headingoffset={n}`): what makes the
 * other attributes known on MLDOM.
 */
describe('an offset that the markup does not tell', () => {
	test('an ancestor that may set any attribute gives every offset', async () => {
		const h2 = await jsx('<section {...props}><h2></h2></section>', 'h2');
		expect(getPossibleHeadingLevels(h2)).toStrictEqual([2, 3, 4, 5, 6, 7, 8, 9]);
	});

	test('an ancestor that may set another attribute only gives none', async () => {
		const h2 = await jsx('<section class={c}><h2></h2></section>', 'h2');
		expect(getPossibleHeadingLevels(h2)).toStrictEqual([2]);
	});

	test('the heading itself may set the offset', async () => {
		const h2 = await jsx('<h2 {...props}></h2>');
		expect(getPossibleHeadingLevels(h2)).toStrictEqual([2, 3, 4, 5, 6, 7, 8, 9]);
	});

	test('a written offset that the ancestor may override is not known', async () => {
		const h1 = await jsx('<section headingoffset="1" {...props}><h1></h1></section>', 'h1');
		expect(getPossibleHeadingLevels(h1)).toStrictEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
	});

	test('an ancestor that may set headingreset may stop the walk', async () => {
		const h1 = await jsx('<div headingoffset="3"><section headingreset={c}><h1></h1></section></div>', 'h1');
		expect(getPossibleHeadingLevels(h1)).toStrictEqual([1, 4]);
	});

	test('the top of a fragment gives every offset', () => {
		const h2 = elementOf('<h2></h2>');
		expect(getPossibleHeadingLevels(h2)).toStrictEqual([2, 3, 4, 5, 6, 7, 8, 9]);
	});

	test('a known headingreset stops the walk before the top of a fragment', () => {
		const h2 = elementOf('<section headingreset><h2></h2></section>', 'h2');
		expect(getPossibleHeadingLevels(h2)).toStrictEqual([2]);
	});

	test('a fragment read as a document of its own has no offset from outside', () => {
		const h2 = elementOf('<h2></h2>');
		expect(getPossibleHeadingLevels(h2, { fragmentAsDocument: true })).toStrictEqual([2]);
	});

	test('a tree that is not a fragment has no offset from outside', () => {
		const h2 = doc('<h2></h2>');
		expect(getPossibleHeadingLevels(h2)).toStrictEqual([2]);
	});

	test('the content of a template element gives every offset', () => {
		const template = doc('<template><h2></h2></template>', 'template');
		const h2 = must(must(template.content).querySelector('h2'));
		expect(getPossibleHeadingLevels(h2)).toStrictEqual([2, 3, 4, 5, 6, 7, 8, 9]);
	});

	test('the content of a template element read as a document of its own has no offset from outside', () => {
		const template = doc('<template><h2></h2></template>', 'template');
		const h2 = must(must(template.content).querySelector('h2'));
		expect(getPossibleHeadingLevels(h2, { fragmentAsDocument: true })).toStrictEqual([2]);
	});

	describe('getPossibleHeadingLevelPairs', () => {
		const pairs = (
			lead: MLElement<any, any>,
			heading: MLElement<any, any>,
			options?: { fragmentAsDocument?: boolean },
		) => getPossibleHeadingLevelPairs(lead, heading, options)?.map(([a, b]) => `${a}:${b}`);

		test('is null when one of them is not a heading', () => {
			const root = doc('<div><div></div><h2></h2></div>');
			expect(getPossibleHeadingLevelPairs(root.querySelector('div')!, root.querySelector('h2')!)).toBeNull();
		});

		test('known levels give one pair', () => {
			const root = doc('<section headingoffset=1><h1></h1><h3></h3></section>');
			expect(pairs(root.querySelector('h1')!, root.querySelector('h3')!)).toStrictEqual(['2:4']);
		});

		test('an unknown offset that both share is taken out', async () => {
			const root = await jsx('<section {...props}><h1></h1><h3></h3></section>');
			expect(pairs(root.querySelector('h1')!, root.querySelector('h3')!)).toStrictEqual(['1:3']);
		});

		test('a dynamic offset that both share is taken out', async () => {
			const root = await jsx('<section headingoffset={n}><h1></h1><h3></h3></section>');
			expect(pairs(root.querySelector('h1')!, root.querySelector('h3')!)).toStrictEqual(['1:3']);
		});

		test('the top of a fragment is shared', () => {
			const root = elementOf('<div><h1></h1><h3></h3></div>');
			expect(pairs(root.querySelector('h1')!, root.querySelector('h3')!)).toStrictEqual(['1:3']);
		});

		test('a known offset above the shared one adds to both', async () => {
			const root = await jsx(
				'<div headingoffset="2"><section headingoffset={n}><h1></h1><h3></h3></section></div>',
			);
			expect(pairs(root.querySelector('h1')!, root.querySelector('h3')!)).toStrictEqual(['3:5']);
		});

		test('an unknown offset that only one of them has is not shared', async () => {
			const root = await jsx('<div><h1></h1><section {...props}><h3></h3></section></div>');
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

		test('an unknown offset above only the lead is not shared when the heading has a reset', async () => {
			const root = await jsx('<section {...props}><h1></h1><div headingreset><h3></h3></div></section>');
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

		test('an unknown headingreset that both share is one fact', async () => {
			const root = await jsx(
				'<div headingoffset="3"><section headingreset={c}><h1></h1><h3></h3></section></div>',
			);
			expect(pairs(root.querySelector('h1')!, root.querySelector('h3')!)).toStrictEqual(['1:3', '4:6']);
		});

		test('a fragment read as a document of its own has no shared offset', () => {
			const root = elementOf('<div><h1></h1><h3></h3></div>');
			expect(
				pairs(root.querySelector('h1')!, root.querySelector('h3')!, { fragmentAsDocument: true }),
			).toStrictEqual(['1:3']);
		});

		test('only the ancestor that both have is shared', async () => {
			const root = await jsx(
				'<div headingoffset={a}><section headingoffset={b}><h1></h1></section><h3></h3></div>',
			);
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

		test('a known headingreset at the top of the shared ancestors ends the walk of both', async () => {
			const root = await jsx(
				'<div headingoffset="3" headingreset><section headingoffset={n}><h1></h1><h3></h3></section></div>',
			);
			expect(pairs(root.querySelector('h1')!, root.querySelector('h3')!)).toStrictEqual(['4:6']);
		});

		test('an unknown headingreset between the heading and the shared ancestor leaves the shared offset independent', async () => {
			const root = await jsx(
				'<section headingoffset={n}><h1></h1><div headingreset={c}><h3></h3></div></section>',
			);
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

		test('a known offset of 8 above the shared one makes both level 9', async () => {
			const root = await jsx(
				'<section headingoffset="8"><div headingoffset={n}><h1></h1><h3></h3></div></section>',
			);
			expect(pairs(root.querySelector('h1')!, root.querySelector('h3')!)).toStrictEqual(['9:9']);
		});
	});
});
