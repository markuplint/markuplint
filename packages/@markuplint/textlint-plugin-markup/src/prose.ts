import type { Naming } from './accessible-name.js';
import type { TextRole } from './content-categories.js';
import type { MarkupBlock, MarkupDocument, MarkupElement, MarkupNode } from './markup.js';
import type { Layer } from './layer.js';
import type { HeadingLevel, Place, ProseBlock } from './paragraph-writer.js';
import type { ShownContent } from './shown-content.js';
import type { Container } from './structure.js';
import type { FlatBranch } from '@markuplint/ml-core';

import { getFlatBranchesIn, mayBeLeftOut } from '@markuplint/ml-core';
import { isAriaTrue } from '@markuplint/ml-spec';

import { readNaming } from './accessible-name.js';
import { ContentCategories } from './content-categories.js';
import { findFosterParented } from './foster-parenting.js';
import { putIn } from './layer.js';
import { ParagraphWriter } from './paragraph-writer.js';
import { guessLanguage, quotationMarksOf } from './quotation-marks.js';
import { hasWord } from './sentence.js';
import { getElementWithAttributes, getShownContent, isOfComponent } from './shown-content.js';
import { addMark, holdsExpression, readCodeBlock, readContainer, readItem, readMark } from './structure.js';

/**
 * The elements whose text no reader sees: it is code, or it is the markup for a browser that does not know the element,
 * which the parser of HTML gives as a text with the tags in it.
 */
const NOT_SHOWN: ReadonlySet<string> = new Set(['iframe', 'noembed', 'noframes', 'script', 'style']);

/**
 * The elements that the style sheet of the HTML Standard gives a `white-space` that keeps the line breaks.
 *
 * @see https://html.spec.whatwg.org/multipage/rendering.html#flow-content-3
 * @see https://html.spec.whatwg.org/multipage/rendering.html#form-controls
 */
const PREFORMATTED: ReadonlySet<string> = new Set(['listing', 'plaintext', 'pre', 'textarea', 'xmp']);

/** The elements that say what a text directly in them is, besides a heading and code. See {@link Place.isNamed} */
const NAMED: ReadonlySet<string> = new Set(['blockquote', 'li', 'p']);

/** The top level is read as an element that takes flow content. */
const TOP_LEVEL: Place = {
	isKnownBlock: true,
	takesBlocks: true,
	isNamed: false,
	headingLevel: undefined,
	codeBlock: null,
	container: null,
	mark: null,
	isPreformatted: false,
	language: undefined,
	quoteDepth: 0,
	isAriaHidden: false,
};

/**
 * Reads the text of a document as the blocks that a reader reads without a break. It knows nothing of textlint.
 *
 * A block is a paragraph of the HTML Standard: a `p` element, or a run of phrasing content in an element that takes
 * other content as well. Where the specification sees one paragraph that the markup does not tell in full, this
 * reads the parts apart ({@link ProseBlock.isPartial}). A heading, and the code in a `pre`, is a block as well.
 *
 * What an element says of the words in it, such as a link or an emphasis, is told with the words ({@link ProseChunk}),
 * and what it is to the blocks in it, such as an item of a list, with the blocks. Neither cuts the text, except for a
 * link whose address the markup does not tell ({@link readMark}).
 *
 * The text in an element such as a `span` goes together with the text around it, but only if the nodes in the element
 * tell what stands there ({@link ShownContent.isTold}). A component is read as what it renders, with its own texts: they
 * are not in the source, and are there for the text around them.
 *
 * The top level of the source is read as an element that takes flow content. In JSX, code stands between two elements
 * there, and between one of them and the ends of the file. What the element is put beside is not told, so a text at the
 * root of an expression is a part of a paragraph, unless it is in an element that is one, or that takes paragraphs.
 *
 * The text of an element is read once, and never collected again for its ancestors.
 *
 * @see https://html.spec.whatwg.org/multipage/dom.html#paragraphs
 * @param document - The document
 * @returns The blocks that have text, in the order of the DOM. It is that of the source but for the content that HTML
 *   moves out of a table, which comes before the table, an element in an attribute, which comes after the element that
 *   has the attribute, and what is read aside of a paragraph (a reference to a note, what a component does not render),
 *   which comes after the paragraph
 */
export function readProse(document: MarkupDocument): readonly ProseBlock[] {
	const categories = new ContentCategories(document);
	const movedByTable = findFosterParented(document);
	const moved = new Set([...movedByTable.values()].flat());
	const paragraphs = new ParagraphWriter(document.isFragment ? 0 : undefined);
	const guessedLanguages = new Map<MarkupNode, string | undefined>();
	/**
	 * The lists that another file has, by the place that their items are in here. A place is the same one only when it is
	 * the same object: what is not beside each other needs a copy each, even of {@link TOP_LEVEL}
	 */
	const listsOfOtherFiles = new Map<Place, Layer<Container>>();
	/** The lists that have an item so far, or may have one: the next one is not known to be the first */
	const listsWithItem = new Set<Layer<Container>>();
	/** The branches that are read now, of those whose tags are beside their content (`<% if (a) { %>`) */
	const branchesInReading = new Set<FlatBranch>();
	let lastFragment = 0;

	/** An item of the list may stand here, if this is in a list: whether it does, or whether a reader sees it, is not told. */
	const noteItem = ({ container }: Place) => {
		if (container?.type === 'list') {
			listsWithItem.add(container);
		}
	};

	/**
	 * Something is not told here: a part of the text and, in a list, maybe an item. {@link ParagraphWriter.cut} alone is for
	 * a place where the item is noted already, or where none can be
	 */
	const cut = (place: Place) => {
		paragraphs.cut();
		noteItem(place);
	};

	/** Reads what is not known to be shown along with what is around it in the source. On both sides, that is not told. */
	const readApart = (place: Place, read: () => void) => {
		const { fragment } = paragraphs;
		cut(place);
		paragraphs.end();
		paragraphs.fragment = ++lastFragment;
		paragraphs.cut();
		read();
		paragraphs.cut();
		paragraphs.end();
		paragraphs.fragment = fragment;
		paragraphs.cut();
	};

	/** Reads an expression, or a block of a template engine: the text it renders, and the nodes that are written in it. */
	const readBlock = (block: MarkupBlock, place: Place) => {
		const { syntacticalParentNode: parent } = block;
		if (parent && getFlatBranchesIn(parent, block).length > 0) {
			// The tag at the end of the branch that has the start tag. What another branch has there is not told
			cut(place);
		}
		const branches = branchesOf(block).values();
		let branch = branches.next();
		// What a block renders all of, where it is, goes on in the text around it (`{<b />}` of JSX, `{#key}` of Svelte)
		const isInFlow = block.rendersChildNodes === 'always' && !block.blockBehavior && !block.rendersElsewhere;
		// What is around the block says nothing of what is rendered in another place (`createPortal()` of React)
		const placeOfNodes = block.rendersElsewhere ? { ...TOP_LEVEL } : place;
		const readBranchesBefore = (offset: number) => {
			while (!branch.done && branch.value[0]!.startOffset < offset) {
				const nodes = branch.value;
				if (isInFlow) {
					readNodes(nodes, place);
				} else {
					readApart(place, () => readNodes(nodes, placeOfNodes));
				}
				branch = branches.next();
			}
		};
		for (const piece of block.renderedText ?? [null]) {
			if (piece) {
				readBranchesBefore(block.startOffset + piece.start);
				paragraphs.write({ node: block, ...piece }, place);
			} else {
				cut(place);
			}
		}
		readBranchesBefore(Number.POSITIVE_INFINITY);
	};

	/** Reads what the blocks in an element are in. For an item, that takes what was read of its list. */
	const containerOf = (element: MarkupElement, outer: Place): Layer<Container> | null => {
		if (element.localName !== 'li') {
			return readContainer(element, outer.container);
		}
		let list = outer.container?.type === 'list' ? outer.container : listsOfOtherFiles.get(outer);
		if (!list) {
			// The items can be all that a component renders. The HTML Standard finds the list of such an item in the element
			// that they are in as well
			// @see https://html.spec.whatwg.org/multipage/grouping-content.html#list-owner
			list = putIn<Container>({ type: 'list' }, outer.container);
			listsOfOtherFiles.set(outer, list);
		}
		const isFirst = !listsWithItem.has(list);
		listsWithItem.add(list);
		return readItem(element, list, isFirst);
	};

	/** Reads an element for what it is to the text around it. */
	const readElement = (element: MarkupElement, outer: Place) => {
		const content = getShownContent(element);
		const { localName } = element;
		// What is no element of the page shows its content in its place, but for a `<slot>`, which shows what the component
		// is given, and for what an attribute replaces the content of (`<Fragment set:html={…}>`)
		if (localName === '#fragment' || (element.isFragment && localName !== 'slot' && !content.isReplaced)) {
			readContent(content, outer);
			return;
		}
		const role = categories.roleOf(element);
		const isAriaHidden = outer.isAriaHidden || isAriaTrue(element.getAttribute('aria-hidden'));
		const isHidden = mayBeHidden(element);
		const naming = readNaming(element, role, categories, {
			isAriaHidden,
			mayBeHidden: isHidden,
			isLiteral: outer.isPreformatted || outer.codeBlock !== null,
		});
		if (role === 'none') {
			writeAsides(naming, outer);
			return;
		}
		if (outer.container?.type === 'list' && isHidden) {
			noteItem(outer);
		}
		const place: { -readonly [Key in keyof Place]: Place[Key] } = {
			...outer,
			isAriaHidden,
			isPreformatted: outer.isPreformatted || PREFORMATTED.has(localName),
			language: languageOf(element, outer),
			container: role === 'block' ? containerOf(element, outer) : outer.container,
		};
		const read = (inner: Place) => {
			if (!NOT_SHOWN.has(localName)) {
				readContent(content, inner);
			}
		};
		if (role === 'block') {
			// What a paragraph makes of an element that it cannot have is not known
			if (!place.takesBlocks) {
				paragraphs.cut();
			}
			paragraphs.end();
			if (content.isTold) {
				read(toBlock(element, content, place));
			} else {
				noteItem(place);
				read(toUnknown(place));
			}
			writeAsides(naming, place);
			paragraphs.end();
			if (!place.takesBlocks) {
				paragraphs.cut();
			}
			return;
		}
		const mark = readMark(element);
		if (mark && mark !== 'unknown') {
			place.mark = addMark(mark, outer.mark);
		}
		const readAsItIs = () => {
			readInline(element, role, content, outer, place, mark === 'unknown', read);
		};
		const { inline } = naming;
		const writeName = () => {
			if (mark === 'unknown') {
				paragraphs.split();
			}
			for (const text of inline?.texts ?? []) {
				paragraphs.write(text, mark === 'unknown' ? { ...place, isKnownBlock: false } : place, true);
			}
			if (mark === 'unknown') {
				paragraphs.split();
			}
		};
		if (!inline) {
			readAsItIs();
		} else if (inline.replacesContent) {
			writeName();
			writeTooltips(content, place);
		} else {
			paragraphs.readAs('visible', readAsItIs);
			paragraphs.readAs('name', writeName);
		}
		writeAsides(naming, place);
	};

	/** Writes the tooltips in content that a name replaces: a reader of the page sees them all the same. */
	const writeTooltips = ({ nodes }: ShownContent, place: Place) => {
		for (const node of nodes) {
			if (!node.is(node.ELEMENT_NODE)) {
				continue;
			}
			if (node.hasAttribute('title')) {
				const naming = readNaming(node, categories.roleOf(node), categories, {
					isAriaHidden: true,
					mayBeHidden: true,
					isLiteral: true,
				});
				writeAsides(naming, place);
			}
			writeTooltips(getShownContent(node), place);
		}
	};

	/** Writes what an element says beside the paragraph that it stands in, each text as a block of its own. */
	const writeAsides = ({ asides }: Naming, place: Place) => {
		const aside: Place = {
			...place,
			isKnownBlock: true,
			takesBlocks: false,
			isNamed: false,
			headingLevel: undefined,
			codeBlock: null,
			mark: null,
			isPreformatted: false,
		};
		for (const texts of asides) {
			paragraphs.setAside(() => {
				for (const text of texts) {
					paragraphs.write(text, aside);
				}
			});
		}
	};

	/** Reads an element that stands in a paragraph, and is not replaced by its name. */
	const readInline = (
		element: MarkupElement,
		role: TextRole,
		content: ShownContent,
		outer: Place,
		place: Place,
		hasUnknownAddress: boolean,
		read: (inner: Place) => void,
	) => {
		const { localName } = element;
		if (localName === 'sup' && (paragraphs.endsWithSentence() || refersToNote(content))) {
			paragraphs.setAside(() => read(toAside(place)));
			return;
		}
		if (role === 'break' && !mayBeHidden(element)) {
			const source = isOfComponent(element) ? {} : { start: 0, end: element.raw.length };
			paragraphs.write({ node: element, text: '\n', isBreak: true, ...source }, outer);
			return;
		}
		if (role === 'opaque' || !content.isTold || mayBeHidden(element)) {
			cut(place);
			read(toUnknown(place));
			paragraphs.cut();
			return;
		}
		if (hasUnknownAddress) {
			paragraphs.split();
			read({ ...place, isKnownBlock: false });
			paragraphs.split();
			return;
		}
		switch (role) {
			case 'inline': {
				const inner = { ...place, takesBlocks: false };
				if (localName === 'q') {
					readQuotation(element, outer, () => read({ ...inner, quoteDepth: place.quoteDepth + 1 }));
				} else {
					read(inner);
				}
				return;
			}
			case 'transparent': {
				read(place);
				return;
			}
			case 'alternative': {
				paragraphs.split();
				read({ ...place, takesBlocks: false });
				paragraphs.split();
				return;
			}
		}
	};

	const readContent = ({ nodes, hasMore, leftOut }: ShownContent, place: Place) => {
		if (hasMore) {
			cut(place);
			for (const node of nodes) {
				// What is given to a component is in one place
				const isApart = isOfComponent(node);
				if (isApart) {
					paragraphs.cut();
				}
				readNodes([node], place);
				if (isApart) {
					paragraphs.cut();
				}
			}
			paragraphs.cut();
		} else {
			readNodes(nodes, place);
		}
		if (leftOut.length > 0) {
			const { fragment } = paragraphs;
			noteItem(place);
			paragraphs.fragment = ++lastFragment;
			paragraphs.setAside(() => readNodes(leftOut, toAside(place)));
			paragraphs.fragment = fragment;
		}
	};

	/** Each node is asked once: a paragraph can have many quotations, and one can be in another */
	const guessLanguageOf = (node: MarkupNode): string | undefined => {
		if (!guessedLanguages.has(node)) {
			let language: string | undefined;
			if (node.is(node.ELEMENT_NODE)) {
				for (const child of node.childNodes) {
					language ??= child.is(child.COMMENT_NODE) ? undefined : guessLanguageOf(child);
				}
			} else {
				language = guessLanguage(node.textContent ?? '');
			}
			guessedLanguages.set(node, language);
		}
		return guessedLanguages.get(node);
	};

	/**
	 * Reads a `q`, with the marks that the style sheet of a browser puts around it.
	 *
	 * @see https://html.spec.whatwg.org/multipage/rendering.html#phrasing-content-3
	 */
	const readQuotation = (element: MarkupElement, place: Place, read: () => void) => {
		const [open, close] = quotationMarksOf(
			place.language || guessLanguageOf(element.parentElement ?? element),
			place.quoteDepth,
		);
		paragraphs.write({ node: element, text: open }, place);
		read();
		paragraphs.write({ node: element, text: close }, place);
	};

	const toBlock = (element: MarkupElement, content: ShownContent, place: Place): Place => {
		const { localName } = element;
		const headingLevel = headingLevelOf(localName);
		const codeBlock = localName === 'pre' ? readCodeBlock(content) : null;
		const takesBlocks = categories.formsParagraphs(element);
		const isNamed = headingLevel !== undefined || codeBlock !== null || NAMED.has(localName);
		return {
			...place,
			// An element that is no phrasing content divides a code, and what its text is there is not known
			isKnownBlock: (isNamed || takesBlocks) && place.codeBlock === null,
			takesBlocks,
			// A `div` says nothing of what is in it
			// @see https://html.spec.whatwg.org/multipage/grouping-content.html#the-div-element
			isNamed: isNamed || (localName === 'div' && place.isNamed),
			headingLevel: headingLevel ?? place.headingLevel,
			codeBlock: codeBlock ?? place.codeBlock,
		};
	};

	const readNode = (node: MarkupNode, place: Place) => {
		if (node.is(node.TEXT_NODE)) {
			if (isOfComponent(node)) {
				paragraphs.write({ node, text: node.data }, place);
				return;
			}
			for (const piece of node.renderedText) {
				paragraphs.write({ node, ...piece }, place);
			}
		} else if (node.is(node.ELEMENT_NODE)) {
			if (mayBeLeftOut(node)) {
				readApart(place, () => readElement(node, place));
			} else {
				readElement(node, place);
			}
		} else if (node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK)) {
			readBlock(node, place);
		}
	};

	const readNodes = (nodes: Iterable<MarkupNode>, place: Place) => {
		readBranches(
			[...nodes].flatMap(node => (moved.has(node) ? [] : [...(movedByTable.get(node) ?? []), node])),
			place,
		);
	};

	/** Reads the nodes in the order that they are given in, what a branch has apart from the others. */
	const readBranches = (nodes: readonly MarkupNode[], place: Place) => {
		const branches = nodes.map(node => {
			const branch = getFlatBranchesIn(node, document).find(branch => !branchesInReading.has(branch));
			return branch && { branch, isOpen: goesOnAfter(node, branch) };
		});
		let next = 0;
		for (const [i, node] of nodes.entries()) {
			if (i < next) {
				continue;
			}
			const { branch, isOpen } = branches[i] ?? {};
			if (!branch) {
				readNode(node, place);
				continue;
			}
			if (isOpen) {
				// The branch has its start tag, and what comes after the branch is in it as well
				cut(place);
				readNode(node, place);
				if (!node.is(node.ELEMENT_NODE) || categories.roleOf(node) !== 'block') {
					paragraphs.cut();
				}
				continue;
			}
			next = branches.findIndex((other, j) => j > i && (other?.branch !== branch || other.isOpen));
			next = next === -1 ? nodes.length : next;
			const nodesOfBranch = nodes.slice(i, next);
			branchesInReading.add(branch);
			readApart(place, () => readBranches(nodesOfBranch, place));
			branchesInReading.delete(branch);
		}
	};

	// JSX is written in a script, so that code stands beside every element of the top level. In HTML nothing does, and an
	// offset that is not the next one is that of content that HTML has moved
	const isInCode = document.textReading === 'jsx';
	let offset = 0;
	let nodes: MarkupNode[] = [];
	/** Something is between what one call reads and what the next one does, so each is in a place of its own */
	const readTopLevel = () => {
		readNodes(nodes, { ...TOP_LEVEL });
		nodes = [];
	};
	for (const node of document.nodeList) {
		if (node.syntacticalParentNode !== document || moved.has(node)) {
			continue;
		}
		if (node.is(node.TEXT_NODE) && node.isBogus) {
			// A tag or a doctype that the parser ignores. In an element there is nothing left to do: HTML drops it, or
			// makes an element of it (`</p>`, `</br>`), which is read where it is. Between two nodes of the top level, it
			// can be the end tag of an element that another file starts
			if (node.startOffset === offset) {
				readTopLevel();
				paragraphs.cut();
				offset = node.endOffset;
			}
			continue;
		}
		if (isInCode) {
			const place = { ...TOP_LEVEL };
			readApart(place, () => readNodes([node], place));
			continue;
		}
		// A comment of an expression of Astro has no parent, wherever it is: it is in what is read already
		if (node.is(node.COMMENT_NODE) && node.startOffset < offset) {
			continue;
		}
		if (node.startOffset !== offset) {
			readTopLevel();
			paragraphs.end();
		}
		nodes.push(node);
		offset = endOf(node);
	}
	readTopLevel();
	paragraphs.end();

	return paragraphs.blocks;
}

/** What a text is in an element that does not tell it, or whose text is not known to form a paragraph. */
function toUnknown(place: Place): Place {
	return { ...place, isKnownBlock: false, takesBlocks: false };
}

/** What a text is that is read aside of the paragraph, the heading or the code that it stands in. */
function toAside(place: Place): Place {
	return { ...toUnknown(place), headingLevel: undefined, codeBlock: null };
}

function headingLevelOf(localName: string): HeadingLevel | undefined {
	const level = /^h([1-6])$/.exec(localName)?.[1];
	return level === undefined ? undefined : (Number(level) as HeadingLevel);
}

/** The last child in the source. The last one in the tree is the table, where the parser moves a node out of one. */
function lastWrittenChildOf(node: MarkupNode): MarkupNode | undefined {
	let last: MarkupNode | undefined;
	for (const child of node.getPureChildNodes()) {
		if (!last || last.startOffset <= child.startOffset) {
			last = child;
		}
	}
	return last;
}

/** Whether a node that starts in a branch does not end in it: `<div>` in `<% if (a) { %><div><% } %>…</div>`. */
function goesOnAfter(node: MarkupNode, branch: FlatBranch): boolean {
	const lastChild = lastWrittenChildOf(node);
	return (
		!getFlatBranchesIn(node, node.ownerMLDocument).includes(branch) ||
		(!!lastChild && goesOnAfter(lastChild, branch))
	);
}

/**
 * The nodes in an expression, or in a block of a template engine, by the branch that they are in. The nodes of one
 * follow each other in the source, and what stands between two branches is code.
 */
function branchesOf(block: MarkupBlock): readonly (readonly MarkupNode[])[] {
	const branches: MarkupNode[][] = [];
	let end = Number.NEGATIVE_INFINITY;
	for (const node of [...block.getPureChildNodes()].toSorted((a, b) => a.startOffset - b.startOffset)) {
		// What the parser moves out of a table starts in the source of the table
		if (node.startOffset <= end) {
			branches.at(-1)!.push(node);
		} else {
			branches.push([node]);
		}
		end = Math.max(end, endOf(node));
	}
	return branches;
}

/**
 * Whether an element is one that something shows and hides, so that the text around it can be read without the text
 * in it: an action of the reader, or the value of an attribute. When it is shown, a `popover` is not even where it
 * stands.
 *
 * @see https://html.spec.whatwg.org/multipage/interaction.html#the-hidden-attribute
 * @see https://html.spec.whatwg.org/multipage/popover.html#the-popover-attribute
 */
function mayBeHidden(element: MarkupElement): boolean {
	const owner = getElementWithAttributes(element);
	return (
		owner.hasAttribute('hidden') ||
		owner.hasAttribute('popover') ||
		owner.attributes.some(({ togglesDisplay }) => togglesDisplay)
	);
}

/**
 * The language of the text in an element. One that is written as code is not known.
 *
 * @see https://html.spec.whatwg.org/multipage/dom.html#language
 */
function languageOf(element: MarkupElement, outer: Place): string | undefined {
	const attribute = getElementWithAttributes(element).getAttributeNode('lang');
	if (!attribute) {
		return outer.language;
	}
	return attribute.isDynamicValue || holdsExpression(element, 'lang') ? undefined : attribute.value;
}

/** The sign of a note in Japanese: that of Unicode for a reference, and the word for a note. */
const NOTE_SIGN = /^[\s\p{Open_Punctuation}]*(?:※|注(?!\p{Letter}))/u;

/**
 * Whether a `sup` refers to a note, which is no part of the sentence that it stands in: it has a link and nothing to read
 * beside it, or it starts with the sign of a note. Another one is read with the text around it (`1<sup>st</sup>`).
 *
 * The HTML Standard has no element for such a reference, and suggests a link in a `sup`.
 *
 * @see https://html.spec.whatwg.org/multipage/semantics-other.html#footnotes
 */
function refersToNote(content: ShownContent): boolean {
	let hasLink = false;
	let text = '';
	const read = (nodes: readonly MarkupNode[]) => {
		for (const node of nodes) {
			if (node.is(node.TEXT_NODE)) {
				text += node.data;
			} else if (node.is(node.ELEMENT_NODE)) {
				if (node.localName === 'a') {
					hasLink = true;
				} else {
					read(getShownContent(node).nodes);
				}
			}
		}
	};
	read(content.nodes);
	return (hasLink && !hasWord(text)) || NOTE_SIGN.test(text);
}

/**
 * Where the source of a node ends, its content and its end tag included. The offset of an element, and that of a block
 * of a template engine, is that of its start tag alone.
 */
function endOf(node: MarkupNode): number {
	if (node.is(node.ELEMENT_NODE) && node.closeTag) {
		return node.closeTag.endOffset;
	}
	const lastChild = lastWrittenChildOf(node);
	return lastChild ? Math.max(node.endOffset, endOf(lastChild)) : node.endOffset;
}
