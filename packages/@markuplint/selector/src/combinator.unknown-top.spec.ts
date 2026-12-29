import type { SelectorElement } from './types.js';

import { JSDOM } from 'jsdom';
import { describe, expect, test } from 'vitest';

import { withUnknownTop } from './combinator.js';
import { matchSelector } from './match-selector.js';

type Root = { readonly isFragment?: boolean; readonly isTemplateContent?: boolean };

/**
 * @param root - What the host says of the root of the tree
 */
function select(html: string, id: string, root: Root): SelectorElement {
	const fragment = JSDOM.fragment(html);
	Object.assign(fragment, root);
	return fragment.querySelector(`#${id}`)!;
}

function state(el: SelectorElement, selector: string) {
	const result = matchSelector(el, selector);
	return result.matched ? 'matched' : result.unknown ? 'unknown' : 'unmatched';
}

const PIECE: Root = { isFragment: true };

describe('what is above a piece of a page is not known', () => {
	test.each([
		// A parent
		['<li id="a"></li>', 'ol > li', 'unknown'],
		['<li id="a"></li>', ':not(ul, menu) > li', 'unknown'],
		['<li id="a"></li>', '* > li', 'unknown'],
		['<li id="a"></li>', '* > * > li', 'unknown'],
		['<li id="a"></li>', ':not(*) > li', 'unmatched'],
		['<li id="a"></li>', 'ol > :not(*) > li', 'unmatched'],
		['<li id="a"></li>', 'ol:scope > li', 'unmatched'],
		['<li id="a"></li>', ':not(ol > :scope)', 'unknown'],
		['<ol><li id="a"></li></ol>', 'ol > li', 'matched'],
		['<ul><li id="a"></li></ul>', 'ol > li', 'unmatched'],
		['<div><ul><li id="a"></li></ul></div>', 'ol > li', 'unmatched'],
		// An ancestor
		['<img id="a">', 'a img', 'unknown'],
		['<p><img id="a"></p>', 'a img', 'unknown'],
		['<a><img id="a"></a>', 'a img', 'matched'],
		// The parent is told, and what that one is in is not
		['<ol><li id="a"></li></ol>', 'section > ol > li', 'unknown'],
		// The element itself does not match, whatever is above it
		['<b id="a"></b>', 'ol > li', 'unmatched'],
	])('%s: %s is %s', (html, selector, expected) => {
		const el = select(html, 'a', PIECE);
		expect(withUnknownTop(() => state(el, selector))).toBe(expected);
	});

	test('the content of a template is one', () => {
		const el = select('<li id="a"></li>', 'a', { isTemplateContent: true });
		expect(withUnknownTop(() => state(el, 'ol > li'))).toBe('unknown');
	});

	test('what is rendered in another place is one, though its tree is the page', () => {
		const el = select('<li id="a"></li>', 'a', { isFragment: false });
		Object.assign(el, { isRenderedElsewhere: true });
		expect(withUnknownTop(() => state(el, 'ol > li'))).toBe('unknown');
		expect(state(el, 'ol > li')).toBe('unmatched');
		expect(state(el, ':scope > li')).toBe('unmatched');
	});
});

describe('nothing is above the top that is told', () => {
	test.each<[string, Root]>([
		['a page', { isFragment: false }],
		['a shadow root', { isTemplateContent: false }],
		['a host that does not say', {}],
	])('%s', (_, root) => {
		const el = select('<li id="a"></li>', 'a', root);
		expect(withUnknownTop(() => state(el, 'ol > li'))).toBe('unmatched');
		expect(withUnknownTop(() => state(el, 'a li'))).toBe('unmatched');
	});
});

describe('a selector is about the markup as it is unless it is asked for', () => {
	test('it is not unknown outside of the call', () => {
		const el = select('<li id="a"></li>', 'a', PIECE);
		expect(state(el, 'ol > li')).toBe('unmatched');
		expect(withUnknownTop(() => state(el, 'ol > li'))).toBe('unknown');
		expect(state(el, 'ol > li')).toBe('unmatched');
	});

	// The result of a part between two combinators is kept for an element that does not change
	test.each([
		['ol > li > b', true],
		['ul > li > b', false],
	])('a result that is kept is not that of the other match: %s (unknown top first: %s)', (selector, isFirst) => {
		const el = select('<li><b id="a"></b></li>', 'a', PIECE);
		Object.assign(el.parentNode!, { isSettled: true });
		const plain = () => state(el, selector);
		const inPage = () => withUnknownTop(plain);
		const [first, second, third] = isFirst ? [inPage, plain, inPage] : [plain, inPage, plain];
		expect([first(), second(), third()]).toStrictEqual(
			isFirst ? ['unknown', 'unmatched', 'unknown'] : ['unmatched', 'unknown', 'unmatched'],
		);
	});

	test('it is put back when the match throws', () => {
		const el = select('<li id="a"></li>', 'a', PIECE);
		expect(() => withUnknownTop(() => state(el, '::'))).toThrow();
		expect(state(el, 'ol > li')).toBe('unmatched');
	});

	test('the scoping root is an element of the markup, never what is above it', () => {
		const el = select('<li id="a"></li>', 'a', PIECE);
		expect(withUnknownTop(() => matchSelector(el, ':scope > li', el))).toStrictEqual({ matched: false });
	});

	test.each([
		// What has the scoping root before it is in the markup as well
		['<b id="a"><i></i></b>', ':has(u i)', 'unmatched'],
		['<b id="a"><i></i></b>', ':has(u > i)', 'unmatched'],
		['<b id="a"><p><i></i></p></b>', ':has(u p i)', 'unmatched'],
		['<b id="a"><i></i></b>', ':has(:scope u i)', 'unmatched'],
		['<b id="a"><i></i></b>', ':not(:has(u i))', 'matched'],
		['<b id="a"></b><i></i>', ':has(+ u i)', 'unmatched'],
		['<b id="a"></b><p><i></i></p>', ':has(~ u i)', 'unmatched'],
		// An element in it may be in anything besides
		['<b id="a"><i></i></b>', ':has(:is(u i))', 'unknown'],
		['<b id="a"><i></i></b>', ':has(i:not(u i))', 'unknown'],
		['<b id="a"><i></i></b>', 'u :has(i)', 'unknown'],
	])('%s: %s is %s', (html, selector, expected) => {
		const el = select(html, 'a', PIECE);
		expect(withUnknownTop(() => state(el, selector))).toBe(expected);
	});
});
