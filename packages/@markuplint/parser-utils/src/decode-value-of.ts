import type { MLASTElement, MLParser } from '@markuplint/ml-ast';

import { decodeAttrValue } from '@markuplint/shared';

/**
 * What the character references in the value of an attribute are, as the language of the parser reads one of the element:
 * a language can read those of a component in another way than those of an element of HTML
 * (`MLParser#componentAttrValueDecoding`).
 *
 * @param value - The value as it is written
 * @param element - The element that has the attribute
 * @param parser - The parser that read the element
 * @returns The value without the character references that the language decodes
 */
export function decodeValueOf(
	value: string,
	{ elementType }: Pick<MLASTElement, 'elementType'>,
	{
		attrValueDecoding,
		componentAttrValueDecoding,
	}: Pick<MLParser, 'attrValueDecoding' | 'componentAttrValueDecoding'>,
): string {
	return decodeAttrValue(value, elementType === 'html' ? attrValueDecoding : componentAttrValueDecoding).value;
}
