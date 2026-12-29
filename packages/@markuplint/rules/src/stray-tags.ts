/**
 * The tags and the doctypes that the parser ignores where they are written, as the rules that report them read them:
 * `no-stray-start-tag-or-doctype`, `no-stray-head-or-body-tag` and `no-orphaned-end-tag`. One place, so that a start tag
 * that one rule leaves alone does not have its end tag reported by another.
 *
 * What the parser does with a tag depends on the tags around it as they are written, so the elements are read by
 * `Element#writtenTag`, not as what their pretenders make them. A pretender tells one thing here: what a tag of a template
 * language renders ({@link mayBeInPage}).
 *
 * @module
 */
import type { Document, Element, FlatBranch, RuleConfigValue, Text } from '@markuplint/ml-core';
import type { PlainData } from '@markuplint/ml-config';

import {
	areWrittenInOtherFlatBranches,
	getChildNamespace,
	getFlatBranchesIn,
	groupByFlatStatement,
	rendersOneOf,
} from '@markuplint/ml-core';
import { isVoidElement } from '@markuplint/ml-spec';

import { append, isSelfClosed } from './helpers.js';
import { mayBeApart } from './render-patterns.js';
import { getRawWithoutCDATA, getTextKind, HTML_NAMESPACE } from './text-content-elements.js';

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
	 * the start tag is ignored as well, its element has no end tag, or its element has only one that may not be rendered
	 */
	readonly hasStartTag: boolean;
}

/**
 * The stray tags of a document, in the order of the source.
 *
 * An end tag is uncertain when the start tag that it would close is: nothing tells which of the two is wrong. So is one that
 * a condition renders, when the end tags before it that close the element are in other conditions
 * (`<% if (a) { %></div><% } %><% if (!a) { %></div><% } %>`).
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
	const closedInBranches: ClosedElements<T, O> = new Map();
	const factsOfParents: FactsOfParents<T, O> = new Map();
	/** The tags before that the document has one of, by name */
	const documentTags: { readonly name: string; readonly node: AnyNode<T, O> }[] = [];
	for (const node of document.nodeList) {
		const documentTagName = getDocumentTagName(node);
		if (documentTagName !== null) {
			documentTags.push({ name: documentTagName, node });
		}
		if (node.is(node.ELEMENT_NODE) && lacksEndTag(node)) {
			append(unclosed, node.writtenTag.localName.toLowerCase(), node);
		}
		if (node.is(node.ELEMENT_NODE) && node.closeTag && document.hasConditionalNode) {
			const endTags = getEndTags(node);
			if (endTags.some(tag => getFlatBranchesIn(tag, node).length > 0)) {
				append(closedInBranches, node.writtenTag.localName.toLowerCase(), { el: node, endTags });
			}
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
		const elements = (kind === 'endtag' && !start && !node.isUnclosedTag && closedInBranches.get(name)) || [];
		const openInCondition = elements.findLast(
			element =>
				getFlatBranchesIn(node, element.el).some(({ type }) => type !== 'each') && mayBeOpenAt(node, element),
		);
		const open = openInCondition ?? elements.findLast(element => mayBeOpenAt(node, element));
		if (open) {
			open.endTags.push(node);
			if (getFlatBranchesIn(node, open.el).length === 0) {
				// It is closed in every render now. Looking at it for each end tag after this would take long
				elements.splice(elements.indexOf(open), 1);
			}
		}
		const tag = {
			node,
			kind,
			name,
			isUnclosed: node.isUnclosedTag,
			isUncertain:
				kind === 'endtag'
					? (start?.isUncertain ?? openInCondition !== undefined)
					: !node.isUnclosedTag &&
						(mayBeInPage(node, name, document, factsOfParents) ||
							(DOCUMENT_TAGS.has(name) && isFirstInItsBranch(node, name, documentTags))),
			hasStartTag:
				start !== undefined ||
				open !== undefined ||
				(kind === 'endtag' && isOfUnclosedElement(node, unclosed.get(name) ?? [])),
		};
		tags.push(tag);
		if (kind === 'starttag') {
			append(starts, name, tag);
		}
		if (kind !== 'endtag' && DOCUMENT_TAGS.has(name)) {
			documentTags.push({ name, node });
		}
	}
	return tags;
}

/** The names of the tags that a document has one of, a doctype being an empty string */
const DOCUMENT_TAGS: ReadonlySet<string> = new Set(['', 'html', 'head', 'body']);

/** The name of the tag or the doctype that the document has from the node, or `null` when it is not one of {@link DOCUMENT_TAGS} */
function getDocumentTagName<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: AnyNode<T, O>,
): string | null {
	if (node.is(node.DOCUMENT_TYPE_NODE)) {
		return '';
	}
	if (!node.is(node.ELEMENT_NODE) || node.isOmitted) {
		return null;
	}
	const { localName, namespaceURI } = node.writtenTag;
	return namespaceURI === HTML_NAMESPACE && DOCUMENT_TAGS.has(localName) ? localName : null;
}

/**
 * Whether the tag is ignored for one of another branch, so that it is the one of the document when its own branch is rendered:
 * the second one of `<% if (a) { %><body class="a"><% } else { %><body class="b"><% } %>`.
 *
 * @param node - The tag
 * @param name - Its name
 * @param tagsBefore - The tags before it that a document has one of
 */
function isFirstInItsBranch<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: Text<T, O>,
	name: string,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	tagsBefore: readonly { readonly name: string; readonly node: AnyNode<T, O> }[],
): boolean {
	const isInOtherBranch = (tag: (typeof tagsBefore)[number]) => areWrittenInOtherFlatBranches(tag.node, node);
	return tagsBefore.every(tag => tag.name !== name || isInOtherBranch(tag)) && tagsBefore.some(isInOtherBranch);
}

function getTagName<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<T, O>,
): string {
	return el.writtenTag.localName;
}

/** What is asked of a node for each tag in it */
type FactsOfParents<T extends RuleConfigValue, O extends PlainData> = Map<
	AnyNode<T, O>,
	{
		/** Where the first child is that a template language may render something for */
		readonly firstOfTemplate: number;
		/** The end tags of the elements in it that are in a branch */
		readonly endTagsInBranches: readonly AnyNode<T, O>[];
	}
>;

/**
 * Whether the start tag of an element is one that an end tag could be missing of in the source: it is written, and the
 * element takes one.
 */
function lacksEndTag<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<T, O>,
): boolean {
	return (
		!el.isOmitted &&
		!el.closeTag &&
		!el.sharesEndTag &&
		!isVoidElement(el.writtenTag) &&
		!isSelfClosed(el, el.ownerMLDocument)
	);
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
	const around = getNodesAround(node);
	// What is around an element that is around the tag is around the tag, too
	return elements.some(el => around.has(el.syntacticalParentNode));
}

function getNodesAround<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: Text<T, O>,
): ReadonlySet<AnyNode<T, O> | null> {
	const around = new Set<AnyNode<T, O> | null>();
	let parent: AnyNode<T, O> | null = node.syntacticalParentNode;
	while (parent && !around.has(parent)) {
		around.add(parent);
		parent = parent.is(parent.DOCUMENT_NODE) ? null : parent.syntacticalParentNode;
	}
	return around;
}

/** An element, and the end tags that close it: each in a branch of its own, or one that is ignored as another is before it */
type ClosedElement<T extends RuleConfigValue, O extends PlainData> = {
	readonly el: Element<T, O>;
	readonly endTags: AnyNode<T, O>[];
};

/** The elements before, by name, with an end tag in a branch that the start tag is not in */
type ClosedElements<T extends RuleConfigValue, O extends PlainData> = Map<string, ClosedElement<T, O>[]>;

function getEndTags<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<T, O>,
): AnyNode<T, O>[] {
	return el.closeTag ? [...el.otherCloseTags, el.closeTag] : [];
}

/**
 * Whether an element may still be open where an ignored end tag is, as no end tag before it is sure to be rendered with the
 * two: the `div` of `<div><% if (a) { %></div><% } %>…</div>` is closed by the last tag when the condition is not met.
 *
 * @param node - The end tag
 * @param element - An element of its name before it
 */
function mayBeOpenAt<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: Text<T, O>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	{ el, endTags }: ClosedElement<T, O>,
): boolean {
	if (areWrittenInOtherFlatBranches(node, el) || isOneRenderedWith(endTags, node, el)) {
		return false;
	}
	// What the same branch closes with it is open as well: the `table` of `</td></tr></table>`
	const around = getNodesAround(node);
	let parent: AnyNode<T, O> | null = el.syntacticalParentNode;
	while (parent && !around.has(parent)) {
		if (!parent.is(parent.ELEMENT_NODE) || isOneRenderedWith(getEndTags(parent), node, parent)) {
			return false;
		}
		parent = parent.syntacticalParentNode;
	}
	return true;
}

/** Whether every render that has the two nodes has one of the tags */
function isOneRenderedWith<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	tags: readonly AnyNode<T, O>[],
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: AnyNode<T, O>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<T, O>,
): boolean {
	const document = el.ownerMLDocument;
	return isOneRendered(
		tags.filter(tag => !areWrittenInOtherFlatBranches(tag, node)),
		[...getFlatBranchesIn(node, document), ...getFlatBranchesIn(el, document)],
	);
}

function isOneRendered<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	tags: readonly AnyNode<T, O>[],
	around: readonly FlatBranch[],
): boolean {
	return groupByFlatStatement(tags, around).some(
		part =>
			!part.statement ||
			(rendersOneOf(part.statement.map(({ type }) => type)) &&
				part.nodes.every((tagsInBranch, index) =>
					isOneRendered(tagsInBranch, [...around, part.statement[index]!]),
				)),
	);
}

/**
 * Whether a tag that is ignored in the source may be one of the page that is rendered.
 *
 * The parser does not know what a block renders: `<?php table_start(); ?><tr>` may be in a `table`. Nor does it know which
 * branches are rendered together: `<tr>` is in the `ul` of
 * `<% if (a) { %><table><% } else { %><ul><% } %><% if (a) { %><tr><% } %>`, though the page has it in the `table`. So it may
 * be when a block is before the tag in its parent, when what is around the tag, or the end tag of an element before it, is in a
 * branch that the tag is not in, or when an element whose name HTML does not have (`<cfset>`, `<c:if>`: a tag of a template
 * language, which the HTML parser takes for an element) is before it there or is around it, unless its pretender tells what it
 * renders. A comment, the front matter, and the tags of a condition or a loop that the parser reads render nothing, so they do
 * not count.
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
	factsOfParents: FactsOfParents<T, O>,
): boolean {
	let areBlocksRead = true;
	let child: AnyNode<T, O> = node;
	let parent: AnyNode<T, O> | null = node.syntacticalParentNode;
	while (parent) {
		if (isOfTemplate(parent, document, { name, child }) || mayBeApart(node, parent, getTagName)) {
			return true;
		}
		if (areBlocksRead) {
			let facts = factsOfParents.get(parent);
			if (!facts) {
				const children = [...parent.getPureChildNodes()];
				facts = {
					firstOfTemplate: children.find(before => isOfTemplate(before, document))?.startOffset ?? Infinity,
					endTagsInBranches: children.flatMap(before =>
						before.is(before.ELEMENT_NODE)
							? getEndTags(before).filter(tag => getFlatBranchesIn(tag, document).length > 0)
							: [],
					),
				};
				factsOfParents.set(parent, facts);
			}
			if (
				facts.firstOfTemplate < node.startOffset ||
				isAfterEndTagOfAnotherBranch(node, facts.endTagsInBranches)
			) {
				return true;
			}
		}
		// The parent of the document is the document
		if (parent.is(parent.DOCUMENT_NODE)) {
			break;
		}
		if (parent.is(parent.ELEMENT_NODE)) {
			areBlocksRead &&= name === 'form' && parent.writtenTag.localName !== 'form';
		}
		child = parent;
		parent = parent.syntacticalParentNode;
	}
	return false;
}

/**
 * Whether an element before the tag may still be open at it, as the branch that ends the element is not the one that the
 * tag is in: `<table><% if (a) { %></table><% } %><% if (!a) { %><tr><% } %>`.
 */
function isAfterEndTagOfAnotherBranch<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: Text<T, O>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	endTags: readonly AnyNode<T, O>[],
): boolean {
	return endTags.some(tag => tag.startOffset < node.startOffset && mayBeApart(node, tag, getTagName));
}

/**
 * Whether what a node renders is not known, such that a table or a form may be open after it, or in it.
 *
 * @param tagInIt - The name of the tag, and the child of the node that the tag is in, or is; `undefined` when the node is before
 *   the tag. A block that is around it with a known behavior (`if`, `each`) renders the tag where the block is
 */
function isOfTemplate<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: AnyNode<T, O>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	document: Document<T, O>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	tagInIt?: { readonly name: string; readonly child: AnyNode<T, O> },
): boolean {
	if (node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK)) {
		return tagInIt ? node.isUnread : !node.rendersNothing;
	}
	return (
		node.is(node.ELEMENT_NODE) &&
		isUnknownElement(node, document) &&
		(node.pretenderContext?.type !== 'pretender' ||
			(tagInIt
				? mayHoldIgnoredTag(tagInIt.child.treeParentElement, tagInIt.name, document)
				: !isNativeElement(node, document)))
	);
}

/** The start tags that are ignored out of a table */
const TABLE_TAGS = ['caption', 'col', 'colgroup', 'tbody', 'td', 'tfoot', 'th', 'thead', 'tr'];

const TABLE_CONTEXTS: ReadonlySet<string> = new Set(['colgroup', 'table', 'tbody', 'tfoot', 'thead', 'tr']);

/**
 * The elements of HTML that a tag which is ignored in others is right in. A second `<html>`, a doctype and a `<form>` in a
 * `form` are right in none.
 *
 * @see https://html.spec.whatwg.org/multipage/parsing.html#parsing-main-inbody
 */
const HOLDERS_OF_IGNORED_TAGS: ReadonlyMap<string, ReadonlySet<string>> = new Map([
	...TABLE_TAGS.map(name => [name, TABLE_CONTEXTS] as const),
	['head', new Set(['html'])],
	['body', new Set(['html'])],
	['frameset', new Set(['html'])],
	['frame', new Set(['frameset'])],
]);

/**
 * What the parser takes for no element in SVG and MathML either: a doctype, and the tags that leave them and are ignored in the
 * HTML around.
 *
 * @see https://html.spec.whatwg.org/multipage/parsing.html#parsing-main-inforeign
 */
const IGNORED_IN_FOREIGN_CONTENT: ReadonlySet<string> = new Set(['', 'head', 'body']);

/**
 * Whether a tag that the parser ignores in a component may be one of the page, by the element that the pretender says that the
 * component renders its children in: `<tr>` in one that renders a `table`, and not in one that renders a `div`.
 *
 * @param holder - The element, or `null` in a `template`, where a table may start with any of its tags, and a `form` is not in
 *   the one around the `template`
 * @param name - The name of the tag, or an empty string of a doctype
 */
function mayHoldIgnoredTag<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	holder: Element<T, O> | null,
	name: string,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	document: Document<T, O>,
): boolean {
	if (!holder) {
		return name === 'form' || TABLE_TAGS.includes(name);
	}
	const { localName, namespaceURI } = holder;
	const encoding = holder.getAttribute('encoding');
	if (getChildNamespace(null, namespaceURI, localName, encoding, document.integrationPoints) !== HTML_NAMESPACE) {
		return !IGNORED_IN_FOREIGN_CONTENT.has(name);
	}
	return !isNativeElement(holder, document) || (HOLDERS_OF_IGNORED_TAGS.get(name)?.has(localName) ?? false);
}

function isNativeElement<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<T, O>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	document: Document<T, O>,
): boolean {
	return document.isNativeTag(el.localName, el.namespaceURI);
}

function isUnknownElement<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<T, O>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	document: Document<T, O>,
): boolean {
	const { localName, namespaceURI } = el.writtenTag;
	return el.elementType !== 'web-component' && !document.isNativeTag(localName, namespaceURI);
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
	const { localName, namespaceURI } = el.writtenTag;
	if ((localName !== 'html' && localName !== 'body') || namespaceURI !== HTML_NAMESPACE) {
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
		return tagName === localName && names.includes(name.toLowerCase());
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
			parent.writtenTag.localName === 'template' &&
			parent.writtenTag.namespaceURI === HTML_NAMESPACE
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
		node.endOffset === node.ownerMLDocument.raw.length &&
		getTextKind(node) === 'normal' &&
		getRawWithoutCDATA(node).endsWith(END_TAG_OPEN)
	);
}
