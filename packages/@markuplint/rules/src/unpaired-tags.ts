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

import { getFlatBranchesIn, rendersOneOf } from '@markuplint/ml-core';

import { append } from './helpers.js';
import { getContentKind, HTML_NAMESPACE } from './text-content-elements.js';

type EndTag<T extends RuleConfigValue, O extends PlainData> = NonNullable<Element<T, O>['closeTag']>;

export type UnpairedTags<T extends RuleConfigValue, O extends PlainData = undefined> = {
	/** The end tags that close nothing in some render, each with the element that it closes in the others */
	readonly endTags: readonly { readonly el: Element<T, O>; readonly endTag: EndTag<T, O> }[];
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
 * The elements that a start tag may close without an end tag, those of {@link ELEMENTS_WITH_OPTIONAL_END_TAG} aside.
 *
 * @see https://html.spec.whatwg.org/multipage/parsing.html#parsing-main-inbody
 */
const ELEMENTS_CLOSED_BY_START_TAG: ReadonlySet<string> = new Set([
	'a',
	'button',
	'h1',
	'h2',
	'h3',
	'h4',
	'h5',
	'h6',
	'nobr',
	'select',
]);

/** An element whose tags are not both in the same branches */
type SplitElement<T extends RuleConfigValue, O extends PlainData> = {
	readonly el: Element<T, O>;
	readonly endTag: EndTag<T, O>;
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
	const endTags = new Map<number, UnpairedTags<T, O>['endTags'][number]>();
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
		const name = node.localName.toLowerCase();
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

	for (const [name, [only, ...others]] of split) {
		if (!only || others.length > 0 || ELEMENTS_WITH_OPTIONAL_END_TAG.has(name)) {
			continue;
		}
		// Without one of the two tags, each end tag after it closes the element around the one that it is written for
		const outermost = getOutermostOfName(only);
		if (!outermost) {
			continue;
		}
		if (only.ofEnd.length === 0 && mayBeAbsent(only.ofStart)) {
			endTags.set(outermost.endTag.startOffset, outermost);
		}
		if (only.ofStart.length === 0 && mayBeAbsent(only.ofEnd) && isOpenAtEndWithoutEndTag(outermost, document)) {
			elements.push(outermost.el);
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
		el.ownerMLDocument.raw.slice(el.endOffset, endTag.startOffset).toLowerCase().includes(`<${el.localName}`)
	);
}

/**
 * @returns The outermost of the elements of the same name that the element is in, or the element itself. `null` when one of them
 *   has no end tag, as it takes the one that is left over.
 */
function getOutermostOfName<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	{ el, endTag }: SplitElement<T, O>,
): UnpairedTags<T, O>['endTags'][number] | null {
	let outermost = { el, endTag };
	let parent: Document<T, O>['nodeList'][number] | null = el.syntacticalParentNode;
	while (parent && !parent.is(parent.DOCUMENT_NODE)) {
		if (parent.is(parent.ELEMENT_NODE) && parent.localName === el.localName) {
			if (!parent.closeTag) {
				return null;
			}
			outermost = { el: parent, endTag: parent.closeTag };
		}
		parent = parent.syntacticalParentNode;
	}
	return outermost;
}

/**
 * Whether an element is open until the end of the file in a render without its end tag. What is after the end tag is in the
 * element then, and nothing of it closes the element: the end tag of an element around it, a start tag that the element cannot
 * have in it (`<h2>` in `<h1>`), or what a block renders there.
 */
function isOpenAtEndWithoutEndTag<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	{ el, endTag }: UnpairedTags<T, O>['endTags'][number],
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	document: Document<T, O>,
): boolean {
	const around = new Set<object | null>([document]);
	let parent: Document<T, O>['nodeList'][number] | null = el.syntacticalParentNode;
	while (parent && !parent.is(parent.DOCUMENT_NODE)) {
		if (parent.is(parent.ELEMENT_NODE) && parent.closeTag) {
			return false;
		}
		around.add(parent);
		parent = parent.syntacticalParentNode;
	}
	const mayHoldAnyElement = el.namespaceURI === HTML_NAMESPACE && !ELEMENTS_CLOSED_BY_START_TAG.has(el.localName);
	return document.nodeList.every(
		node =>
			node.startOffset < endTag.endOffset ||
			(node.is(node.ELEMENT_NODE)
				? mayHoldAnyElement
				: !node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK) ||
					node.rendersNothing ||
					!around.has(node.syntacticalParentNode)),
	);
}
