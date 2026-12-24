import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, test, expect } from 'vitest';

type SchemaObject = {
	readonly properties?: Readonly<Record<string, unknown>>;
	readonly required?: readonly string[];
	readonly additionalProperties?: boolean;
};

const schema = JSON.parse(
	readFileSync(fileURLToPath(new URL('../../../../config.schema.json', import.meta.url)), 'utf8'),
) as {
	readonly definitions: {
		readonly pretender: SchemaObject;
		readonly pretenderAttr: {
			readonly properties: { readonly value: { readonly oneOf: readonly SchemaObject[] } };
		};
	};
};

describe('config.schema.json', () => {
	test('pretenderAttr accepts omitIfMissing next to fromAttr', () => {
		const fromAttrVariant = schema.definitions.pretenderAttr.properties.value.oneOf.find(variant =>
			variant.required?.includes('fromAttr'),
		);

		expect(fromAttrVariant?.additionalProperties).toBe(false);
		expect(Object.keys(fromAttrVariant?.properties ?? {})).toStrictEqual(['fromAttr', 'omitIfMissing']);
		expect(fromAttrVariant?.properties?.omitIfMissing).toStrictEqual({ const: true });
	});

	test('pretenderAttr accepts an expression that the attribute is written as', () => {
		const expressionVariant = schema.definitions.pretenderAttr.properties.value.oneOf.find(variant =>
			variant.required?.includes('expression'),
		);

		expect(expressionVariant?.additionalProperties).toBe(false);
		expect(expressionVariant?.required).toStrictEqual(['expression']);
		expect(expressionVariant?.properties).toStrictEqual({ expression: { type: 'string' } });
	});

	test('pretenderAttr still accepts a string, fromAttr and dynamic', () => {
		const variants = schema.definitions.pretenderAttr.properties.value.oneOf;

		expect(variants.some(variant => (variant as { type?: string }).type === 'string')).toBe(true);
		expect(variants.some(variant => variant.required?.includes('fromAttr'))).toBe(true);
		expect(variants.some(variant => variant.required?.includes('dynamic'))).toBe(true);
	});

	test('the object form of `as` accepts what tells the element and what the component takes for itself', () => {
		const pretender = schema.definitions.pretender as SchemaObject & {
			readonly properties: { readonly as: { readonly oneOf: readonly SchemaObject[] } };
		};
		const object = pretender.properties.as.oneOf.find(variant => variant.properties);

		expect(object?.properties?.elementFromAttr).toStrictEqual({ type: 'string' });
		expect(object?.properties?.omitInheritedAttrs).toStrictEqual({ type: 'array', items: { type: 'string' } });
	});

	test('a slot of `as` does not take what is only for the element of the component', () => {
		const slot = (schema.definitions as unknown as Record<string, SchemaObject>).pretenderSlot;

		expect(slot?.properties).not.toHaveProperty('elementFromAttr');
		expect(slot?.properties).not.toHaveProperty('omitInheritedAttrs');
	});

	test('an entry of `contents` is an element that may hold entries, a text, the slot or something that is not known', () => {
		const { pretenderContent } = schema.definitions as unknown as Record<
			string,
			{ readonly oneOf: SchemaObject[] }
		>;
		const variants = pretenderContent!.oneOf;

		expect(variants.map(variant => variant.required)).toStrictEqual([['element'], ['text'], ['slot'], ['dynamic']]);
		expect(variants.every(variant => variant.additionalProperties === false)).toBe(true);
		expect(Object.keys(variants[0]?.properties ?? {})).toStrictEqual([
			'element',
			'attrs',
			'inheritAttrs',
			'omitInheritedAttrs',
			'dynamicAttrs',
			'optional',
			'contents',
		]);
		expect(variants[0]?.properties?.contents).toStrictEqual({
			type: 'array',
			items: { $ref: '#/definitions/pretenderContent' },
		});
		expect(variants[1]?.properties).toStrictEqual({ text: { type: 'string' } });
	});

	test('pretender accepts every property of `Pretender`, the ones the scanner writes included (issue #4289)', () => {
		const pretender = schema.definitions.pretender;

		expect(pretender.additionalProperties).toBe(false);
		expect(Object.keys(pretender.properties ?? {})).toStrictEqual(['selector', 'as', 'filePath', 'localName']);
	});
});
