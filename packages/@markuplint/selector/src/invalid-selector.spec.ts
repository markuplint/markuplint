import specs from '@markuplint/html-spec';
import { JSDOM } from 'jsdom';
import { describe, test, expect } from 'vitest';

import { createSelector } from './create-selector.js';
import { InvalidSelectorError } from './invalid-selector-error.js';
import type { SelectorElement } from './types.js';

/**
 * What the creation of a selector throws, with and without `specs`: the check of a configuration creates it without.
 */
function errorsOf(selector: string): readonly unknown[] {
	return [undefined, specs].map(specsOrNone => {
		try {
			createSelector(selector, specsOrNone);
		} catch (error: unknown) {
			return error;
		}
		return null;
	});
}

function expectInvalid(selector: string, reason: string) {
	const expected = expect.objectContaining({ message: expect.stringContaining(reason) });
	const errors = errorsOf(selector);
	expect(errors).toStrictEqual([expected, expected]);
	expect(errors.every(error => error instanceof InvalidSelectorError)).toBe(true);
}

function namesOf(selector: string, doc: Document) {
	return [...doc.querySelectorAll('*')].filter(el => createSelector(selector).match(el)).map(el => el.nodeName);
}

/** An element of a host that is no DOM */
function element(props: Partial<SelectorElement>): SelectorElement {
	return {
		nodeType: 1,
		nodeName: 'a',
		localName: 'a',
		id: '',
		namespaceURI: null,
		classList: { contains: () => false },
		attributes: [],
		parentNode: null,
		childNodes: [],
		...props,
	} as unknown as SelectorElement;
}

const html = (code: string) => new JSDOM(code).window.document;
const xml = (code: string) => new JSDOM(code, { contentType: 'application/xml' }).window.document;

describe('an empty selector', () => {
	test.each(['', ' ', ',', '.a,', '.a, ', ', .a', '.a,, .b', '.a, , .b'])('"%s" is invalid', selector => {
		expectInvalid(selector, 'has an empty item');
	});

	test('a comma that is a part of a name or of a string ends no item', () => {
		const doc = html(String.raw`<p class="a,"></p><p title=","></p>`);
		expect(namesOf(String.raw`.a\,`, doc)).toStrictEqual(['P']);
		expect(namesOf('[title=","]', doc)).toStrictEqual(['P']);
	});
});

describe('a combinator without a compound selector on each side', () => {
	test.each([
		'p >',
		'p > ',
		'p +',
		'p ~',
		'a > > b',
		'a + > b',
		'.a, p >',
		':is(p >)',
		':where(p >)',
		':not(p >)',
		':closest(p >)',
		':has(>)',
		':has(p >)',
		':has(> > p)',
	])('%s is invalid', selector => {
		expectInvalid(selector, 'a combinator must be followed by a compound selector');
	});

	test('the white space at the end of a selector is no combinator', () => {
		expect(namesOf('p ', html('<p></p>'))).toStrictEqual(['P']);
	});
});

describe('a relative selector', () => {
	test.each([':is(> p)', ':where(+ p)', ':not(> p)', ':not(~ p)', ':closest(> p)', ':is(a, > p)', ':has(:is(> p))'])(
		'%s is invalid out of :has()',
		selector => {
			expectInvalid(selector, 'only the selectors of :has() start with a combinator');
		},
	);

	test.each(['> p', 'a, > p'])('%s is invalid at the top', selector => {
		expectInvalid(selector, 'Invalid selector: "> p" (only the selectors of :has() start with a combinator)');
	});

	test.each([
		[':has(> b)', ['P']],
		[':has(+ i)', ['P']],
		[':has(~ i)', ['P']],
	])('%s is valid', (selector, expected) => {
		expect(namesOf(`body ${selector}`, html('<p><b></b></p><i></i>'))).toStrictEqual(expected);
	});
});

describe('a type selector that does not come first in its compound selector', () => {
	test.each(['div*', '**', '*div', '.a*', '#a*', '[a]div', ':not(.x)p', ':is(div*)', 'ul > li*', 'div*|a'])(
		'%s is invalid',
		selector => {
			expectInvalid(selector, 'must come first');
		},
	);

	test('a class prefix of Selectors Level 5 is said to be unsupported', () => {
		expectInvalid('.foo-*', 'Unsupported class prefix selector');
		expectInvalid('div.foo-*', 'Unsupported class prefix selector');
	});

	test.each(['p.a', '*.a', '*|p.a', 'p:not(.b)', '.a:not(p > *)'])('%s is valid', selector => {
		expect(namesOf(selector, html('<p class="a"></p>'))).toStrictEqual(['P']);
	});
});

describe('a name that is not an identifier', () => {
	test.each([
		['a#', 'an ID selector has no name'],
		['p.', 'a class selector has no name'],
		['p..a', 'a class selector has no name'],
		['.a.', 'a class selector has no name'],
		['#1', '"1" is not an ID name'],
		['.1', '"1" is not a class name'],
		['.-1', '"-1" is not a class name'],
		['1p', '"1p" is not a tag name'],
		['50%', '"50%" is not a tag name'],
		['p(b)', '"p(b)" is not a tag name'],
		['p{}', '"p{}" is not a tag name'],
		['p}', '"p}" is not a tag name'],
		['@media', '"@media" is not a tag name'],
		[':not(.1)', '"1" is not a class name'],
		[':is(a, a#)', 'has no name'],
	])('%s is invalid', (selector, reason) => {
		expectInvalid(selector, reason);
	});

	test.each([
		[String.raw`#\31 a`, '<p id="1a"></p>'],
		[String.raw`.\31`, '<p class="1"></p>'],
		[String.raw`.a\:b`, '<p class="a:b"></p>'],
		[String.raw`.a\/b\.5`, '<p class="a/b.5"></p>'],
		['.-a', '<p class="-a"></p>'],
		['.--', '<p class="--"></p>'],
		['.--1', '<p class="--1"></p>'],
		['._1', '<p class="_1"></p>'],
		['.日本', '<p class="日本"></p>'],
		['.\u{1F600}', '<p class="\u{1F600}"></p>'],
	])('%s is valid', (selector, code) => {
		expect(namesOf(selector, html(code))).toStrictEqual(['P']);
	});
});

describe('an attribute selector', () => {
	test.each([
		['[title==x]', '== is not an operator'],
		['[title=x y]', '"y" is neither i nor s'],
		['[title="x" z]', '"z" is neither i nor s'],
		['[title*x]', 'it is read as'],
		['[title x]', 'it is read as'],
		['[title="x" "y"]', 'it is read as'],
	])('%s is invalid', (selector, reason) => {
		expectInvalid(selector, reason);
	});

	test.each([
		'[title=x]',
		'[ title = "x" ]',
		"[title='x']",
		'[title=X i]',
		'[title="X"I]',
		'[title="x" s]',
		'[title~=x]',
		'[title|=x]',
		'[title^=x]',
		'[title$=x]',
		'[title*=x]',
		// Not valid either, but accepted until the next major (#5566)
		'[tabindex=0]',
		'[src$=.svg]',
	])('%s is accepted', selector => {
		expect(namesOf(selector, html('<img title="x" tabindex="0" src="a.svg">'))).toStrictEqual(['IMG']);
	});
});

describe('a selector of which the parser leaves out a part', () => {
	test.each([':is(b)(b)', ':not(b)(b)', ':HAS(b)(b)', '*|*|p', ':heading(1)(2)'])('%s is invalid', selector => {
		expectInvalid(selector, 'it is read as');
	});
});

describe('a comment', () => {
	const doc = html('<p class="a"><b></b><i></i></p>');

	test.each([
		['p/**/', ['P']],
		['p /**/', ['P']],
		['p/**/ ', ['P']],
		['/**/p', ['P']],
		['/**/ p', ['P']],
		['p/**/.a', ['P']],
		['p > /**/ b', ['B']],
		['p /**/ > b', ['B']],
		['p/**/> b', ['B']],
		['p/**/ /**/> /**/ /**/b', ['B']],
		['p/**/ b', ['B']],
		['p /**/ b', ['B']],
		['b/**/,/**/i', ['B', 'I']],
		['i:not(/**/b/**/)', ['I']],
		['p:has(/**/ > b)', ['P']],
		['p:has(> /**/ b)', ['P']],
		['b:has(/**/ + i)', ['B']],
		['p:is(/**/)', []],
	])('%s is what it is without it', (selector, expected) => {
		expect(namesOf(selector, doc)).toStrictEqual(expected);
	});

	test('separates what is beside it', () => {
		expectInvalid('p/**/b', 'must come first');
	});

	test.each(['/**/', 'p, /**/', 'p, /**/ ', ':not(/**/)', ':not(p, /**/ )'])('%s has an empty item', selector => {
		expectInvalid(selector, 'has an empty item');
	});

	test.each(['p > /**/', 'p > /**/ > b'])('%s has nothing after a combinator', selector => {
		expectInvalid(selector, 'a combinator must be followed by a compound selector');
	});

	test('in the argument of an extended pseudo-class', () => {
		const el = html('<a href="x">x</a>').querySelector('a')!;
		expect(createSelector(':model(/**/interactive/**/)', specs).match(el)).toBeTruthy();
		expect(createSelector(':aria(has/**/name)', specs).match(el)).toBeTruthy();
	});
});

describe('a pseudo-class that takes a selector list, without parentheses', () => {
	test.each([':not', ':NOT', 'p:not', 'p:not > b', ':has', ':is', ':where', ':closest', ':is(:not)'])(
		'%s is invalid',
		selector => {
			expectInvalid(selector, 'needs a selector list in parentheses');
		},
	);
});

describe(':has() in :has()', () => {
	test.each([':has(:has(b))', ':has(> p:has(b))', ':has(:is(:has(b)))', ':has(:not(:has(b)))', ':HAS(:Has(b))'])(
		'%s is invalid',
		selector => {
			expectInvalid(selector, ':has() cannot be nested');
		},
	);

	test('two of them beside each other are valid', () => {
		expect(namesOf('p:has(b):has(i)', html('<p><b></b><i></i></p>'))).toStrictEqual(['P']);
	});
});

describe('a namespace prefix', () => {
	test.each(['foo|div', 'foo|*', 'html|div', 'xlink|a', 'foo|div > ul', ':is(foo|div)', ':not(foo|div)'])(
		'%s is invalid when it is created: the engine has no such prefix for an element',
		selector => {
			expectInvalid(selector, 'namespace is not supported');
		},
	);

	test.each(['foo|.a', 'svg|.a', '|.a', '*|.a', 'svg|#i', 'foo|#i', ':not(foo|.a)', ':has(foo|.a)'])(
		'%s is invalid: a class and an ID have no namespace',
		selector => {
			expectInvalid(selector, 'selector takes no namespace prefix');
		},
	);

	test('a type selector after a class that has a bar is not said to have a prefix that is unknown', () => {
		expectInvalid('.a|p', '".a" is not a namespace prefix');
	});

	test.each(['[foo|id]', ':not([foo|id])'])(
		'%s is invalid when it is created: the engine has no such prefix for an attribute',
		selector => {
			expectInvalid(selector, 'the foo namespace is not supported');
		},
	);

	const doc = () =>
		html(
			'<!doctype html><a href="x"></a><svg><a href="x"></a><a xlink:href="x"></a><g xml:lang="en"></g></svg><math></math>',
		);

	test.each([
		['svg|a', ['a', 'a']],
		['SVG|a', ['a', 'a']],
		['mml|*', ['math']],
		['*|a', ['A', 'a', 'a']],
		['a', ['A', 'a', 'a']],
		// Every element of an HTML document is in a namespace
		['|a', []],
		['|*', []],
	])('%s matches the elements of the namespace', (selector, expected) => {
		expect(namesOf(selector, doc())).toStrictEqual(expected);
	});

	test.each([
		['[xlink|href]', ['a']],
		['[XLINK|href]', ['a']],
		['[|href]', ['A', 'a']],
		['[*|href]', ['A', 'a', 'a']],
		['[xml|lang]', ['g']],
		['[html|lang]', []],
		['[html|href]', []],
		['[svg|href]', []],
		['[|lang]', []],
		['[lang]', []],
		['[*|lang]', ['g']],
		[String.raw`[xml\:lang]`, ['g']],
		[String.raw`[xlink\:href]`, ['a']],
		['[href]', ['A', 'a', 'a']],
		[String.raw`[xml|xml\:lang]`, []],
		[String.raw`[*|xlink\:href]`, []],
	])('%s matches the attributes of the namespace', (selector, expected) => {
		expect(namesOf(selector, doc())).toStrictEqual(expected);
	});

	test('html and svg match an attribute that is in the namespace', () => {
		const doc = html('<p></p><i></i>');
		doc.querySelector('p')!.setAttributeNS('http://www.w3.org/2000/svg', 'svg:href', 'x');
		doc.querySelector('i')!.setAttributeNS('http://www.w3.org/1999/xhtml', 'html:href', 'x');
		expect(namesOf('[svg|href]', doc)).toStrictEqual(['P']);
		expect(namesOf('[html|href]', doc)).toStrictEqual(['I']);
	});

	test('an attribute that declares a namespace is matched by its whole name, and by its local name with a namespace', () => {
		const doc = html('<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"></svg>');
		expect(namesOf('[xmlns]', doc)).toStrictEqual(['svg']);
		expect(namesOf('[|xmlns]', doc)).toStrictEqual([]);
		expect(namesOf('[*|xlink]', doc)).toStrictEqual(['svg']);
		expect(namesOf('[xlink]', doc)).toStrictEqual([]);
	});

	test.each([null, '', undefined])('a host may give %o for no namespace', none => {
		const attr = { name: 'id', localName: 'id', value: 'x', namespaceURI: none as null };
		const el = element({ namespaceURI: none as null, attributes: [attr] });
		expect(createSelector('|a').match(el)).toStrictEqual([0, 0, 1]);
		expect(createSelector('[|id]').match(el)).toStrictEqual([0, 1, 0]);
		expect(createSelector('svg|a').match(el)).toBe(false);
		expect(createSelector('[svg|id]').match(el)).toBe(false);
	});

	test('without a name before the bar, it is an element that has no namespace', () => {
		const doc = xml('<r><a/><a xmlns="http://www.w3.org/1999/xhtml"/></r>');
		const selector = createSelector('|a');
		expect([...doc.querySelectorAll('*')].map(el => selector.match(el))).toStrictEqual([false, [0, 0, 1], false]);
	});
});

describe(':root', () => {
	test('is the document element of a document that is not HTML', () => {
		const doc = xml('<svg xmlns="http://www.w3.org/2000/svg"><svg/><g/></svg>');
		expect(namesOf(':root', doc)).toStrictEqual(['svg']);
		expect(namesOf(':not(:root)', doc)).toStrictEqual(['svg', 'g']);
	});

	test('is the html element of an HTML document', () => {
		expect(namesOf(':root', html('<!doctype html><svg></svg>'))).toStrictEqual(['HTML']);
	});

	test('is no html element without the namespace of HTML that is not at the top', () => {
		expect(namesOf(':root', xml('<r><html/></r>'))).toStrictEqual(['r']);
	});

	test.each([
		['http://www.w3.org/2000/svg', false, [0, 1, 0]],
		// A component, such as an SVG that another file puts into a page
		['http://www.w3.org/2000/svg', true, false],
		// The HTML parser puts it into an html element, which the host may leave out
		['http://www.w3.org/1999/xhtml', false, false],
	])('of an element in %s at the top of a document (a part of a page: %s)', (namespaceURI, isFragment, expected) => {
		const parentNode = { nodeType: 9, nodeName: '#document', isFragment } as unknown as SelectorElement;
		expect(createSelector(':root').match(element({ namespaceURI, parentNode }))).toStrictEqual(expected);
	});

	test('is no element at the top of a fragment', () => {
		const svg = JSDOM.fragment('<svg></svg>').firstElementChild!;
		expect(createSelector(':root').match(svg)).toBe(false);
	});
});

describe('a pseudo-class that the engine does not match', () => {
	test.each([':enabled', ':disabled', ':checked', ':nth-child(2)', ':blank', ':nth-col(2)'])(
		'%s is said to be unsupported yet',
		selector => {
			expectInvalid(selector, `Unsupported pseudo ${selector} selector yet.`);
		},
	);
});
