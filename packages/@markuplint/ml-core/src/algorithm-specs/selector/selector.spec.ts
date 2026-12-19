// @ts-nocheck

import { InvalidSelectorError, Selector } from '@markuplint/selector';
import { describe, test, expect } from 'vitest';

import { createTestDocument } from '../../test/index.js';
import { elementOf } from '../element-of.js';

function createTestElement(html: string, selector?: string) {
	return elementOf(html, selector);
}

function createSelector(selector: string) {
	return new Selector(selector);
}

describe('selector matching', () => {
	test('Multiple selector', () => {
		const el = createTestElement('<div></div>');
		expect(createSelector('div, span').match(el)).toBeTruthy();
	});

	test('type / id / class', () => {
		const el = createTestElement('<div id="hoge" class="foo bar"></div>');
		expect(createSelector('*').match(el)).toBeTruthy();
		expect(createSelector('div').match(el)).toBeTruthy();
		expect(createSelector('div#hoge').match(el)).toBeTruthy();
		expect(createSelector('div#fuga').match(el)).toBe(false);
		expect(createSelector('#hoge').match(el)).toBeTruthy();
		expect(createSelector('div.foo').match(el)).toBeTruthy();
		expect(createSelector('div.bar').match(el)).toBeTruthy();
		expect(createSelector('.foo').match(el)).toBeTruthy();
		expect(createSelector('.foo.bar').match(el)).toBeTruthy();
		expect(createSelector('.any').match(el)).toBe(false);
	});

	test('attributes', () => {
		const el = createTestElement('<div a="ABC" b="1 2 3" c="あいうえお" d="en-US" e="" f></div>');

		expect(createSelector('[a]').match(el)).toBeTruthy();
		expect(createSelector('[a][b][c][d]').match(el)).toBeTruthy();
		expect(createSelector('[a][d]').match(el)).toBeTruthy();
		expect(createSelector('[g]').match(el)).toBe(false);
		expect(createSelector('[a=ABC]').match(el)).toBeTruthy();
		expect(createSelector('[a="ABC"]').match(el)).toBeTruthy();
		expect(createSelector('[a=ABC i]').match(el)).toBeTruthy();
		expect(createSelector('[a=abc i]').match(el)).toBeTruthy();
		expect(createSelector('[a=abC i]').match(el)).toBeTruthy();
		expect(createSelector('[a=abC]').match(el)).toBe(false);
		expect(createSelector('[b~=2]').match(el)).toBeTruthy();
		expect(createSelector('[b~=12]').match(el)).toBe(false);
		expect(createSelector('[d|=en]').match(el)).toBeTruthy();
		expect(createSelector('[d|=e]').match(el)).toBe(false);
		expect(createSelector('[d|=ja]').match(el)).toBe(false);
		expect(createSelector('[a*=B]').match(el)).toBeTruthy();
		expect(createSelector('[a*=D]').match(el)).toBe(false);
		expect(createSelector('[a^=A]').match(el)).toBeTruthy();
		expect(createSelector('[a^=AB]').match(el)).toBeTruthy();
		expect(createSelector('[a^=ABC]').match(el)).toBeTruthy();
		expect(createSelector('[a^=C]').match(el)).toBe(false);
		expect(createSelector('[a^=BC]').match(el)).toBe(false);
		expect(createSelector('[a$=A]').match(el)).toBe(false);
		expect(createSelector('[a$=AB]').match(el)).toBe(false);
		expect(createSelector('[a$=C]').match(el)).toBeTruthy();
		expect(createSelector('[a$=BC]').match(el)).toBeTruthy();
		expect(createSelector('[a$=ABC]').match(el)).toBeTruthy();
		expect(createSelector('[e]').match(el)).toBeTruthy();
		expect(createSelector('[e=""]').match(el)).toBeTruthy();
		expect(createSelector('[e="a"]').match(el)).toBe(false);
		expect(createSelector('[a=""]').match(el)).toBe(false);
		expect(createSelector('[f]').match(el)).toBeTruthy();
		expect(createSelector('[f=""]').match(el)).toBeTruthy();
		expect(createSelector('[f="f"]').match(el)).toBe(false);
	});

	test('[att~=val] splits the value on ASCII white space only', () => {
		const el = createTestElement('<div a=" x\u00A0y\tz " b=" x"></div>');

		expect(createSelector('[a~=z]').match(el)).toBeTruthy();
		expect(createSelector('[a~="x\u00A0y"]').match(el)).toBeTruthy();
		expect(createSelector('[a~=x]').match(el)).toBe(false);
		expect(createSelector('[a~=y]').match(el)).toBe(false);
		expect(createSelector('[b~=""]').match(el)).toBe(false);
		expect(createSelector('[a~="x z"]').match(el)).toBe(false);
	});

	test('attribute names are matched ASCII case-insensitively on HTML elements', () => {
		// HTML LS / Selectors L4: attribute names are ASCII case-insensitive
		// when the element is in the HTML namespace. The parser preserves the
		// original raw casing on the AST, so the selector engine must fold case.
		const el = createTestElement('<meta CHARSET="utf-8">');
		expect(createSelector('[charset]').match(el)).toBeTruthy();
		expect(createSelector('[CHARSET]').match(el)).toBeTruthy();
		expect(createSelector('[Charset]').match(el)).toBeTruthy();
		expect(createSelector('meta[charset="utf-8" i]').match(el)).toBeTruthy();
	});

	test('attribute names with uppercase preserved on element match against lowercase selectors', () => {
		// JSDOM normalises HTML attribute names to lowercase, but markuplint's
		// own parser preserves the raw source casing. Build a plain SelectorElement
		// (the structural type used internally) to reproduce that scenario.
		const mockHtmlElement = {
			nodeType: 1,
			nodeName: 'META',
			localName: 'meta',
			id: '',
			namespaceURI: 'http://www.w3.org/1999/xhtml',
			classList: { contains: () => false },
			attributes: [
				{
					name: 'CHARSET',
					localName: 'CHARSET',
					value: 'utf-8',
					namespaceURI: null,
				},
			],
			parent: null,
			parentElement: null,
			prevElementSibling: null,
			nextElementSibling: null,
			childElements: [],
		};
		expect(createSelector('[charset]').match(mockHtmlElement)).toBeTruthy();
		expect(createSelector('[Charset]').match(mockHtmlElement)).toBeTruthy();
		expect(createSelector('meta[charset]').match(mockHtmlElement)).toBeTruthy();
	});

	test('attribute names are matched case-sensitively on non-HTML elements', () => {
		// Per SVG spec, attribute names like `viewBox` are case-sensitive.
		// `isPureHTMLElement(el)` returns false when localName === nodeName
		// (the SVG / MathML / custom element convention), so case-folding
		// must not apply.
		const mockSvgElement = {
			nodeType: 1,
			nodeName: 'svg',
			localName: 'svg',
			id: '',
			namespaceURI: 'http://www.w3.org/2000/svg',
			classList: { contains: () => false },
			attributes: [
				{
					name: 'viewBox',
					localName: 'viewBox',
					value: '0 0 10 10',
					namespaceURI: null,
				},
			],
			parent: null,
			parentElement: null,
			prevElementSibling: null,
			nextElementSibling: null,
			childElements: [],
		};
		expect(createSelector('[viewBox]').match(mockSvgElement)).toBeTruthy();
		expect(createSelector('[viewbox]').match(mockSvgElement)).toBe(false);
		expect(createSelector('[VIEWBOX]').match(mockSvgElement)).toBe(false);
	});

	test(':not', () => {
		const el = createTestElement('<div id="hoge" class="foo bar"></div>');
		expect(createSelector('*:not(a)').match(el)).toBeTruthy();
		expect(createSelector('*:not(div)').match(el)).toBe(false);
		expect(createSelector('div:not(.any)').match(el)).toBeTruthy();
		expect(createSelector('div:not(#fuga)').match(el)).toBeTruthy();
		expect(createSelector(':not(#hoge)').match(el)).toBe(false);
	});

	test('issue #4514: pseudo-class names are ASCII case-insensitive', () => {
		const anchor = createTestElement('<a href="x"></a>');
		expect(() => createSelector('*:NOT(div)').match(anchor)).not.toThrow();
		expect(createSelector('*:NOT(div)').match(anchor)).toBeTruthy();
		expect(createSelector(':IS(a)').match(anchor)).toBeTruthy();

		const el = createTestElement('<div id="hoge" class="foo bar"></div>');
		expect(createSelector('*:NOT(div)').match(el)).toBe(false);
		expect(createSelector('*:NOT(a)').match(el)).toBeTruthy();
		expect(createSelector(':IS(a, div)').match(el)).toBeTruthy();
		expect(createSelector(':IS(a, span)').match(el)).toBe(false);

		const header = createTestElement('<header><div></div></header>');
		expect(createSelector(':HAS(div, span)').match(header)).toBeTruthy();

		const withSiblings = createTestElement('<div>text<!-- comment --><span></span><a></a></div>');
		const span = withSiblings.childElements[0];
		const a = withSiblings.childElements[1];
		expect(createSelector(':FIRST-CHILD').match(span)).toBeTruthy();
		expect(createSelector(':FIRST-CHILD').match(a)).toBe(false);
		expect(createSelector(':NOT(:FIRST-CHILD)').match(a)).toBeTruthy();
	});

	test(':is', () => {
		const el = createTestElement('<div id="hoge" class="foo bar"></div>');
		expect(createSelector(':is(a, div)').match(el)).toBeTruthy();
		expect(createSelector(':is(a, span)').match(el)).toBe(false);
	});

	test(':has', () => {
		const el = createTestElement('<header><div></div></header>');
		expect(createSelector(':has(div, span)').match(el)).toBeTruthy();
		expect(
			createSelector(
				':has(article, aside, main, nav, section, [role=article], [role=complementary], [role=main], [role=navigation], [role=region])',
			).match(el),
		).toBe(false);
	});

	test(':scope', () => {
		const el = createTestElement('<div></div>');
		expect(createSelector(':scope').match(el)).toBeTruthy();
	});

	test(':scope matches only the scoping root, not a top-level element without a parent', () => {
		const document = createTestDocument('<div></div>');
		const top = document.querySelector('div');
		expect(top.parent).toBeNull();
		expect(createSelector(':scope').match(top, document)).toBe(false);
		expect(createSelector(':scope').match(top, top)).toBeTruthy();
	});

	test('Child combinator with :scope on an element in a full document', () => {
		const document = createTestDocument(
			'<!DOCTYPE html><html><body><div><p id="a"></p></div><p id="b"></p></body></html>',
		);
		const body = document.querySelector('body');
		const a = document.findElementById('a');
		const b = document.findElementById('b');
		expect(createSelector(':scope > p').match(a, body)).toBe(false);
		expect(createSelector(':scope > p').match(b, body)).toBeTruthy();
	});

	test('A compound to the left of :scope has to match: the document has nothing above it', () => {
		const document = createTestDocument('<!DOCTYPE html><html><body><p id="a"></p></body></html>');
		const html = document.querySelector('html');
		expect(createSelector(':scope > html').match(html, document)).toBeTruthy();
		expect(createSelector('div :scope > html').match(html, document)).toBe(false);
		expect(createSelector('div :scope html').match(html, document)).toBe(false);
	});

	test('A compound to the left of :scope has to match: the scope that is an element', () => {
		const document = createTestDocument('<!DOCTYPE html><html><body><p id="a"></p></body></html>');
		const body = document.querySelector('body');
		const a = document.findElementById('a');
		expect(createSelector('html :scope > p').match(a, body)).toBeTruthy();
		expect(createSelector('section :scope > p').match(a, body)).toBe(false);
	});

	test(':root', () => {
		const el = createTestElement('<html><div id="hoge" class="foo bar"></div></html>');
		expect(createSelector(':root').match(el)).toBeTruthy();
		const el2 = createTestElement('<div id="hoge" class="foo bar"></div>');
		expect(createSelector(':root').match(el2)).toBe(false);
	});

	test(':first-child', () => {
		const el = createTestElement('<div>text<!-- comment --><span></span><a></a></div>');
		const span = el.childElements[0];
		const a = el.childElements[1];
		expect(createSelector(':first-child').match(span)).toBeTruthy();
		expect(createSelector('span:first-child').match(span)).toBeTruthy();
		expect(createSelector('div > :first-child').match(span)).toBeTruthy();
		expect(createSelector(':first-child').match(a)).toBe(false);
		expect(createSelector('a:first-child').match(a)).toBe(false);
		expect(createSelector(':not(:first-child)').match(a)).toBeTruthy();
		expect(createSelector(':first-child').match(el)).toBeTruthy();
	});

	test(':first-child matches an element without a parent', () => {
		const el = createTestDocument('<div></div>').querySelector('div');
		expect(el.parent).toBeNull();
		expect(createSelector(':first-child').match(el)).toBeTruthy();
	});

	test(':first-child counts the siblings that prevElementSibling gives, as the sibling combinators do', () => {
		const prev = createTestElement('<li></li>');
		const host = Object.defineProperty(createTestElement('<li></li>'), 'prevElementSibling', { value: null });
		const sibling = Object.defineProperty(createTestElement('<li></li>'), 'prevElementSibling', {
			value: prev,
		});
		expect(createSelector('li:first-child').match(host)).toBeTruthy();
		expect(createSelector('li + li').match(host)).toBe(false);
		expect(createSelector('li:first-child').match(sibling)).toBe(false);
	});

	test('Descendant combinator', () => {
		const el = createTestElement('<div><span><a></a></span></div>');
		const a = el.childElements[0].childElements[0];
		expect(a.nodeName).toBe('A');
		expect(createSelector('div a').match(a)).toBeTruthy();
		expect(createSelector('div span a').match(a)).toBeTruthy();
		expect(createSelector('span a').match(a)).toBeTruthy();
		expect(createSelector('header a').match(a)).toBe(false);
	});

	test('Child combinator', () => {
		const el = createTestElement('<div><span><a></a></span></div>');
		const a = el.childElements[0].childElements[0];
		expect(createSelector('div > div').match(el)).toBe(false);
		expect(a.nodeName).toBe('A');
		expect(createSelector('span > a').match(a)).toBeTruthy();
		expect(createSelector('div span > a').match(a)).toBeTruthy();
		expect(createSelector('div > a').match(a)).toBe(false);
		expect(createSelector('header > a').match(a)).toBe(false);
	});

	test('Child combinator with :scope', () => {
		const el = createTestElement('<div><span><a></a></span></div>');
		const a = el.childElements[0].childElements[0];
		expect(a.nodeName).toBe('A');
		expect(createSelector('a').match(a)).toBeTruthy();
		expect(createSelector(':scope a').match(a, el)).toBeTruthy();
		expect(createSelector(':scope > span > a').match(a, el)).toBeTruthy();
	});

	test('Next-sibling combinator', () => {
		const el = createTestElement(`<ul>
			<li class="i1"><a class="a1">1</a></li>
			<li class="i2"><a class="a2">2</a></li>
			<li class="i3"><a class="a3">3</a></li>
			<li class="i4"><a class="a4">4</a></li>
			<li class="i5"><a class="a5">5</a></li>
		</ul>`);
		expect(createSelector('.i2 + li').match(el.childElements[0])).toBe(false);
		expect(createSelector('.i2 + li').match(el.childElements[1])).toBe(false);
		expect(createSelector('.i2 + li').match(el.childElements[2])).toBeTruthy();
		expect(createSelector('.i2 + li').match(el.childElements[3])).toBe(false);
		expect(createSelector('.i2 + li').match(el.childElements[4])).toBe(false);
		expect(createSelector('.i4 + li').match(el.childElements[0])).toBe(false);
		expect(createSelector('.i4 + li').match(el.childElements[1])).toBe(false);
		expect(createSelector('.i4 + li').match(el.childElements[2])).toBe(false);
		expect(createSelector('.i4 + li').match(el.childElements[3])).toBe(false);
		expect(createSelector('.i4 + li').match(el.childElements[4])).toBeTruthy();
	});

	test('Subsequent-sibling combinator', () => {
		const el = createTestElement(`<ul>
			<li class="i1"><a class="a1">1</a></li>
			<li class="i2"><a class="a2">2</a></li>
			<li class="i3"><a class="a3">3</a></li>
			<li class="i4"><a class="a4">4</a></li>
			<li class="i5"><a class="a5">5</a></li>
		</ul>`);
		expect(createSelector('.i2 ~ li').match(el.childElements[0])).toBe(false);
		expect(createSelector('.i2 ~ li').match(el.childElements[1])).toBe(false);
		expect(createSelector('.i2 ~ li').match(el.childElements[2])).toBeTruthy();
		expect(createSelector('.i2 ~ li').match(el.childElements[3])).toBeTruthy();
		expect(createSelector('.i2 ~ li').match(el.childElements[4])).toBeTruthy();
	});

	test('combinator start error', () => {
		const el = createTestElement('<div><a></a><span></span></div>', 'a');
		expect(() => createSelector('> a').match(el)).toThrow(InvalidSelectorError);
		expect(() => createSelector('+ a').match(el)).toThrow(InvalidSelectorError);
		expect(() => createSelector('~ a').match(el)).toThrow(InvalidSelectorError);
	});

	test(':has(+ E)', () => {
		const el = createTestElement('<figure><table></table><figcaption></figcaption></figure>', 'table');
		expect(createSelector('table:has(+ figcaption)').match(el)).toBeTruthy();
	});

	test(':has(~ E)', () => {
		const el = createTestElement('<figure><table></table><p></p><figcaption></figcaption></figure>', 'table');
		expect(createSelector('table:has(~ figcaption)').match(el)).toBeTruthy();
	});

	test(':closest is not supported', () => {
		const el = createTestElement('<table><tr><td></td></tr></table>');
		const td = el.childElements[0].childElements[0].childElements[0];
		expect(createSelector('td').match(td)).toBeTruthy();
		expect(() => createSelector(':closest(table)')).toThrow(InvalidSelectorError);
		expect(() => createSelector(':closest(tr)')).toThrow(InvalidSelectorError);
		expect(() => createSelector(':closest(tbody)')).toThrow(InvalidSelectorError);
		expect(() => createSelector(':closest(div)')).toThrow(InvalidSelectorError);
	});

	test(':is(selector *) matches an ancestor', () => {
		const el = createTestElement('<table><tr><td></td></tr></table>');
		const td = el.childElements[0].childElements[0].childElements[0];
		expect(createSelector(':is(table *)').match(td)).toBeTruthy();
		expect(createSelector(':is(tr *)').match(td)).toBeTruthy();
		expect(createSelector(':is(tbody *)').match(td)).toBeTruthy();
		expect(createSelector(':is(div *)').match(td)).toBe(false);
	});

	test('namespace', () => {
		const svgA = createTestElement('<svg><a></a></svg>', 'a');
		expect(createSelector('a').match(svgA)).toBeTruthy();
		expect(createSelector('|a').match(svgA)).toBeTruthy();
		expect(createSelector('*|a').match(svgA)).toBeTruthy();
		expect(createSelector('svg|a').match(svgA)).toBeTruthy();
		const htmlA = createTestElement('<div><a></a></div>', 'a');
		expect(createSelector('a').match(htmlA)).toBeTruthy();
		expect(createSelector('|a').match(htmlA)).toBeTruthy();
		expect(createSelector('*|a').match(htmlA)).toBeTruthy();
		expect(createSelector('svg|a').match(htmlA)).toBeFalsy();

		const mathMi = createTestElement('<math><mi>x</mi></math>', 'mi');
		expect(createSelector('mml|mi').match(mathMi)).toBeTruthy();
		expect(createSelector('svg|mi').match(mathMi)).toBeFalsy();

		const htmlMath = createTestElement('<div><math></math></div>', 'math');
		expect(createSelector('mml|math').match(htmlMath)).toBeTruthy();
	});

	test('namespaced attribute', () => {
		const svgA = createTestElement('<svg><a href></a></svg>', 'a');
		expect(createSelector('[href]').match(svgA)).toBeTruthy();
		expect(createSelector('[|href]').match(svgA)).toBeTruthy();
		expect(createSelector('[*|href]').match(svgA)).toBeTruthy();
		expect(createSelector('[xlink|href]').match(svgA)).toBeFalsy();
		const svgAx = createTestElement('<svg><a xlink:href></a></svg>', 'a');
		expect(createSelector('[href]').match(svgAx)).toBeTruthy();
		expect(createSelector('[|href]').match(svgAx)).toBeTruthy();
		expect(createSelector('[*|href]').match(svgAx)).toBeTruthy();
		expect(createSelector('[xlink|href]').match(svgAx)).toBeTruthy();
	});

	test('is invisible tags', () => {
		const el = createTestElement('<html><head><title></title></head></html>');
		const head = el.childElements[0];
		const title = head.childElements[0];
		expect(createSelector('head').match(head)).toBeTruthy();
		expect(createSelector('title').match(title)).toBeTruthy();
	});
});

describe('specificity', () => {
	test(':first-child', () => {
		const el = createTestElement('<div><span></span></div>');
		const span = el.childElements[0];
		expect(createSelector(':first-child').match(span)).toStrictEqual([0, 1, 0]);
		expect(createSelector('span:first-child').match(span)).toStrictEqual([0, 1, 1]);
	});

	test(':not', () => {
		const el = createTestElement('<div></div>');
		expect(createSelector('div').match(el)).toStrictEqual([0, 0, 1]);
		expect(createSelector(':not(span)').match(el)).toStrictEqual([0, 0, 1]);
		expect(createSelector(':not(span, a)').match(el)).toStrictEqual([0, 0, 1]);
		expect(createSelector(':not(span, #foo)').match(el)).toStrictEqual([1, 0, 0]);
	});

	test(':is', () => {
		const el = createTestElement('<div></div>');
		expect(createSelector('div').match(el)).toStrictEqual([0, 0, 1]);
		expect(createSelector(':is(div)').match(el)).toStrictEqual([0, 0, 1]);
		expect(createSelector(':is(div, span)').match(el)).toStrictEqual([0, 0, 1]);
		expect(createSelector(':is(div, #foo)').match(el)).toStrictEqual([1, 0, 0]);
		expect(createSelector(':is(div, #foo, .bar)').match(el)).toStrictEqual([1, 0, 0]);
		expect(createSelector(':is(div, #foo.bar)').match(el)).toStrictEqual([1, 1, 0]);
	});

	test(':where', () => {
		const el = createTestElement('<div></div>');
		expect(createSelector('div').match(el)).toStrictEqual([0, 0, 1]);
		expect(createSelector(':where(div)').match(el)).toStrictEqual([0, 0, 0]);
		expect(createSelector(':where(div, span)').match(el)).toStrictEqual([0, 0, 0]);
		expect(createSelector(':where(div, #foo)').match(el)).toStrictEqual([0, 0, 0]);
		expect(createSelector(':where(div, #foo, .bar)').match(el)).toStrictEqual([0, 0, 0]);
		expect(createSelector(':where(div, #foo.bar)').match(el)).toStrictEqual([0, 0, 0]);
	});
});

describe('search', () => {
	test('search', () => {
		const el = createTestElement('<a><div><button></button></div></a>');
		expect(createSelector(':has(button)').search(el)[0].has?.[0].nodes?.[0].nodeName).toBe('BUTTON');
	});
});

describe('type selector of an element of a document that is case-sensitive about tag names', () => {
	// What `MLElement` is for a parser with `tagNameCaseSensitive` (JSX, Svelte, Astro, MDX):
	// `<foobar>` is not a component, so `nodeName` is upper-cased and `localName` is as written,
	// which `isPureHTMLElement` takes for the case-insensitive convention of HTML.
	const mockElement = (localName: string, tagNameCaseSensitive?: boolean) => ({
		nodeType: 1,
		nodeName: localName.toUpperCase(),
		localName,
		id: '',
		namespaceURI: 'http://www.w3.org/1999/xhtml',
		classList: { contains: () => false },
		attributes: [],
		parent: null,
		parentElement: null,
		prevElementSibling: null,
		nextElementSibling: null,
		childElements: [],
		...(tagNameCaseSensitive === undefined ? {} : { tagNameCaseSensitive }),
	});

	test('a selector with another case does not match', () => {
		expect(createSelector('FooBar').match(mockElement('foobar', true))).toBe(false);
		expect(createSelector('DIV').match(mockElement('div', true))).toBe(false);
	});

	test('a selector with the same case matches', () => {
		expect(createSelector('foobar').match(mockElement('foobar', true))).toBeTruthy();
		expect(createSelector('div').match(mockElement('div', true))).toBeTruthy();
	});

	test.each([false, undefined])('the case is not told apart when tagNameCaseSensitive is %s', flag => {
		expect(createSelector('FooBar').match(mockElement('foobar', flag))).toBeTruthy();
		expect(createSelector('DIV').match(mockElement('div', flag))).toBeTruthy();
	});

	test('the case of an attribute name is still not told apart', () => {
		const el = {
			...mockElement('meta', true),
			attributes: [{ name: 'CHARSET', localName: 'CHARSET', value: 'utf-8', namespaceURI: null }],
		};
		expect(createSelector('meta[charset]').match(el)).toBeTruthy();
	});
});

describe('attribute name of an element that says how its names are compared', () => {
	const createElement = (
		namespaceURI: string,
		attr: { name: string; domName?: string; nameCaseInsensitive?: boolean; nameIsCamelized?: boolean },
	) => ({
		nodeType: 1,
		// A pure HTML element has a `nodeName` in upper case; SVG, MathML and custom elements do not
		nodeName: namespaceURI === 'http://www.w3.org/1999/xhtml' ? 'X' : 'x',
		localName: 'x',
		id: '',
		namespaceURI,
		classList: { contains: () => false },
		parent: null,
		parentElement: null,
		prevElementSibling: null,
		nextElementSibling: null,
		childElements: [],
		attributes: [{ localName: attr.name, value: '', namespaceURI: null, ...attr }],
	});
	const HTML = 'http://www.w3.org/1999/xhtml';
	const SVG = 'http://www.w3.org/2000/svg';

	test('a name that the element folds is matched without regard to ASCII case', () => {
		const el = createElement(SVG, { name: 'ROLE', nameCaseInsensitive: true });
		expect(createSelector('[role]').match(el)).toBeTruthy();
		expect(createSelector('[ROLE]').match(el)).toBeTruthy();
	});

	test('a name that the element does not fold is matched exactly, even on an HTML element', () => {
		const el = createElement(HTML, { name: 'ROLE', nameCaseInsensitive: false });
		expect(createSelector('[ROLE]').match(el)).toBeTruthy();
		expect(createSelector('[role]').match(el)).toBe(false);
	});

	test('the name the attribute has in the DOM is the one that a selector is matched with', () => {
		// The HTML parser restores `viewBox` for `<svg VIEWBOX>`; an SVG element keeps the case of its names
		const el = createElement(SVG, { name: 'VIEWBOX', domName: 'viewBox', nameCaseInsensitive: false });
		expect(createSelector('[viewBox]').match(el)).toBeTruthy();
		expect(createSelector('[viewbox]').match(el)).toBe(false);
		expect(createSelector('[VIEWBOX]').match(el)).toBe(false);
	});

	test('a prefixed name is matched by its local name, with or without the namespace of the selector', () => {
		const XLINK = 'http://www.w3.org/1999/xlink';
		const el = {
			...createElement(SVG, { name: 'xlink:href' }),
			attributes: [
				{
					name: 'xlink:href',
					localName: 'href',
					value: '#a',
					namespaceURI: XLINK,
					nameCaseInsensitive: false,
					domName: 'xlink:href',
				},
			],
		};
		expect(createSelector('[xlink|href]').match(el)).toBeTruthy();
		expect(createSelector('[*|href]').match(el)).toBeTruthy();
		expect(createSelector('[href]').match(el)).toBeTruthy();
		expect(createSelector('[xml|href]').match(el)).toBe(false);
	});

	test('a name of a prop that the framework camelizes is matched by either spelling', () => {
		const el = createElement(HTML, {
			name: 'my-label',
			domName: 'myLabel',
			nameCaseInsensitive: false,
			nameIsCamelized: true,
		});
		expect(createSelector('[myLabel]').match(el)).toBeTruthy();
		expect(createSelector('[my-label]').match(el)).toBeTruthy();
		expect(createSelector('[mylabel]').match(el)).toBe(false);
	});

	test('without that information an HTML element folds the case of a name and an SVG element does not', () => {
		expect(createSelector('[role]').match(createElement(HTML, { name: 'ROLE' }))).toBeTruthy();
		expect(createSelector('[role]').match(createElement(SVG, { name: 'ROLE' }))).toBe(false);
	});

	test('only the ASCII letters are folded', () => {
		const kelvin = String.fromCodePoint(8490);
		const el = createElement(HTML, { name: `x-${kelvin}`, nameCaseInsensitive: true });
		expect(createSelector(`[x-${kelvin}]`).match(el)).toBeTruthy();
		expect(createSelector('[x-k]').match(el)).toBe(false);
	});
});

describe('a pseudo-class that holds a selector or an argument is read once, when the selector is created', () => {
	const elements = () => [...createTestDocument('<div><a></a><b></b><p></p></div>').querySelectorAll('*')];

	test('the matcher of an extended pseudo-class is made once, not for each element', () => {
		let calls = 0;
		const selector = new Selector(':x(a)', {
			x: () => {
				calls++;
				return el => ({ specificity: [0, 1, 0], matched: el.localName === 'a', nodes: [el], has: [] });
			},
		});
		for (const el of elements()) {
			selector.match(el);
		}
		expect(calls).toBe(1);
	});

	test('a selector nested in :not() is made once, not for each element', () => {
		let calls = 0;
		const selector = new Selector(':not(:x(a))', {
			x: () => {
				calls++;
				return el => ({ specificity: [0, 1, 0], matched: el.localName === 'a', nodes: [el], has: [] });
			},
		});
		const matched = elements().filter(el => selector.match(el) !== false);
		expect(matched.map(el => el.localName)).toStrictEqual(['div', 'b', 'p']);
		expect(calls).toBe(1);
	});

	test.each([':is(:x(a))', ':where(:x(a))', ':has(:x(a))', ':has(+ :x(a))', ':has(~ :x(a))'])(
		'a selector nested in %s is made once, not for each element',
		source => {
			let calls = 0;
			const selector = new Selector(source, {
				x: () => {
					calls++;
					return el => ({ specificity: [0, 1, 0], matched: el.localName === 'a', nodes: [el], has: [] });
				},
			});
			for (const el of elements()) {
				selector.match(el);
			}
			expect(calls).toBe(1);
		},
	);
});

describe(':heading and :heading()', () => {
	// A document that is not a fragment (`<!doctype html>`): the walk has no usage site above its top
	// (`MLDocument#isFragment`)
	const at = (html: string, query: string) => elementOf(`<!doctype html>${html}`, query);

	test.each(['h1', 'h2', 'h3', 'h4', 'h5', 'h6'])('matches the %s element', name => {
		expect(createSelector(':heading').match(at(`<${name}></${name}>`, name))).toStrictEqual([0, 1, 0]);
	});

	test('does not match an element that is not h1-h6', () => {
		expect(createSelector(':heading').match(at('<p></p>', 'p'))).toBe(false);
		expect(createSelector(':heading').match(at('<constructor></constructor>', 'constructor'))).toBe(false);
	});

	test('does not match an element whose role is heading', () => {
		expect(createSelector(':heading').match(at('<div role="heading" aria-level="1"></div>', 'div'))).toBe(false);
	});

	test('does not match an element named h1 in the SVG namespace', async () => {
		// The HTML parser takes an `h1` out of `<svg>`; the JSX parser keeps it in the SVG namespace
		const h1 = elementOf('<svg><h1></h1></svg>', 'h1', { parser: (await import('@markuplint/jsx-parser')).parser });
		expect(h1.namespaceURI).toBe('http://www.w3.org/2000/svg');
		expect(createSelector(':heading').match(h1)).toBe(false);
	});

	test('matches the heading level that headingoffset and headingreset give', () => {
		const offset = at('<section headingoffset="1"><h1></h1></section>', 'h1');
		expect(createSelector(':heading(2)').match(offset)).toStrictEqual([0, 1, 0]);
		expect(createSelector(':heading(1)').match(offset)).toBe(false);
		const reset = at('<div headingoffset="2"><section headingreset><h1></h1></section></div>', 'h1');
		expect(createSelector(':heading(1)').match(reset)).toStrictEqual([0, 1, 0]);
	});

	test('matches any level of a list', () => {
		expect(createSelector(':heading(2, 3)').match(at('<h3></h3>', 'h3'))).toStrictEqual([0, 1, 0]);
		expect(createSelector(':heading(2, 3)').match(at('<h4></h4>', 'h4'))).toBe(false);
		expect(createSelector(':heading(+2)').match(at('<h2></h2>', 'h2'))).toStrictEqual([0, 1, 0]);
	});

	test.each([':heading( 2 )', ':heading(02)', ':heading(-0, 2)', ':heading(2, 99999999999999999999)'])(
		'%s is a list of integers',
		selector => {
			expect(createSelector(selector).match(at('<h2></h2>', 'h2'))).toStrictEqual([0, 1, 0]);
		},
	);

	test('caps the level at 9, and a level that no heading has is a selector that matches nothing', () => {
		const h6 = at('<div headingoffset="8"><h6></h6></div>', 'h6');
		expect(createSelector(':heading(9)').match(h6)).toStrictEqual([0, 1, 0]);
		expect(createSelector(':heading(10)').match(h6)).toBe(false);
		expect(createSelector(':heading(0, -1)').match(at('<h1></h1>', 'h1'))).toBe(false);
	});

	test('does not count the offset of an element outside the content of a template', () => {
		const template = at('<div headingoffset="3"><template><h1></h1></template></div>', 'template');
		// The content of a `template` element has a usage site that the markup does not tell
		// (`MLDocumentFragment#isTemplateContent`), which would give every level: hidden here, so that only the
		// boundary of the content is what is read
		Object.defineProperty(template.content, 'isTemplateContent', { value: false });
		const h1 = template.content.querySelector('h1');
		expect(createSelector(':heading(1)').match(h1)).toStrictEqual([0, 1, 0]);
	});

	test('counts the offset of the host of a shadow root', () => {
		const host = at(
			'<section headingoffset="1"><template shadowrootmode="open"><h1></h1></template></section>',
			'section',
		);
		const h1 = host.deepQuerySelectorAll('h1')[0];
		expect(createSelector(':heading(2)').match(h1)).toStrictEqual([0, 1, 0]);
	});

	test('is matched by the engine, not by an extended pseudo-class registered under its name', () => {
		let calls = 0;
		const selector = new Selector(':heading(1)', {
			heading: () => {
				calls++;
				return () => ({ specificity: [0, 1, 0], matched: false });
			},
		});
		expect(selector.match(at('<h1></h1>', 'h1'))).toStrictEqual([0, 1, 0]);
		expect(calls).toBe(0);
	});

	test('the name of the pseudo-class is ASCII case-insensitive', () => {
		expect(createSelector(':HEADING(1)').match(at('<h1></h1>', 'h1'))).toStrictEqual([0, 1, 0]);
	});

	test('in a selector list and in other pseudo-classes', () => {
		const h2 = at('<h2></h2>', 'h2');
		expect(createSelector('p, :heading(2)').match(h2)).toStrictEqual([0, 1, 0]);
		expect(createSelector(':is(:heading(2))').match(h2)).toStrictEqual([0, 1, 0]);
		expect(createSelector(':not(:heading)').match(h2)).toBe(false);
		expect(createSelector(':not(:heading)').match(at('<p></p>', 'p'))).toStrictEqual([0, 1, 0]);
	});

	test('with :has()', () => {
		const section = at('<section><h1></h1></section>', 'section');
		expect(createSelector('section:has(:heading(1))').match(section)).toStrictEqual([0, 1, 1]);
		expect(createSelector('section:has(:heading(2))').match(section)).toBe(false);
	});

	test.each([
		':heading()',
		':heading(1,)',
		':heading(2,,3)',
		':heading(2.0)',
		':heading(a)',
		':heading(2 3)',
		':heading(calc(2))',
		':heading(/**/2)',
		':heading(1e1)',
		':heading(+)',
	])('%s is an error when the selector is created', selector => {
		expect(() => createSelector(selector)).toThrow(InvalidSelectorError);
	});

	test('the error names the pseudo-class whose argument is not accepted, as an extended pseudo-class does', () => {
		expect(() => createSelector('h1:heading(a)')).toThrow(expect.objectContaining({ selector: ':heading(a)' }));
	});
});

describe(':heading() on an element that has no attribute methods of the DOM', () => {
	const HTML = 'http://www.w3.org/1999/xhtml';
	const element = (localName: string, attrs: Record<string, string> = {}, extra: Record<string, unknown> = {}) => ({
		nodeType: 1,
		nodeName: localName.toUpperCase(),
		localName,
		id: '',
		namespaceURI: HTML,
		classList: { contains: () => false },
		parent: null,
		parentElement: null,
		prevElementSibling: null,
		nextElementSibling: null,
		childElements: [],
		attributes: Object.entries(attrs).map(([name, value]) => ({
			name,
			localName: name,
			value,
			namespaceURI: null,
		})),
		...extra,
	});

	test('reads headingoffset from the attributes of the ancestors', () => {
		const section = element('section', { headingoffset: '1' });
		const h1 = element('h1', {}, { parentElement: section, parent: section });
		expect(createSelector(':heading(2)').match(h1)).toStrictEqual([0, 1, 0]);
	});

	test('does not read an attribute that the framework does not output', () => {
		const section = element(
			'section',
			{},
			{
				attributes: [
					{ name: 'headingoffset', localName: 'headingoffset', value: '1', namespaceURI: null, absent: true },
				],
			},
		);
		const h1 = element('h1', {}, { parentElement: section, parent: section });
		expect(createSelector(':heading(1)').match(h1)).toStrictEqual([0, 1, 0]);
	});

	test('does not count the offset of the template that holds content at the top of its tree', () => {
		const template = element('template', { headingoffset: '3' });
		const h1 = element('h1', {}, { parentElement: template, parent: template, treeParentElement: null });
		expect(createSelector(':heading(1)').match(h1)).toStrictEqual([0, 1, 0]);
	});

	test('does not read an attribute that another of its name overrides', () => {
		const section = element(
			'section',
			{},
			{
				attributes: [
					{
						name: 'headingoffset',
						localName: 'headingoffset',
						value: '3',
						namespaceURI: null,
						overridden: true,
					},
					{ name: 'headingoffset', localName: 'headingoffset', value: '1', namespaceURI: null },
				],
			},
		);
		const h1 = element('h1', {}, { parentElement: section, parent: section });
		expect(createSelector(':heading(2)').match(h1)).toStrictEqual([0, 1, 0]);
	});

	test('does not read an attribute in a namespace, and reads one whose namespace is empty', () => {
		const attr = (namespaceURI: string) => ({
			name: 'headingoffset',
			localName: 'headingoffset',
			value: '1',
			namespaceURI,
		});
		const xlink = element('section', {}, { attributes: [attr('http://www.w3.org/1999/xlink')] });
		const inXlink = element('h1', {}, { parentElement: xlink, parent: xlink });
		expect(createSelector(':heading(1)').match(inXlink)).toStrictEqual([0, 1, 0]);
		const empty = element('section', {}, { attributes: [attr('')] });
		const inEmpty = element('h1', {}, { parentElement: empty, parent: empty });
		expect(createSelector(':heading(2)').match(inEmpty)).toStrictEqual([0, 1, 0]);
	});

	test('compares the name of an attribute of an HTML element ASCII case-insensitively', () => {
		const section = element('section', { HeadingOffset: '1' }, { nodeName: 'SECTION' });
		const h1 = element('h1', {}, { parentElement: section, parent: section });
		expect(createSelector(':heading(2)').match(h1)).toStrictEqual([0, 1, 0]);
	});

	test('reads attributes that can be iterated only once', () => {
		const section = element(
			'section',
			{},
			{
				attributes: (function* () {
					yield { name: 'headingoffset', localName: 'headingoffset', value: '1', namespaceURI: null };
				})(),
			},
		);
		const h1 = element('h1', {}, { parentElement: section, parent: section });
		expect(createSelector(':heading(2)').match(h1)).toStrictEqual([0, 1, 0]);
	});

	test('stops at headingreset', () => {
		const div = element('div', { headingoffset: '2' });
		const section = element('section', { headingreset: '' }, { parentElement: div, parent: div });
		const h1 = element('h1', {}, { parentElement: section, parent: section });
		expect(createSelector(':heading(1)').match(h1)).toStrictEqual([0, 1, 0]);
	});

	test.each([
		['an HTML element of a document that does not tell the case apart', { nodeName: 'H1-ELEMENT' }, true],
		[
			'an element of a document that tells the case apart',
			{ nodeName: 'H1-ELEMENT', tagNameCaseSensitive: true },
			false,
		],
		['an element whose node name is its local name', {}, false],
	])('folds the case of the local name as the type selector h1 does: %s', (_, extra, expected) => {
		const el = element('H1', {}, extra);
		expect(createSelector('h1').match(el) !== false).toBe(expected);
		expect(createSelector(':heading').match(el) !== false).toBe(expected);
	});
});

describe(':heading() on a heading whose level the markup does not tell', () => {
	// A JSX file is a part of a page (`MLDocument#isFragment`), so the markup is put in an element with a known
	// `headingreset`: the walk stops there, and nothing above adds an offset
	const at = async (html: string, query: string) =>
		elementOf(`<div headingreset>${html}</div>`, query, {
			parser: (await import('@markuplint/jsx-parser')).parser,
		});

	test('does not take a level for a heading under a dynamic headingoffset, and :heading still matches it', async () => {
		const h3 = await at('<section headingoffset={n}><h3></h3></section>', 'h3');
		expect(createSelector(':heading(3)').match(h3)).toBe(false);
		expect(createSelector(':heading(4)').match(h3)).toBe(false);
		expect(createSelector(':heading').match(h3)).toStrictEqual([0, 1, 0]);
	});

	test('matches when every level the heading may have is in the list', async () => {
		const h3 = await at('<section headingoffset={n}><h3></h3></section>', 'h3');
		expect(createSelector(':heading(3, 4, 5, 6, 7, 8, 9)').match(h3)).toStrictEqual([0, 1, 0]);
		expect(createSelector(':heading(4, 5, 6, 7, 8, 9)').match(h3)).toBe(false);
	});

	test('a dynamic headingreset gives the levels with and without the reset', async () => {
		const h1 = await at('<div headingoffset="1"><section headingreset={c}><h1></h1></section></div>', 'h1');
		expect(createSelector(':heading(1)').match(h1)).toBe(false);
		expect(createSelector(':heading(2)').match(h1)).toBe(false);
		expect(createSelector(':heading(1, 2)').match(h1)).toStrictEqual([0, 1, 0]);
	});

	test('a dynamic headingreset with no offset above it leaves the level known', async () => {
		const h1 = await at('<section headingreset={c}><h1></h1></section>', 'h1');
		expect(createSelector(':heading(1)').match(h1)).toStrictEqual([0, 1, 0]);
	});
});

describe('a pseudo-class that takes no argument', () => {
	test.each([':first-child(2)', ':first-child()', ':scope(x)', ':root(x)', 'p:first-child(2)'])(
		'%s is an error when the selector is created',
		selector => {
			expect(() => createSelector(selector)).toThrow(InvalidSelectorError);
		},
	);

	test('the error names the pseudo-class', () => {
		expect(() => createSelector('p:first-child(2)')).toThrow(
			expect.objectContaining({ selector: ':first-child(2)' }),
		);
	});

	test.each([':scope()', ':root()'])(
		'%s, with empty parentheses, is an error when the selector is created',
		selector => {
			expect(() => createSelector(selector)).toThrow(InvalidSelectorError);
		},
	);

	test.each([':first-child', ':scope', ':root'])('%s without an argument is created', selector => {
		expect(() => createSelector(selector)).not.toThrow();
	});
});

describe('the selector list in the argument of a pseudo-class', () => {
	const p = () => elementOf('<div><p></p></div>', 'p');

	test.each([
		':not()',
		':not(,div)',
		':not(div,)',
		':not(div,,a)',
		':has()',
		':has(,p)',
		':closest()',
		':closest(div,)',
		':has( )',
	])('%s is an error when the selector is created: the list is not forgiving', selector => {
		expect(() => createSelector(selector)).toThrow(InvalidSelectorError);
	});

	test.each([':is()', ':where()'])('%s is created and matches nothing: the list is forgiving', selector => {
		expect(createSelector(selector).match(p())).toBe(false);
	});

	test.each([
		[':is(p, )', [0, 0, 1]],
		[':is(, p)', [0, 0, 1]],
		[':where(p, )', [0, 0, 0]],
	])('%s drops the empty item of the forgiving list', (selector, specificity) => {
		expect(createSelector(selector).match(p())).toStrictEqual(specificity);
	});

	test('the negation of an empty :is() matches every element', () => {
		expect(createSelector(':not(:is())').match(p())).toStrictEqual([0, 0, 0]);
	});
});
