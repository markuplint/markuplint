import type { Element } from './types.js';
import type { Token } from 'parse5';

import { defaultTreeAdapter, html, Token as Parse5Token } from 'parse5';
import { describe, expect, test } from 'vitest';

import { closeByEndTag, closeByStartTag, closeFormattingElement, findOpenElement } from './open-elements.js';

const NAMESPACES: Readonly<Record<string, html.NS>> = { svg: html.NS.SVG, math: html.NS.MATHML };

/** Makes the elements of `html ul svg:desc`, from the root */
function stack(names: string): readonly Element[] {
	return names
		.split(' ')
		.filter(Boolean)
		.map(name => {
			const [localName, prefix] = name.split(':').toReversed();
			return defaultTreeAdapter.createElement(localName!, NAMESPACES[prefix!] ?? html.NS.HTML, []);
		});
}

function namesOf(elements: readonly Element[]) {
	return elements.map(({ tagName }) => tagName).join(' ');
}

function startTag(name: string, attrs: Token.TagToken['attrs'] = []): Token.TagToken {
	return {
		type: Parse5Token.TokenType.START_TAG,
		tagName: name,
		tagID: html.getTagID(name),
		selfClosing: false,
		ackSelfClosing: false,
		attrs,
		location: null,
	};
}

describe('findOpenElement', () => {
	test.each([
		['html div p span', 'div', 1],
		['html div div', 'div', 2],
		['html div', 'section', -1],
		// "in scope"
		['html div table td', 'div', -1],
		['html div object', 'div', -1],
		['html b div', 'b', 1],
		['html b table td', 'b', -1],
		// "in list item scope", "in button scope"
		['html li ul', 'li', -1],
		['html li ol', 'li', -1],
		['html li div', 'li', 1],
		['html p button', 'p', -1],
		['html div button', 'div', 1],
		['html p ul', 'p', 1],
		// "in table scope"
		['html table tbody tr td div', 'table', 1],
		['html table tbody tr td div', 'td', 4],
		['html table tbody tr td table', 'td', -1],
		['html tr template td', 'tr', -1],
		// Any other end tag stops at a special element
		['html span b', 'span', 1],
		['html span div', 'span', -1],
		['html template div td', 'template', 1],
		// SVG and MathML
		['html svg:svg svg:g', 'SVG', 1],
		['html svg:svg svg:desc', 'svg', 1],
		['html svg:svg svg:desc div', 'div', 3],
		['html svg:svg svg:desc div', 'svg', -1],
		['html p svg:svg svg:foreignObject div', 'p', -1],
		['html p math:math math:mi', 'p', -1],
		['html p svg:svg', 'p', 1],
	])('%s: </%s>', (names, tagName, expected) => {
		expect(findOpenElement(stack(names), tagName)).toBe(expected);
	});
});

test.each([
	['html div section p', 'section', 'html div'],
	// A formatting element leaves the blocks in it open
	['html b div span', 'b', 'html div'],
	['html table td b', 'td', 'html table'],
])('`closeByEndTag`: %j without `</%s>` is %j', (openElements, tagName, expected) => {
	expect(namesOf(closeByEndTag(stack(openElements), tagName)!)).toBe(expected);
});

test.each([
	['html li ul', 'li'],
	['html b table td', 'b'],
])('`closeByEndTag`: the parser ignores the end tag in %j: `</%s>`', (openElements, tagName) => {
	expect(closeByEndTag(stack(openElements), tagName)).toBeNull();
});

describe('closeByStartTag', () => {
	const close = (names: string, tagName: string, isQuirks = false) =>
		namesOf(closeByStartTag(stack(names), startTag(tagName), isQuirks));

	test.each([
		['html div span', 'span', 'html div span'],
		['', 'p', ''],
		// p
		['html p', 'p', 'html'],
		['html p span', 'div', 'html'],
		['html p', 'hr', 'html'],
		['html p', 'span', 'html p'],
		['html p button', 'p', 'html p button'],
		['html p object', 'div', 'html p object'],
		// The formatting elements are made again
		['html p b span i', 'div', 'html b i'],
		// Headings
		['html h1', 'h2', 'html'],
		['html h1 span', 'h2', 'html h1 span'],
		['html h1 p b', 'h2', 'html b'],
		['html h1', 'div', 'html h1'],
		// Lists
		['html ul li p span', 'li', 'html ul'],
		['html ul li div', 'li', 'html ul'],
		['html ul li section', 'li', 'html ul li section'],
		['html ul li ul', 'li', 'html ul li ul'],
		['html dl dt', 'dd', 'html dl'],
		['html dl dd', 'dt', 'html dl'],
		['html dl dd', 'li', 'html dl dd'],
		['html ul li', 'dd', 'html ul li'],
		// button and select
		['html button span', 'button', 'html'],
		['html button object', 'button', 'html button object'],
		['html select optgroup option', 'select', 'html'],
		['html select option', 'input', 'html'],
		['html button', 'input', 'html button'],
		['html select optgroup option', 'option', 'html select optgroup'],
		['html select optgroup option', 'optgroup', 'html select'],
		['html select optgroup option', 'hr', 'html select'],
		['html select div option p', 'option', 'html select div'],
		['html optgroup option', 'option', 'html optgroup'],
		['html optgroup option', 'optgroup', 'html optgroup'],
		['html optgroup option', 'hr', 'html optgroup option'],
		['html option span', 'option', 'html option span'],
		// Formatting elements
		['html a span', 'a', 'html'],
		['html a span b', 'a', 'html b'],
		['html a div span', 'a', 'html div'],
		['html nobr', 'nobr', 'html'],
		['html a object', 'a', 'html a object'],
		['html b', 'b', 'html b'],
		// Ruby
		['html ruby rb', 'rt', 'html ruby'],
		['html ruby rtc rt', 'rt', 'html ruby rtc'],
		['html ruby rtc rt', 'rp', 'html ruby rtc'],
		['html ruby rtc rt', 'rb', 'html ruby'],
		['html ruby rtc rt', 'rtc', 'html ruby'],
		['html rt', 'rt', 'html rt'],
		// form
		['html form p', 'form', 'html form p'],
		['html p', 'form', 'html'],
		['html form template p', 'form', 'html form template'],
		// Tables
		['html table tbody tr td p', 'td', 'html table tbody tr'],
		['html table tbody tr td p', 'th', 'html table tbody tr'],
		['html table tbody tr td', 'tr', 'html table tbody'],
		['html table tbody tr td', 'tfoot', 'html table'],
		['html table caption p', 'tbody', 'html table'],
		['html table colgroup', 'tr', 'html table'],
		['html table colgroup', 'col', 'html table colgroup'],
		['html table colgroup', 'colgroup', 'html table'],
		['html table colgroup', 'div', 'html table'],
		['html table colgroup', 'template', 'html table colgroup'],
		['html table tbody tr td table', 'td', 'html table tbody tr td table'],
		['html div', 'td', 'html div'],
		['html template tr td', 'td', 'html template tr'],
		['html template div', 'td', 'html template div'],
		['html tr td', 'tr', 'html'],
		['html table tbody tr', 'table', 'html'],
		['html table', 'table', 'html'],
		['html table tbody tr td', 'table', 'html table tbody tr td'],
		['html table caption', 'table', 'html table caption'],
		['html table template', 'table', 'html table template'],
		// SVG and MathML
		['html svg:svg svg:g', 'div', 'html'],
		['html p svg:svg svg:g', 'a', 'html p svg g'],
		['html p svg:svg svg:foreignObject', 'div', 'html p svg foreignObject'],
		['html p math:math math:mi', 'div', 'html p math mi'],
	])('%s: <%s>', (names, tagName, expected) => {
		expect(close(names, tagName)).toBe(expected);
	});

	test('a `table` closes a `p`, but not in quirks mode', () => {
		expect(close('html p', 'table')).toBe('html');
		expect(close('html p', 'table', true)).toBe('html p');
		expect(close('html p', 'div', true)).toBe('html');
	});

	test('`font` leaves SVG only with an attribute of the HTML element', () => {
		const openElements = stack('html svg:svg');
		expect(namesOf(closeByStartTag(openElements, startTag('font'), false))).toBe('html svg');
		expect(namesOf(closeByStartTag(openElements, startTag('font', [{ name: 'color', value: 'red' }]), false))).toBe(
			'html',
		);
	});
});

test.each([
	['html b', 'html'],
	['html b span', 'html'],
	['html b i span', 'html i'],
	['html b span div span p i', 'html div p i'],
])('closeFormattingElement: the first `b` of %s', (names, expected) => {
	expect(namesOf(closeFormattingElement(stack(names), 1))).toBe(expected);
});
