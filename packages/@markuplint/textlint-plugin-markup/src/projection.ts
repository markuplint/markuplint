import type { ProseBlock } from './paragraph-writer.js';
import type { Segment, SegmentBlock, TextRange } from './source-map.js';
import type { TxtDocumentNode, TxtNodeLocation } from '@textlint/ast-node-types';

import { ASTNodeTypes } from '@textlint/ast-node-types';

import { LineIndex } from './line-index.js';
import { SourceMap } from './source-map.js';

/** The text that textlint checks in place of the source, and the way back from it. */
export type Projection = {
	readonly text: string;
	/** The AST of `text`: every range and every position in it is one of `text`, none is one of the source */
	readonly ast: TxtDocumentNode;
	readonly map: SourceMap;
};

/** What a text of Markdown has between two paragraphs, for a rule that reads the text around a node. */
const BETWEEN_BLOCKS = '\n\n';

/**
 * Writes the text of the blocks as one text, and makes an AST that has a paragraph for each block.
 *
 * An AST of the source itself is no choice. A rule reads a node by its range (`getSource(node)`), and TxtAST wants
 * `raw` to be what the text has at the range, so the range of a word that a tag stands in the middle of would have the
 * tag in it, and no dictionary has such a word. The text has to be one without the tag, and the AST has to be of that
 * text.
 *
 * @see https://github.com/textlint/textlint/blob/master/docs/txtnode.md
 * @param blocks - The blocks, in the order in which they are read
 * @returns The text, its AST, and the way back to the source
 */
export function project(blocks: readonly ProseBlock[]): Projection {
	const parts: string[] = [];
	const segments: Segment[] = [];
	const paragraphs: TextRange[] = [];
	let offset = 0;

	const write = (part: string): TextRange => {
		const start = offset;
		parts.push(part);
		offset += part.length;
		return [start, offset];
	};

	for (const { chunks, isPartial, isLabel = false, fragment } of blocks) {
		if (offset > 0) {
			write(BETWEEN_BLOCKS);
		}
		const start = offset;
		const block: SegmentBlock = {
			isPartial: isPartial || isLabel,
			...(fragment === undefined ? {} : { fragment }),
		};
		for (const { start: sourceStart, raw, text } of chunks) {
			segments.push({
				range: write(text),
				source: sourceStart === undefined ? null : [sourceStart, sourceStart + raw.length],
				isExact: raw === text,
				block,
			});
		}
		paragraphs.push([start, offset]);
	}

	const text = parts.join('');
	return { text, ast: toAST(text, paragraphs), map: new SourceMap(segments) };
}

function toAST(text: string, paragraphs: readonly TextRange[]): TxtDocumentNode {
	const lines = new LineIndex(text);
	const placeAt = ([start, end]: TextRange) => {
		const loc: TxtNodeLocation = { start: lines.at(start), end: lines.at(end) };
		return { raw: text.slice(start, end), range: [start, end] as const, loc };
	};
	return {
		type: ASTNodeTypes.Document,
		...placeAt([0, text.length]),
		children: paragraphs.map(range => {
			const place = placeAt(range);
			return {
				type: ASTNodeTypes.Paragraph,
				...place,
				children: [{ type: ASTNodeTypes.Str, value: place.raw, ...place }],
			};
		}),
	};
}
