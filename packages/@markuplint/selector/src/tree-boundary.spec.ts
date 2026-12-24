// @ts-nocheck

import { JSDOM } from 'jsdom';
import { describe, test, expect, beforeEach } from 'vitest';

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

	test('what is rendered away among them is passed over', () => {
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
		expect(new Selector('slot + p').match(p) !== false).toBe(false);
		siblings.shift();
		expect(new Selector('p:first-child').match(p) !== false).toBe(true);
		expect(isContentModelFirstChild(p)).toBe(true);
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
		[':is(template, :not(ul)) > li', false],
	])(
		'an element that the output does not have is passed through, and found by its name: %s',
		(selector, expected) => {
			expect(new Selector(selector).match(li()) !== false).toBe(expected);
		},
	);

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
		[{ attrValue: 'b' }, true],
		[{ nodeName: '/^(?!section$)/' }, false],
	])('a regular expression selector does the same: %j', (parent, expected) => {
		expect(matchSelector(p(), { ...parent, combination: { combinator: '>', nodeName: 'p' } }).matched).toBe(
			expected,
		);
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
	])('a selector that names a directive finds a sibling of another branch: %s', (selector, expected) => {
		expect(new Selector(selector).match(branches()) !== false).toBe(expected);
	});
});

describe('rendersUnknownElement', () => {
	const html = '<section><x-x class="c"><p></p></x-x></section>';
	const p = () => {
		const el = pOf(html);
		return withMembers(el, { parentElement: withMembers(el.parentElement, { rendersUnknownElement: true }) });
	};
	const outcome = (selector: string, el: Element) => {
		const [result] = new Selector(selector).search(el);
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
		// Any element, whichever it is
		['* > p', 'matched'],
		['*:not(ul) > p', 'unknown'],
		[':not(x-x > p)', 'unmatched'],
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

	test('the scoping root is an element of the markup', () => {
		const el = p();
		const [result] = new Selector(':scope > p').search(el, el.parentElement);
		expect(result.matched).toBe(true);
		const [other] = new Selector(':scope > p').search(el, pOf(html));
		expect(other).toMatchObject({ matched: false });
		expect(other).not.toHaveProperty('unknown');
	});

	test('a regular expression selector', () => {
		const parent = (nodeName: string) => ({
			nodeName,
			combination: { combinator: '>', nodeName: '/^p$/' },
		});
		expect(matchSelector(p(), parent('/^dl$/'))).toMatchObject({ matched: false, unknown: true });
		expect(matchSelector(p(), parent('/^x-x$/'))).toMatchObject({ matched: true });
	});
});
