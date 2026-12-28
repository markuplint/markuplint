/**
 * The elements whose content is text for the tokenizer of HTML, whatever is written in it, as the rules that read the
 * characters of a text need them.
 *
 * @module
 */
import type { Element, RuleConfigValue, Text } from '@markuplint/ml-core';
import type { PlainData } from '@markuplint/ml-config';

import { hasNoCharacterReference } from '@markuplint/ml-spec';

export const HTML_NAMESPACE = 'http://www.w3.org/1999/xhtml';

/**
 * The elements of the HTML namespace whose content has character references but no tags (escapable raw text): a `<` is
 * a character as any other, unless it starts the end tag of the element, which closes it.
 *
 * @see https://html.spec.whatwg.org/multipage/syntax.html#escapable-raw-text-elements
 * @see https://html.spec.whatwg.org/multipage/syntax.html#cdata-rcdata-restrictions
 */
const ESCAPABLE_RAW_TEXT_ELEMENTS: ReadonlySet<string> = new Set(['title', 'textarea']);

/**
 * What the characters of a text are for the tokenizer.
 *
 * @param node - A text
 * @returns What {@link getContentKind} answers for the element that the text is in
 */
export function getTextKind<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: Text<T, O>,
): 'raw' | 'escapable' | 'normal' {
	return node.parentElement ? getContentKind(node.parentElement) : 'normal';
}

/**
 * What the characters in an element are for the tokenizer, which goes by the tag: `<my-field>` is no `textarea`, though a
 * pretender makes it one.
 *
 * @param el - An element
 * @returns `raw` when a character reference is none in it, `escapable` when it has those but no tags, or `normal`. In SVG and
 *   MathML, `style`, `script` and `title` are ordinary elements, whose content is markup
 */
export function getContentKind<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<T, O>,
): 'raw' | 'escapable' | 'normal' {
	const { writtenTag } = el;
	if (writtenTag.namespaceURI !== HTML_NAMESPACE) {
		return 'normal';
	}
	if (hasNoCharacterReference(writtenTag)) {
		return 'raw';
	}
	return ESCAPABLE_RAW_TEXT_ELEMENTS.has(writtenTag.localName) ? 'escapable' : 'normal';
}

/**
 * The source of a text with each CDATA section in it blanked, for a rule that looks for characters to escape: a section
 * has none, as nothing but `]]>` is read in it. The offsets and the lines stay as they are. HTML has no such section, so
 * a text of it is as written (`MLText#mayHaveCDATASection`). A text may start in a section, which a text before it opens
 * (`startsInCDATASection`).
 *
 * @param node - A text
 * @returns The source, in which each character of a section but the line breaks is a `*`
 * @see https://html.spec.whatwg.org/multipage/syntax.html#cdata-sections
 */
export function getRawWithoutCDATA<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: Text<T, O>,
): string {
	if (!node.mayHaveCDATASection) {
		return node.raw;
	}
	const sections = node.startsInCDATASection
		? /(?:^|<!\[CDATA\[)[\s\S]*?(?:\]\]>|$)/g
		: /<!\[CDATA\[[\s\S]*?(?:\]\]>|$)/g;
	return node.raw.replaceAll(sections, section => section.replaceAll(/[^\n\r]/g, '*'));
}
