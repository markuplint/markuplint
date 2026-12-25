import type { MarkupComment } from './comments.js';
import type { Layer } from './layer.js';
import type { ProseBlock, ProseChunk } from './paragraph-writer.js';
import type { Segment, SegmentBlock, TextRange } from './source-map.js';
import type { Container, Mark, MarkLayer, NestedMark } from './structure.js';
import type {
	TxtBlockQuoteNode,
	TxtDocumentNode,
	TxtLinkNode,
	TxtListNode,
	TxtNode,
	TxtNodeLocation,
	TxtParagraphNode,
} from '@textlint/ast-node-types';

import { ASTNodeTypes } from '@textlint/ast-node-types';

import { TreeBuilder } from './layer.js';
import { LineIndex } from './line-index.js';
import { SourceMap } from './source-map.js';

/** The text that textlint checks in place of the source, and the way back from it. */
export type Projection = {
	readonly text: string;
	/** The AST of `text`: every range and every position in it is one of `text`, none is one of the source */
	readonly ast: TxtDocumentNode;
	readonly map: SourceMap;
};

/** What is written in the projected text: a block, with the range of the text of each of its chunks, or a comment. */
type WrittenNode =
	| { readonly block: ProseBlock; readonly ranges: readonly TextRange[] }
	| { readonly block: null; readonly range: TextRange };

// The names that `@textlint/ast-node-types` has for them, which it does not export
type BlockContent = TxtBlockQuoteNode['children'][number];
type ListContent = TxtListNode['children'][number];
type PhrasingContent = TxtParagraphNode['children'][number];
type StaticPhrasingContent = TxtLinkNode['children'][number];

type NodeSpan = Pick<TxtNode, 'raw' | 'range' | 'loc'>;

/** What a text of Markdown has between two paragraphs, for a rule that reads the text around a node. */
const BETWEEN_NODES = '\n\n';

/**
 * Writes the text of the blocks as one text, and makes the AST of that text.
 *
 * An AST of the source itself is no choice. A rule reads a node by its range (`getSource(node)`), and TxtAST wants
 * `raw` to be what the text has at the range, so the range of a word that a tag stands in the middle of would have the
 * tag in it, and no dictionary has such a word. The text has to be one without the tag, and the AST has to be of that
 * text.
 *
 * The comments are there for the filter rules, which read the directives in them (`textlint-disable`). Each is a node
 * `Html` of the document, with the text that a comment of HTML has. One between two blocks is where Markdown has it. One
 * in a block, a list or a quotation comes after the outermost of them: at its own place, it would divide the word or the
 * list that it stands in, and a rule would read its words as those of the sentence. What a directive ignores is
 * therefore told by its place in the source ({@link SourceMap.betweenComments}).
 *
 * There is an empty line on both sides of a comment, even at the start and at the end of the text. A point at an end of
 * the text is therefore about the document, never about a comment, and the range from a comment to the end is that of a
 * directive which no other one ends, never that of the comment itself.
 *
 * @see https://github.com/textlint/textlint/blob/master/docs/txtnode.md
 * @param blocks - The blocks, in the order in which they are read
 * @param comments - The comments of the source, in its order
 * @returns The text, its AST, and the way back to the source. A source without a block has no text, whatever comments it
 *   has
 */
export function project(blocks: readonly ProseBlock[], comments: readonly MarkupComment[] = []): Projection {
	const parts: string[] = [];
	const segments: Segment[] = [];
	const nodes: WrittenNode[] = [];
	const startsOfComments = new Map<number, number>();
	let offset = 0;

	const write = (part: string): TextRange => {
		const start = offset;
		parts.push(part);
		offset += part.length;
		return [start, offset];
	};

	/** Writes the comments before an offset of the source, but for those that are written. */
	const writeCommentsBefore = (end: number) => {
		for (let i = startsOfComments.size; i < comments.length && comments[i]!.start < end; i++) {
			const { start, value } = comments[i]!;
			write(BETWEEN_NODES);
			const range = write(`<!--${value}-->`);
			startsOfComments.set(range[0], start);
			nodes.push({ block: null, range });
		}
	};

	let outermost: Layer<Container> | undefined;
	for (const block of blocks) {
		const { chunks, container, isPartial, isLabel = false, fragment, isName } = block;
		const lastOutermost = outermost;
		outermost = container && outermostOf(container);
		if (!outermost || outermost !== lastOutermost) {
			writeCommentsBefore(chunks.find(({ start }) => start !== undefined)?.start ?? 0);
		}
		// textlint takes a U+FEFF at the start of the text for a byte order mark. It leaves it out, and the ranges of the AST
		// would be one off
		if (offset > 0 || chunks[0]!.text.startsWith('\uFEFF')) {
			write(BETWEEN_NODES);
		}
		const segmentBlock: SegmentBlock = {
			isPartial: isPartial || isLabel,
			...(fragment === undefined ? {} : { fragment }),
			...(isName ? { isName } : {}),
		};
		const ranges = chunks.map(({ start: sourceStart, raw, text, isBorrowed }) => {
			const range = write(text);
			segments.push({
				range,
				source: sourceStart === undefined ? null : [sourceStart, sourceStart + raw.length],
				isExact: raw === text,
				block: segmentBlock,
				...(isBorrowed ? { isBorrowed } : {}),
			});
			return range;
		});
		nodes.push({ block, ranges });
	}
	if (blocks.length > 0) {
		writeCommentsBefore(Number.POSITIVE_INFINITY);
		if (!nodes.at(-1)!.block) {
			write(BETWEEN_NODES);
		}
	}

	const text = parts.join('');
	return {
		text,
		ast: toAST(text, nodes),
		map: new SourceMap(segments, { length: offset, comments: startsOfComments }),
	};
}

/** The container that is a node of the document itself, where a comment can stand before it and after it. */
function outermostOf(container: Layer<Container>): Layer<Container> {
	let outermost = container;
	while (outermost.outer) {
		outermost = outermost.outer;
	}
	return outermost;
}

function toAST(text: string, nodes: readonly WrittenNode[]): TxtDocumentNode {
	const lines = new LineIndex(text);
	const spanAt = (start: number, end: number): NodeSpan => {
		const loc: TxtNodeLocation = { start: lines.at(start), end: lines.at(end) };
		return { raw: text.slice(start, end), range: [start, end], loc };
	};
	const spanOf = (nodes: readonly TxtNode[]) => spanAt(nodes[0]!.range[0], nodes.at(-1)!.range[1]);

	const numbers = new Map<TxtNode, number>();
	const document = new TreeBuilder<Container, BlockContent | ListContent>((container, children) => {
		// The number of a list is that of its first item. When that one has no text, or is in the part of the list before
		// this one, the number of the first one that is here is not known
		const node = toContainerNode(container, children, spanOf(children), numbers.get(children[0]!));
		if (container.type === 'item' && container.number !== undefined) {
			numbers.set(node, container.number);
		}
		return node;
	});
	for (const node of nodes) {
		if (node.block) {
			document.add(toBlockNode(node.block, node.ranges, spanAt, spanOf), node.block.container ?? null);
		} else {
			const span = spanAt(...node.range);
			document.add({ type: ASTNodeTypes.Html, value: span.raw, ...span }, null);
		}
	}
	return { type: ASTNodeTypes.Document, ...spanAt(0, text.length), children: [...document.end()] };
}

function toContainerNode(
	container: Container,
	children: readonly (BlockContent | ListContent)[],
	span: NodeSpan,
	numberOfFirstChild: number | undefined,
): BlockContent | ListContent {
	switch (container.type) {
		case 'item': {
			return { type: ASTNodeTypes.ListItem, ...span, children: children as BlockContent[] };
		}
		case 'list': {
			const { isOrdered: ordered } = container;
			return {
				type: ASTNodeTypes.List,
				...(ordered === undefined ? {} : { ordered }),
				...(numberOfFirstChild === undefined ? {} : { start: numberOfFirstChild }),
				...span,
				// Only an item is put in a list (`outOfList`)
				children: children as ListContent[],
			};
		}
		case 'quotation': {
			return { type: ASTNodeTypes.BlockQuote, ...span, children: children as BlockContent[] };
		}
	}
}

function toBlockNode(
	{ chunks, headingLevel, codeBlock }: ProseBlock,
	ranges: readonly TextRange[],
	spanAt: (start: number, end: number) => NodeSpan,
	spanOf: (nodes: readonly TxtNode[]) => NodeSpan,
): BlockContent {
	const span = spanAt(ranges[0]![0], ranges.at(-1)![1]);
	if (codeBlock) {
		const { language: lang } = codeBlock;
		return { type: ASTNodeTypes.CodeBlock, ...(lang === undefined ? {} : { lang }), value: span.raw, ...span };
	}

	const content = new TreeBuilder<NestedMark, PhrasingContent>((mark, children) =>
		toMarkNode(mark, children, spanOf(children)),
	);
	for (const { from, to, mark, isBreak } of leavesOf(chunks)) {
		const leaf = spanAt(ranges[from]![0], ranges[to]![1]);
		content.add(
			isBreak ? { type: ASTNodeTypes.Break, ...leaf } : { type: ASTNodeTypes.Str, value: leaf.raw, ...leaf },
			mark,
		);
	}
	const children = content.end();
	return headingLevel === undefined
		? { type: ASTNodeTypes.Paragraph, ...span, children }
		: { type: ASTNodeTypes.Header, depth: headingLevel, ...span, children };
}

/** Chunks, by their indexes, that are one node without children. */
type Leaf = {
	readonly from: number;
	readonly to: number;
	readonly mark: MarkLayer | null;
	readonly isBreak: boolean;
};

/**
 * Finds the chunks that are one node. The parts of a text that no element divides in the AST are one, whatever tags the
 * source has between them. A line break is a node of its own.
 */
function leavesOf(chunks: readonly ProseChunk[]): readonly Leaf[] {
	const leaves: Leaf[] = [];
	for (const [i, { mark = null, isBreak = false }] of chunks.entries()) {
		const last = leaves.at(-1);
		if (last && last.mark === mark && !last.isBreak && !isBreak) {
			leaves[leaves.length - 1] = { ...last, to: i };
		} else {
			leaves.push({ from: i, to: i, mark, isBreak });
		}
	}
	return leaves;
}

function toMarkNode(mark: Mark, children: readonly PhrasingContent[], span: NodeSpan): PhrasingContent {
	switch (mark.type) {
		// It has a text in TxtAST, and no nodes
		case 'code': {
			return { type: ASTNodeTypes.Code, value: span.raw, ...span };
		}
		case 'deletion': {
			return { type: ASTNodeTypes.Delete, ...span, children };
		}
		case 'emphasis': {
			return { type: ASTNodeTypes.Emphasis, ...span, children };
		}
		case 'link': {
			const { url, title } = mark;
			return {
				type: ASTNodeTypes.Link,
				url,
				...(title === undefined ? {} : { title }),
				...span,
				// No link is put in a link (`addMark`)
				children: children as StaticPhrasingContent[],
			};
		}
		case 'strong': {
			return { type: ASTNodeTypes.Strong, ...span, children };
		}
	}
}
