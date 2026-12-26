import type { SelectorElement } from './types.js';

import { JSDOM } from 'jsdom';
import { describe, expect, test } from 'vitest';

import { Selector } from './selector.js';

/**
 * An element of a host that is plain data. Its `as` is the name of the element that it is rendered as, and `null` when
 * the output does not have it but has its children in its place.
 */
class Host implements SelectorElement {
	readonly attributes = [];
	readonly classList = { contains: () => false };
	readonly id = '';
	readonly namespaceURI = 'http://www.w3.org/1999/xhtml';
	readonly nodeType = 1;
	readonly nodeValue = null;
	parentElement: Host | null = null;
	#isShownAsWritten = false;

	constructor(
		readonly name: string,
		readonly as: string | null,
		readonly children: readonly Host[],
	) {
		for (const child of children) {
			child.parentElement = this;
		}
	}

	get isPretending() {
		return this.as !== null && this.as !== this.name;
	}

	get isRenderedAway() {
		return this.as === null;
	}

	get localName() {
		return this.#isShownAsWritten ? this.name : (this.as ?? this.name);
	}

	get nextElementSibling() {
		return this.#getSibling(1);
	}

	get nodeName() {
		return this.localName;
	}

	get parentNode() {
		return this.parentElement;
	}

	get previousElementSibling() {
		return this.#getSibling(-1);
	}

	get previousSibling() {
		return this.previousElementSibling;
	}

	get treeChildren(): readonly Host[] {
		return this.children.flatMap(child => (child.isRenderedAway ? child.treeChildren : [child]));
	}

	get treeParentElement(): Host | null {
		return this.parentElement?.isRenderedAway ? this.parentElement.treeParentElement : this.parentElement;
	}

	get treeSiblings() {
		return this.isRenderedAway ? undefined : (this.treeParentElement?.treeChildren ?? [this]);
	}

	readAsWritten<R>(read: () => R): R {
		this.#isShownAsWritten = true;
		try {
			return read();
		} finally {
			this.#isShownAsWritten = false;
		}
	}

	find(name: string): Host | undefined {
		return this.name === name ? this : this.children.flatMap(child => child.find(name) ?? [])[0];
	}

	#getSibling(step: 1 | -1): Host | null {
		const siblings = this.parentElement?.children ?? [];
		return siblings[siblings.indexOf(this) + step] ?? null;
	}
}

const el = (name: string, ...children: readonly Host[]) => new Host(name, name, children);
const away = (name: string, ...children: readonly Host[]) => new Host(name, null, children);
const component = (name: string, as: string, ...children: readonly Host[]) => new Host(name, as, children);

/** Whether the selector matches the element that has the first name in it, which is the one that it is about */
function matches(tree: Host, name: string, selector: string) {
	const found = tree.find(name);
	expect(found).toBeDefined();
	return new Selector(selector).match(found as Host) !== false;
}

describe('an element that the output does not have', () => {
	/** `<div><p></p><template><i></i><template><b></b></template></template><u></u></div>` */
	const tree = () => el('div', el('p'), away('template', el('i'), away('slot', el('b'))), el('u'));

	test.each([
		['div', 'div:has(> b)', true],
		['div', 'div:has(template)', true],
		['div', 'div:has(> template)', true],
		['div', 'div:has(> slot)', true],
		['div', 'div:has(template > slot > b)', true],
		['div', 'div:has(:not(p, i, b, u))', false],
		['p', 'p:has(+ i)', true],
		['p', 'p:has(+ template)', true],
		['p', 'p:has(+ u)', false],
		['p', 'p:has(~ template)', true],
		['p', 'p:has(~ slot)', false],
		['p', 'p:has(~ template b)', true],
		['p', 'p:has(~ :not(i, b, u))', false],
		['u', 'b + u', true],
		['u', 'template + u', true],
		['u', 'p + u', false],
		['u', 'p ~ template + u', true],
		['u', ':not(b) + u', false],
		['i', 'p + i', true],
		['template', 'p + template', true],
		['template', 'template:has(> i)', true],
		['template', 'template:has(> b)', true],
	])('is passed through, and found where it is written by its name: %s: %s', (name, selector, expected) => {
		expect(matches(tree(), name, selector)).toBe(expected);
	});
});

describe('`:has()`', () => {
	test('gives what it finds each after what it holds, and what the output does not have after the rest', () => {
		const tree = el('div', el('p'), away('template', el('i'), away('slot', el('b'))), el('u', el('s')));
		const [found] = new Selector('div:has(*, template, slot)').search(tree);
		expect(found?.matched && found.has.flatMap(({ nodes }) => nodes.map(node => node.nodeName))).toStrictEqual([
			'p',
			'i',
			'b',
			's',
			'u',
			'slot',
			'template',
		]);
	});

	test('finds what the output does not have in a block of a template language', () => {
		const tree = Object.assign(el('div'), { childElementsOfEveryBranch: [away('template')] });
		expect(new Selector('div:has(template)').match(tree)).not.toBe(false);
		expect(new Selector('div:has(:not(template))').match(tree)).toBe(false);
	});

	test('finds an element at any depth', () => {
		let tree = el('b');
		for (let depth = 0; depth < 20_000; depth++) {
			tree = el('i', tree);
		}
		expect(new Selector('i:has(b)').match(tree)).not.toBe(false);
	});
});

describe('a component', () => {
	/** `<Outer><Card><p></p></Card><Card><b></b></Card></Outer>`: a `section` that holds an `article` for each `Card` */
	const tree = () =>
		component(
			'x-outer',
			'section',
			component('x-card', 'article', el('p')),
			component('x-last', 'article', away('template', el('b'))),
		);

	test.each([
		['p', 'x-card > p', true],
		['p', 'article > p', true],
		['p', 'x-outer > p', false],
		['p', 'section > p', false],
		['p', 'x-outer p', true],
		['p', 'x-outer > article > p', true],
		['p', 'section > x-card > p', true],
		['b', 'x-last > b', true],
		['b', 'x-last > template > b', true],
		['b', 'x-card + x-last b', true],
		['b', 'article + article b', true],
		['b', 'x-last + x-last b', false],
		['x-outer', 'section:has(x-card)', true],
		['x-outer', 'section:has(> x-card + article)', true],
		['x-outer', 'section:has(> :not(article))', false],
	])('is found by the name of the element that it stands for, and by its own: %s: %s', (name, selector, expected) => {
		expect(matches(tree(), name, selector)).toBe(expected);
	});
});

test.each([
	['h1', ':scope > h1', true],
	['p', ':scope > h1 + p', true],
	['p', ':scope p', true],
	['b', ':scope > b', false],
	['b', ':scope > p > b', true],
	['b', 'p :scope b', false],
])('a scope that is no element is the parent of what is at its top: %s: %s', (name, selector, expected) => {
	const fragment = JSDOM.fragment('<h1></h1><p><b></b></p>');
	const found = fragment.querySelector(name);
	expect(found).not.toBeNull();
	expect(new Selector(selector).match(found as Element, fragment) !== false).toBe(expected);
});
