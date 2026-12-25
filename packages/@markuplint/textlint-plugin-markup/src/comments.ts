import type { MarkupDocument } from './markup.js';

/** A comment of the source. */
export type MarkupComment = {
	/** The offset of the comment in the source */
	readonly start: number;
	/**
	 * What is written in it, without the marks around it, and without the `*` that a line of a block comment of JavaScript
	 * can start with. What is no comment in the source, and the parser of HTML makes one of (`<!b>`, `<?b?>`), is given as
	 * it is written
	 */
	readonly value: string;
};

/**
 * A comment of HTML, a block comment of JavaScript, and a line comment of it. One of HTML can end with its start
 * (`<!-->`), and ends at the end of the file too.
 *
 * @see https://html.spec.whatwg.org/multipage/parsing.html#comment-start-state
 */
const COMMENT = /^(?:<!---?>|<!--([\s\S]*?)(?:--!?>)?|\/\*([\s\S]*?)\*\/|\/\/(.*))$/;

const START_OF_LINE = /^[\t ]*\*+/gm;

/**
 * Finds the comments of a document, for the rules of textlint that read directives in them (`textlint-disable`).
 *
 * @param document - The document. One of JSX has the comments of the script as well, wherever they are
 * @returns The comments, in the order of the source
 */
export function readComments(document: MarkupDocument): readonly MarkupComment[] {
	const comments: MarkupComment[] = [];
	for (const node of document.nodeList) {
		if (node.is(node.COMMENT_NODE)) {
			comments.push({ start: node.startOffset, value: valueOf(node.raw) });
		}
	}
	return comments;
}

function valueOf(raw: string): string {
	const match = COMMENT.exec(raw);
	if (!match) {
		return raw;
	}
	const [, html, block, line] = match;
	return html ?? block?.replaceAll(START_OF_LINE, '') ?? line ?? '';
}
