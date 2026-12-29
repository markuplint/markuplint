/**
 * The start tags and the end tags that have the other one in some renders only: `<% if (a) { %><div><% } %>…</div>` has an
 * end tag for no element when the condition is not met. The parser pairs the two, as it reads what is between them once.
 *
 * Only what is wrong in a render that is told by one statement is reported. Two statements whose conditions are written
 * differently may still be met together, so nothing is told of two tags that are both in a condition
 * (`<% if (a) { %><div><% } %>…<% if (b) { %></div><% } %>`), nor when another element of the same name may be open instead.
 *
 * @module
 */
import type { Document, Element, FlatBranch, RuleConfigValue } from '@markuplint/ml-core';
import type { PlainData } from '@markuplint/ml-config';

import { closeByEndTag, getFlatBranchesIn, rendersOneOf } from '@markuplint/ml-core';

import { append } from './helpers.js';
import { getContentKind, HTML_NAMESPACE } from './text-content-elements.js';

type EndTag<T extends RuleConfigValue, O extends PlainData> = NonNullable<Element<T, O>['closeTag']>;

/** One of the end tags of an element */
type TagOfElement<T extends RuleConfigValue, O extends PlainData> = {
	readonly el: Element<T, O>;
	readonly endTag: EndTag<T, O>;
};

export type UnpairedTags<T extends RuleConfigValue, O extends PlainData = undefined> = {
	/** The end tags that close nothing in some render, each with the element that it closes in the others */
	readonly endTags: readonly TagOfElement<T, O>[];
	/** The elements that have an end tag in some renders only, and are open at the end of the file in the others */
	readonly elements: readonly Element<T, O>[];
};

/**
 * The elements whose end tag can be omitted. One of them may be closed before its end tag, or has none on purpose.
 *
 * @see https://html.spec.whatwg.org/multipage/syntax.html#optional-tags
 */
const ELEMENTS_WITH_OPTIONAL_END_TAG: ReadonlySet<string> = new Set([
	'body',
	'caption',
	'colgroup',
	'dd',
	'dt',
	'head',
	'html',
	'li',
	'optgroup',
	'option',
	'p',
	'rp',
	'rt',
	'tbody',
	'td',
	'tfoot',
	'th',
	'thead',
	'tr',
]);

/**
 * The elements that the parser makes when the source has no start tag for them, by what they have in them then. Their end
 * tag closes the element that is made. `html`, `head` and `body` are in no branch ({@link getFlatBranchesIn}).
 *
 * @see https://html.spec.whatwg.org/multipage/syntax.html#optional-tags
 */
const ELEMENTS_WITH_OPTIONAL_START_TAG: ReadonlyMap<string, readonly string[]> = new Map([
	['colgroup', ['col']],
	['tbody', ['td', 'th', 'tr']],
]);

const HEADINGS = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'];

/**
 * The start tags that may close an element without an end tag, for those that need one.
 *
 * @see https://html.spec.whatwg.org/multipage/parsing.html#parsing-main-inbody
 */
const START_TAGS_THAT_CLOSE: ReadonlyMap<string, readonly string[]> = new Map<string, readonly string[]>([
	['a', ['a']],
	['button', ['button']],
	['nobr', ['nobr']],
	['select', ['input', 'keygen', 'select', 'textarea']],
	...HEADINGS.map(name => [name, HEADINGS] as const),
]);

/** An element whose tags are not both in the same branches */
type SplitElement<T extends RuleConfigValue, O extends PlainData> = TagOfElement<T, O> & {
	/** The branches that only the start tag is in */
	readonly ofStart: readonly FlatBranch[];
	/** The branches that only the end tag is in */
	readonly ofEnd: readonly FlatBranch[];
};

/**
 * Finds the tags of a document that lack the other one in some renders.
 *
 * @param document - The document
 * @returns The tags; none for a document of a language whose statements hold their content (`{#if}` of Svelte)
 */
export function getUnpairedTags<T extends RuleConfigValue, O extends PlainData = undefined>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	document: Document<T, O>,
): UnpairedTags<T, O> {
	const endTags = new Map<number, TagOfElement<T, O>>();
	const elements: Element<T, O>[] = [];
	if (!document.flatBranches) {
		return { endTags: [], elements };
	}
	/** The elements that are not one start tag with one end tag beside it, by name. `null`: which tags they have is not told. */
	const split = new Map<string, (SplitElement<T, O> | null)[]>();
	const branchesWithOutput = new Set<FlatBranch>();
	for (const node of document.nodeList) {
		if (node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK) && !node.rendersNothing) {
			for (const branch of getFlatBranchesIn(node, document)) {
				branchesWithOutput.add(branch);
			}
		}
		if (node.is(node.TEXT_NODE) && node.bogusKind === 'endtag') {
			append(split, /^<\/([^\s/>]+)/.exec(node.raw)?.[1]?.toLowerCase() ?? '', null);
		}
		if (!node.is(node.ELEMENT_NODE) || node.isOmitted) {
			continue;
		}
		const { closeTag, otherCloseTags } = node;
		const name = node.writtenTag.localName.toLowerCase();
		for (const endTag of closeTag ? [...otherCloseTags, closeTag] : []) {
			if (endTag.isOrphanedInBranch) {
				endTags.set(endTag.startOffset, { el: node, endTag });
			}
		}
		if (!closeTag) {
			if (node.sharesEndTag) {
				append(split, name, null);
			}
			continue;
		}
		const ofStart = getFlatBranchesIn(node, closeTag);
		const ofEnd = getFlatBranchesIn(closeTag, node);
		if (otherCloseTags.length > 0 || hasOwnStartTagInText(node, closeTag)) {
			append(split, name, null);
		} else if (ofStart.length > 0 || ofEnd.length > 0) {
			append(split, name, { el: node, endTag: closeTag, ofStart, ofEnd });
		}
	}

	const mayBeAbsent = (branches: readonly FlatBranch[]) =>
		branches.some(
			({ statement }) =>
				!rendersOneOf(statement.map(({ type }) => type)) ||
				statement.some(other => !branches.includes(other) && !branchesWithOutput.has(other)),
		);

	for (const [only, ...others] of split.values()) {
		if (!only || others.length > 0) {
			continue;
		}
		const { el, endTag, ofStart, ofEnd } = only;
		const around = getElementsAround(el);
		const lacksStartTag = ofEnd.length === 0 && mayBeAbsent(ofStart) && !mayTakeEndTag(el, document);
		const lacksEndTag = ofStart.length === 0 && mayBeAbsent(ofEnd) && !isMovedByParser(only, around, document);
		if (!lacksStartTag && !lacksEndTag) {
			continue;
		}
		const { openElements, ignored } = lacksStartTag
			? closeAll(around, [{ el, endTag }, ...getEndTagsOf(around)])
			: closeAll([...around, el], getEndTagsOf(around));
		for (const tag of ignored) {
			endTags.set(tag.endTag.startOffset, tag);
		}
		if (lacksEndTag) {
			const needEndTag = openElements.filter(
				open => !ELEMENTS_WITH_OPTIONAL_END_TAG.has(open.writtenTag.localName),
			);
			elements.push(
				...getEndTagsOf(needEndTag)
					.filter(tag => isOpenAtEndWithoutEndTag(tag, ignored, document))
					.map(tag => tag.el),
			);
		}
	}
	return { endTags: [...endTags.values()], elements };
}

/**
 * Whether the text of an element has a start tag of the same name: `<% if (a) { %><script async><% } else { %><script><% } %>`. What is
 * in a `script`, a `textarea` and the like is text for the parser, also the start tag that another branch has in its place.
 */
function hasOwnStartTagInText<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<T, O>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	endTag: EndTag<T, O>,
): boolean {
	return (
		getContentKind(el) !== 'normal' &&
		el.ownerMLDocument.raw
			.slice(el.endOffset, endTag.startOffset)
			.toLowerCase()
			.includes(`<${el.writtenTag.localName}`)
	);
}

/**
 * Whether the end tag of an element may be for another one in a render without the start tag: one that the start tag closes
 * (`<li>a<% if (b) { %><li><% } %>c</li>`), or one that the parser makes where its start tag is omitted.
 */
function mayTakeEndTag<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<T, O>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	document: Document<T, O>,
): boolean {
	const { localName } = el.writtenTag;
	const contents = ELEMENTS_WITH_OPTIONAL_START_TAG.get(localName);
	if (contents?.some(name => [...el.children].some(child => child.writtenTag.localName === name))) {
		return true;
	}
	for (const before of getSiblingsWrittenBefore(el, document)) {
		if (before.writtenTag.localName === localName && !before.closeTag) {
			return true;
		}
		if (getFlatBranchesIn(before, el).length === 0) {
			// It would be in an element that is still open
			return false;
		}
	}
	return false;
}

/**
 * The siblings that are before an element in the source, the nearest first. What the parser moves out of a table is before
 * the table in the tree, though the table is open where it is written. A caller stops at the first one that decides, so
 * they are found one by one.
 */
function* getSiblingsWrittenBefore<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<T, O>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	document: Document<T, O>,
): Generator<Element<T, O>, void> {
	if (document.nodesInTreeOrder === document.nodeList) {
		for (let before = el.previousElementSibling; before; before = before.previousElementSibling) {
			yield before;
		}
		return;
	}
	const siblings: Element<T, O>[] = [];
	for (let sibling = el.previousElementSibling; sibling; sibling = sibling.previousElementSibling) {
		siblings.push(sibling);
	}
	for (let sibling = el.nextElementSibling; sibling; sibling = sibling.nextElementSibling) {
		siblings.push(sibling);
	}
	for (let from = el; ;) {
		let nearest: Element<T, O> | undefined;
		for (const sibling of siblings) {
			if (sibling.startOffset < from.startOffset && (!nearest || nearest.startOffset < sibling.startOffset)) {
				nearest = sibling;
			}
		}
		if (!nearest) {
			return;
		}
		yield nearest;
		from = nearest;
	}
}

/** The elements that an element is in, from the outermost */
function getElementsAround<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<T, O>,
): readonly Element<T, O>[] {
	const around: Element<T, O>[] = [];
	let parent: Document<T, O>['nodeList'][number] | null = el.syntacticalParentNode;
	while (parent && !parent.is(parent.DOCUMENT_NODE)) {
		if (parent.is(parent.ELEMENT_NODE)) {
			around.unshift(parent);
		}
		parent = parent.syntacticalParentNode;
	}
	return around;
}

/**
 * Whether the element is in another one for the source alone: what is directly in a `table` is put before the table, and the
 * end tag of the table closes it all the same.
 */
function isMovedByParser<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	{ el, endTag }: SplitElement<T, O>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	around: readonly Element<T, O>[],
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	document: Document<T, O>,
): boolean {
	return document.nodeList.some(
		node =>
			node.is(node.ELEMENT_NODE) &&
			node.startOffset < el.startOffset &&
			(node.closeTag?.startOffset ?? -1) > endTag.startOffset &&
			!around.includes(node),
	);
}

/** The end tags of the elements, from that of the innermost, which is the first in the source */
function getEndTagsOf<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	elements: readonly Element<T, O>[],
): readonly TagOfElement<T, O>[] {
	return elements.toReversed().flatMap(el => (el.closeTag ? [{ el, endTag: el.closeTag }] : []));
}

/**
 * @param openElements - The elements that are open, from the outermost
 * @param tags - The end tags that follow, in the order of the source
 * @returns The elements that are still open after them, and the end tags that the parser ignores
 */
function closeAll<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	openElements: readonly Element<T, O>[],
	tags: readonly TagOfElement<T, O>[],
): { readonly openElements: readonly Element<T, O>[]; readonly ignored: readonly TagOfElement<T, O>[] } {
	const ignored: TagOfElement<T, O>[] = [];
	let rest = openElements;
	for (const tag of tags) {
		const closed = closeByEndTag(rest, tag.el.writtenTag.localName);
		if (closed) {
			rest = closed;
		} else {
			ignored.push(tag);
		}
	}
	return { openElements: rest, ignored };
}

/**
 * Whether an element is open until the end of the file in a render without its end tag. What is after the end tag is in the
 * element then, and nothing of it closes the element: the end tag of an element around it, a start tag that the element cannot
 * have in it (`<h2>` in `<h1>`), or what a block renders there.
 */
function isOpenAtEndWithoutEndTag<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	{ el, endTag }: TagOfElement<T, O>,
	ignored: readonly TagOfElement<T, O>[],
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	document: Document<T, O>,
): boolean {
	const elementsAround = getElementsAround(el);
	// The end tag of a `b` leaves the `div` in it open, but is not nothing
	if (getEndTagsOf(elementsAround).some(tag => ignored.every(other => other.el !== tag.el))) {
		return false;
	}
	const around = new Set<object | null>([document, ...elementsAround]);
	// What leaves SVG or MathML is not told
	const { localName, namespaceURI } = el.writtenTag;
	const closing = namespaceURI === HTML_NAMESPACE ? (START_TAGS_THAT_CLOSE.get(localName) ?? []) : 'any';
	return document.nodeList.every(
		node =>
			node.startOffset < endTag.endOffset ||
			(node.is(node.ELEMENT_NODE)
				? closing !== 'any' && !closing.includes(node.writtenTag.localName)
				: !node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK) ||
					node.rendersNothing ||
					!around.has(node.syntacticalParentNode)),
	);
}
