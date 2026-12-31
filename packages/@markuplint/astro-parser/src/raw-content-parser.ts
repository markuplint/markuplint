import type { MLASTElement, MLASTNodeTreeItem, MLASTParseError } from '@markuplint/ml-ast';
import type { Token } from '@markuplint/parser-utils';

import { HtmlParser } from '@markuplint/html-parser';
import { getEncoding, movePositions } from '@markuplint/parser-utils';
import { asciiLowerCase } from '@markuplint/shared';

const HTML_NAMESPACE = 'http://www.w3.org/1999/xhtml';

/**
 * The elements of HTML whose content the HTML parser reads as text, so that the content of one with `is:raw` is one
 * text. An element of SVG or MathML of the same name (`title`, `style`) has no such rule.
 *
 * @see https://html.spec.whatwg.org/multipage/parsing.html#parsing-html-fragments
 */
const TEXT_ONLY_ELEMENTS = new Set([
	'iframe',
	'noembed',
	'noframes',
	'noscript',
	'plaintext',
	'script',
	'style',
	'textarea',
	'title',
	'xmp',
]);

/** The element that puts what it has in the namespace */
const FOREIGN_ROOTS: Readonly<Record<string, string>> = {
	'http://www.w3.org/2000/svg': 'svg',
	'http://www.w3.org/1998/Math/MathML': 'math',
};

/**
 * The start tags that are open where the content of an element of the name is, for the elements of a table. Without
 * them the HTML parser drops the tags of cells, or does not imply the elements that a table implies (`tbody`, `tr`,
 * `colgroup`).
 *
 * @see https://html.spec.whatwg.org/multipage/parsing.html#reset-the-insertion-mode-appropriately
 */
const TABLE_CONTEXTS: ReadonlyMap<string, string> = new Map([
	['table', '<table>'],
	['colgroup', '<table><colgroup>'],
	['tbody', '<table><tbody>'],
	['tfoot', '<table><tfoot>'],
	['thead', '<table><thead>'],
	['tr', '<table><tbody><tr>'],
]);

/** Whether the element has `is:raw` */
export function isRawElement(element: MLASTElement) {
	return element.attributes.some(attr => attr.type === 'attr' && attr.name.raw === 'is:raw');
}

/** What an element with `is:raw` has as nodes of HTML */
export type RawContent = {
	readonly element: MLASTElement;
	readonly nodes: readonly MLASTNodeTreeItem[];
};

/** Whether the content of the element is HTML that is written to the page as it is, with tags in it */
export function hasRawHtml(element: MLASTElement) {
	const isText = element.namespace === HTML_NAMESPACE && TEXT_ONLY_ELEMENTS.has(element.nodeName);
	return !isText && isRawElement(element);
}

/**
 * Reads what an element with `is:raw` has as the HTML parser reads it, as Astro writes it to the page as it is:
 * braces are characters there, and an end tag that HTML implies is implied.
 *
 * HTML tells no case of a tag name, while an Astro component does, so that a name is folded to the one the HTML parser
 * gives (`<UL>` is a `ul`, and `<FOREIGNOBJECT>` of SVG a `foreignObject`).
 *
 * The content of an element of HTML is read without a context element but for those of a table. That of an element of
 * SVG or MathML is read in an element of its name below an `svg` or a `math`, so that the HTML parser says what is HTML
 * in it (`title` of SVG and `mtext` of MathML have HTML). No end tag is written for the context: the end of the code
 * closes its elements, and a comment that is not closed would take one into itself.
 *
 * What the HTML parser takes out of such an element (a `<p>` in a `<g>`) stays a child of it, as the template has it.
 *
 * Not supported yet: an element of the same name in it (`<div is:raw><div></div></div>`) is a syntax error of the parser
 * of Astro files, which takes the first end tag of the name for the one of the element.
 *
 * @see https://docs.astro.build/en/reference/directives-reference/#israw
 * @see https://html.spec.whatwg.org/multipage/parsing.html#parsing-main-inforeign
 */
export class RawContentParser extends HtmlParser {
	/**
	 * @param element - The element with `is:raw`
	 * @param content - What it has
	 * @param position - Where that starts in the source of the file
	 */
	read(element: MLASTElement, content: string, position: Pick<Token, 'offset' | 'line' | 'col'>) {
		const context = contextOf(element);
		const document = this.parse(`${context}${content}`, { documentMode: 'fragment' });
		const errors: readonly MLASTParseError[] = document.parseErrors ?? [];
		movePositions([document.nodeList, errors], {
			offset: position.offset - context.length,
			line: position.line - 1,
			col: position.col - 1 - context.length,
			firstLine: 1,
		});
		const nodes = document.nodeList.filter(node => node.offset >= position.offset);

		const uuids = new Set(nodes.map(node => node.uuid));
		// The depths in the order of the tree: an element that the parser makes again can be after its content in the source
		const contentOf = Map.groupBy(nodes, ({ parentNodeUuid }) =>
			// A node whose parent is of the context, or that has none, is a child of the element
			parentNodeUuid && uuids.has(parentNodeUuid) ? parentNodeUuid : element.uuid,
		);
		const parents: { readonly uuid: string; readonly depth: number }[] = [element];
		for (let parent = parents.pop(); parent; parent = parents.pop()) {
			for (const node of contentOf.get(parent.uuid) ?? []) {
				Object.assign(node, { parentNodeUuid: parent.uuid, depth: parent.depth + 1 });
				parents.push(node);
			}
		}

		return { nodes, parseErrors: errors.filter(error => error.startOffset >= position.offset) };
	}

	visitElement(...args: Parameters<HtmlParser['visitElement']>) {
		const [token] = args;
		const nodes = super.visitElement(...args);
		const element = nodes[0];
		// Only the name of `<image>` differs in more than case: `HtmlParser` gives it after this method returns
		if (element?.type === 'starttag' && asciiLowerCase(element.nodeName) === asciiLowerCase(token.nodeName)) {
			Object.assign(element, { nodeName: token.nodeName });
			if (element.pairNode) {
				Object.assign(element.pairNode, { nodeName: token.nodeName });
			}
		}
		return nodes;
	}
}

function contextOf(element: MLASTElement) {
	const root = FOREIGN_ROOTS[element.namespace];
	if (!root) {
		return TABLE_CONTEXTS.get(element.nodeName) ?? '';
	}
	// Decides whether an `annotation-xml` has HTML
	const encoding = getEncoding(element)?.replaceAll('"', '&quot;');
	return `<${root}><${element.nodeName}${encoding === undefined ? '' : ` encoding="${encoding}"`}>`;
}
