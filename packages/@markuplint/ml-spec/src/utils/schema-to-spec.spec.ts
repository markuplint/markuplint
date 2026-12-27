// @ts-nocheck

import htmlSpec from '@markuplint/html-spec';
import { describe, test, expect } from 'vitest';

import { schemaToSpec } from './schema-to-spec.js';

describe('schemaToSpec', () => {
	test('specs', () => {
		const exAttr = {
			ref: 'N/A',
			type: 'Boolean',
			description: 'For the unit test.',
		};
		const exAttr2 = {
			ref: 'N/A',
			type: 'Boolean',
			description: 'For the unit test. Override.',
		};
		const mergedSpec = schemaToSpec([
			htmlSpec,
			{
				specs: [
					{
						name: 'a',
						attributes: { 'extended-attr': exAttr },
					},
				],
			},
			{
				specs: [
					{
						name: 'a',
						attributes: { 'extended-attr': exAttr2 },
					},
				],
			},
		]);
		const aElAttrs = mergedSpec.specs.find(el => el.name === 'a').attributes;
		expect(aElAttrs['extended-attr']).toStrictEqual(exAttr2);
	});

	test('directivePatterns', () => {
		const mergedSpec = schemaToSpec([
			htmlSpec,
			{
				directivePatterns: [{ pattern: '^x-data$', isDirective: true }],
			},
			{
				directivePatterns: [{ pattern: '^hx-on[:-]([a-z]+)$', potentialName: 'on$1', isDirective: true }],
			},
		]);
		expect(mergedSpec.directivePatterns).toHaveLength(2);
		expect(mergedSpec.directivePatterns[0].pattern).toBe('^x-data$');
		expect(mergedSpec.directivePatterns[1].pattern).toBe('^hx-on[:-]([a-z]+)$');
	});

	test('directivePatterns defaults to empty when not provided', () => {
		const mergedSpec = schemaToSpec([htmlSpec]);
		expect(mergedSpec.directivePatterns ?? []).toStrictEqual([]);
	});

	test('movedToHead', () => {
		const mergedSpec = schemaToSpec([
			htmlSpec,
			{ movedToHead: ['title'] },
			{ movedToHead: ['style[href][precedence]'] },
		]);
		expect(mergedSpec.movedToHead).toStrictEqual(['title', 'style[href][precedence]']);
	});

	test('movedToHead defaults to undefined', () => {
		expect(schemaToSpec([htmlSpec]).movedToHead).toBeUndefined();
		expect(schemaToSpec([htmlSpec, {}]).movedToHead).toBeUndefined();
	});

	test('acceptedAttrNames defaults to undefined', () => {
		const mergedSpec = schemaToSpec([htmlSpec]);
		expect(mergedSpec.acceptedAttrNames).toBeUndefined();
	});

	test('acceptedAttrNames can be set to idl', () => {
		const mergedSpec = schemaToSpec([htmlSpec, { acceptedAttrNames: 'idl' }]);
		expect(mergedSpec.acceptedAttrNames).toBe('idl');
	});

	test('acceptedAttrNames can be set to both', () => {
		const mergedSpec = schemaToSpec([htmlSpec, { acceptedAttrNames: 'both' }]);
		expect(mergedSpec.acceptedAttrNames).toBe('both');
	});

	test('acceptedAttrNames is overridden by later spec', () => {
		const mergedSpec = schemaToSpec([htmlSpec, { acceptedAttrNames: 'idl' }, { acceptedAttrNames: 'both' }]);
		expect(mergedSpec.acceptedAttrNames).toBe('both');
	});

	test('acceptedAttrNames is not overridden when omitted', () => {
		const mergedSpec = schemaToSpec([htmlSpec, { acceptedAttrNames: 'idl' }, { specs: [] }]);
		expect(mergedSpec.acceptedAttrNames).toBe('idl');
	});

	test('globalAttrs.extends', () => {
		const keyAttr = {
			type: 'NoEmptyAny',
			description: 'A special attribute for list rendering',
			condition: '[v-for]',
		};
		const mergedSpec = schemaToSpec([
			htmlSpec,
			{
				def: {
					'#globalAttrs': {
						'#extends': {
							key: keyAttr,
						},
					},
				},
			},
		]);
		const key = mergedSpec.def['#globalAttrs']['#extends']['key'];
		expect(key).toStrictEqual(keyAttr);
		expect(mergedSpec.def['#globalAttrs']['#HTMLGlobalAttrs']['key']).toBeUndefined();
	});

	test('globalAttrs.extends accumulates across extended specs, later wins on a key', () => {
		const mergedSpec = schemaToSpec([
			htmlSpec,
			{
				def: {
					'#globalAttrs': {
						'#extends': {
							ref: { type: 'Any' },
							key: { type: 'Any' },
						},
					},
				},
			},
			{
				def: {
					'#globalAttrs': {
						'#extends': {
							key: { type: 'NoEmptyAny' },
						},
					},
				},
			},
		]);
		expect(mergedSpec.def['#globalAttrs']['#extends']).toStrictEqual({
			ref: { type: 'Any' },
			key: { type: 'NoEmptyAny' },
		});
	});

	describe('literalValues', () => {
		test('is absent when no spec has it', () => {
			expect(schemaToSpec([htmlSpec, { specs: [] }]).literalValues).toBeUndefined();
		});

		test('is taken from a spec', () => {
			const mergedSpec = schemaToSpec([htmlSpec, { literalValues: { booleanAttrs: { '""': null } } }]);
			expect(mergedSpec.literalValues).toStrictEqual({ booleanAttrs: { '""': null } });
		});

		test('is merged by kind of attribute, and a later spec wins on a key', () => {
			const mergedSpec = schemaToSpec([
				htmlSpec,
				{
					literalValues: {
						booleanAttrs: { '""': null, '0': null },
						otherAttrs: { true: null },
					},
				},
				{
					literalValues: {
						booleanAttrs: { '""': '' },
						ariaAttrs: { true: '' },
					},
				},
			]);
			expect(mergedSpec.literalValues).toStrictEqual({
				booleanAttrs: { '""': '', '0': null },
				otherAttrs: { true: null },
				ariaAttrs: { true: '' },
			});
		});

		test('a null value is a value, not an omission', () => {
			const mergedSpec = schemaToSpec([
				htmlSpec,
				{ literalValues: { otherAttrs: { false: 'false' } } },
				{ literalValues: { otherAttrs: { false: null } } },
			]);
			expect(mergedSpec.literalValues?.otherAttrs).toStrictEqual({ false: null });
		});

		test('attrs is merged by attribute name and by key', () => {
			const mergedSpec = schemaToSpec([
				htmlSpec,
				{ literalValues: { attrs: { value: { true: 'true' }, download: { true: '' } } } },
				{ literalValues: { attrs: { value: { false: 'false', true: 'later' }, size: { '0': null } } } },
			]);
			expect(mergedSpec.literalValues?.attrs).toStrictEqual({
				value: { true: 'later', false: 'false' },
				download: { true: '' },
				size: { '0': null },
			});
		});

		test('customElements is merged by kind of attribute, by name and by key', () => {
			const mergedSpec = schemaToSpec([
				htmlSpec,
				{
					literalValues: {
						customElements: {
							booleanAttrs: { '0': '0' },
							attrs: { hidden: { true: '' } },
						},
					},
				},
				{
					literalValues: {
						customElements: {
							booleanAttrs: { '""': '' },
							attrs: { hidden: { false: 'false' }, popover: { true: '' } },
						},
					},
				},
			]);
			expect(mergedSpec.literalValues?.customElements).toStrictEqual({
				booleanAttrs: { '0': '0', '""': '' },
				attrs: { hidden: { true: '', false: 'false' }, popover: { true: '' } },
			});
		});

		test('the kinds, attrs and customElements are independent of one another', () => {
			const mergedSpec = schemaToSpec([
				htmlSpec,
				{ literalValues: { otherAttrs: { true: null }, attrs: { value: { true: 'true' } } } },
				{ literalValues: { customElements: { otherAttrs: { true: '' } } } },
			]);
			expect(mergedSpec.literalValues).toStrictEqual({
				otherAttrs: { true: null },
				attrs: { value: { true: 'true' } },
				customElements: { otherAttrs: { true: '' } },
			});
		});

		test('does not change the spec that it merges', () => {
			const first = { literalValues: { booleanAttrs: { '""': null } } };
			schemaToSpec([htmlSpec, first, { literalValues: { booleanAttrs: { '0': null } } }]);
			expect(first).toStrictEqual({ literalValues: { booleanAttrs: { '""': null } } });
		});
	});

	/**
	 * `getARIA`, `contentModelCategoryToTagNames` and `getPermittedRoles` cache by the identity of `specs`, of
	 * `def['#contentModels']` and of the definitions of `def['#aria']`, so the base spec's own objects have to come back
	 * whenever no extension changes them: a copy per document would leave those caches cold for every file.
	 */
	describe('what the merged spec shares with the base spec', () => {
		test('the specs and the content models when there is no extension', () => {
			const merged = schemaToSpec([htmlSpec]);
			expect(merged.specs).toBe(htmlSpec.specs);
			expect(merged.def['#contentModels']).toBe(htmlSpec.def['#contentModels']);
		});

		test('the specs and the content models when an extension changes neither', () => {
			const merged = schemaToSpec([htmlSpec, { cites: ['https://example.com/'], movedToHead: ['x'] }]);
			expect(merged.specs).toBe(htmlSpec.specs);
			expect(merged.def['#contentModels']).toBe(htmlSpec.def['#contentModels']);
		});

		test.each([
			['directive patterns', { directivePatterns: [{ pattern: '^v-', props: [] }] }],
			['the literal values', { literalValues: { booleanAttrs: { '': null } } }],
			['the global attributes', { def: { '#globalAttrs': { '#extends': { 'my-attr': { type: 'Any' } } } } }],
		])('the specs and the content models when an extension changes only %s', (_name, extension) => {
			const merged = schemaToSpec([htmlSpec, extension]);
			expect(merged.specs).toBe(htmlSpec.specs);
			expect(merged.def['#contentModels']).toBe(htmlSpec.def['#contentModels']);
		});

		test('the specs and the content models when an extension changes only the ARIA definitions', () => {
			const aria = htmlSpec.def['#aria'];
			const merged = schemaToSpec([
				htmlSpec,
				{ def: { '#aria': { '1.1': { ...aria['1.1'], roles: [] }, '1.2': aria['1.2'], '1.3': aria['1.3'] } } },
			]);
			expect(merged.specs).toBe(htmlSpec.specs);
			expect(merged.def['#contentModels']).toBe(htmlSpec.def['#contentModels']);
		});

		test('the content models when an extension changes only the element specs', () => {
			const merged = schemaToSpec([htmlSpec, { specs: [{ name: 'my-element', attributes: {} }] }]);
			expect(merged.specs).not.toBe(htmlSpec.specs);
			expect(merged.def['#contentModels']).toBe(htmlSpec.def['#contentModels']);
		});

		test.each([
			['the element specs', { specs: [{ name: 'my-element', attributes: {} }] }],
			['the content models', { def: { '#contentModels': { '#flow': ['my-element'] } } }],
			['the global attributes', { def: { '#globalAttrs': { '#extends': { 'my-attr': { type: 'Any' } } } } }],
		])('the ARIA definitions when an extension changes only %s', (_name, extension) => {
			expect(schemaToSpec([htmlSpec, extension]).def['#aria']['1.2']).toBe(htmlSpec.def['#aria']['1.2']);
		});

		test('the element specs when an extension changes only the content models', () => {
			const merged = schemaToSpec([htmlSpec, { def: { '#contentModels': { '#flow': ['my-element'] } } }]);
			expect(merged.specs).toBe(htmlSpec.specs);
			expect(merged.def['#contentModels']).not.toBe(htmlSpec.def['#contentModels']);
		});
	});

	/**
	 * `@markuplint/html-spec` writes neither `cites` nor the `categories` of an element, and an extension can still set
	 * them.
	 */
	describe('the fields that the base spec does not write', () => {
		const base = {
			def: htmlSpec.def,
			specs: [{ name: 'a', contentModel: { contents: true }, globalAttrs: {}, attributes: {} }],
		};

		test('no cites appear when neither the base spec nor an extension has them', () => {
			expect('cites' in schemaToSpec([base, { movedToHead: ['x'] }])).toBe(false);
		});

		test('the cites of an extension are the cites of the merged spec when the base spec has none', () => {
			expect(schemaToSpec([base, { cites: ['https://example.com/'] }]).cites).toStrictEqual([
				'https://example.com/',
			]);
		});

		test('the cites of an extension follow those of the base spec', () => {
			const merged = schemaToSpec([
				{ ...base, cites: ['https://a.example/'] },
				{ cites: ['https://b.example/'] },
			]);
			expect(merged.cites).toStrictEqual(['https://a.example/', 'https://b.example/']);
		});

		test('the categories of an extension follow those of the base spec', () => {
			const withCategories = { ...base, specs: [{ ...base.specs[0], categories: ['#phrasing'] }] };
			const merged = schemaToSpec([withCategories, { specs: [{ name: 'a', categories: ['#flow'] }] }]);
			expect(merged.specs[0].categories).toStrictEqual(['#phrasing', '#flow']);
		});

		test('a category that the base spec and an extension both have is there once', () => {
			const withCategories = { ...base, specs: [{ ...base.specs[0], categories: ['#flow', '#phrasing'] }] };
			const merged = schemaToSpec([
				withCategories,
				{ specs: [{ name: 'a', categories: ['#flow', '#palpable'] }] },
			]);
			expect(merged.specs[0].categories).toStrictEqual(['#flow', '#phrasing', '#palpable']);
		});

		test('the categories of the base spec stay when an extension has none', () => {
			const withCategories = { ...base, specs: [{ ...base.specs[0], categories: ['#phrasing'] }] };
			const merged = schemaToSpec([withCategories, { specs: [{ name: 'a', attributes: {} }] }]);
			expect(merged.specs[0].categories).toStrictEqual(['#phrasing']);
		});

		test('no categories appear on an element when neither the base spec nor an extension has them', () => {
			const merged = schemaToSpec([base, { specs: [{ name: 'a', attributes: {} }] }]);
			expect('categories' in merged.specs[0]).toBe(false);
		});

		test('the categories of an extension are the categories of the element when the base spec has none', () => {
			const merged = schemaToSpec([base, { specs: [{ name: 'a', categories: ['#flow'] }] }]);
			expect(merged.specs[0].categories).toStrictEqual(['#flow']);
		});
	});
});
