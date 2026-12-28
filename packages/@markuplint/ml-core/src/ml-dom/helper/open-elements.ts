import type { MLElement } from '../node/element.js';
import type { PlainData, RuleConfigValue } from '@markuplint/ml-config';
import type { OpenElement } from '@markuplint/html-parser';

import { closeByEndTag as closeByEndTagOfParser } from '@markuplint/html-parser';

/**
 * Closes the elements that an end tag closes, as the HTML parser does, which goes by the tags (`MLElement#writtenTag`): not one
 * around the cell, the `ul` or the like that the end tag is in. A rule asks it for the end tags of a render that does not have
 * one of the tags of an element.
 *
 * @param openElements - The elements that are open at the end tag, from the outermost
 * @param tagName - The name of the end tag
 * @returns The elements that are still open, or `null` when the parser ignores the end tag
 * @see https://html.spec.whatwg.org/multipage/parsing.html#has-an-element-in-scope
 */
export function closeByEndTag<T extends RuleConfigValue, O extends PlainData = undefined>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	openElements: readonly MLElement<T, O>[],
	tagName: string,
): readonly MLElement<T, O>[] | null {
	return (
		closeByEndTagOfParser(
			openElements.map(element => ({
				element,
				tagName: element.writtenTag.localName,
				namespaceURI: element.writtenTag.namespaceURI as OpenElement['namespaceURI'],
			})),
			tagName,
		)?.map(({ element }) => element) ?? null
	);
}
