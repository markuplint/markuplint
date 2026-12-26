import type { Layer } from './layer.js';
import type { MarkupElement, MarkupNode } from './markup.js';
import type { ShownContent } from './shown-content.js';

import { putIn } from './layer.js';
import { getElementWithAttributes } from './shown-content.js';
import { hasCharacter } from './white-space.js';

/** What an element says of the words in it. */
export type Mark =
	| { readonly type: 'code' | 'deletion' | 'emphasis' | 'strong' }
	| {
			readonly type: 'link';
			/** As the markup has it: it can be a relative one, or empty */
			readonly url: string;
			readonly title?: string;
	  };

/** A mark, with what has to be known of the ones around it. */
export type NestedMark = Mark & {
	/** Whether it is a link, or is in one */
	readonly isInLink: boolean;
};

/** All that the elements around a word say of it: the mark of the innermost one, in those of the others. */
export type MarkLayer = Layer<NestedMark>;

/** What a paragraph is in, along with others. */
export type Container =
	| { readonly type: 'quotation' }
	| {
			readonly type: 'item';
			/** The number of the first item of an ordered list, when the markup tells it */
			readonly number?: number;
	  }
	| {
			readonly type: 'list';
			/** It is absent for the list of a `li` that another file has */
			readonly isOrdered?: boolean;
			/** The number that an ordered list gives to its first item, when the markup tells it */
			readonly start?: number;
	  };

/** The code that a `pre` shows. */
export type CodeBlock = {
	readonly language?: string;
};

/**
 * The elements that say of their words what a reader has to know to read them. The words of another one that styles its
 * text (`b`, `mark`, `small`) are read as those around it.
 *
 * An `s` is what `Delete` is defined as in the syntax tree of Markdown, which TxtAST has it from: contents that are no
 * longer accurate or no longer relevant.
 *
 * @see https://html.spec.whatwg.org/multipage/text-level-semantics.html#the-code-element
 * @see https://html.spec.whatwg.org/multipage/edits.html#the-del-element
 * @see https://html.spec.whatwg.org/multipage/text-level-semantics.html#the-em-element
 * @see https://html.spec.whatwg.org/multipage/text-level-semantics.html#the-s-element
 * @see https://html.spec.whatwg.org/multipage/text-level-semantics.html#the-strong-element
 * @see https://github.com/syntax-tree/mdast#delete
 */
const MARKS: ReadonlyMap<string, Mark> = new Map<string, Mark>([
	['code', { type: 'code' }],
	['del', { type: 'deletion' }],
	['em', { type: 'emphasis' }],
	['s', { type: 'deletion' }],
	['strong', { type: 'strong' }],
]);

/**
 * Reads what an element says of the words in it.
 *
 * @param element - An element that a paragraph goes on through
 * @returns The mark, `null` when it says nothing, or `'unknown'` for a link whose address the markup does not tell. An
 *   `a` without an `href` is no link
 * @see https://html.spec.whatwg.org/multipage/text-level-semantics.html#the-a-element
 */
export function readMark(element: MarkupElement): Mark | 'unknown' | null {
	if (element.localName !== 'a') {
		return MARKS.get(element.localName) ?? null;
	}
	const url = readAttribute(element, 'href');
	if (url === undefined) {
		return 'unknown';
	}
	if (url === null) {
		return null;
	}
	const title = readAttribute(element, 'title');
	return { type: 'link', url, ...(title == null ? {} : { title }) };
}

/**
 * Puts a mark in those that its element is in. Two of them take none:
 *
 * - A code has no other mark in it, as all that is in it is code.
 * - A link has no link in it, however deep, which HTML does not allow.
 *
 * @param mark - What an element says of its words
 * @param outer - The marks that the element is in
 * @returns The marks of the words in the element. It is `outer` when that takes no such mark
 */
export function addMark(mark: Mark, outer: MarkLayer | null): MarkLayer {
	const isLink = mark.type === 'link';
	if (outer?.type === 'code' || (isLink && outer?.isInLink)) {
		return outer;
	}
	return putIn({ ...mark, isInLink: isLink || outer?.isInLink === true }, outer);
}

/**
 * Reads what an element is to the paragraphs in it. An item is read with its list ({@link readItem}).
 *
 * @param element - An element that is no part of a paragraph, and no item
 * @param outer - What the element is in
 * @returns What the paragraphs in the element are in. It is `outer` for an element that only divides the content
 */
export function readContainer(element: MarkupElement, outer: Layer<Container> | null): Layer<Container> | null {
	switch (element.localName) {
		case 'blockquote': {
			return putIn<Container>({ type: 'quotation' }, outOfList(outer));
		}
		// It is a list of commands, and the HTML Standard calls it an alternative to `ul`
		case 'menu':
		case 'ul': {
			return putIn<Container>({ type: 'list', isOrdered: false }, outOfList(outer));
		}
		case 'ol': {
			const start = readStart(element);
			return putIn<Container>(
				{ type: 'list', isOrdered: true, ...(start === undefined ? {} : { start }) },
				outOfList(outer),
			);
		}
		default: {
			return outer;
		}
	}
}

/**
 * Reads an item of a list.
 *
 * @see https://html.spec.whatwg.org/multipage/grouping-content.html#ordinal-value
 * @param element - A `li`
 * @param list - The list that it is in
 * @param isFirst - Whether nothing before it in the list is an item, or can be one
 * @returns What the paragraphs in the item are in
 */
export function readItem(element: MarkupElement, list: Layer<Container>, isFirst: boolean): Layer<Container> {
	const hasNumber = isFirst && list.type === 'list' && list.isOrdered === true;
	const value = hasNumber ? readAttribute(element, 'value') : undefined;
	const number = hasNumber && value !== undefined ? (parseInteger(value) ?? list.start) : undefined;
	// An integer of HTML has no limit, and one that is beyond those of JavaScript would be told as another one
	const isExact = number !== undefined && Number.isSafeInteger(number);
	return putIn<Container>({ type: 'item', ...(isExact ? { number } : {}) }, list);
}

/**
 * A list has nothing but items in it. What the markup has there without one is an error of the markup, or it is a
 * component that may be one, and it is read as what stands between two lists.
 *
 * @param container - What a text or an element is in
 * @returns What it is in when it is no item
 */
export function outOfList(container: Layer<Container> | null): Layer<Container> | null {
	// No list is directly in another one, as it is put in what this gives
	return container?.type === 'list' ? container.outer : container;
}

/** @see https://html.spec.whatwg.org/multipage/grouping-content.html#concept-ol-start */
function readStart(list: MarkupElement): number | undefined {
	const start = readAttribute(list, 'start');
	if (start === undefined) {
		return;
	}
	// Without a number, one that counts down starts with the number of its items
	return parseInteger(start) ?? (readAttribute(list, 'reversed') === null ? 1 : undefined);
}

/** @see https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#rules-for-parsing-integers */
function parseInteger(value: string | null): number | undefined {
	const digits = /^[\t\n\f\r ]*([+-]?\d+)/.exec(value ?? '')?.[1];
	return digits === undefined ? undefined : Number(digits);
}

/**
 * Reads whether a `pre` shows code: it has a `code`, and nothing beside it. Another one shows a text whose white space
 * counts, such as a poem or a picture made of characters.
 *
 * @see https://html.spec.whatwg.org/multipage/grouping-content.html#the-pre-element
 * @param content - What stands in the `pre`, when the nodes tell it ({@link ShownContent.isTold})
 * @returns The code, or `null` when it is none, or not known to be one
 */
export function readCodeBlock({ nodes, hasMore }: Pick<ShownContent, 'nodes' | 'hasMore'>): CodeBlock | null {
	if (hasMore) {
		return null;
	}
	const [code, ...others] = nodes.filter(node => !showsNothing(node));
	if (others.length > 0 || !code?.is(code.ELEMENT_NODE) || code.localName !== 'code') {
		return null;
	}
	// The class that the HTML Standard gives as the example of how an author names the language
	// @see https://html.spec.whatwg.org/multipage/text-level-semantics.html#the-code-element
	const language = /(?:^|\s)language-(\S+)/.exec(readAttribute(code, 'class') ?? '')?.[1];
	return language === undefined ? {} : { language };
}

function showsNothing(node: MarkupNode): boolean {
	return node.is(node.COMMENT_NODE) || (node.is(node.TEXT_NODE) && !hasCharacter(node.data));
}

/**
 * Whether code writes a part of the value of an attribute that the parser takes for a string: Svelte writes the value of
 * an expression into a value in quotes, and into one without them (`alt="{n} items"`). A brace that a character
 * reference gives (`&#123;`) is a brace.
 *
 * @param element - An element of the document
 * @param name - The name of the attribute
 * @returns Whether the value in the source has an expression in it
 * @see https://svelte.dev/docs/svelte/basic-markup#Element-attributes
 */
export function holdsExpression(element: MarkupElement, name: string): boolean {
	const attribute = getElementWithAttributes(element).getAttributeNode(name);
	return element.ownerMLDocument.textReading === 'svelte' && !!attribute?.valueNode?.raw.includes('{');
}

/**
 * Reads an attribute whose value has to be the one that a reader of the page gets.
 *
 * @returns The value, `null` when the element does not have the attribute, or `undefined` when the markup does not tell:
 *   the value is written as code, code may set it, or a component does not say what it does with it
 */
export function readAttribute(element: MarkupElement, name: string): string | null | undefined {
	const owner = getElementWithAttributes(element);
	const attribute = owner.getAttributeNode(name);
	if (owner.mayHaveUnknownAttribute(name) || attribute?.isDynamicValue || holdsExpression(owner, name)) {
		return;
	}
	if (!attribute) {
		return owner.pretenderContext ? undefined : null;
	}
	// A pretender that takes it from a prop which is not there gives an empty one
	return attribute.isPretended && attribute.value === '' ? undefined : attribute.value;
}
