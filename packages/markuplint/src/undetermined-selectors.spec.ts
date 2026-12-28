/**
 * The tables of "Selectors that cannot be determined statically" in `website/docs/guides/selectors.md`: neither an
 * undetermined selector nor its `:not()` matches.
 *
 * The selectors are matched directly and not through a rule, because a rule that reports a missing attribute
 * reports nothing on an element with a spread attribute, whether the selector matches or not.
 */
import { createTestDocument } from '@markuplint/ml-core';
import { describe, test, expect } from 'vitest';

const jsx = await import('@markuplint/jsx-parser');

/** Matches the last element of the name: `querySelector` does not look into the content of a `template` element. */
function matches(source: string, name: string, selector: string) {
	const document = createTestDocument(source, source.startsWith('<') ? {} : { parser: jsx });
	const element = document.nodeList.findLast(node => node.nodeName.toLowerCase() === name);
	if (!element?.is(element.ELEMENT_NODE)) {
		throw new Error(`The source has no ${name} element`);
	}
	return element.matches(selector);
}

const page = (body: string) => `<!doctype html><html><body>${body}</body></html>`;

const VALUE = 'const A = () => <script type={t} />;';
const SPREAD = 'const A = () => <p {...props}>a</p>;';
const CHILD = 'const A = () => <div><Unknown><p>a</p></Unknown></div>;';
const CONDITIONS = 'const A = () => <ul>{a && <li>a</li>}{b && <li>b</li>}</ul>;';
const OFFSET = 'const A = () => <html><body><section headingoffset={n}><h3>a</h3></section></body></html>;';
const ALL_LEVELS = ':heading(3, 4, 5, 6, 7, 8, 9)';

describe('neither an undetermined selector nor its :not() matches', () => {
	test.each([
		[VALUE, 'script', '[type="module"]'],
		[SPREAD, 'p', '[title]'],
		[CHILD, 'p', 'div > p'],
		[CONDITIONS, 'li', 'li + li'],
		[OFFSET, 'h3', ':heading(3)'],
	])('%s: %s, %s', (source, name, selector) => {
		expect(matches(source, name, selector)).toBe(false);
		expect(matches(source, name, `:not(${selector})`)).toBe(false);
	});
});

describe('a selector that the source is enough for matches the same element', () => {
	test.each([
		[VALUE, 'script', '[type]'],
		[SPREAD, 'p', 'p'],
		[CHILD, 'p', 'div p'],
		[CONDITIONS, 'li', 'li'],
		[OFFSET, 'h3', ':heading'],
		[OFFSET, 'h3', ALL_LEVELS],
	])('%s: %s, %s', (source, name, selector) => {
		expect(matches(source, name, selector)).toBe(true);
	});
});

describe('the level of a heading whose ancestors are not all known', () => {
	test('is determined in a page without an offset', () => {
		expect(matches(page('<h3>a</h3>'), 'h3', ':heading(3)')).toBe(true);
	});

	test.each([
		['an element with a spread attribute', 'const A = () => <html><body {...props}><h3>a</h3></body></html>;'],
		[
			'a component without a matching pretender',
			'const A = () => <html><body><Unknown><h3>a</h3></Unknown></body></html>;',
		],
		['a JSX file', 'const A = () => <h3>a</h3>;'],
		['an HTML file that is a part of a page', '<h3>a</h3>'],
		['the content of a template element', page('<template><h3>a</h3></template>')],
	])('is undetermined in %s', (_, source) => {
		expect(matches(source, 'h3', ':heading(3)')).toBe(false);
		expect(matches(source, 'h3', ':not(:heading(3))')).toBe(false);
		expect(matches(source, 'h3', ':heading')).toBe(true);
	});
});

describe('a selector with an undetermined part', () => {
	test('a compound selector does not match if any other part does not match', () => {
		expect(matches(SPREAD, 'p', 'div[title]')).toBe(false);
		expect(matches(SPREAD, 'p', ':not(div[title])')).toBe(true);
	});

	test('a compound selector is undetermined if all the other parts match', () => {
		expect(matches(SPREAD, 'p', 'p[title]')).toBe(false);
		expect(matches(SPREAD, 'p', ':not(p[title])')).toBe(false);
	});

	test.each(['[title], p', ':is([title], p)', ':where([title], p)'])('%s matches by its other item', selector => {
		expect(matches(SPREAD, 'p', selector)).toBe(true);
	});

	test(':has() and :closest() match by their other item', () => {
		const source = 'const A = () => <div><p {...props}>a</p></div>;';
		expect(matches(source, 'div', ':has([title], p)')).toBe(true);
		expect(matches(source, 'p', ':closest([title], div)')).toBe(true);
	});
});
