/**
 * The elements of the HTML namespace whose content the tokenizer reads without a character reference: the
 * RAWTEXT state (`style`, `xmp`, `iframe`, `noembed`, `noframes`), the script data state (`script`) and the
 * PLAINTEXT state (`plaintext`). `noscript` is RAWTEXT only where scripting is enabled, which markuplint does not
 * assume (`@markuplint/html-parser` parses with scripting disabled), so its content is markup. The content of
 * `title` and `textarea` is RCDATA, which decodes them.
 *
 * Which element takes which state is said by the tree construction: the generic raw text and RCDATA element
 * parsing algorithms that the in head and in body insertion modes run for these start tags.
 *
 * @see https://html.spec.whatwg.org/multipage/parsing.html#generic-raw-text-element-parsing-algorithm
 * @see https://html.spec.whatwg.org/multipage/parsing.html#parsing-main-inhead
 * @see https://html.spec.whatwg.org/multipage/parsing.html#parsing-main-inbody
 * @see https://html.spec.whatwg.org/multipage/parsing.html#rawtext-state
 * @see https://html.spec.whatwg.org/multipage/parsing.html#script-data-state
 * @see https://html.spec.whatwg.org/multipage/parsing.html#plaintext-state
 * @see https://html.spec.whatwg.org/multipage/parsing.html#rcdata-state
 */
const NO_CHARACTER_REFERENCE_ELEMENTS: ReadonlySet<string> = new Set([
	'script',
	'style',
	'xmp',
	'iframe',
	'noembed',
	'noframes',
	'plaintext',
]);

/**
 * Whether the content of an element is text in which a character reference (`&lt;`) is no more than its characters:
 * nothing in it is decoded, and nothing can be escaped. In SVG and MathML, `style` and `script` are ordinary elements.
 *
 * @param el - An element
 * @returns `true` if no character reference is read in its content
 */
export function hasNoCharacterReference(el: { readonly localName: string; readonly namespaceURI: string | null }) {
	return el.namespaceURI === 'http://www.w3.org/1999/xhtml' && NO_CHARACTER_REFERENCE_ELEMENTS.has(el.localName);
}
