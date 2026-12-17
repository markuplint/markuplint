import { JSDOM } from 'jsdom';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';

import { matchSelector } from './match-selector.js';
import { Selector } from './selector.js';

const originalElement = globalThis.Element;

beforeAll(() => {
	const dom = new JSDOM();
	globalThis.Element = dom.window.Element as unknown as typeof Element;
});

afterAll(() => {
	globalThis.Element = originalElement;
});

/**
 * A selector has three outcomes: it holds, it does not, or the markup does not decide it. The last is a condition on
 * the value of an attribute that is known only when it is rendered (`type={t}`), or on an attribute that code may set.
 */
type Attribute = {
	readonly name: string;
	readonly value?: string;
	readonly dynamicValue?: boolean;
	readonly absent?: boolean;
	readonly overridden?: boolean;
};

type Host = {
	readonly localName?: string;
	readonly attributes?: readonly Attribute[];
	readonly setByCode?: readonly string[];
	readonly parent?: Element | null;
	readonly previous?: Element | null;
	readonly children?: readonly Element[];
};

function element({
	localName = 'x',
	attributes = [],
	setByCode,
	parent = null,
	previous = null,
	children = [],
}: Host = {}): Element {
	const el: Record<string, unknown> = {
		nodeType: 1,
		nodeName: localName.toUpperCase(),
		localName,
		get id() {
			return (attributes.find(a => a.name === 'id') ?? { value: '' }).value ?? '';
		},
		namespaceURI: 'http://www.w3.org/1999/xhtml',
		classList: {
			contains: (name: string) =>
				(attributes.find(a => a.name === 'class')?.value ?? '').split(' ').includes(name),
		},
		parentNode: parent,
		parentElement: parent,
		previousElementSibling: previous,
		nextElementSibling: null,
		children,
		childNodes: children,
		attributes: attributes.map(attr => ({ localName: attr.name, value: '', namespaceURI: null, ...attr })),
	};
	if (setByCode) {
		el.attributeMayBeSetByCode = (name: string) => setByCode.includes(name);
	}
	return el as unknown as Element;
}

type State = 'matched' | 'unmatched' | 'unknown';

function state(selector: string, el: Element): State {
	const result = new Selector(selector).matchWithUnknown(el);
	if (result === false) {
		return 'unmatched';
	}
	return 'unknown' in result ? 'unknown' : 'matched';
}

const dynamicType: Host = { attributes: [{ name: 'type', value: 't', dynamicValue: true }] };

describe('a condition on the value of an attribute that is known only when it is rendered', () => {
	test.each([
		'[type="module"]',
		"[type='module' i]",
		'[type~="module"]',
		'[type|="module"]',
		'[type^="mod"]',
		'[type$="ule"]',
		'[type*="odu"]',
	])('is not decided: %s', selector => {
		expect(state(selector, element(dynamicType))).toBe('unknown');
	});

	test('a condition on its presence holds: the attribute is there', () => {
		expect(state('[type]', element(dynamicType))).toBe('matched');
		expect(state(':not([type])', element(dynamicType))).toBe('unmatched');
	});

	test('the code is not read as the value', () => {
		const el = element({ attributes: [{ name: 'type', value: 'module', dynamicValue: true }] });
		expect(state('[type="module"]', el)).toBe('unknown');
	});

	test('a value that is known is compared as it is', () => {
		const el = element({ attributes: [{ name: 'type', value: 'module' }] });
		expect(state('[type="module"]', el)).toBe('matched');
		expect(state('[type="text"]', el)).toBe('unmatched');
	});

	test('an attribute of another name is not what is asked', () => {
		const el = element({
			attributes: [
				{ name: 'src', value: 'a.js' },
				{ name: 'type', value: 'module' },
			],
		});
		expect(state('[type="text"]', el)).toBe('unmatched');
	});
});

describe('the outcomes of the parts of a selector combine as the three-valued logic does', () => {
	test('`:not()` of what is not decided is not decided', () => {
		expect(state(':not([type="module"])', element(dynamicType))).toBe('unknown');
	});

	test('a compound selector fails when any part fails, whatever the others are', () => {
		expect(state('[type="module"][src]', element(dynamicType))).toBe('unmatched');
		expect(state('[type="module"]:not([type])', element(dynamicType))).toBe('unmatched');
		expect(state('y[type="module"]', element(dynamicType))).toBe('unmatched');
	});

	test('a compound selector whose other parts hold is not decided', () => {
		const el = element({
			attributes: [
				{ name: 'type', value: 't', dynamicValue: true },
				{ name: 'src', value: 'a.js' },
			],
		});
		expect(state('[src][type="module"]', el)).toBe('unknown');
	});

	test('a list holds when any item holds, and is not decided when none holds and one is not decided', () => {
		expect(state('[type="module"], x', element(dynamicType))).toBe('matched');
		expect(state('[type="module"], y', element(dynamicType))).toBe('unknown');
		expect(state('[src="a"], y', element(dynamicType))).toBe('unmatched');
	});

	test('`:is()` and `:where()` read the list the same way', () => {
		expect(state(':is([type="module"], y)', element(dynamicType))).toBe('unknown');
		expect(state(':where([type="module"], x)', element(dynamicType))).toBe('matched');
		expect(state(':not(:is([type="module"], x))', element(dynamicType))).toBe('unmatched');
	});

	test('a descendant combinator goes on past an ancestor that is not decided', () => {
		const grandparent = element({ localName: 'a', attributes: [{ name: 'type', value: 'module' }] });
		const parent = element({
			localName: 'b',
			parent: grandparent,
			attributes: [{ name: 'type', value: 't', dynamicValue: true }],
		});
		const el = element({ parent });
		expect(state('[type="module"] x', el)).toBe('matched');
		expect(state('b[type="module"] x', el)).toBe('unknown');
		expect(state('a[type="other"] x', el)).toBe('unmatched');
	});

	test('a child combinator reads its parent', () => {
		const parent = element({ localName: 'b', attributes: [{ name: 'type', value: 't', dynamicValue: true }] });
		expect(state('b[type="module"] > x', element({ parent }))).toBe('unknown');
		expect(state('b[type="module"] > y', element({ parent }))).toBe('unmatched');
	});

	test('a sibling combinator reads the siblings', () => {
		const previous = element({ localName: 'b', attributes: [{ name: 'type', value: 't', dynamicValue: true }] });
		expect(state('b[type="module"] + x', element({ previous }))).toBe('unknown');
		expect(state('b[type="module"] ~ x', element({ previous }))).toBe('unknown');
		expect(state('c[type="module"] ~ x', element({ previous }))).toBe('unmatched');
	});

	test('an element that is not decided stays not decided when the combinator holds', () => {
		const parent = element({ localName: 'b' });
		const el = element({ parent, attributes: [{ name: 'type', value: 't', dynamicValue: true }] });
		expect(state('b > x[type="module"]', el)).toBe('unknown');
	});

	test('an element that is not decided fails when the combinator fails', () => {
		const parent = element({ localName: 'b' });
		const el = element({ parent, attributes: [{ name: 'type', value: 't', dynamicValue: true }] });
		expect(state('c > x[type="module"]', el)).toBe('unmatched');
	});

	test('`:has()` and `:closest()` read the elements they look for as the list does', () => {
		const child = element({ localName: 'c', attributes: [{ name: 'type', value: 't', dynamicValue: true }] });
		const parent = element({ localName: 'b', children: [child] });
		expect(state(':has(c[type="module"])', parent)).toBe('unknown');
		expect(state(':has(c[type="module"], c)', parent)).toBe('matched');
		expect(state(':has(d[type="module"])', parent)).toBe('unmatched');
		const inner = element({
			parent: element({ localName: 'b', attributes: [{ name: 'type', value: 't', dynamicValue: true }] }),
		});
		expect(state(':closest(b[type="module"])', inner)).toBe('unknown');
		expect(state(':closest(c[type="module"])', inner)).toBe('unmatched');
	});

	test('a list holds when one item holds, whatever the specificity of the ones that are not decided', () => {
		const el = element({
			attributes: [
				{ name: 'type', value: 't', dynamicValue: true },
				{ name: 'src', value: 'a' },
			],
		});
		expect(new Selector('[type="a"], [type="b"][src]').matchWithUnknown(el)).toStrictEqual({
			unknown: true,
			specificity: [0, 2, 0],
		});
	});

	test('an attribute that is absent or overridden is not what is asked', () => {
		const absent = element({ attributes: [{ name: 'type', value: 't', dynamicValue: true, absent: true }] });
		expect(state('[type="module"]', absent)).toBe('unmatched');
		const overridden = element({
			attributes: [{ name: 'type', value: 't', dynamicValue: true, overridden: true }],
		});
		expect(state('[type="module"]', overridden)).toBe('unmatched');
	});

	test('a dynamic attribute followed by a written one that matches holds', () => {
		const el = element({
			attributes: [
				{ name: 'type', value: 't', dynamicValue: true },
				{ name: 'type', value: 'module' },
			],
		});
		expect(state('[type="module"]', el)).toBe('matched');
	});
});

describe('an attribute that code may set', () => {
	test('a condition on its presence is not decided when it is not written', () => {
		const el = element({ setByCode: ['src'] });
		expect(state('[src]', el)).toBe('unknown');
		expect(state(':not([src])', el)).toBe('unknown');
	});

	test('a condition on the value is not decided whether or not it is written', () => {
		const written = element({ attributes: [{ name: 'type', value: 'module' }], setByCode: ['type'] });
		expect(state('[type="module"]', written)).toBe('unknown');
		expect(state('[type="text"]', written)).toBe('unknown');
		expect(state('[type="module"]', element({ setByCode: ['type'] }))).toBe('unknown');
	});

	test('a condition on the presence of what is written holds', () => {
		const el = element({ attributes: [{ name: 'src', value: 'a.js' }], setByCode: ['src'] });
		expect(state('[src]', el)).toBe('matched');
	});

	test('an attribute that code does not set is what the markup tells', () => {
		const el = element({ setByCode: ['type'] });
		expect(state('[src]', el)).toBe('unmatched');
		expect(state(':not([src])', el)).toBe('matched');
	});

	test('a host that has no such code reads what is written', () => {
		expect(state('[src]', element())).toBe('unmatched');
		expect(state(':not([src])', element())).toBe('matched');
	});

	test('the id and the classes are attributes too', () => {
		expect(state('#a', element({ attributes: [{ name: 'id', value: 'a', dynamicValue: true }] }))).toBe('unknown');
		expect(state('#a', element({ setByCode: ['id'] }))).toBe('unknown');
		expect(state('#a', element({ attributes: [{ name: 'id', value: 'a' }] }))).toBe('matched');
		expect(state('#b', element({ attributes: [{ name: 'id', value: 'a' }] }))).toBe('unmatched');
		expect(state('.a', element({ attributes: [{ name: 'class', value: 'a', dynamicValue: true }] }))).toBe(
			'unknown',
		);
		expect(
			state(
				'.a',
				element({
					attributes: [
						{ name: 'class', value: 'a' },
						{ name: 'class', value: 'b', dynamicValue: true },
					],
				}),
			),
		).toBe('matched');
		expect(
			state(
				'.c',
				element({
					attributes: [
						{ name: 'class', value: 'a' },
						{ name: 'class', value: 'b', dynamicValue: true },
					],
				}),
			),
		).toBe('unknown');
		expect(state('.c', element({ attributes: [{ name: 'class', value: 'a' }] }))).toBe('unmatched');
		expect(state('.c', element({ setByCode: ['class'] }))).toBe('unknown');
	});
});

describe('the result of a selector that is not decided', () => {
	test('`Selector#match` reads it as not matched', () => {
		expect(new Selector('[type="module"]').match(element(dynamicType))).toBe(false);
	});

	test('`matchSelector` tells it from a selector that does not hold', () => {
		expect(matchSelector(element(dynamicType), '[type="module"]')).toStrictEqual({
			matched: false,
			unknown: true,
			specificity: [0, 1, 0],
		});
		expect(matchSelector(element(dynamicType), '[src]')).toStrictEqual({ matched: false });
	});
});

describe('a regex selector', () => {
	test('a value that is known only when it is rendered is not decided', () => {
		expect(matchSelector(element(dynamicType), { attrName: 'type', attrValue: 'module' })).toStrictEqual({
			matched: false,
			unknown: true,
		});
		expect(matchSelector(element(dynamicType), { attrName: 'src', attrValue: 'a' })).toStrictEqual({
			matched: false,
		});
		expect(
			matchSelector(element(dynamicType), { nodeName: 'y', attrName: 'type', attrValue: 'module' }),
		).toStrictEqual({
			matched: false,
		});
	});
});
