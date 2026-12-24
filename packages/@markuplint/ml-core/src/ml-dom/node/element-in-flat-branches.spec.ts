import type { MLElement } from './element.js';

import * as ejsParser from '@markuplint/ejs-parser';
import { describe, expect, test } from 'vitest';

import { createTestDocument } from '../../test/index.js';

const IF = '<% if (a) { %>';
const ELSE = '<% } else { %>';
const END = '<% } %>';

function parse(code: string) {
	return createTestDocument(code, { parser: ejsParser });
}

function get(doc: ReturnType<typeof parse>, selector: string) {
	const el = doc.querySelector(selector);
	expect(el, selector).not.toBeNull();
	return el as MLElement<any, any>;
}

describe('a start tag in each branch', () => {
	const doc = parse(`${IF}<div id="a">${ELSE}<div id="b">${END}<p>c</p></div>`);

	test('the last one has what is after the statement, and the end tag', () => {
		const b = get(doc, '#b');
		expect([...b.children].map(child => child.localName)).toStrictEqual(['p']);
		expect([b.isCutByBranch, b.sharesEndTag, b.closeTag?.raw]).toStrictEqual([false, false, '</div>']);
		expect(b.hasMutableChildren()).toBe(false);
	});

	test('what the others have is not known', () => {
		const a = get(doc, '#a');
		expect([...a.children]).toStrictEqual([]);
		expect([a.isCutByBranch, a.sharesEndTag, a.closeTag]).toStrictEqual([true, true, null]);
		expect(a.hasMutableChildren()).toBe(true);
	});

	test('nor is what one around it has', () => {
		const nested = parse(`${IF}<div id="a"><b>${ELSE}<div><b>${END}c</b></div>`);
		const a = get(nested, '#a');
		expect([a.isCutByBranch, a.hasMutableChildren()]).toStrictEqual([true, true]);
	});
});

describe('an end tag in each branch', () => {
	const doc = parse(`<div>a${IF}</div><hr>${ELSE}</div>${END}`);

	test('the element has all of them', () => {
		const div = get(doc, 'div');
		expect(div.closeTag?.startCol).toBe(45);
		expect(div.otherCloseTags.map(tag => [tag.raw, tag.startCol])).toStrictEqual([['</div>', 21]]);
	});

	test('a place in any of them is the element', () => {
		expect(doc.searchNodeByLocation(1, 23)?.nodeName).toBe('DIV');
		expect(doc.searchNodeByLocation(1, 47)?.nodeName).toBe('DIV');
	});

	test('a walk of the end tags goes to all of them', async () => {
		const cols: number[] = [];
		await doc.walkOn(
			'ElementCloseTag',
			tag => {
				cols.push(tag.startCol);
			},
			false,
		);
		expect(cols).toStrictEqual([21, 45]);
	});
});

describe('an attribute in a branch', () => {
	const input = (attrs: string) => get(parse(`<input ${attrs}>`), 'input');

	test('some render of the element does not have it', () => {
		const el = input(`${IF} type="radio" ${ELSE} type="checkbox" ${END} name="b"`);
		expect([...el.attributes].map(attr => [attr.value, attr.isConditional])).toStrictEqual([
			['radio', true],
			['checkbox', true],
			['b', false],
		]);
	});

	test('its value is not known, and that of the others is', () => {
		const el = input(`${IF} type="radio" ${END} name="b"`);
		expect(el.attributeMayBeSetByCode('type')).toBe(true);
		expect(el.attributeMayBeSetByCode('name')).toBe(false);
		expect(el.attributeMayBeSetByCode('value')).toBe(false);
		expect(el.hasMutableAttributes()).toBe(true);
	});

	test('the branch that the element itself is in does not count', () => {
		const el = get(parse(`${IF}<input type="radio">${END}`), 'input');
		expect(el.attributes[0]?.isConditional).toBe(false);
		expect(el.attributeMayBeSetByCode('type')).toBe(false);
		expect(el.hasMutableAttributes()).toBe(false);
	});
});

test('whether the element is editable is not known when a condition has the attribute', () => {
	expect(get(parse('<div contenteditable>a</div>'), 'div').isContentEditable).toBe(true);
	expect(get(parse(`<div ${IF} contenteditable ${END}>a</div>`), 'div').isContentEditable).toBe(false);
});

test('a sibling combinator does not reach an element of another branch', () => {
	const doc = parse(`${IF}<i></i>${ELSE}<b></b>${END}<u></u>`);
	expect(get(doc, 'b').matches('i ~ b')).toBe(false);
	expect(get(doc, 'u').matches('i ~ u')).toBe(true);
	expect(get(doc, 'u').matches('b ~ u')).toBe(true);
});

test('a control has no name from the text of its label in another branch', () => {
	const doc = parse(`<label>${IF}a${ELSE}<input>b${END}</label>`);
	expect(get(doc, 'input').getAccessibleName('1.2')).toBe('b');
});
