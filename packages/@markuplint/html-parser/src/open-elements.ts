/**
 * Which elements of a stack of open elements a tag closes, for the stacks that `BranchParser` keeps beside the one of
 * parse5, which changes only its own.
 *
 * @module
 * @see https://html.spec.whatwg.org/multipage/parsing.html#parsing-main-inbody
 */
import type { Element } from './types.js';
import type { Token } from 'parse5';

import { foreignContent, html } from 'parse5';

/** What the scopes ask of an element: its name, in lower case but for an element of SVG, and its namespace */
export type OpenElement = Pick<Element, 'tagName' | 'namespaceURI'>;

/** The parts of a table, whose end tags are read through the boundaries of the others */
const ELEMENTS_OF_TABLE: ReadonlySet<string> = new Set([
	'table',
	'caption',
	'tbody',
	'thead',
	'tfoot',
	'tr',
	'td',
	'th',
]);

/** The parts of a table that are in it but for the cells and the caption, whose content is not that of the table */
const ELEMENTS_AROUND_CELLS: ReadonlySet<string> = new Set(['table', 'tbody', 'thead', 'tfoot', 'tr']);

/**
 * The elements that a tag does not close an element around of. Those of SVG and MathML are in {@link isScope}.
 *
 * @see https://html.spec.whatwg.org/multipage/parsing.html#has-an-element-in-scope
 */
const SCOPES: ReadonlySet<string> = new Set([
	'applet',
	'caption',
	'html',
	'marquee',
	'object',
	'table',
	'td',
	'template',
	'th',
]);

/**
 * The elements that the end tag of a `li` and of a `p` does not close an element around of, besides {@link SCOPES}.
 *
 * @see https://html.spec.whatwg.org/multipage/parsing.html#has-an-element-in-list-item-scope
 * @see https://html.spec.whatwg.org/multipage/parsing.html#has-an-element-in-button-scope
 */
const MORE_SCOPES_OF: ReadonlyMap<string, ReadonlySet<string>> = new Map([
	['li', new Set(['ol', 'ul'])],
	['p', new Set(['button'])],
]);

/**
 * The elements whose end tag leaves open what is in them, and that go on after an element around them is closed.
 *
 * @see https://html.spec.whatwg.org/multipage/parsing.html#formatting
 */
export const FORMATTING_ELEMENTS: ReadonlySet<string> = new Set([
	'a',
	'b',
	'big',
	'code',
	'em',
	'font',
	'i',
	'nobr',
	's',
	'small',
	'strike',
	'strong',
	'tt',
	'u',
]);

const HEADINGS: ReadonlySet<string> = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6']);

/** The elements whose start tag closes a `p` */
const ELEMENTS_AFTER_P: ReadonlySet<string> = new Set([
	...HEADINGS,
	'address',
	'article',
	'aside',
	'blockquote',
	'center',
	'dd',
	'details',
	'dialog',
	'dir',
	'div',
	'dl',
	'dt',
	'fieldset',
	'figcaption',
	'figure',
	'footer',
	'form',
	'header',
	'hgroup',
	'hr',
	'li',
	'listing',
	'main',
	'menu',
	'nav',
	'ol',
	'p',
	'plaintext',
	'pre',
	'search',
	'section',
	'summary',
	'table',
	'ul',
	'xmp',
]);

/**
 * The elements that are closed where their end tag is omitted.
 *
 * @see https://html.spec.whatwg.org/multipage/parsing.html#generate-implied-end-tags
 */
const ELEMENTS_WITH_IMPLIED_END_TAG: ReadonlySet<string> = new Set([
	'dd',
	'dt',
	'li',
	'optgroup',
	'option',
	'p',
	'rb',
	'rp',
	'rt',
	'rtc',
]);

/**
 * @param openElements - A stack of open elements, from the root
 * @param tagName - The name of an end tag
 * @returns The index of the element that the end tag closes, or -1
 */
export function findOpenElement(openElements: readonly OpenElement[], tagName: string): number {
	const name = tagName.toLowerCase();
	const foreign = findLastBefore(openElements, [name], element => element.namespaceURI === html.NS.HTML);
	if (foreign !== -1 && openElements[foreign]!.namespaceURI !== html.NS.HTML) {
		return foreign;
	}
	if (name === 'template') {
		return openElements.findLastIndex(element => nameOf(element) === name);
	}
	if (ELEMENTS_OF_TABLE.has(name)) {
		return findLastBefore(openElements, [name], element => ['table', 'template', 'html'].includes(nameOf(element)));
	}
	const boundaries = MORE_SCOPES_OF.get(name);
	return findLastBefore(
		openElements,
		[name],
		isSpecialName(name) || FORMATTING_ELEMENTS.has(name)
			? element => isScope(element) || !!boundaries?.has(nameOf(element))
			: isSpecialElement,
	);
}

/**
 * Closes the elements that cannot have the element of a start tag in them, or end where it starts: the `p` at `<div>`, the
 * `li` at `<li>`, the `button` at `<button>`.
 *
 * A formatting element stays in the stack, as the innermost one, when an element around it is closed: it is made again in
 * what follows. That it is another element for the parser makes no difference to the end tag that it needs.
 *
 * @param openElements - A stack of open elements, from the root
 * @param token - The start tag
 * @param isQuirks - Whether the document is in quirks mode, in which a `p` can have a `table`
 * @returns The elements that are still open, without the one of the start tag
 */
export function closeByStartTag(
	openElements: readonly Element[],
	token: Token.TagToken,
	isQuirks: boolean,
): readonly Element[] {
	const name = token.tagName.toLowerCase();
	let rest = openElements;
	if (isInForeignContent(rest)) {
		if (!foreignContent.causesExit(token)) {
			return rest;
		}
		while (isInForeignContent(rest)) {
			rest = rest.slice(0, -1);
		}
	}
	if (nameOf(rest.at(-1)) === 'colgroup' && name !== 'col' && name !== 'template') {
		rest = rest.slice(0, -1);
	}
	if (name === 'col' || name === 'colgroup' || (name !== 'table' && ELEMENTS_OF_TABLE.has(name))) {
		return closeByPartOfTable(rest, name);
	}
	if (
		name === 'form' &&
		rest.some(element => nameOf(element) === 'form') &&
		!rest.some(element => nameOf(element) === 'template')
	) {
		// It is ignored
		return rest;
	}

	let madeAgain: readonly Element[] = [];
	const close = (names: readonly string[], isBoundary: (element: Element) => boolean) => {
		const index = findLastBefore(rest, names, isBoundary);
		if (index !== -1) {
			madeAgain = [...rest.slice(index + 1).filter(isFormattingElement), ...madeAgain];
			rest = rest.slice(0, index);
		}
	};
	const closeImplied = (except?: string) => {
		while (nameOf(rest.at(-1)) !== except && ELEMENTS_WITH_IMPLIED_END_TAG.has(nameOf(rest.at(-1)))) {
			rest = rest.slice(0, -1);
		}
	};
	const isIn = (name: string) => findLastBefore(rest, [name], isScope) !== -1;

	if (name === 'table') {
		// It is not in a cell of the table that is open, which it ends
		const part = nameOf(
			rest.findLast(element => ELEMENTS_OF_TABLE.has(nameOf(element)) || nameOf(element) === 'template'),
		);
		if (ELEMENTS_AROUND_CELLS.has(part)) {
			close(['table'], () => false);
		}
	}
	if (name === 'li' || name === 'dd' || name === 'dt') {
		close(
			name === 'li' ? ['li'] : ['dd', 'dt'],
			element => isSpecialElement(element) && !['address', 'div', 'p'].includes(nameOf(element)),
		);
	}
	if (ELEMENTS_AFTER_P.has(name) && !(name === 'table' && isQuirks)) {
		close(['p'], element => nameOf(element) === 'button' || isScope(element));
	}
	if (HEADINGS.has(name) && HEADINGS.has(nameOf(rest.at(-1)))) {
		rest = rest.slice(0, -1);
	}
	if (name === 'button') {
		close(['button'], isScope);
	}
	if (name === 'select' || name === 'input') {
		close(['select'], isScope);
	}
	if (name === 'a' || name === 'nobr') {
		const index = findLastBefore(rest, [name], isScope);
		rest = index === -1 ? rest : closeFormattingElement(rest, index);
	}
	if (['option', 'optgroup', 'hr'].includes(name) && isIn('select')) {
		closeImplied(name === 'option' ? 'optgroup' : undefined);
	} else if ((name === 'option' || name === 'optgroup') && nameOf(rest.at(-1)) === 'option') {
		rest = rest.slice(0, -1);
	}
	if (['rb', 'rp', 'rt', 'rtc'].includes(name) && isIn('ruby')) {
		closeImplied(name === 'rp' || name === 'rt' ? 'rtc' : undefined);
	}
	return [...rest, ...madeAgain];
}

/**
 * Closes a formatting element. The blocks and the other formatting elements in it stay open (the `p` of `<a><p><a>`).
 *
 * @param openElements - A stack of open elements, from the root
 * @param index - The index of the formatting element
 * @returns The elements that are still open
 * @see https://html.spec.whatwg.org/multipage/parsing.html#adoption-agency-algorithm
 */
export function closeFormattingElement<T extends OpenElement>(openElements: readonly T[], index: number): readonly T[] {
	return openElements.filter(
		(element, i) => i < index || (i > index && (isSpecialElement(element) || isFormattingElement(element))),
	);
}

/**
 * @param openElements - A stack of open elements, from the root
 * @param tagName - The name of an end tag
 * @returns The elements that are still open after the end tag, or `null` when the parser ignores it
 */
export function closeByEndTag<T extends OpenElement>(openElements: readonly T[], tagName: string): readonly T[] | null {
	const index = findOpenElement(openElements, tagName);
	if (index === -1) {
		return null;
	}
	return isFormattingElement(openElements[index]!)
		? closeFormattingElement(openElements, index)
		: openElements.slice(0, index);
}

/** A part of a table closes what is open up to the part that holds it, and is ignored outside of a table */
function closeByPartOfTable(openElements: readonly Element[], name: string): readonly Element[] {
	const root = openElements.findLastIndex(element => ['table', 'template', 'html'].includes(nameOf(element)));
	// The parts can be in a `template`, or in a fragment, without the table
	const isInTable =
		nameOf(openElements[root]) === 'table' ||
		[...ELEMENTS_OF_TABLE, 'colgroup'].includes(nameOf(openElements[root + 1]));
	if (!isInTable || (name === 'col' && nameOf(openElements.at(-1)) === 'colgroup')) {
		return openElements;
	}
	const holders =
		name === 'td' || name === 'th'
			? ['tr', 'tbody', 'thead', 'tfoot']
			: name === 'tr'
				? ['tbody', 'thead', 'tfoot']
				: [];
	const holder = openElements.findLastIndex(element => holders.includes(nameOf(element)));
	return openElements.slice(0, Math.max(root, holder) + 1);
}

/** The index of the innermost element with one of the names, unless a boundary is in it; or -1 */
function findLastBefore<T extends OpenElement>(
	openElements: readonly T[],
	names: readonly string[],
	isBoundary: (element: T) => boolean,
): number {
	const index = openElements.findLastIndex(element => names.includes(nameOf(element)) || isBoundary(element));
	return names.includes(nameOf(openElements[index])) ? index : -1;
}

function nameOf(element: OpenElement | undefined): string {
	return element?.tagName.toLowerCase() ?? '';
}

function isFormattingElement(element: OpenElement): boolean {
	return FORMATTING_ELEMENTS.has(nameOf(element));
}

function isSpecialName(name: string): boolean {
	return html.SPECIAL_ELEMENTS[html.NS.HTML].has(html.getTagID(name));
}

function isSpecialElement(element: OpenElement): boolean {
	return html.SPECIAL_ELEMENTS[element.namespaceURI].has(html.getTagID(element.tagName));
}

function isScope(element: OpenElement): boolean {
	return element.namespaceURI === html.NS.HTML ? SCOPES.has(nameOf(element)) : isSpecialElement(element);
}

/** Whether the innermost element is one of SVG or MathML whose content is not HTML */
function isInForeignContent(openElements: readonly Element[]): boolean {
	const element = openElements.at(-1);
	return (
		!!element &&
		element.namespaceURI !== html.NS.HTML &&
		!foreignContent.isIntegrationPoint(html.getTagID(element.tagName), element.namespaceURI, element.attrs)
	);
}
