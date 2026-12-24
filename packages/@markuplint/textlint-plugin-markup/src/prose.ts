import type { MarkupDocument, MarkupElement, MarkupNode, MarkupText } from './markup.js';

import { ContentCategories } from './content-categories.js';
import { findFosterParented } from './foster-parenting.js';

/** Characters of a text, and the characters of the source that give them. */
export type ProseChunk = {
	/** The offset of `raw` in the source */
	readonly start: number;
	/** As the source writes it */
	readonly raw: string;
	/** As it is read, with the character references decoded */
	readonly text: string;
};

/** Text that is read without a break, in the order it is read. */
export type ProseBlock = {
	readonly chunks: readonly ProseChunk[];
	/**
	 * Whether the block is known not to be a whole paragraph, or not known to be one: something that is not told
	 * stands beside it (a link, an expression, a component), or it is not in an element whose text forms paragraphs
	 * (the label of a button). A word in it can be judged, but not how long its sentence is or whether it ends with a
	 * full stop.
	 */
	readonly isPartial: boolean;
};

/**
 * What the text directly in an element is:
 *
 * - `flow`: paragraphs, which other content can stand between
 * - `phrasing`: a paragraph, or a part of one, that only an error of the markup can break
 * - `unknown`: text that is not known to form a paragraph
 */
type TextContext = 'flow' | 'phrasing' | 'unknown';

/**
 * The elements whose text no reader sees: it is code, or it is the markup for a browser that does not know the element,
 * which the parser of HTML gives as a text with the tags in it.
 */
const NOT_SHOWN: ReadonlySet<string> = new Set(['iframe', 'noembed', 'noframes', 'script', 'style']);

/**
 * A value that is computed when it is first asked for: the context of a text can need a walk over every ancestor, and
 * most elements have no text of their own but the indentation.
 */
type Lazy<T> = () => T;

function lazy<T extends string | boolean>(find: () => T): Lazy<T> {
	let found: T | undefined;
	return () => (found ??= find());
}

const always: Lazy<true> = () => true;
const never: Lazy<false> = () => false;

/**
 * Reads the text of a document as the blocks that a reader reads without a break. It knows nothing of textlint.
 *
 * A block is a paragraph of the HTML Standard: a `p` element, or a run of phrasing content in an element that takes
 * other content as well. Where the specification sees one paragraph that the markup does not tell in full, this
 * reads the parts apart ({@link ProseBlock.isPartial}).
 *
 * The text in an element such as a `span` goes together with the text around it, but only if the nodes in the element
 * tell what stands there ({@link tellsItsContent}).
 *
 * The top level of the source is read as an element that takes flow content. In JSX each element at the top level is
 * on its own, as code stands between two of them, so two nodes there go together only if the source has nothing
 * between them.
 *
 * The line breaks and the indentation of the source are kept as characters. `<wbr>`, and a comment or a literal in
 * braces, cut a block as an expression does. A phrasing element at the root of a JSX expression is read as a whole
 * paragraph.
 *
 * The text of an element is read once, and never collected again for its ancestors.
 *
 * @see https://html.spec.whatwg.org/multipage/dom.html#paragraphs
 * @param document - The document
 * @returns The blocks that have text, in the order of the DOM. It is that of the source but for the content that HTML
 *   moves out of a table, which comes before the table, and an element in an attribute, which comes after the element
 *   that has the attribute
 */
export function readProse(document: MarkupDocument): readonly ProseBlock[] {
	const categories = new ContentCategories(document);
	const movedByTable = findFosterParented(document);
	const moved = new Set([...movedByTable.values()].flat());
	const blocks: ProseBlock[] = [];
	let chunks: ProseChunk[] = [];
	let isOfUnknown = false;
	let isCutBefore: Lazy<boolean> = never;

	/**
	 * Ends the block that is being read. Nothing cuts the next one before it, unless the caller says so.
	 *
	 * @param isCutAfter - Whether the paragraph goes on after what ends the block
	 */
	const endBlock = (isCutAfter: Lazy<boolean> = never) => {
		const trimmed = trim(chunks);
		if (trimmed.length > 0) {
			blocks.push({ chunks: trimmed, isPartial: isOfUnknown || isCutBefore() || isCutAfter() });
		}
		chunks = [];
		isOfUnknown = false;
		isCutBefore = never;
	};

	const readText = (text: MarkupText, context: Lazy<TextContext>) => {
		chunks.push({ start: text.startOffset, raw: text.raw, text: text.data });
		if (!text.isWhitespace()) {
			isOfUnknown ||= context() === 'unknown';
		}
	};

	const readElement = (element: MarkupElement, context: Lazy<TextContext>) => {
		if (element.isFragment) {
			readNodes(element.getPureChildNodes(), context);
			return;
		}
		const role = categories.roleOf(element);
		if (role === 'inline' && tellsItsContent(element)) {
			readNodes(
				element.getPureChildNodes(),
				lazy(() => (context() === 'flow' ? 'phrasing' : context())),
			);
			return;
		}
		// The element cuts the text around it, unless a paragraph can end before it. The text in it is on its own: an
		// item of a list is the same wherever the list is
		const isCut = role === 'block' ? lazy(() => context() !== 'flow') : always;
		endBlock(isCut);
		if (!NOT_SHOWN.has(element.localName)) {
			readNodes(
				element.getPureChildNodes(),
				lazy(() => (role === 'block' && tellsItsContent(element) ? contextInBlock(element) : 'unknown')),
			);
		}
		endBlock();
		// The last thing in an element that is cut by a branch is the tag of the next branch
		isCutBefore = element.isCutByBranch ? always : isCut;
	};

	const contextInBlock = (element: MarkupElement): TextContext => {
		if (element.localName === 'p') {
			return 'phrasing';
		}
		return categories.takesFlowContent(element) ? 'flow' : 'unknown';
	};

	const readNode = (node: MarkupNode, context: Lazy<TextContext>) => {
		if (node.is(node.TEXT_NODE)) {
			readText(node, context);
		} else if (node.is(node.ELEMENT_NODE)) {
			readElement(node, context);
		} else if (node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK)) {
			// What the expression renders is not told, and the branches of it are not rendered together
			endBlock(always);
			for (const child of node.getPureChildNodes()) {
				readNodes([child], () => 'unknown');
				endBlock();
			}
			isCutBefore = always;
		}
	};

	const readNodes = (nodes: Iterable<MarkupNode>, context: Lazy<TextContext>) => {
		for (const node of nodes) {
			if (moved.has(node)) {
				continue;
			}
			for (const nodeBefore of movedByTable.get(node) ?? []) {
				readNode(nodeBefore, context);
			}
			readNode(node, context);
		}
	};

	let offset = 0;
	for (const node of document.nodeList) {
		if (node.syntacticalParentNode !== document || moved.has(node)) {
			continue;
		}
		if (node.is(node.TEXT_NODE) && node.isBogus) {
			// A tag or a doctype that the parser ignores. In an element there is nothing left to do: HTML drops it, or
			// makes an element of it (`</p>`, `</br>`), which is read where it is. Between two nodes of the top level, it
			// can be the end tag of an element that another file starts
			if (node.startOffset === offset) {
				endBlock(always);
				isCutBefore = always;
				offset = node.endOffset;
			}
			continue;
		}
		if (node.startOffset !== offset) {
			endBlock();
		}
		readNodes([node], () => 'flow');
		offset = endOf(node);
	}
	endBlock();

	return blocks;
}

/**
 * Whether the nodes in an element tell what stands there. They do not:
 *
 * - When there is none but white space. An author who writes `<span id="total"></span>` or `<i class="icon"></i>` in a
 *   text has something put there: by a script, by a style sheet, or by an attribute (`dangerouslySetInnerHTML` of
 *   React).
 * - When an attribute replaces them (`x-html` of Alpine.js).
 * - When the element is a component that renders something else beside them, or that does not render them. Every
 *   pretender with `contents`, or with `slots` other than `true`, is taken for one, though it may only put an element
 *   around them.
 */
function tellsItsContent(element: MarkupElement): boolean {
	const context = element.pretenderContext;
	if (
		context?.type === 'pretender' &&
		(context.slotContent || context.as.childNodes.length < element.childNodes.length)
	) {
		return false;
	}
	if (element.attributes.some(({ isInnerHTML }) => isInnerHTML)) {
		return false;
	}
	for (const node of element.getPureChildNodes()) {
		const isNothing = node.is(node.TEXT_NODE)
			? node.data.replace(LEADING_WHITESPACE, '') === ''
			: node.is(node.COMMENT_NODE);
		if (!isNothing) {
			return true;
		}
	}
	return false;
}

/**
 * Where the source of a node ends, its content and its end tag included. The offset of an element is that of its start
 * tag alone.
 */
function endOf(node: MarkupNode): number {
	if (!node.is(node.ELEMENT_NODE)) {
		return node.endOffset;
	}
	if (node.closeTag) {
		return node.closeTag.endOffset;
	}
	const lastChild = [...node.getPureChildNodes()].at(-1);
	return lastChild ? endOf(lastChild) : node.endOffset;
}

/** The ASCII white space, which HTML collapses: U+3000 at the start of a Japanese paragraph is a character of it. */
const LEADING_WHITESPACE = /^[\t\n\f\r ]+/;
// Without the lookbehind, each character of a run in the middle of the text would be tried as the first one of the end
const TRAILING_WHITESPACE = /(?<![\t\n\f\r ])[\t\n\f\r ]+$/;

/**
 * Removes the white space at both ends of the text, which is that of the indentation of the source.
 */
function trim(chunks: readonly ProseChunk[]): readonly ProseChunk[] {
	let first = 0;
	let last = chunks.length;
	while (first < last && chunks[first]!.text.replace(LEADING_WHITESPACE, '') === '') {
		first++;
	}
	while (last > first && chunks[last - 1]!.text.replace(TRAILING_WHITESPACE, '') === '') {
		last--;
	}
	const trimmed = chunks.slice(first, last);
	const start = trimmed.at(0);
	if (start) {
		const raw = start.raw.replace(LEADING_WHITESPACE, '');
		trimmed[0] = {
			start: start.start + start.raw.length - raw.length,
			raw,
			text: start.text.replace(LEADING_WHITESPACE, ''),
		};
	}
	const end = trimmed.at(-1);
	if (end) {
		trimmed[trimmed.length - 1] = {
			...end,
			raw: end.raw.replace(TRAILING_WHITESPACE, ''),
			text: end.text.replace(TRAILING_WHITESPACE, ''),
		};
	}
	return trimmed;
}
