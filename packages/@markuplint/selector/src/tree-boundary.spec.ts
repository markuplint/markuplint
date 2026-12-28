// @ts-nocheck

import type { RegexSelector } from './types.js';

import { JSDOM } from 'jsdom';
import { describe, test, expect, beforeEach, vi } from 'vitest';

import { isContentModelFirstChild } from './content-model-first-child.js';
import { matchSelector } from './match-selector.js';
import { Selector } from './selector.js';

beforeEach(() => {
	const dom = new JSDOM();
	globalThis.Element = dom.window.Element;
});

/**
 * Wraps an element of a plain DOM so that it tells what a host with trees of its own tells: the
 * parent in its tree, and whether its children are in a tree of their own.
 *
 * @param el - An element
 * @param members - The optional members of `SelectorElement` to add
 * @returns The element that has them
 */
function withMembers(el: Element, members: Record<string, unknown>) {
	return new Proxy(el, {
		get(target, name) {
			if (typeof name === 'string' && name in members) {
				return members[name];
			}
			const value = Reflect.get(target, name);
			return typeof value === 'function' ? value.bind(target) : value;
		},
	});
}

function pOf(html: string) {
	const el = JSDOM.fragment(html).querySelector('p');
	if (!el) {
		throw new Error('An element is not created');
	}
	return el;
}

describe('treeParentElement', () => {
	const html = '<section><div><p></p></div></section>';

	test('is not read from a plain DOM, whose parentElement is what the tree says', () => {
		expect(new Selector('section p').match(pOf(html)) !== false).toBe(true);
		expect(new Selector('div > p').match(pOf(html)) !== false).toBe(true);
	});

	test('a descendant combinator stops where the element has no parent in its tree', () => {
		const p = withMembers(pOf(html), { treeParentElement: null });
		expect(new Selector('section p').match(p)).toBe(false);
		expect(new Selector('div p').match(p)).toBe(false);
	});

	test('a child combinator reads it instead of parentElement', () => {
		const p = withMembers(pOf(html), { treeParentElement: null });
		expect(new Selector('div > p').match(p)).toBe(false);
	});

	test(':closest stops where the element has no parent in its tree', () => {
		const p = withMembers(pOf(html), { treeParentElement: null });
		expect(new Selector('p:closest(div)').match(p)).toBe(false);
		expect(new Selector('p:closest(div)').match(pOf(html)) !== false).toBe(true);
	});

	test('the parent that it names is the one the combinator matches', () => {
		const original = pOf(html);
		const section = original.parentElement.parentElement;
		const p = withMembers(original, { treeParentElement: section });
		expect(new Selector('section > p').match(p) !== false).toBe(true);
		expect(new Selector('div > p').match(p)).toBe(false);
	});

	test('a regular expression selector reads it as well', () => {
		const matches = (el: Element, nodeName: string, combinator: string) =>
			matchSelector(el, { nodeName, combination: { combinator, nodeName: 'p' } }).matched;
		expect(matches(pOf(html), 'div', '>')).toBe(true);
		expect(matches(pOf(html), 'section', ' ')).toBe(true);
		const p = withMembers(pOf(html), { treeParentElement: null });
		expect(matches(p, 'div', '>')).toBe(false);
		expect(matches(p, 'section', ' ')).toBe(false);
	});
});

describe('treeChildren', () => {
	test(':has looks into them instead of children, at any depth', () => {
		const section = JSDOM.fragment('<section><p></p></section>').querySelector('section');
		const nav = JSDOM.fragment('<nav><a></a></nav>').querySelector('nav');
		const host = withMembers(section, { treeChildren: [nav] });
		expect(['section:has(nav)', 'section:has(a)'].map(s => new Selector(s).match(host) !== false)).toStrictEqual([
			true,
			true,
		]);
		expect(new Selector('section:has(p)').match(host)).toBe(false);
	});
});

describe('treeSiblings', () => {
	/** A `p` that is alone in the markup, in the middle of `a<b></b> <p></p><i></i><u></u>` in its tree */
	const surrounded = () => {
		const members = {
			get treeSiblings() {
				return siblings;
			},
		};
		const [text, b, space, i, u] = JSDOM.fragment('a<b></b> <i></i><u></u>').childNodes;
		const p = withMembers(pOf('<div><p></p></div>'), members);
		const siblings = [text, withMembers(b, members), space, p, withMembers(i, members), withMembers(u, members)];
		return p;
	};

	test.each([
		['b + p', true],
		['b ~ p', true],
		['i + p', false],
		['i ~ p', false],
		['p:first-child', false],
		['p:has(+ i)', true],
		['p:has(+ u)', false],
		['p:has(~ u)', true],
		['p:has(~ b)', false],
	])('a sibling combinator and `:first-child` read them: %s', (selector, expected) => {
		expect(new Selector(selector).match(surrounded()) !== false).toBe(expected);
	});

	test.each([
		['b', '+', true],
		['i', '+', false],
		['b', '~', true],
		['i', ':has(+)', true],
		['u', ':has(+)', false],
		['u', ':has(~)', true],
		['b', ':has(~)', false],
	])('a regular expression selector reads them: %s %s', (nodeName, combinator, expected) => {
		const selector = { nodeName, combination: { combinator, nodeName: 'p' } };
		expect(matchSelector(surrounded(), selector).matched).toBe(expected);
	});

	test('what is rendered away among them is passed over, and found by its name', () => {
		const [b, slot] = JSDOM.fragment('<b></b><slot></slot>').childNodes;
		const members = {
			get treeSiblings() {
				return siblings;
			},
		};
		const p = withMembers(pOf('<div><p></p></div>'), members);
		const siblings = [
			withMembers(b, members),
			withMembers(withMembers(slot, members), { isRenderedAway: true }),
			p,
		];
		expect(new Selector('b + p').match(p) !== false).toBe(true);
		expect(new Selector('slot + p').match(p) !== false).toBe(true);
		expect(new Selector(':not(b) + p').match(p)).toBe(false);
		siblings.shift();
		expect(new Selector('p:first-child').match(p) !== false).toBe(true);
		expect(isContentModelFirstChild(p)).toBe(true);
	});

	test('`:has(~ …)` finds the siblings of what is rendered away among them', () => {
		const members = {
			get treeSiblings() {
				return siblings;
			},
		};
		const p = withMembers(pOf('<div><p></p></div>'), members);
		const slot = withMembers(JSDOM.fragment('<slot></slot>').firstChild, members);
		const siblings = [slot, p];
		expect(new Selector('slot:has(~ p)').match(slot) !== false).toBe(true);
		siblings[0] = withMembers(slot, { isRenderedAway: true });
		expect(new Selector('slot:has(~ p)').match(siblings[0]) !== false).toBe(true);
	});

	test.each([
		['', true],
		[' <!-- a -->', true],
		['a', false],
		['<b></b>', false],
	])(
		'the first child of a content model is the one with no element and no text before it in them: "%s"',
		(html, expected) => {
			const p = withMembers(pOf('<div>a<b></b><p></p></div>'), {
				get treeSiblings() {
					return [...JSDOM.fragment(html).childNodes, p];
				},
			});
			expect(isContentModelFirstChild(p)).toBe(expected);
		},
	);
});

describe('getElementsBeside', () => {
	/** `<b></b><template><i></i></template><p></p>`, whose `template` the output does not have */
	const place = (members: Record<string, unknown>) => {
		const [b, template, i, p] = JSDOM.fragment('<b></b><template></template><i></i><p></p>').children;
		const elements = [b, template, i, p].map((el, at) =>
			withMembers(el, {
				...(el === template ? members : {}),
				parentElement: null,
				getElementsBeside: (side: string) =>
					(side === 'before' ? elements.slice(0, at).toReversed() : elements.slice(at + 1)).filter(
						other => !(at === 2 && other === elements[1]) && !(at === 1 && other === elements[2]),
					),
			}),
		);
		const inTemplate = elements[2]!;
		elements[2] = withMembers(inTemplate, { parentElement: elements[1] });
		return elements;
	};
	const [B, TEMPLATE, I, P] = [0, 1, 2, 3];

	test.each([
		['b ~ template', TEMPLATE, 'b:has(~ template)', B, true],
		['b + template', TEMPLATE, 'b:has(+ template)', B, true],
		['template ~ p', P, 'template:has(~ p)', TEMPLATE, true],
		// Nothing but what is in the `template` is between the two
		['template + p', P, 'template:has(+ p)', TEMPLATE, true],
		['b + i', I, 'b:has(+ i)', B, true],
		['i + p', P, 'i:has(+ p)', I, true],
		['b ~ p', P, 'b:has(~ p)', B, true],
		['b + p', P, 'b:has(+ p)', B, false],
		// What it holds is not beside it
		['template ~ i', I, 'template:has(~ i)', TEMPLATE, false],
		// It is found by its name alone
		[':not(b, i) ~ p', P, 'b:has(~ :not(i, p))', B, false],
		[':not(b, i) + p', P, 'b:has(+ :not(i, p))', B, false],
	])('tells both sides alike: %s, and %s', (selector, at, converse, other, expected) => {
		const answers = [{ isRenderedAway: true }, { isInNoTree: true }].flatMap(members => {
			const elements = place(members);
			return [new Selector(selector).match(elements[at]), new Selector(converse).match(elements[other])];
		});
		expect(answers.map(Array.isArray)).toStrictEqual(Array.from({ length: 4 }, () => expected));
	});

	test('what tells a slot is a sibling of what it is written beside', () => {
		const template = JSDOM.fragment('<div><b></b><template></template></div>').querySelector('template');
		const members = { getElementsBeside: () => [], isRenderedAway: true };
		const matches = (tellsSlot: boolean) =>
			new Selector('b ~ template').match(withMembers(template, { ...members, tellsSlot })) !== false;
		expect([matches(true), matches(false)]).toStrictEqual([true, false]);
	});
});

test('`:has(+ …)` asks only the next one of the siblings in a plain DOM', () => {
	const countReads = (length: number) => {
		const { window } = new JSDOM('<p></p>'.repeat(length));
		const read = vi.spyOn(window.Element.prototype, 'previousElementSibling', 'get');
		expect(new Selector('p:has(+ p)').match(window.document.querySelector('p')) !== false).toBe(true);
		return read.mock.calls.length;
	};
	expect(countReads(10)).toBeGreaterThan(0);
	expect(countReads(20)).toBe(countReads(10));
});

test('`~` asks each of the siblings once', () => {
	const { window } = new JSDOM('<p></p>'.repeat(10));
	const read = vi.spyOn(window.Element.prototype, 'attributes', 'get');
	expect(new Selector('[title] ~ p').match(window.document.body.lastElementChild)).toBe(false);
	expect(read).toHaveBeenCalledTimes(9);
});

describe('the element that a `:has()` is about', () => {
	test('is forgotten when the `:has()` is matched', () => {
		const [i, b] = JSDOM.fragment('<i></i><b></b>').children;
		expect(new Selector(':has(u)').match(i)).toBe(false);
		expect(new Selector(':scope ~ b').match(b, i) !== false).toBe(true);
	});

	test('is not the scoping root of a selector that a pseudo-class in the `:has()` matches', () => {
		const [i, u] = JSDOM.fragment('<i></i><u></u><b></b>').children;
		const afterU = new Selector(':scope ~ b');
		const selector = new Selector('i:has(~ :after-u)', {
			'after-u': () => el => ({
				specificity: [0, 1, 0],
				...(afterU.match(el, u) === false ? { matched: false } : { matched: true, nodes: [el], has: [] }),
			}),
		});
		expect(selector.match(i) !== false).toBe(true);
	});

	test('is asked anew for each element, though a host says that its tree does not change', () => {
		const members = {
			isSettled: true,
			get treeSiblings() {
				return siblings;
			},
		};
		const siblings = [...JSDOM.fragment('<p></p><b></b><p></p><i></i>').children].map(el =>
			withMembers(el, members),
		);
		const [one, , other] = siblings;
		const selector = new Selector('p:has(~ b ~ i)');
		expect([selector.match(one) !== false, selector.match(other) !== false]).toStrictEqual([true, false]);
	});
});

describe('isHTMLTemplateElement', () => {
	test(':has does not look into the children of an element that has a tree of their own', () => {
		const section = JSDOM.fragment('<section><p></p></section>').querySelector('section');
		expect(new Selector('section:has(p)').match(section) !== false).toBe(true);
		expect(new Selector('section:has(p)').match(withMembers(section, { isHTMLTemplateElement: true }))).toBe(false);
	});
});

/** What a selector tells of an element: it matches, it does not, or the markup does not decide it */
function stateOf(selector: string, el: Element) {
	const result = new Selector(selector).matchWithUnknown(el);
	return result === false ? 'unmatched' : 'unknown' in result ? 'unknown' : 'matched';
}

describe('isRenderedWith', () => {
	/** The elements of the markup as siblings, each of which tells `renderedWith[i]` of any other one */
	const siblings = (html: string, renderedWith: readonly string[]) => {
		const list: Element[] = [...JSDOM.fragment(html).children].map((el, i) =>
			withMembers(el, {
				isRenderedWith: () => renderedWith[i],
				get treeSiblings() {
					return list;
				},
			}),
		);
		return list;
	};

	test.each([
		['always', 'always', 'matched'],
		['always', 'maybe', 'matched'],
		['maybe', 'always', 'matched'],
		['maybe', 'maybe', 'unknown'],
		['never', 'never', 'unmatched'],
	])('two elements are siblings if one that is there tells that the other is: %s, %s: %s', (one, other, expected) => {
		const [i, p] = siblings('<i></i><p></p>', [one, other]);
		expect(['i + p', 'i ~ p', 'p:not(:first-child)'].map(s => stateOf(s, p))).toStrictEqual(
			Array.from({ length: 3 }, () => expected),
		);
		expect(['i:has(+ p)', 'i:has(~ p)'].map(s => stateOf(s, i))).toStrictEqual([expected, expected]);
		const regex = (combinator: string) =>
			matchSelector(p, { nodeName: 'i', combination: { combinator, nodeName: 'p' } });
		expect([regex('+'), regex('~')].map(({ matched, unknown }) => [matched, unknown ?? false])).toStrictEqual(
			Array.from({ length: 2 }, () => [expected === 'matched', expected === 'unknown']),
		);
		expect(isContentModelFirstChild(p)).toBe(expected !== 'matched');
	});

	test.each([
		['b + p', 'unknown'],
		['i + p', 'unknown'],
		[':is(b, i) + p', 'matched'],
		['u + p', 'unmatched'],
		[':is(u, i) + p', 'unknown'],
		['b ~ p', 'matched'],
		['i ~ p', 'unknown'],
		['u ~ p', 'matched'],
	])(
		'the next sibling is the first one that is there for certain, or one before it that may be: %s: %s',
		(selector, expected) => {
			const elements = siblings('<u></u><b></b><i></i><p></p>', ['always', 'always', 'maybe', 'maybe']);
			expect(stateOf(selector, elements[3])).toBe(expected);
		},
	);
});

describe('isRenderedAway', () => {
	/** The `li` of `<ul><template><li></li></template></ul>`, whose `template` the output does not have */
	const li = () => {
		const ul = JSDOM.fragment('<ul><template></template></ul>').querySelector('ul');
		const template = withMembers(ul.firstElementChild, { isRenderedAway: true, treeParentElement: ul });
		return withMembers(JSDOM.fragment('<li></li>').firstElementChild, {
			parentElement: template,
			treeParentElement: ul,
		});
	};

	test.each([
		['ul > li', true],
		['ul li', true],
		['li:closest(ul)', true],
		['template > li', true],
		['template li', true],
		['ul > template > li', true],
		['li:closest(template)', true],
		['* > li', true],
		[':not(ul) > li', false],
		[':not(ul) li', false],
		['li:closest(:not(ul))', false],
		[':is(template, ol) > li', true],
		[':is(template, :not(ul)) > li', true],
	])(
		'an element that the output does not have is passed through, and found by its name: %s',
		(selector, expected) => {
			expect(new Selector(selector).match(li()) !== false).toBe(expected);
		},
	);

	test.each([
		[':where(template, :not(ul)) li', true],
		[':is(x-x, :is(template, :not(ul))) > li', true],
		// What names the element does not match it, and what matches it does not name it
		[':is(x-x, :not(ul)) > li', false],
	])('each selector of a list is one of its own: %s', (selector, expected) => {
		expect(new Selector(selector).match(li()) !== false).toBe(expected);
	});

	test('it is found as the scoping root', () => {
		const el = li();
		expect(new Selector(':scope > li').match(el, el.parentElement) !== false).toBe(true);
	});

	test.each([
		['ul', '>', true],
		['template', '>', true],
		['template', ' ', true],
		['/^(?!ul$)/', '>', false],
		['/^(?!ul$)/', ' ', false],
	])('a regular expression selector does the same: %s %s', (nodeName, combinator, expected) => {
		expect(matchSelector(li(), { nodeName, combination: { combinator, nodeName: 'li' } }).matched).toBe(expected);
	});
});

describe('isPretending', () => {
	/** The `p` in a component `x-card` with `kind="a"`, which stands for a `section` with `class="b"` */
	const p = () => {
		const [written, rendered] = JSDOM.fragment('<x-card kind="a"></x-card><section class="b"></section>').children;
		let shown = rendered;
		const card = new Proxy(written, {
			get: (_, name) => {
				if (name === 'isPretending') {
					return true;
				}
				if (name === 'readAsWritten') {
					return (read: () => unknown) => {
						shown = written;
						try {
							return read();
						} finally {
							shown = rendered;
						}
					};
				}
				return Reflect.get(shown, name);
			},
		});
		return withMembers(JSDOM.fragment('<p></p>').firstElementChild, { parentElement: card });
	};

	test.each([
		['section > p', true],
		['x-card > p', true],
		['x-card p', true],
		['section.b > p', true],
		['x-card[kind=a] > p', true],
		['section[kind=a] > p', false],
		['x-card.b > p', false],
		['x-card:not(section) > p', true],
		[':not(section) > p', false],
		['p:closest(x-card)', true],
		['p:closest(section)', true],
		['p:closest(:not(section))', false],
	])('a component is matched as what it stands for and by its own name: %s', (selector, expected) => {
		expect(new Selector(selector).match(p()) !== false).toBe(expected);
	});

	test.each([
		[{ nodeName: 'section' }, true],
		[{ nodeName: 'x-card' }, true],
		[{ attrName: 'kind' }, true],
		[{ attrValue: 'a' }, true],
		[{ attrValue: 'b' }, true],
		[{ nodeName: '/^(?!section$)/' }, false],
	])('a regular expression selector does the same: %j', (parent, expected) => {
		expect(matchSelector(p(), { ...parent, combination: { combinator: '>', nodeName: 'p' } }).matched).toBe(
			expected,
		);
	});

	// `one` is any selector that matches or does not match the component. The component is the parent, then the element itself
	describe.each([
		['the parent', (one: string) => matchSelector(p(), `:is(${one}) > p`)],
		['the element itself', (one: string) => matchSelector(p().parentElement, `:is(${one})`)],
	])('each selector of a list is one of its own: %s', (_, match) => {
		test.each([
			['x-card, :not(section)', true],
			['[kind=a], :not(section)', true],
			[':not(section), x-card', true],
			['x-y, :is(x-card, :not(section))', true],
			['x-card, :scope', true],
			['section, :not(section)', true],
			// What names the component does not match it, and what matches it as it is written does not name it
			['x-y, :not(section)', false],
			['x-y, :is(x-z, :not(section))', false],
			// Each is read in one way as a whole
			['section[kind=a], :not(section)', false],
			['section:is(x-card, :not(section))', false],
			['[kind=a]:is(x-y, :not(section))', true],
			[':is(x-card, :not(section)):is(x-y, :not(x-z))', true],
			[':is(x-y, :not(section)):is(x-z, :not(p))', false],
		])('%s: %s', (list, expected) => {
			expect(match(list).matched).toBe(expected);
		});
	});

	describe('the component itself', () => {
		const card = () => p().parentElement;

		test.each([
			['section', true],
			['x-card', true],
			['section.b', true],
			['x-card[kind=a]', true],
			['section[kind=a]', false],
			['x-card.b', false],
			['x-card:not(section)', true],
			[':is(x-card, i)', true],
			// These name nothing, so they are about the element that it stands for
			['*', true],
			[':not(section)', false],
			[':is(:not(section))', false],
			[':not(i)', true],
			['*:not(section)', false],
		])('is matched as what it stands for and by its own name: %s', (selector, expected) => {
			expect(matchSelector(card(), selector).matched).toBe(expected);
		});

		test.each([
			[{ nodeName: 'section' }, true],
			[{ nodeName: 'x-card' }, true],
			[{ attrName: 'kind' }, true],
			[{ attrValue: 'a' }, true],
			[{ attrValue: 'b' }, true],
			[{ nodeName: '/^(?!section$)/' }, false],
			[{ nodeName: '/^(?!i$)/' }, true],
			[{ nodeName: 'x-card', attrValue: 'b' }, false],
			// A pattern of some names
			[{ nodeName: '/^x/' }, true],
			[{ nodeName: '/^x-/' }, true],
			[{ nodeName: '/-/' }, true],
			// A pattern of all names but some
			[{ nodeName: '/^(?!s)/' }, false],
			[{ nodeName: '/^[^s]/' }, false],
		])('a regular expression selector does the same: %j', (selector, expected) => {
			expect(matchSelector(card(), selector).matched).toBe(expected);
		});

		test('the specificity is that of the most specific selector that matches it, in either way', () => {
			expect(matchSelector(card(), 'section, x-card[kind=a], x-card.b')).toStrictEqual({
				matched: true,
				selector: 'section, x-card[kind=a], x-card.b',
				specificity: [0, 1, 1],
			});
		});

		test('`Selector#match()` reads the component only as it is read at the moment', () => {
			const selector = new Selector('x-card');
			const el = card();
			expect(selector.match(el)).toBe(false);
			expect(el.readAsWritten(() => selector.match(el))).toStrictEqual([0, 0, 1]);
		});
	});

	describe('what a combinator joins to the component', () => {
		/**
		 * The last element of a fragment, in which each `x-card` stands for a `section`. As a host that has `readAsRendered`
		 * does, a component says that it stands for another element only while it is not read as it is written.
		 */
		const last = (html: string) => {
			let asWritten = new Set<unknown>();
			const readWith = (elements: ReadonlySet<unknown>, read: () => unknown) => {
				const before = asWritten;
				asWritten = elements;
				try {
					return read();
				} finally {
					asWritten = before;
				}
			};
			const wrapped = new Map<Element, Element>();
			const wrap = (el: Element): Element => {
				const isCard = el.localName === 'x-card';
				const section = el.ownerDocument.createElement('section');
				const proxy = new Proxy(el, {
					get: (_, name) => {
						const isPretending = isCard && !asWritten.has(proxy);
						if (name === 'isPretending') {
							return isPretending;
						}
						if (name === 'readAsWritten') {
							return (read: () => unknown) => readWith(new Set([...asWritten, proxy]), read);
						}
						if (name === 'readAsRendered') {
							return (read: () => unknown) => readWith(new Set(), read);
						}
						if (name === 'localName' && isPretending) {
							return section.localName;
						}
						const value = Reflect.get(el, name);
						if (name === 'children') {
							return [...value].map(child => toWrapped(child));
						}
						if (value && ['parentElement', 'previousElementSibling', 'nextElementSibling'].includes(name)) {
							return toWrapped(value);
						}
						return typeof value === 'function' ? value.bind(el) : value;
					},
				});
				return proxy;
			};
			const toWrapped = (el: Element) => {
				const proxy = wrapped.get(el) ?? wrap(el);
				wrapped.set(el, proxy);
				return proxy;
			};
			return toWrapped([...JSDOM.fragment(html).querySelectorAll('*')].at(-1));
		};

		test.each([
			['<main><x-card></x-card></main>', 'main:has(> section) > x-card', true],
			['<main><x-card></x-card></main>', 'main:has(> x-card) > x-card', true],
			['<main><x-card></x-card></main>', 'main:not(:has(> section)) > x-card', false],
			['<main><x-card></x-card></main>', 'main:has(> section) x-card', true],
			['<main><x-card></x-card></main>', ':is(main:has(> section) > x-card)', true],
			['<main><x-card></x-card></main>', 'x-card:closest(main:has(> section))', true],
			['<main><i></i><x-card></x-card></main>', 'i:has(+ section) + x-card', true],
			['<main><i></i><x-card></x-card></main>', 'i:not(:has(~ section)) ~ x-card', false],
			['<main><x-card></x-card></main>', 'main > x-card:not(section)', true],
		])('is about the element that it stands for: %s: %s', (html, selector, expected) => {
			expect(matchSelector(last(html), selector).matched).toBe(expected);
		});

		test('is about the element that it stands for, while a caller reads the component as it is written', () => {
			const el = last('<main><x-card></x-card></main>');
			expect(el.readAsWritten(() => new Selector('main:has(> section) > x-card').match(el))).toStrictEqual([
				0, 0, 3,
			]);
			expect(el.readAsWritten(() => new Selector('main:has(> x-card) > section').match(el))).toBe(false);
		});
	});
});

describe('isDirective', () => {
	/** Two elements in different branches: `<i x-if="a"></i><p x-else title="b"></p>` */
	const branches = () => {
		const isDirective = (name: string) => name.startsWith('x-');
		const [i, p] = JSDOM.fragment('<i x-if="a"></i><p x-else title="b"></p>').children;
		const members = (el: Element, siblings: Record<string, unknown>) => ({
			attributes: [...el.attributes].map(({ name, localName, value, namespaceURI }) => ({
				name,
				localName,
				value,
				namespaceURI,
				isDirective: isDirective(name),
			})),
			isRenderedWith: () => 'never',
			...siblings,
		});
		const first = withMembers(i, members(i, {}));
		const second = withMembers(p, members(p, { previousElementSibling: first }));
		return withMembers(second, { treeSiblings: [first, second] });
	};

	test.each([
		['i + p', false],
		['i + p[title]', false],
		['i[x-if] + p', true],
		['[x-if] ~ p', true],
		['i + p[x-else]', true],
		['i ~ :is(p[x-else])', true],
		['i + :is(p, [x-else])', true],
		['b + p[x-else]', false],
		['b ~ [x-else]', false],
		// Of a list, it is the selector that matches the element that has to name one
		[':is(i[x-if], b) + p', true],
		[':is(b[x-if], i) + p', false],
		['i + :is(p, b[x-else])', false],
		['i + :is(:is(p, b[x-else]), u)', false],
		['i:is(b, [x-if]) ~ p', true],
		// A list in a selector that names one
		['p[x-else]:is(b, i + p)', true],
		['p:is(i + p)[x-else]', true],
		['p[x-else]:is(:is(i ~ p))', true],
		['p[x-else]:not(i + p)', false],
		['p[title]:is(i + p)', false],
		['p[title]:not(i + p)', true],
		['p[x-else]:is(b + p)', false],
	])('a selector that names a directive finds a sibling of another branch: %s', (selector, expected) => {
		expect(new Selector(selector).match(branches()) !== false).toBe(expected);
	});
});

describe('rendersUnknownElement', () => {
	const html = '<section><x-x class="c"><p></p></x-x></section>';
	const p = (members: Record<string, unknown> = {}) => {
		const el = pOf(html);
		return withMembers(el, {
			parentElement: withMembers(el.parentElement, { rendersUnknownElement: true, ...members }),
		});
	};
	const outcome = (selector: string, el: Element, scope?: Element) => {
		const [result] = new Selector(selector).search(el, scope);
		return result.matched ? 'matched' : result.unknown ? 'unknown' : 'unmatched';
	};

	test.each([
		// What the parent is, or is not
		['dl > p', 'unknown'],
		['svg|* > p', 'unknown'],
		[':not(ul) > p', 'unknown'],
		[':not(dl > p)', 'unknown'],
		[':is(dl, ul) > p', 'unknown'],
		// Of the parent of the component as well
		['section > x-y > p', 'unknown'],
		// The component by its name
		['x-x > p', 'matched'],
		['.c > p', 'matched'],
		[':is(x-x, :not(ul)) > p', 'matched'],
		[':is(x-y, :not(ul)) > p', 'unknown'],
		[':is(dl, :scope) > p', 'unknown'],
		[':is(:scope, :not(ul)) > p', 'unknown'],
		// The scoping root is the `p` here, which is not above itself
		[':is(:scope) > p', 'unmatched'],
		[':scope:not(ul) > p', 'unmatched'],
		// Any element, whichever it is
		['* > p', 'matched'],
		['*|* > p', 'matched'],
		[':is(dl, *) > p', 'matched'],
		[':is(dl, dl > *) > p', 'unknown'],
		// The parent may be one that the component renders, which is not told to be in the `section`, or the `section` itself
		['section > * > p', 'unknown'],
		['section * > p', 'unknown'],
		[':is(section > *) > p', 'unknown'],
		['*:not(ul) > p', 'unknown'],
		[':not(x-x > p)', 'unmatched'],
		// No element, whichever the parent is
		[':is() > p', 'unmatched'],
		['dl:where() > p', 'unmatched'],
		[':is(:is(), dl:is()) > p', 'unmatched'],
		[':is() > dl > p', 'unmatched'],
		[':not(:is() > p)', 'matched'],
		[':is(:is(), dl) > p', 'unknown'],
		// The element itself is told
		['dl > div', 'unmatched'],
		// An ancestor that is there is one, and none is made up
		['section p', 'matched'],
		['dl p', 'unmatched'],
		[':not(dl p)', 'matched'],
	])('%s: %s', (selector, expected) => {
		expect(outcome(selector, p())).toBe(expected);
	});

	test('is nothing in a plain DOM', () => {
		expect(outcome('dl > p', pOf(html))).toBe('unmatched');
		expect(outcome(':not(ul) > p', pOf(html))).toBe('matched');
	});

	test('the parent is not told to be of the namespace of the component', () => {
		const inSVG = p({ namespaceURI: 'http://www.w3.org/2000/svg' });
		expect(outcome('svg|* > p', inSVG)).toBe('unknown');
		expect(outcome('svg|x-x > p', inSVG)).toBe('matched');
	});

	test('the scoping root is an element of the markup', () => {
		const el = p();
		const [result] = new Selector(':scope > p').search(el, el.parentElement);
		expect(result.matched).toBe(true);
		expect(outcome(':is(:scope, dl) > p', el, el.parentElement)).toBe('matched');
		const [other] = new Selector(':scope > p').search(el, pOf(html));
		expect(other).toMatchObject({ matched: false });
		expect(other).not.toHaveProperty('unknown');
	});

	test('the scoping root may be the parent when nothing that is told is between the two', () => {
		const [section, component, inner, p] = [
			...JSDOM.fragment('<section><x-x><x-y><p></p></x-y></x-x></section>').querySelectorAll('*'),
		];
		const renderingUnknown = (el: Element, parentElement: Element, isUnknown = true) =>
			withMembers(el, { parentElement, rendersUnknownElement: isUnknown });
		const outcomeIn = (scope: Element, isInnerUnknown: boolean, selector = ':scope > p') => {
			const outer = renderingUnknown(component, section);
			const el = withMembers(p, { parentElement: renderingUnknown(inner, outer, isInnerUnknown) });
			const [result] = new Selector(selector).search(el, scope === component ? outer : scope);
			return result.matched ? 'matched' : result.unknown ? 'unknown' : 'unmatched';
		};
		expect(outcomeIn(section, true)).toBe('unknown');
		expect(outcomeIn(component, true)).toBe('unknown');
		expect(outcomeIn(section, true, 'section:scope > p')).toBe('unknown');
		expect(outcomeIn(section, true, ':scope:not(section) > p')).toBe('unmatched');
		// The `x-y` is there
		expect(outcomeIn(section, false)).toBe('unmatched');
		expect(outcomeIn(component, false)).toBe('unmatched');
	});

	test('a regular expression selector', () => {
		const parent = (nodeName: string) => ({
			nodeName,
			combination: { combinator: '>', nodeName: '/^p$/' },
		});
		expect(matchSelector(p(), parent('/^dl$/'))).toMatchObject({ matched: false, unknown: true });
		expect(matchSelector(p(), parent('/^x-x$/'))).toMatchObject({ matched: true });
	});

	/** The element with an `id` in a fragment, in which each `x-x` is a component whose output is not known */
	const marked = (html: string) => {
		const fragment = JSDOM.fragment(html);
		for (const component of fragment.querySelectorAll('x-x')) {
			Object.assign(component, { rendersUnknownElement: true });
		}
		return fragment.querySelector('[id]');
	};

	describe('what is around the component is told, whatever it renders', () => {
		const parentOfP = { combinator: '>', nodeName: 'p' } as const;

		test.each([
			// The parent is the `div`, or an element in it
			['main * > p', 'matched'],
			['* > * > p', 'matched'],
			[':is(main *) > p', 'matched'],
			['main :is(dl, *) > p', 'matched'],
			[':not(main *) > p', 'unmatched'],
			[':not(dl, main *) > p', 'unmatched'],
			[':closest(main) > p', 'matched'],
			[':closest(dl, main) > p', 'matched'],
			// It is not in the `div` when it is the `div`
			['div * > p', 'unknown'],
			[':not(div *) > p', 'unknown'],
			[':closest(div) > p', 'unknown'],
			['main * * > p', 'unknown'],
			['main > * > p', 'unknown'],
			['main > div > p', 'unknown'],
			['main *:not(ul) > p', 'unknown'],
			[':first-child > p', 'unknown'],
			[':has(dl) > p', 'unknown'],
			// Every element, and none
			[':not(:is()) > p', 'matched'],
			[':not(*) > p', 'unmatched'],
			['main :not(*) > p', 'unmatched'],
		])('%s: %s', (selector, expected) => {
			const el = marked('<main><div><x-x><p id="a"></p></x-x></div></main>');
			expect(outcome(selector, el)).toBe(expected);
		});

		test.each<readonly [string, RegexSelector, boolean]>([
			['main * > p', { nodeName: 'main', combination: { combinator: ' ', combination: parentOfP } }, true],
			['div * > p', { nodeName: 'div', combination: { combinator: ' ', combination: parentOfP } }, false],
			['main > * > p', { nodeName: 'main', combination: { combinator: '>', combination: parentOfP } }, false],
			['div > p', { nodeName: 'div', combination: parentOfP }, false],
			['[b] > p', { attrName: 'b', combination: parentOfP }, false],
		])('a regular expression selector like %s', (_, selector, isMatched) => {
			const el = marked('<main><div b="c"><x-x><p id="a"></p></x-x></div></main>');
			expect(matchSelector(el, selector)).toMatchObject(
				isMatched ? { matched: true } : { matched: false, unknown: true },
			);
		});

		// The component and the `div` that it is in are each what the selector says, but the parent may be in another element
		// that the component renders
		test.each([
			['<div><div><x-x><p id="a"></p></x-x></div></div>', 'div > * > p'],
			['<main><i></i><div><i></i><x-x><p id="a"></p></x-x></div></main>', 'i + * > p'],
			['<main><i></i><div><i></i><x-x><p id="a"></p></x-x></div></main>', '* + * > p'],
			['<main><i></i><div><i></i><x-x><p id="a"></p></x-x></div></main>', 'i ~ * > p'],
		])('%s: %s: only an ancestor is before every element of the component', (html, selector) => {
			expect(outcome(selector, marked(html))).toBe('unknown');
		});

		test('the component is an element where nothing is around it', () => {
			const el = marked('<x-x><p id="a"></p></x-x>');
			expect(outcome('* > p', el)).toBe('matched');
			expect(outcome(':is(dl, *) > p', el)).toBe('matched');
			expect(outcome('* > * > p', el)).toBe('unknown');
			expect(outcome('* * > p', el)).toBe('unknown');
		});
	});

	describe('what comes after the scoping root is not around it', () => {
		test.each([
			// The component is in the element that the `:has()` is about
			['<main id="a"><div><x-x><p></p></x-x></div></main>', 'main:has(* > p)', 'matched'],
			['<main id="a"><div><x-x><p></p></x-x></div></main>', 'main:has(dl > p)', 'unknown'],
			['<main id="a"><dl><x-x><p></p></x-x></dl></main>', 'main:has(dl > p)', 'unknown'],
			['<main id="a"><dl id="b"><x-x><p></p></x-x></dl></main>', 'main:has(#b > p)', 'unknown'],
			['<main id="a"><dl class="b"><x-x><p></p></x-x></dl></main>', 'main:has(.b > p)', 'unknown'],
			['<main id="a"><dl class="b"><x-x><p></p></x-x></dl></main>', 'main:has([class] > p)', 'unknown'],
			['<main id="a"><div><x-x><p></p></x-x></div></main>', 'main:has(> div > p)', 'unknown'],
			['<main id="a"><div><x-x><p></p></x-x></div></main>', 'main:has(> * > p)', 'unknown'],
			['<main id="a"><div><x-x><p></p></x-x></div></main>', 'main:has(> div > dl > p)', 'unknown'],
			['<main id="a"><div><x-x><p></p></x-x></div></main>', 'main:has(> dl > p)', 'unmatched'],
			['<main id="a"><div><x-x><p></p></x-x></div></main>', 'main:not(:has(> dl > p))', 'matched'],
			['<main id="a"><div><x-x><p></p></x-x></div></main>', 'main:has(> dl > div > p)', 'unmatched'],
			['<main id="a"><x-x><x-x><p></p></x-x></x-x></main>', 'main:has(> dl > p)', 'unknown'],
			// The element is in the component
			['<x-x><div id="a"><p></p></div></x-x>', 'div:has(dl > * > p)', 'unmatched'],
			['<x-x><div id="a"><p></p></div></x-x>', 'div:not(:has(dl > * > p))', 'matched'],
			['<x-x><div id="a"><p></p></div></x-x>', 'div:has(* > * > p)', 'unmatched'],
			['<x-x><div id="a"><p></p></div></x-x>', 'div:has(dl > div p)', 'unmatched'],
			['<x-x><x-x><div id="a"><p></p></div></x-x></x-x>', 'div:has(dl > * > * > p)', 'unmatched'],
			// A list is not relative to the element
			['<x-x><div id="a"><p></p></div></x-x>', 'div:has(:is(dl > div > p))', 'unknown'],
			// They are next to each other
			['<main><i id="a"></i><x-x><p></p></x-x></main>', 'i:has(+ dl > p)', 'unknown'],
			['<main><i id="a"></i><x-x><p></p></x-x></main>', 'i:has(~ * > p)', 'unknown'],
			['<main><i id="a"></i><x-x><p></p></x-x></main>', 'i:has(+ x-x > p)', 'matched'],
			['<main><i id="a"></i><div><x-x><p></p></x-x></div></main>', 'i:has(+ div > p)', 'unknown'],
			['<main><i id="a"></i><div><x-x><p></p></x-x></div></main>', 'i:has(+ dl > p)', 'unmatched'],
			// Both are in the component
			['<x-x><i id="a"></i><p></p></x-x>', 'i:has(~ p)', 'matched'],
			['<x-x><i id="a"></i><p></p></x-x>', 'i:has(~ dl > p)', 'unmatched'],
			['<x-x><i id="a"></i><p></p></x-x>', 'i:has(+ * > p)', 'unmatched'],
			// The element is the component
			['<x-x id="a"><p></p></x-x>', 'x-x:has(> p)', 'matched'],
			['<x-x id="a"><p></p></x-x>', 'x-x:has(> dl > p)', 'unknown'],
			['<x-x id="a"><p></p></x-x>', 'x-x:has(* > p)', 'unknown'],
			['<x-x id="a"><p></p></x-x>', 'x-x:has(:not(:scope) > p)', 'unknown'],
			// A compound selector that has the scoping root and something else is about that one as well
			['<main id="a"><div><x-x><p></p></x-x></div></main>', 'main:has(div:scope * > p)', 'unmatched'],
			['<x-x><div id="a"><p></p></div></x-x>', 'div:has(dl:scope > * > p)', 'unmatched'],
		])('%s: %s: %s', (html, selector, expected) => {
			expect(outcome(selector, marked(html))).toBe(expected);
		});
	});

	test('a regular expression selector takes any parent when nothing is told of it or of what is before it', () => {
		const any = { combination: { combinator: '>', nodeName: '/^p$/' } };
		expect(matchSelector(p(), any)).toMatchObject({ matched: true });
		expect(matchSelector(p(), { nodeName: 'section', combination: { combinator: '>', ...any } })).toMatchObject({
			matched: false,
			unknown: true,
		});
	});

	test.each([
		// Every name matches it, as every element matches `*`
		['.+', true],
		['/.+/', true],
		['/.*/i', true],
		['/./', true],
		['/^.+$/', true],
		['/^(.+)$/', true],
		['/^(?<name>.*?)$/', true],
		['/^(?:.+)/', true],
		['/^/', true],
		['/$/', true],
		// Only some do
		['.', false],
		['/^.$/', false],
		['/../', false],
		['/^$/', false],
		['/^(?!ul$)/', false],
		['/^(?!ul$).+$/', false],
		['/(?<!ul)$/', false],
		['/.+|x/', false],
		[String.raw`/\.+/`, false],
	])('a regular expression selector for the name %s takes any parent: %s', (nodeName, isAny) => {
		const result = matchSelector(p(), { nodeName, combination: { combinator: '>', nodeName: 'p' } });
		expect(result).toMatchObject(isAny ? { matched: true } : { matched: false, unknown: true });
	});
});
