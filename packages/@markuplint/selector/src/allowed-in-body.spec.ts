import { describe, expect, test } from 'vitest';

import { InvalidSelectorError } from './invalid-selector-error.js';
import { Selector } from './selector.js';

type Attribute = {
	readonly localName: string;
	readonly value?: string;
	readonly absent?: boolean;
	readonly overridden?: boolean;
	readonly dynamicValue?: boolean;
	readonly knownTexts?: readonly string[];
};

function element(
	attributes: readonly Attribute[],
	over: {
		readonly localName?: string;
		readonly tagNameKind?: string;
		readonly namespaceURI?: string;
		readonly attributeMayBeSetByCode?: (name: string) => boolean;
	} = {},
) {
	const localName = over.localName ?? 'link';
	return {
		nodeType: 1,
		nodeName: localName.toUpperCase(),
		id: '',
		namespaceURI: 'http://www.w3.org/1999/xhtml',
		classList: { contains: () => false },
		parentNode: null,
		parentElement: null,
		previousElementSibling: null,
		nextElementSibling: null,
		children: [],
		...over,
		localName,
		attributes: attributes.map(attr => ({ value: '', namespaceURI: null, ...attr })),
	} as never;
}

/** `true`, `false`, or `'unknown'` when the markup does not decide */
function allowed(el: ReturnType<typeof element>) {
	const result = new Selector(':allowed-in-body').matchWithUnknown(el);
	if (result === false) {
		return false;
	}
	return typeof result === 'object' && 'unknown' in result ? 'unknown' : true;
}

const rel = (value: string) => ({ localName: 'rel', value });

describe(':allowed-in-body', () => {
	test('is a link whose keywords are all body-ok', () => {
		expect(allowed(element([rel('preconnect\tDNS-Prefetch')]))).toBe(true);
		expect(allowed(element([rel('preconnect icon')]))).toBe(false);
		expect(allowed(element([]))).toBe(false);
	});

	test('is a link with itemprop', () => {
		expect(allowed(element([{ localName: 'itemprop', value: 'url' }, rel('icon')]))).toBe(true);
		expect(allowed(element([{ localName: 'itemprop', absent: true }, rel('icon')]))).toBe(false);
	});

	test('reads the rel that the DOM has', () => {
		expect(allowed(element([{ ...rel('icon'), overridden: true }, rel('preload')]))).toBe(true);
		expect(allowed(element([{ localName: 'REL', value: 'preload' }]))).toBe(true);
	});

	test('is a link element of HTML only', () => {
		expect(allowed(element([rel('preload')], { localName: 'a' }))).toBe(false);
		expect(allowed(element([rel('preload')], { namespaceURI: 'http://www.w3.org/2000/svg' }))).toBe(false);
		expect(allowed(element([rel('preload')], { tagNameKind: 'component' }))).toBe(false);
	});

	test('is not decided where code gives the value', () => {
		const dynamic = (knownTexts?: readonly string[]) => ({ ...rel('x'), dynamicValue: true, knownTexts });
		expect(allowed(element([dynamic()]))).toBe('unknown');
		expect(allowed(element([dynamic(['preload ', ''])]))).toBe('unknown');
		expect(allowed(element([dynamic(['icon ', ''])]))).toBe(false);
		expect(allowed(element([rel('icon')], { attributeMayBeSetByCode: () => true }))).toBe('unknown');
		expect(allowed(element([], { attributeMayBeSetByCode: name => name === 'itemprop' }))).toBe('unknown');
	});

	test('is decided by a rel that code cannot override, whatever code may add', () => {
		const mayAddItemprop = { attributeMayBeSetByCode: (name: string) => name === 'itemprop' };
		expect(allowed(element([rel('preload')], mayAddItemprop))).toBe(true);
		expect(allowed(element([rel('icon')], mayAddItemprop))).toBe('unknown');
	});

	test.each([':allowed-in-body()', ':allowed-in-body(link)'])('takes no argument: %s', selector => {
		expect(() => new Selector(selector)).toThrow(InvalidSelectorError);
	});
});
