import type { MLElement } from './ml-dom/node/element.js';
import type { MLParser } from '@markuplint/ml-ast';
import type { OriginalNode, Pretender } from '@markuplint/ml-config';
import type { ExtendedSpec, MLMLSpec } from '@markuplint/ml-spec';

import htmlSpec from '@markuplint/html-spec';
import { schemaToSpec } from '@markuplint/ml-spec';
import { describe, test, expect } from 'vitest';

import { createTestDocument } from './test/index.js';

async function jsxParser(): Promise<MLParser> {
	return (await import('@markuplint/jsx-parser')).parser;
}

async function vueParser(): Promise<MLParser> {
	return (await import('@markuplint/vue-parser')).parser;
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

describe('the name of the element that an attribute written at the usage site names', () => {
	const htmlElementOf = (code: string, selector: string) => {
		const el = createTestDocument(code, { specs }).querySelector(selector);
		if (!el) {
			throw new TypeError(`No element ${selector}`);
		}
		return el as MLElement<any, any>;
	};

	test('is an HTML element name without regard to case in a document whose tag names are so', () => {
		const el = htmlElementOf('<x-meter as="METER"></x-meter>', 'x-meter');
		expect(el.localName).toBe('meter');
		expect(el.matches('meter')).toBe(true);
	});

	test('keeps the case of the name of an element of SVG', () => {
		const el = htmlElementOf('<svg><x-shape as="foreignObject"></x-shape></svg>', 'x-shape');
		expect(el.localName).toBe('foreignObject');
	});

	test('keeps its case in a document whose tag names are case-sensitive', async () => {
		const el = await elementOf('<Poly as="Link" />', 'Poly', [
			{ selector: 'Poly', as: { element: 'p', elementFromAttr: 'as', inheritAttrs: true } },
		]);
		expect(el.localName).toBe('Link');
	});

	test('keeps the case of a component name in a language that does not fold it, though tag names are not case-sensitive', async () => {
		const document = createTestDocument('<template><Poly as="RouterLink" /><Poly as="METER" /></template>', {
			parser: await vueParser(),
			specs,
			pretenders: [{ selector: 'Poly', as: { element: 'p', elementFromAttr: 'as', inheritAttrs: true } }],
		});
		const elements = [...document.querySelectorAll('Poly')] as unknown as MLElement<any, any>[];
		expect(elements.map(el => [el.localName, el.isUnresolvedComponent()])).toStrictEqual([
			['RouterLink', true],
			['METER', true],
		]);
	});

	test('folds a name that is not a component name in a language that does not fold component names', async () => {
		const document = createTestDocument('<template><Poly as="meter" /></template>', {
			parser: await vueParser(),
			specs,
			pretenders: [{ selector: 'Poly', as: { element: 'p', elementFromAttr: 'as', inheritAttrs: true } }],
		});
		expect((document.querySelector('Poly') as MLElement<any, any> | null)?.localName).toBe('meter');
	});

	test('keeps a foreign name as a written tag of the language keeps it, as the DOM API does not restore its case', async () => {
		const document = createTestDocument('<template><svg><Poly as="clippath" /><clippath /></svg></template>', {
			parser: await vueParser(),
			specs,
			pretenders: [{ selector: 'Poly', as: { element: 'p', elementFromAttr: 'as', inheritAttrs: true } }],
		});
		const svg = document.querySelector('svg') as unknown as MLElement<any, any>;
		expect([...svg.children].map(el => el.localName)).toStrictEqual(['clippath', 'clippath']);
	});
});

describe('the attribute that named the element (`PretenderContextPretender#elementFromAttr`)', () => {
	const elementFromAttrOf = (el: MLElement<any, any>) =>
		el.pretenderContext?.type === 'pretender' ? el.pretenderContext.elementFromAttr : null;

	test('is `as` for a custom element that its `as` attribute names', async () => {
		const el = await elementOf('<x-meter as="meter" />', 'x-meter');
		expect(elementFromAttrOf(el)).toBe('as');
	});

	test('is `as` for a component of a framework that no pretender resolves', async () => {
		const el = await elementOf('<Meter as="meter" />', 'Meter');
		expect(elementFromAttrOf(el)).toBe('as');
	});

	test('is the `elementFromAttr` of a pretender when the usage site writes it', async () => {
		const el = await elementOf('<Poly kind="meter" />', 'Poly', [
			{ selector: 'Poly', as: { element: 'p', elementFromAttr: 'kind', inheritAttrs: true } },
		]);
		expect(el.localName).toBe('meter');
		expect(elementFromAttrOf(el)).toBe('kind');
	});

	test('is absent when the usage site does not write the `elementFromAttr` of a pretender', async () => {
		const el = await elementOf('<Poly />', 'Poly', [
			{ selector: 'Poly', as: { element: 'p', elementFromAttr: 'kind', inheritAttrs: true } },
		]);
		expect(el.localName).toBe('p');
		expect(elementFromAttrOf(el)).toBeUndefined();
	});

	test('is absent for a pretender that names the element itself', async () => {
		const el = await elementOf('<Poly />', 'Poly', [
			{ selector: 'Poly', as: { element: 'p', inheritAttrs: true } },
		]);
		expect(elementFromAttrOf(el)).toBeUndefined();
	});
});

describe('whether the attributes of the usage site are passed on (`PretenderContextPretender#inheritAttrs`)', () => {
	const inheritAttrsOf = (el: MLElement<any, any>) =>
		el.pretenderContext?.type === 'pretender' ? el.pretenderContext.inheritAttrs : null;

	test('they are for a component that its `as` attribute names', async () => {
		const el = await elementOf('<Meter as="meter" />', 'Meter');
		expect(inheritAttrsOf(el)).toBe(true);
	});

	test('they are for a pretender of `inheritAttrs`', async () => {
		const el = await elementOf('<Poly />', 'Poly', [
			{ selector: 'Poly', as: { element: 'p', inheritAttrs: true } },
		]);
		expect(inheritAttrsOf(el)).toBe(true);
	});

	test('they are not told for a pretender without `inheritAttrs`', async () => {
		const el = await elementOf('<Poly kind="meter" />', 'Poly', [
			{ selector: 'Poly', as: { element: 'p', elementFromAttr: 'kind' } },
		]);
		expect(inheritAttrsOf(el)).toBeUndefined();
	});

	test('they are not told for a pretender given as a name', async () => {
		const el = await elementOf('<Poly />', 'Poly', [{ selector: 'Poly', as: 'p' }]);
		expect(inheritAttrsOf(el)).toBeUndefined();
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

describe('a pretender of `dynamicAttrs`', () => {
	const photo = (as: Omit<OriginalNode, 'element'>): readonly Pretender[] => [
		{ selector: 'Photo', as: { element: 'img', ...as } },
	];
	const kinds = (el: Awaited<ReturnType<typeof elementOf>>) =>
		[...el.attributes].map(attr => (attr.isSpread ? 'spread' : attr.name));

	test('the element has a spread, which stands for what is not declared, after what is', async () => {
		const attrs = [{ name: 'alt', value: 'a' }];
		const el = await elementOf('<Photo />', 'Photo', photo({ dynamicAttrs: true, attrs }));
		expect(kinds(el)).toStrictEqual(['alt', 'spread']);
		expect(el.getAttribute('alt')).toBe('a');
	});

	test('it does not hand over what is written on the component', async () => {
		const el = await elementOf('<Photo alt="a" />', 'Photo', photo({ dynamicAttrs: true }));
		expect(kinds(el)).toStrictEqual(['spread']);
	});

	test('it is beside what is written on the component when that is handed over', async () => {
		const el = await elementOf('<Photo alt="a" />', 'Photo', photo({ dynamicAttrs: true, inheritAttrs: true }));
		expect(kinds(el)).toStrictEqual(['alt', 'spread']);
	});

	test('it is nothing when it is `false`', async () => {
		const el = await elementOf('<Photo />', 'Photo', photo({ dynamicAttrs: false }));
		expect(kinds(el)).toStrictEqual([]);
	});
});

describe('a prop that a spread on the component may give', () => {
	const button = (attrs: OriginalNode['attrs'], as?: Partial<OriginalNode>): readonly Pretender[] => [
		{ selector: 'Item', as: { element: 'button', attrs, ...as } },
	];
	const attrsOf = (el: Awaited<ReturnType<typeof elementOf>>) =>
		[...el.attributes].map(attr => (attr.isSpread ? '...' : attr.isDynamicValue ? `${attr.name}=?` : attr.name));
	const label = { name: 'aria-label', value: { fromAttr: 'label', omitIfMissing: true } } as const;

	test('the element may have the attribute, and what is declared is not overridden', async () => {
		const pretenders = button([{ name: 'type', value: 'button' }, label]);
		const el = await elementOf('<Item {...props} />', 'Item', pretenders);
		expect(attrsOf(el)).toStrictEqual(['...', 'type']);
		expect(el.getAttribute('type')).toBe('button');
		expect(attrsOf(await elementOf('<Item />', 'Item', pretenders))).toStrictEqual(['type']);
	});

	test('the value is dynamic when the element has the attribute in any case', async () => {
		const pretenders = button([{ name: 'aria-label', value: { fromAttr: 'label' } }]);
		expect(attrsOf(await elementOf('<Item {...props} />', 'Item', pretenders))).toStrictEqual(['aria-label=?']);
		expect(attrsOf(await elementOf('<Item />', 'Item', pretenders))).toStrictEqual(['aria-label']);
	});

	test('a prop that is written after it is that of the element', async () => {
		const el = await elementOf('<Item {...props} label="a" />', 'Item', button([label]));
		expect(attrsOf(el)).toStrictEqual(['aria-label']);
	});

	test('a prop that is written before it can have another value, as an attribute of an element does', async () => {
		const el = await elementOf(
			'<Item label="a" {...props} />',
			'Item',
			button([{ name: 'type', value: 'button' }, label]),
		);
		expect(attrsOf(el)).toStrictEqual(['aria-label', '...', 'type']);
	});
});
