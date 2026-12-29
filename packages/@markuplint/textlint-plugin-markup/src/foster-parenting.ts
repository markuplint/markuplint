import type { MarkupDocument, MarkupElement, MarkupNode } from './markup.js';

/** The elements of a table that take no text: what is written directly in one of them is directly in the table. */
const TEXTLESS: ReadonlySet<string> = new Set(['colgroup', 'table', 'tbody', 'tfoot', 'thead', 'tr']);

type OpenTable = {
	readonly table: MarkupElement;
	readonly end: number;
	readonly content: MarkupNode[];
};

/**
 * Finds what the parser of HTML moves out of a table, to the place before the table, as the table cannot have it: a
 * text or an element that is written directly in it. `getPureChildNodes` has it in the place that the DOM has it, but
 * `nodeList` and the offsets, by which a paragraph is read, are those of the source.
 *
 * A block of a template engine in a table is taken for a text when something is moved: it may render one, which would
 * be moved as well. When nothing is, it is taken for what repeats the rows or chooses between them. This is why it does not
 * read `movedBeforeUuid`, which no such block has.
 *
 * The parser goes by the tags (`Element#writtenTag`): a component that stands for a `table` has nothing moved out of it.
 *
 * @see https://html.spec.whatwg.org/multipage/parsing.html#foster-parent
 * @param document - The document
 * @returns What is moved, by the table, in the order of the source. It is empty for a language that no parser of HTML
 *   reads, such as JSX
 */
export function findFosterParented(document: MarkupDocument): ReadonlyMap<MarkupNode, readonly MarkupNode[]> {
	const byTable = new Map<MarkupNode, readonly MarkupNode[]>();
	if (document.endTag !== 'omittable') {
		return byTable;
	}

	const isOutside = (node: MarkupNode, table: MarkupElement) => {
		let ancestor = node.syntacticalParentNode;
		while (ancestor && ancestor !== document) {
			// What starts after the table is in it, or in something that is moved out of it. The offset of an element
			// that the source does not have (`tbody`) does not tell where it is
			if (ancestor === table || (ancestor.raw !== '' && ancestor.startOffset > table.startOffset)) {
				return false;
			}
			ancestor = ancestor.syntacticalParentNode;
		}
		return true;
	};

	/** The tables that the node is written in, the innermost one last */
	const tables: OpenTable[] = [];
	for (const node of document.nodeList) {
		const isTable = node.is(node.ELEMENT_NODE) && node.writtenTag.localName === 'table';
		let current = tables.at(-1);
		// A table that is written directly in another one ends that one, and so does the end of a branch that has only the start
		// tag of it (`<% if (a) { %><table class="a"><% } else { %><table><% } %>`)
		while (
			current &&
			(current.end <= node.startOffset ||
				((isTable || current.table.isCutByBranch) && isOutside(node, current.table)))
		) {
			tables.pop();
			current = tables.at(-1);
		}
		if (current && isMoved(node, isOutside(node, current.table))) {
			current.content.push(node);
			if (!node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK)) {
				byTable.set(current.table, current.content);
			}
		}
		if (isTable) {
			tables.push({ table: node, end: endOf(node), content: [] });
		}
	}
	return byTable;
}

/**
 * @param node - A node that is written in a table
 * @param isOutside - Whether its parent is outside the table
 */
function isMoved(node: MarkupNode, isOutside: boolean): boolean {
	if (node.is(node.ELEMENT_NODE)) {
		return isOutside;
	}
	if (!isOutside && !isTextless(node.syntacticalParentNode)) {
		return false;
	}
	if (node.is(node.TEXT_NODE)) {
		// A tag that the parser ignores is dropped, and white space alone is what a table can have
		return !node.isBogus && (isOutside || !node.isWhitespace());
	}
	return node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK);
}

function isTextless(node: MarkupNode | null): boolean {
	return node !== null && node.is(node.ELEMENT_NODE) && TEXTLESS.has(node.writtenTag.localName);
}

/** A table without an end tag goes on until the end of what it is in, whatever other end tags are written in it. */
function endOf(table: MarkupElement): number {
	let element: MarkupNode | null = table;
	while (element?.is(element.ELEMENT_NODE)) {
		if (element.closeTag) {
			return element.closeTag.endOffset;
		}
		element = element.syntacticalParentNode;
	}
	return Number.POSITIVE_INFINITY;
}
