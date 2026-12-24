import type { Pretender } from '@markuplint/ml-config';
import type { ExtendedSpec, MLMLSpec } from '@markuplint/ml-spec';

import { parser } from '@markuplint/html-parser';
import spec from '@markuplint/html-spec';
import { ARIA_RECOMMENDED_VERSION, schemaToSpec } from '@markuplint/ml-spec';
import { describe, test, expect } from 'vitest';

import { convertRuleset } from '../../convert-ruleset.js';
import { createTestDocument } from '../../test/index.js';

import { MLDocument } from './document.js';

const pretendersOf = (fromAttr: string): readonly Pretender[] => [
	{
		selector: 'x-comp',
		as: {
			element: 'button',
			attrs: [{ name: 'aria-label', value: { fromAttr, omitIfMissing: true } }],
		},
	},
];

function labelOf(sourceCode: string, componentNameVariants: boolean, fromAttr = 'myLabel', setByCode = false) {
	const document = new MLDocument(
		parser.parse(sourceCode),
		convertRuleset(),
		[spec as unknown as MLMLSpec, {}],
		{ ariaVersion: ARIA_RECOMMENDED_VERSION },
		{
			componentNameVariants,
			pretenders: pretendersOf(fromAttr),
			// The attributes of a Vue template reach a component through code, as `@markuplint/vue-parser` says
			...(setByCode ? { attrNameRoute: 'dom-api' as const, duplicateAttrPrecedence: 'first' as const } : {}),
		},
	);
	const el = document.querySelector('x-comp');
	return (el?.pretenderContext as { as: { getAttribute(name: string): string | null } } | null)?.as.getAttribute(
		'aria-label',
	);
}

// Vue passes an attribute of the usage site to a prop by the camelCase of its name:
// `<Comp my-label="x">` and `<Comp myLabel="x">` give the prop `myLabel`.
describe('a prop of a pretender and the attribute at the usage site of a component of Vue', () => {
	test.each([
		['my-label', 'Hi'],
		['myLabel', 'Hi'],
		['mylabel', null],
	])('the attribute %s gives the prop myLabel the value %j', (name, label) => {
		expect(labelOf(`<x-comp ${name}="Hi"></x-comp>`, true)).toBe(label);
	});

	// A prop declared by a string key (`defineProps({ 'my-label': String })`) is the same prop
	test.each([
		['my-label', 'Hi'],
		['myLabel', 'Hi'],
		['mylabel', null],
	])('the attribute %s gives the prop my-label the value %j', (name, label) => {
		expect(labelOf(`<x-comp ${name}="Hi"></x-comp>`, true, 'my-label')).toBe(label);
	});

	test('of two spellings of the prop, the later one is the value, and of one spelling written twice, the first', () => {
		expect(labelOf('<x-comp my-label="a" myLabel="b"></x-comp>', true, 'myLabel', true)).toBe('b');
		expect(labelOf('<x-comp myLabel="a" my-label="b"></x-comp>', true, 'myLabel', true)).toBe('b');
		expect(labelOf('<x-comp my-label="a" my-label="b"></x-comp>', true, 'myLabel', true)).toBe('a');
	});

	test('another name is not', () => {
		expect(labelOf('<x-comp my-labels="Hi"></x-comp>', true)).toBeNull();
		expect(labelOf('<x-comp label="Hi"></x-comp>', true)).toBeNull();
	});

	test('where the document does not resolve a component by any spelling of its name, the name is compared as it was', () => {
		expect(labelOf('<x-comp mylabel="Hi"></x-comp>', false)).toBe('Hi');
		expect(labelOf('<x-comp my-label="Hi"></x-comp>', false)).toBeNull();
		expect(labelOf('<x-comp my-label="Hi"></x-comp>', false, 'my-label')).toBe('Hi');
	});
});

describe('an attribute that is not inherited is left out however it is written', () => {
	async function attrsOf(language: 'vue' | 'react', code: string, as: Pretender['as']) {
		const extended = (await import(`@markuplint/${language}-spec`)).default as ExtendedSpec;
		const document = createTestDocument(code, {
			parser: await import(language === 'vue' ? '@markuplint/vue-parser' : '@markuplint/jsx-parser'),
			specs: schemaToSpec([spec as unknown as MLMLSpec, extended]),
			pretenders: [{ selector: 'Btn', as }],
		});
		const el = document.querySelector('Btn');
		expect(el?.pretenderContext?.type).toBe('pretender');
		return Array.from(el!.attributes, attr => attr.raw);
	}

	test.each([
		['as="button"', []],
		[`:as="'button'"`, []],
		[`v-bind:as="'button'"`, []],
		['asa="a"', ['asa="a"']],
	])('Vue: the prop that names the element, %s', async (attr, expected) => {
		expect(
			await attrsOf('vue', `<template><Btn type="button" ${attr} /></template>`, {
				element: 'div',
				elementFromAttr: 'as',
				inheritAttrs: true,
			}),
		).toStrictEqual(['type="button"', ...expected]);
	});

	test('Vue: `omitInheritedAttrs`', async () => {
		expect(
			await attrsOf('vue', '<template><Btn type="button" :size="s" size="a" v-bind="p" /></template>', {
				element: 'button',
				inheritAttrs: true,
				omitInheritedAttrs: ['size'],
			}),
		).toStrictEqual(['type="button"', 'v-bind="p"']);
	});

	test.each([['className'], ['class']])('React: `omitInheritedAttrs` of %s', async name => {
		expect(
			await attrsOf('react', '<Btn type="button" className="a" {...p} />', {
				element: 'button',
				inheritAttrs: true,
				omitInheritedAttrs: [name],
			}),
		).toStrictEqual(['type="button"', '{...p}']);
	});
});
