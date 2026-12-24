/**
 * The tags and the doctypes that the parser ignores where they are written, as the rules that report them read them:
 * `no-stray-start-tag-or-doctype`, `no-stray-head-or-body-tag` and `no-orphaned-end-tag`. One place, so that a start tag
 * that one rule leaves alone does not have its end tag reported by another.
 *
 * @module
 */
import type { Document, Element, RuleConfigValue, Text } from '@markuplint/ml-core';
import type { PlainData } from '@markuplint/ml-config';

import { isVoidElement } from '@markuplint/ml-spec';

import { getTextKind, HTML_NAMESPACE } from './text-content-elements.js';

type AnyNode<T extends RuleConfigValue, O extends PlainData> = Document<T, O>['nodeList'][number];

/**
 * A tag or a doctype of the source that no node of the document is made from.
 */
export interface StrayTag<T extends RuleConfigValue, O extends PlainData = undefined> {
	/** The source of the tag */
	readonly node: Text<T, O>;
	readonly kind: 'starttag' | 'endtag' | 'doctype';
	/** The name in lower case, or an empty string of a doctype */
	readonly name: string;
	/** Whether the source ends in the tag (`<b class="c`) */
	readonly isUnclosed: boolean;
	/** Whether the tag may be one of the page that is rendered, so that nothing is told of it (see {@link mayBeInPage}) */
	readonly isUncertain: boolean;
	/**
	 * Whether the start tag that an end tag was written for is in the source, so that it is not the end tag that is wrong:
	 * the start tag is ignored as well, or its element has no end tag
	 */
	readonly hasStartTag: boolean;
}

/**
 * The stray tags of a document, in the order of the source.
 *
 * An end tag is uncertain when the start tag that it would close is: nothing tells which of the two is wrong.
 *
 * @param document - The document
 * @returns The tags; an end tag in a tag that the source ends in is not one, as it is only characters of that tag
 */
export function getStrayTags<T extends RuleConfigValue, O extends PlainData = undefined>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	document: Document<T, O>,
): readonly StrayTag<T, O>[] {
	const tags: StrayTag<T, O>[] = [];
	/** The start tags before, by name, that no end tag is found of yet */
	const starts = new Map<string, StrayTag<T, O>[]>();
	/** The elements before, by name, that have no end tag */
	const unclosed = new Map<string, Element<T, O>[]>();
	const firstOffsets: FirstOffsets<T, O> = new Map();
	for (const node of document.nodeList) {
		if (node.is(node.ELEMENT_NODE) && lacksEndTag(node)) {
			append(unclosed, node.localName.toLowerCase(), node);
		}
		if (!node.is(node.TEXT_NODE) || !node.isBogus) {
			continue;
		}
		// A parser that does not say what it is has only end tags here (`MLASTInvalid#kind` is optional)
		const kind = node.bogusKind ?? 'endtag';
		if (kind !== 'starttag' && kind !== 'endtag' && kind !== 'doctype') {
			continue;
		}
		const name = kind === 'doctype' ? '' : (/^<\/?([^\s/>]+)/.exec(node.raw)?.[1]?.toLowerCase() ?? '');
		const start = kind === 'endtag' ? starts.get(name)?.pop() : undefined;
		const tag = {
			node,
			kind,
			name,
			isUnclosed: node.isUnclosedTag,
			isUncertain:
				kind === 'endtag'
					? (start?.isUncertain ?? false)
					: !node.isUnclosedTag && mayBeInPage(node, name, document, firstOffsets),
			hasStartTag:
				start !== undefined || (kind === 'endtag' && isOfUnclosedElement(node, unclosed.get(name) ?? [])),
		};
		tags.push(tag);
		if (kind === 'starttag') {
			append(starts, name, tag);
		}
	}
	return tags;
}

/** Where the first child of a node is that a template language may render something for, as asked for each tag in the node */
type FirstOffsets<T extends RuleConfigValue, O extends PlainData> = Map<AnyNode<T, O>, number>;

function append<V>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	map: Map<string, V[]>,
	name: string,
	value: V,
) {
	const values = map.get(name);
	if (values) {
		values.push(value);
	} else {
		map.set(name, [value]);
	}
}

/**
 * Whether the start tag of an element is one that an end tag could be missing of in the source: it is written, and the
 * element takes one.
 */
function lacksEndTag<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<T, O>,
): boolean {
	const isSelfClosing = el.namespaceURI !== HTML_NAMESPACE && el.raw.endsWith('/>');
	return !el.isOmitted && !el.closeTag && !isVoidElement(el) && !isSelfClosing;
}

/**
 * Whether an ignored end tag may have been written for one of the elements: one that is around it (the `div` of
 * `<div><table></div>`), or one before it that the parser closed at a tag that it cannot have (`<h1>a<h2>b</h2></h1>`,
 * `<head><p>a</p></head>`).
 *
 * @param node - The end tag
 * @param elements - The elements of its name before it that have no end tag
 */
function isOfUnclosedElement<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: Text<T, O>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	elements: readonly Element<T, O>[],
): boolean {
	if (elements.length === 0) {
		return false;
	}
	const around = new Set<AnyNode<T, O> | null>();
	let parent: AnyNode<T, O> | null = node.syntacticalParentNode;
	while (parent && !around.has(parent)) {
		around.add(parent);
		parent = parent.is(parent.DOCUMENT_NODE) ? null : parent.syntacticalParentNode;
	}
	// What is around an element that is around the tag is around the tag, too
	return elements.some(el => around.has(el.syntacticalParentNode));
}

/**
 * Whether a tag that is ignored in the source may be one of the page that is rendered.
 *
 * The parser reads every branch of a template language one after the other, and does not know what a block renders. The
 * second `form` of `<% if (a) { %><form class="a"><% } else { %><form class="b"><% } %>` is in the first one in the source
 * only, and `<?php table_start(); ?><tr>` may be in a `table`. So it may be when a block is before the tag in its parent, or
 * when an element whose name HTML does not have (`<cfset>`, `<c:if>`: a tag of a template language, which the HTML
 * parser takes for an element) is before it there or is around it. A comment of the template language and the front
 * matter render nothing, so they do not count.
 *
 * What is around the parent tells nothing of most tags: `<td>` in a `div` is ignored wherever the `div` is. A `form` is
 * ignored for the `form` that it is in, however deep, so the blocks between the two count.
 */
function mayBeInPage<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: Text<T, O>,
	name: string,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	document: Document<T, O>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	firstOffsets: FirstOffsets<T, O>,
): boolean {
	let areBlocksRead = true;
	let parent: AnyNode<T, O> | null = node.syntacticalParentNode;
	while (parent) {
		if (isOfTemplate(parent, document)) {
			return true;
		}
		if (areBlocksRead) {
			let first = firstOffsets.get(parent);
			if (first === undefined) {
				first =
					[...parent.getPureChildNodes()].find(child => isOfTemplate(child, document, true))?.startOffset ??
					Infinity;
				firstOffsets.set(parent, first);
			}
			if (first < node.startOffset) {
				return true;
			}
		}
		// The parent of the document is the document
		if (parent.is(parent.DOCUMENT_NODE)) {
			break;
		}
		if (parent.is(parent.ELEMENT_NODE)) {
			areBlocksRead &&= name === 'form' && parent.localName !== 'form';
		}
		parent = parent.syntacticalParentNode;
	}
	return false;
}

/**
 * Whether what a node renders is not known, such that a table or a form may be open after it, or in it.
 *
 * @param isBefore - Whether the node is before the tag. A block that is around it with a known behavior (`if`, `each`) renders the
 *   tag where the block is
 */
function isOfTemplate<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: AnyNode<T, O>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	document: Document<T, O>,
	isBefore = false,
): boolean {
	if (node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK)) {
		return isBefore ? !node.rendersNothing : node.isUnread;
	}
	return node.is(node.ELEMENT_NODE) && isUnknownElement(node, document);
}

function isUnknownElement<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<T, O>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	document: Document<T, O>,
): boolean {
	return el.elementType !== 'web-component' && !document.isNativeTag(el.localName, el.namespaceURI);
}

/**
 * Whether the element has an attribute that a start tag that is ignored gives it: the parser adds the attributes of a second
 * `<html>` or `<body>` that the first one does not have to the first one. They are not in `Element#attributes`, whose items are
 * all in the start tag of the element: a fix that sorts them would drop what is between two tags. A tag in a `template` gives
 * none, nor does one that the file ends in.
 *
 * @param el - The element
 * @param name - The name of an attribute
 * @see https://html.spec.whatwg.org/multipage/parsing.html#parsing-main-inbody
 */
export function hasAttributeOfStrayTag<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<T, O>,
	name: string,
): boolean {
	if ((el.localName !== 'html' && el.localName !== 'body') || el.namespaceURI !== HTML_NAMESPACE) {
		return false;
	}
	return el.ownerMLDocument.nodeList.some(node => {
		if (!node.is(node.TEXT_NODE) || node.bogusKind !== 'starttag' || node.isUnclosedTag || isInTemplate(node)) {
			return false;
		}
		const [tagName, ...names] = node.raw
			.slice(1, -1)
			.replaceAll(/=\s*(?:"[^"]*"|'[^']*'|[^\s>]*)/g, ' ')
			.toLowerCase()
			.split(/[\s/]+/);
		return tagName === el.localName && names.includes(name.toLowerCase());
	});
}

function isInTemplate<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: Text<T, O>,
): boolean {
	let parent: AnyNode<T, O> | null = node.syntacticalParentNode;
	while (parent && !parent.is(parent.DOCUMENT_NODE)) {
		if (
			parent.is(parent.ELEMENT_NODE) &&
			parent.localName === 'template' &&
			parent.namespaceURI === HTML_NAMESPACE
		) {
			return true;
		}
		parent = parent.syntacticalParentNode;
	}
	return false;
}

/** What an end tag starts with */
export const END_TAG_OPEN = '</';

/**
 * Whether a text ends in a `</` that the file ends in, where a tag could be written: the parser makes a text of it, as
 * there is no name (`eof-before-tag-name`).
 *
 * @param node - A text
 * @returns `true` if `no-orphaned-end-tag` reports the end of it
 * @see https://html.spec.whatwg.org/multipage/parsing.html#parse-error-eof-before-tag-name
 */
export function isTextOfUnclosedEndTag<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: Text<T, O>,
): boolean {
	return (
		!node.isBogus &&
		node.raw.endsWith(END_TAG_OPEN) &&
		node.endOffset === node.ownerMLDocument.raw.length &&
		getTextKind(node) === 'normal'
	);
}
