import type { Code, TagNameWithBlock } from './types.js';

import { isElementName } from './element-names.js';

/** A part of what is written from the start of a name to the next white space, solidus or `>`: characters or a block */
type Piece = {
	readonly end: number;
	/** What two names are compared by: how a block is spaced makes no difference */
	readonly key: string;
	readonly isBlock: boolean;
};

type WrittenName = {
	readonly tagStart: number;
	readonly isEndTag: boolean;
	readonly start: number;
	/** The offset of the first block of it */
	readonly firstBlock: number;
	readonly pieces: Piece[];
};

/**
 * Finds how far the name of a tag goes that a block of a template language is in or directly after. The block may be a part of
 * the name (`<h<%= level %>>`) or give the element its attributes (`<li<?php if ($a): ?> class="a"<?php endif; ?>>`),
 * which only what is around it tells:
 *
 * 1. The longest name that an end tag of the source repeats is the name: `</li>` after `<li<?php … ?>>`, `</{{ tag }}>`
 *    after `<{{ tag }}{{ attributes }}>`.
 * 2. Without one, what is before the first block is the name when it is that of an element: `<input<%= d %>>` and
 *    `<body<?php body_class(); ?>>`, the end tag of which may be in another file.
 * 3. Else the whole is the name (`<h<%= level %>>`), and what starts with a block is no tag (`a <{{ b }}` in a text).
 *
 * An end tag goes as far as the name of a start tag does.
 *
 * @param source - The source
 * @param blocks - The blocks in it, in the order of the source
 * @returns The names, by the offset of the first block of each
 */
export function findTagNamesWithBlocks(source: string, blocks: readonly Code[]): ReadonlyMap<number, TagNameWithBlock> {
	const written = findWrittenNames(source, blocks);
	const names = new Map<number, TagNameWithBlock>();
	if (written.length === 0) {
		return names;
	}

	const plainTags = new Set(
		Array.from(source.matchAll(/<\/?[^\t\n\f\r <>/]+(?=[\s/>])/g), ([tag]) => tag.toLowerCase()),
	);

	const endTagKeys = new Set(written.filter(name => name.isEndTag).map(name => keyOf(name.pieces)));
	const startTagKeys = new Set<string>();

	const decide = (name: WrittenName, hasTag: (pieces: readonly Piece[]) => boolean) => {
		const { pieces, tagStart, isEndTag, start, firstBlock } = name;
		const literal = pieces[0]!.isBlock ? null : pieces[0]!;
		let length = pieces.length;
		while (length > 0 && !hasTag(pieces.slice(0, length))) {
			length--;
		}
		if (length === 0) {
			if (!literal) {
				return;
			}
			length = isElementName(literal.key) ? 1 : pieces.length;
		}
		const chosen = pieces.slice(0, length);
		names.set(firstBlock, {
			tagStart,
			isEndTag,
			start,
			end: chosen.at(-1)!.end,
			hasBlock: chosen.some(piece => piece.isBlock),
			literal: literal?.key ?? '',
			key: keyOf(chosen),
		});
		if (!isEndTag) {
			startTagKeys.add(keyOf(chosen));
		}
	};

	for (const name of written) {
		if (!name.isEndTag) {
			decide(name, pieces =>
				pieces.length === 1 && !pieces[0]!.isBlock
					? plainTags.has(`</${pieces[0]!.key}`)
					: endTagKeys.has(keyOf(pieces)),
			);
		}
	}
	for (const name of written) {
		if (name.isEndTag) {
			decide(
				name,
				pieces =>
					startTagKeys.has(keyOf(pieces)) ||
					(pieces.length === 1 && !pieces[0]!.isBlock && plainTags.has(`<${pieces[0]!.key}`)),
			);
		}
	}
	return names;
}

/**
 * @param source - The source
 * @param blocks - The blocks in it, in the order of the source
 * @returns What is written after each `<` and `</` that a block follows with nothing but characters of a name between
 */
function findWrittenNames(source: string, blocks: readonly Code[]): readonly WrittenName[] {
	const written: WrittenName[] = [];
	// The name that the block before is in, when no character has ended it yet
	let open: WrittenName | null = null;
	let previousEnd = 0;
	for (const block of blocks) {
		let start = block.index;
		while (start > previousEnd && !/[\t\n\f\r <>/]/.test(source[start - 1]!)) {
			start--;
		}
		const isAfterPrevious: boolean = start === previousEnd;
		if (!isAfterPrevious || !open) {
			const isEndTag = source[start - 1] === '/' && source[start - 2] === '<' && start - 2 >= previousEnd;
			const isStartTag = source[start - 1] === '<' && start - 1 >= previousEnd;
			open =
				(isEndTag || isStartTag) && (start === block.index || /[a-z]/i.test(source[start]!))
					? { tagStart: start - (isEndTag ? 2 : 1), isEndTag, start, firstBlock: block.index, pieces: [] }
					: null;
			if (open) {
				written.push(open);
			}
		}
		const blockEnd = block.index + block.startTag.length + block.taggedCode.length + (block.endTag ?? '').length;
		if (open) {
			if (start < block.index) {
				open.pieces.push(toPiece(source, start, block.index, false));
			}
			open.pieces.push(toPiece(source, block.index, blockEnd, true));
		}
		previousEnd = blockEnd;
	}
	// The characters after the last block of a name (`<<%= prefix %>-item>`)
	for (const { pieces } of written) {
		const { end } = pieces.at(-1)!;
		const rest = /^[^\t\n\f\r <>/]+/.exec(source.slice(end, end + 256))?.[0];
		if (rest) {
			pieces.push(toPiece(source, end, end + rest.length, false));
		}
	}
	return written;
}

function toPiece(source: string, start: number, end: number, isBlock: boolean): Piece {
	const code = source.slice(start, end);
	return { end, isBlock, key: isBlock ? code.replaceAll(/\s+/g, '') : code.toLowerCase() };
}

function keyOf(pieces: readonly Piece[]) {
	return pieces.map(piece => piece.key).join(' ');
}
