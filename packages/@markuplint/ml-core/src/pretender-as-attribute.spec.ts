import type { MLElement } from './ml-dom/node/element.js';
import type { MLParser } from '@markuplint/ml-ast';
import type { Pretender } from '@markuplint/ml-config';
import type { ExtendedSpec, MLMLSpec } from '@markuplint/ml-spec';

import htmlSpec from '@markuplint/html-spec';
import { schemaToSpec } from '@markuplint/ml-spec';
import { describe, test, expect } from 'vitest';

import { createTestDocument } from './test/index.js';

async function jsxParser(): Promise<MLParser> {
	return (await import('@markuplint/jsx-parser')).parser;
}

const specs = schemaToSpec([htmlSpec as unknown as MLMLSpec, { acceptedAttrNames: 'idl' } as ExtendedSpec]);

async function elementOf(code: string, selector: string, pretenders?: readonly Pretender[]) {
	const document = createTestDocument(code, { parser: await jsxParser(), specs, pretenders });
	const el = document.querySelector(selector);
	if (!el) {
		throw new TypeError(`No element ${selector}`);
	}
	return el as MLElement<any, any>;
}

const names = (el: MLElement<any, any>) => [...el.attributes].map(attr => attr.name);

describe('a component that its `as` attribute makes stand for an element', () => {
	test('it stands for the element, and its props are the attributes of it that the component may consume', async () => {
		const el = await elementOf('<Text align="center" as="p" />', 'Text');
		expect(el.localName).toBe('p');
		expect([...el.attributes].map(attr => [attr.name, attr.mayBeConsumed])).toStrictEqual([['align', true]]);
	});

	test('what the markup tells of the element is read as it is written', async () => {
		const el = await elementOf('<Text align="center" as="p" />', 'Text');
		expect(el.getAttribute('align')).toBe('center');
		expect(el.matches('p[align="center"]')).toBe(true);
	});

	test('it may have attributes that the markup does not show', async () => {
		const el = await elementOf('<Text as="p" />', 'Text');
		expect(el.hasSpreadAttr).toBe(true);
		expect(el.hasMutableAttributes()).toBe(true);
		expect(el.mayHaveUnknownAttribute('align')).toBe(true);
		expect(el.isUnresolvedComponent()).toBe(false);
	});

	test('an element of HTML has none of it', async () => {
		const el = await elementOf('<p align="center" />', 'p');
		expect([...el.attributes].map(attr => attr.mayBeConsumed)).toStrictEqual([false]);
		expect(el.hasSpreadAttr).toBe(false);
		expect(el.hasMutableAttributes()).toBe(false);
		expect(el.mayHaveUnknownAttribute('align')).toBe(false);
	});

	test('a custom element is the element that it is written as', async () => {
		const el = await elementOf('<x-canvas as="canvas" width="300" />', 'x-canvas');
		expect(el.localName).toBe('canvas');
		expect(names(el)).toStrictEqual(['width']);
		expect([...el.attributes].map(attr => attr.mayBeConsumed)).toStrictEqual([false]);
		expect(el.hasSpreadAttr).toBe(false);
	});

	test('a pretender that a configuration gives says what the component passes on', async () => {
		const el = await elementOf('<Text align="center" as="p" />', 'Text', [
			{ selector: 'Text', as: { element: 'p', inheritAttrs: true } },
		]);
		expect([...el.attributes].map(attr => attr.mayBeConsumed)).toStrictEqual([false, false]);
		expect(el.hasSpreadAttr).toBe(false);
		expect(el.hasMutableAttributes()).toBe(false);
	});

	test.each(['as={tag}', 'as={undefined}', 'as={a ? "li" : "p"}'])(
		'a value that is not known until it is rendered (%s) is no element',
		async attr => {
			const el = await elementOf(`<Text ${attr} />`, 'Text');
			expect(el.pretenderContext).toBeNull();
			expect(el.isUnresolvedComponent()).toBe(true);
		},
	);

	test('a literal written as code is the element', async () => {
		const el = await elementOf('<Text as={"p"} />', 'Text');
		expect(el.localName).toBe('p');
	});
});

describe('`as` is not an attribute of the element it makes the component stand for', () => {
	test('of a custom element', async () => {
		const el = await elementOf('<x-label as="label" for="a" />', 'x-label');
		expect(el.localName).toBe('label');
		expect(names(el)).toStrictEqual(['for']);
		expect(el.matches('label[as]')).toBe(false);
		expect(el.matches('label[for]')).toBe(true);
		expect(el.hasAttribute('as')).toBe(false);
	});

	test('of a component of a framework that no pretender resolves', async () => {
		const el = await elementOf('<Text as="p" align="center" />', 'Text');
		expect(names(el)).toStrictEqual(['align']);
		expect(el.matches('p[as]')).toBe(false);
	});
});

describe('a pretender of `elementFromAttr`', () => {
	const poly = (extra: Partial<Exclude<Pretender['as'], string>> = {}): readonly Pretender[] => [
		{ selector: 'Poly', as: { element: 'p', elementFromAttr: 'as', inheritAttrs: true, ...extra } },
	];

	test('the element is the value that the usage site writes', async () => {
		const el = await elementOf('<Poly as="span" />', 'Poly', poly());
		expect(el.localName).toBe('span');
	});

	test('the element is `element` when the usage site writes none', async () => {
		const el = await elementOf('<Poly />', 'Poly', poly());
		expect(el.localName).toBe('p');
	});

	test('a value that is not known until it is rendered leaves the component not resolved', async () => {
		const el = await elementOf('<Poly as={tag} />', 'Poly', poly());
		expect(el.pretenderContext).toBeNull();
		expect(el.isUnresolvedComponent()).toBe(true);
	});

	test('an empty value leaves the component not resolved', async () => {
		const el = await elementOf('<Poly as="" />', 'Poly', poly());
		expect(el.pretenderContext).toBeNull();
	});

	test('a component name is a component that is not resolved', async () => {
		const el = await elementOf('<Poly as="Link" />', 'Poly', poly());
		expect(el.isUnresolvedComponent()).toBe(true);
	});

	test('the prop that tells the element is not an attribute of it', async () => {
		const el = await elementOf('<Poly as="span" title="x" />', 'Poly', poly());
		expect(names(el)).toStrictEqual(['title']);
	});

	test('what the pretender gives is not what the component may consume', async () => {
		const el = await elementOf('<Poly as="span" title="x" />', 'Poly', poly());
		expect([...el.attributes].map(attr => attr.mayBeConsumed)).toStrictEqual([false]);
		expect(el.hasSpreadAttr).toBe(false);
	});
});

describe('the `as` attribute as the document reads attribute names', () => {
	test('a name in another case is not `as` of a document that reads names as they are written', async () => {
		const el = await elementOf('<Text align="center" AS="p" />', 'Text');
		expect(el.localName).toBe('Text');
		expect(el.pretenderContext).toBeNull();
	});

	test('of two `as` attributes it is the one that the element has that is read, as for any attribute', async () => {
		const el = await elementOf('<Text as="p" as="span" />', 'Text');
		expect(el.localName).toBe('span');
	});
});

describe('a pretender of `omitInheritedAttrs`', () => {
	const text: readonly Pretender[] = [
		{ selector: 'Text', as: { element: 'p', inheritAttrs: true, omitInheritedAttrs: ['align'] } },
	];

	test('the props that the component takes for itself are not attributes of the element', async () => {
		const el = await elementOf('<Text align="center" title="x" />', 'Text', text);
		expect(names(el)).toStrictEqual(['title']);
		expect(el.hasAttribute('align')).toBe(false);
	});

	test('a name is compared without regard to case', async () => {
		const el = await elementOf('<Text Align="center" title="x" />', 'Text', text);
		expect(names(el)).toStrictEqual(['title']);
	});

	test('a spread is passed on', async () => {
		const el = await elementOf('<Text align="center" {...rest} />', 'Text', text);
		expect([...el.attributes].map(attr => attr.isSpread === true)).toStrictEqual([true]);
	});

	test('it does nothing without `inheritAttrs`', async () => {
		const el = await elementOf('<Text align="center" />', 'Text', [
			{ selector: 'Text', as: { element: 'p', omitInheritedAttrs: ['align'] } },
		]);
		expect(names(el)).toStrictEqual([]);
	});
});
