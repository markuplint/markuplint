import type { Parser } from './parser.js';
import type { Code, IgnoreBlock, IgnoreTag, TagNameWithBlock } from './types.js';
import type {
	MLASTAttr,
	MLASTChildNode,
	MLASTElement,
	MLASTElementCloseTag,
	MLASTNodeTreeItem,
	MLASTParentNode,
	MLASTPreprocessorSpecificBlock,
	MLASTSpreadAttr,
	MLASTText,
} from '@markuplint/ml-ast';

import { MASK_CHAR } from './const.js';
import { getPosition } from './get-location.js';
import { ParserError } from './parser-error.js';
import { findTagNamesWithBlocks } from './tag-names-with-blocks.js';

/**
 * Masks the source regions that match the given tag patterns, or that
 * {@link IgnoreTag.findBlocks} gives, so that template expressions do not
 * interfere with HTML tokenization.
 *
 * A block is masked in one of four forms:
 *
 * - In content it is wrapped as a bogus comment (`<!…>`), which the HTML tokenizer takes as one node
 * - In a tag, outside a quoted value, it is the characters of a name or of an unquoted value, as the `>` of a
 *   bogus comment would end the tag there and leave the attributes after it as text; `restoreNode` makes the name of an
 *   attribute that it is in a spread attribute. One that is directly after the name of the tag and is not a part of it
 *   (see `findTagNamesWithBlocks`) has a space for its first character, which ends the name;
 *   one that the name starts with has an `x`, as the name of a tag starts with a letter
 * - In content, when it has no room for the `<!` and the `>` (`{}` of Smarty, a `<%` at the end of the code, a `{`
 *   before a line break, which has to stay), it is white space: the characters for which the tree construction opens
 *   and closes no element where text is not allowed (`<head>{}<title>`, `<table>{}<tr>`)
 * - In the place of an attribute in what only looks like a start tag (`a <b {}</p>`), when it has no room either, its last
 *   character is a `>`: that ends the tag there, as the `>` of a bogus comment does, and the tags after it are not taken
 *   for attributes
 *
 * A block in another one (a tag in a comment of the template language, `{# {% a %} #}`) is a part of the code of the
 * outer one, and no block of its own.
 *
 * Invariant: the masked output must keep exactly the same character count
 * and line breaks as the original source — `restoreNode` and all position
 * reporting depend on offsets and line numbers in the masked code matching
 * the original.
 */
export function ignoreBlock(source: string, tags: readonly IgnoreTag[], maskChar = MASK_CHAR): IgnoreBlock {
	let replaced = source;
	const found: Code[] = [];
	// First every block of every tag is masked as characters of a name, so that no `>` of a block that is
	// masked later ends a tag that is read before it
	for (const tag of tags) {
		const text = tag.findBlocks
			? maskBlocks(tag.findBlocks(source), replaced, maskChar)
			: maskText(tag.start, tag.end, replaced, maskChar);
		replaced = text.replaced;
		for (const block of text.stack) {
			found.push({
				...block,
				type: tag.type,
				...whatItRenders({ ...tag, rendersNothing: tag.rendersNothing?.(block.taggedCode) }),
			});
		}
	}
	const stack: Code[] = [];
	for (const block of found.toSorted((a, b) => a.index - b.index)) {
		const outer = stack.at(-1);
		if (outer && block.index < blockEnd(outer)) {
			continue;
		}
		// The pattern of an outer block was looked for in a code where the inner ones are masked
		const taggedCodeStart = block.index + block.startTag.length;
		const taggedCode = source.slice(taggedCodeStart, taggedCodeStart + block.taggedCode.length);
		stack.push({ ...block, taggedCode });
	}

	const names = findTagNamesWithBlocks(source, stack);
	const tagNames = new Map<number, TagNameWithBlock>();

	// Then one scan of the code tells where each block is. In a start tag, outside a quoted value, a block stands
	// for attributes (`<div <?= $attrs ?>>`) or a part of one (`<div id=<?= $id ?>>`) and stays the characters of
	// a name or an unquoted value; `restoreNode` makes a name that it is in a spread attribute. Anywhere else it is
	// wrapped in `<!` ... `>` (bogus comment syntax) so the HTML tokenizer consumes the masked region as a single
	// bogus comment node instead of interpreting it as text or markup. The slices drop three mask characters to
	// compensate for the three wrapper characters, preserving the total length; a block where they would drop a line
	// break, or that is shorter, takes one of the two other forms.
	// The scan reads the code as it was before this step: a block that becomes a bogus comment is no tag either way
	const scanner = new StartTagScanner(maskChar);
	const pieces: string[] = [];
	let copied = 0;
	// Where the name of the tag that the scan is in ends, when it has a block in it
	let nameEnd = 0;
	for (const block of stack) {
		const end = blockEnd(block);
		const mask = replaced.slice(block.index, end);
		const hasRoom = /^[^\n]{2}[\s\S]*[^\n]$/.test(mask);
		let place = scanner.placeAt(replaced, block.index);
		let wrapped: string | null = null;

		const name = names.get(block.index);
		if (name && (place === 'tag-name' || (place === 'data' && name.start === block.index))) {
			tagNames.set(name.tagStart, name);
			nameEnd = name.end;
			if (name.start === block.index) {
				// A tag starts with a letter
				wrapped = 'x' + mask.slice(1);
			}
			if (name.hasBlock) {
				scanner.enterTagName();
			}
		}
		if (block.index < nameEnd) {
			if (wrapped) {
				pieces.push(replaced.slice(copied, block.index), wrapped);
				copied = end;
			}
			continue;
		}
		const isAfterName = place === 'tag-name';
		if (isAfterName) {
			scanner.leaveTagName();
			place = 'tag';
		}

		if (place === 'tag') {
			if (scanner.closesTag(replaced, end) || scanner.isInUnquotedValue) {
				if (isAfterName) {
					pieces.push(replaced.slice(copied, block.index), ' ' + mask.slice(1));
					copied = end;
				}
				continue;
			}
		} else if (place !== 'data' && !(hasRoom && mask.length > 3)) {
			// In a quoted value: `restoreNode` finds the block by the characters of its mask, and `<!>` has none
			continue;
		}
		if (hasRoom) {
			wrapped = `<!${mask.slice(2, -1)}>`;
		} else if (place === 'tag') {
			// One character of the mask has to be left, by which `restoreNode` finds the block
			wrapped = mask.replace(/(?<=[^\n]\n*)[^\n](?=\n*$)/, '>');
		} else {
			wrapped = mask.replaceAll(/[^\n]/g, ' ');
		}
		pieces.push(replaced.slice(copied, block.index), wrapped);
		copied = end;
	}
	pieces.push(replaced.slice(copied));
	replaced = pieces.join('');

	return {
		source,
		replaced,
		stack,
		maskChar,
		...(tagNames.size > 0 ? { tagNames } : {}),
	};
}

/**
 * Masks the blocks of one pattern. A block is looked for from the end of the one before it, and what a pattern sees
 * when it looks back (a lookbehind, `\b`) is the mask of that block, not its code: in `{a}{b}`, the second `{` is not
 * after a `}`.
 */
function maskText(start: Readonly<RegExp> | string, end: Readonly<RegExp> | string, code: string, maskChar: string) {
	const stack: Omit<Code, 'type'>[] = [];
	const pieces: string[] = [];
	const startPattern = toPattern(start, 'g');
	const endPattern = toPattern(end);
	// Only a pattern that looks back needs the masks put in the code before each search, which copies the code
	const looksBack = /\(\?<[!=]|\\b/i.test(startPattern.source);
	let searched = code;
	let copied = 0;
	let matched: RegExpExecArray | null;
	while ((matched = startPattern.exec(searched))) {
		const { index } = matched;
		const startTag = matched[0];
		if (startTag === '') {
			// A pattern that matches nothing opens no block, and it would be found at the same place for ever
			startPattern.lastIndex += /[uv]/.test(startPattern.flags) && code.codePointAt(index)! >= 0x1_00_00 ? 2 : 1;
			continue;
		}
		const below = code.slice(index + startTag.length);
		const endMatched = endPattern.exec(below);
		const taggedCode = below.slice(0, endMatched?.index);
		const endTag = endMatched?.[0] ?? null;
		const block = { index, startTag, taggedCode, endTag, resolved: false };
		stack.push(block);
		const blockEndOffset = blockEnd(block);
		pieces.push(code.slice(copied, index), maskOf(code.slice(index, blockEndOffset), maskChar));
		copied = blockEndOffset;
		if (looksBack) {
			searched = pieces.join('') + code.slice(copied);
		}
		startPattern.lastIndex = copied;
	}
	pieces.push(code.slice(copied));
	return {
		replaced: pieces.join(''),
		stack,
	};
}

/** Masks the blocks that {@link IgnoreTag.findBlocks} gives. */
function maskBlocks(
	blocks: Iterable<Pick<Code, 'index' | 'startTag' | 'taggedCode' | 'endTag'>>,
	code: string,
	maskChar: string,
): ReturnType<typeof maskText> {
	const stack: ReturnType<typeof maskText>['stack'] = [];
	const pieces: string[] = [];
	let copied = 0;
	for (const { index, startTag, taggedCode, endTag } of blocks) {
		if (index < copied) {
			throw new TypeError(`The block at ${index} starts before the end of the one before it, which is ${copied}`);
		}
		const block = { index, startTag, taggedCode, endTag, resolved: false };
		stack.push(block);
		const end = blockEnd(block);
		pieces.push(code.slice(copied, index), maskOf(code.slice(index, end), maskChar));
		copied = end;
	}
	pieces.push(code.slice(copied));
	return { replaced: pieces.join(''), stack };
}

/** The line breaks stay, as the line numbers are counted from them. */
function maskOf(code: string, maskChar: string): string {
	return code.replaceAll(/[^\n]/g, () => maskChar);
}

export function restoreNode(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	parser: Parser<any, any>,
	nodeList: readonly MLASTNodeTreeItem[],
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	ignoreBlock: IgnoreBlock,
	throwErrorWhenTagHasUnresolved = true,
) {
	const { source, stack, maskChar } = ignoreBlock;

	if (stack.length === 0) {
		return [...nodeList];
	}

	const blocks = new BlockIndex(stack);
	const nodes = new NodeQueue(nodeList);
	const replacements = new Map<string, readonly MLASTChildNode[]>();
	const parentNodes = new Set<MLASTParentNode>();

	for (const tag of stack) {
		const raw = `${tag.startTag}${tag.taggedCode}${tag.endTag ?? ''}`;
		const tagIndexEnd = tag.index + raw.length;

		nodes.skipUntil(tagIndexEnd);
		const node = nodes.findAround(tag.index, tagIndexEnd);

		if (!node) {
			continue;
		}

		const replacementChildNodes: (MLASTText | MLASTPreprocessorSpecificBlock)[] = [];

		if (node.offset === tag.index && endOf(node) === tagIndexEnd) {
			const token = parser.createToken(raw, node.offset, node.line, node.col);

			const psNode: MLASTPreprocessorSpecificBlock = {
				...token,
				type: 'psblock',
				depth: node.depth,
				nodeName: `#ps:${tag.type}`,
				parentNodeUuid: node.parentNode?.uuid ?? null,
				parentNode: node.parentNode,
				childNodes: [],
				blockBehavior: null,
				...whatItRenders(tag),
				isBogus: false,
				isFragment: false, // Whether this block is a fragment depends on the preprocessor directive type, but defaults to false as a safe assumption for ignore-block replacements.
			};

			replacementChildNodes.push(psNode);
		} else if (node.type === 'text') {
			const offset = tag.index - node.offset;
			const above = node.raw.slice(0, offset);
			const below = node.raw.slice(offset + raw.length);

			if (above) {
				const token = parser.createToken(above, node.offset, node.line, node.col);

				const aboveNode: MLASTText = {
					...token,
					nodeName: '#text',
					type: 'text',
					parentNodeUuid: node.parentNode?.uuid ?? null,
					parentNode: node.parentNode,
					depth: node.depth,
				};

				replacementChildNodes.push(aboveNode);
			}

			const { line, col } = getPlaceInNode(node, offset);
			const token = parser.createToken(raw, node.offset + offset, line, col);

			const psNode: MLASTPreprocessorSpecificBlock = {
				...token,
				type: 'psblock',
				depth: node.depth,
				nodeName: `#ps:${tag.type}`,
				parentNodeUuid: node.parentNode?.uuid ?? null,
				parentNode: node.parentNode,
				childNodes: [],
				blockBehavior: null,
				...whatItRenders(tag),
				isBogus: false,
				isFragment: false, // Whether this block is a fragment depends on the preprocessor directive type, but defaults to false as a safe assumption for ignore-block replacements.
			};
			replacementChildNodes.push(psNode);

			if (below) {
				const { line, col } = getPlaceInNode(node, offset + raw.length);
				const token = parser.createToken(below, node.offset + offset + raw.length, line, col);

				const aboveNode: MLASTText = {
					...token,
					nodeName: '#text',
					type: 'text',
					parentNodeUuid: node.parentNode?.uuid ?? null,
					parentNode: node.parentNode,
					depth: node.depth,
				};

				replacementChildNodes.push(aboveNode);
			}
		} else if (node.type === 'comment' || node.type === 'doctype' || node.type === 'invalid') {
			// `<!-- {$a} -->`: the block is a part of the node
			parser.updateRaw(node, source.slice(node.offset, endOf(node)));
			tag.resolved = true;
			if (node.type === 'invalid' && ignoreBlock.tagNames?.get(node.offset)?.hasBlock) {
				Object.assign(node, { kind: 'text' });
			}
		}

		if (replacementChildNodes.length > 0) {
			if (node.type !== 'doctype' && node.parentNode?.childNodes) {
				replacements.set(node.uuid, replacementChildNodes);
				parentNodes.add(node.parentNode);
			}

			nodes.replaceFound(replacementChildNodes);

			tag.resolved = true;
		}
	}

	for (const parentNode of parentNodes) {
		replaceChildren(parentNode, replacements);
	}

	const newNodeList = nodes.toArray();

	for (const node of newNodeList) {
		if (node.type !== 'starttag' && node.type !== 'endtag') {
			continue;
		}
		const blocksInTag = blocks.overlapping(node.offset, endOf(node));
		if (blocksInTag.length === 0) {
			continue;
		}
		restoreTagName(parser, node, ignoreBlock, blocks);
		if (node.type === 'starttag') {
			// A block in the place of a name stands for attributes that the markup does not show, as a spread does
			const attributes = restoreBlocksInNames(parser, node.attributes, ignoreBlock, blocks);
			if (attributes !== node.attributes) {
				Object.assign(node, { attributes });
			}
			for (const attr of node.attributes) {
				if (attr.type === 'spread' || attr.value.raw === '' || !hasIgnoreBlock(attr.value.raw, maskChar)) {
					continue;
				}
				const valueEnd = attr.value.offset + attr.value.raw.length;
				for (const tag of blocks.overlapping(attr.value.offset, valueEnd)) {
					if (tag.index < attr.value.offset || valueEnd < blockEnd(tag)) {
						continue;
					}
					const raw = tag.startTag + tag.taggedCode + (tag.endTag ?? '');
					const offset = tag.index - attr.value.offset;
					const above = attr.value.raw.slice(0, offset);
					const below = attr.value.raw.slice(offset + raw.length);
					parser.updateRaw(attr.value, above + raw + below);
					parser.updateAttr(attr, { isDynamicValue: true });
					tag.resolved = true;
				}

				parser.updateRaw(
					attr,
					attr.name.raw +
						attr.spacesBeforeEqual.raw +
						attr.equal.raw +
						attr.spacesAfterEqual.raw +
						attr.startQuote.raw +
						attr.value.raw +
						attr.endQuote.raw,
				);
			}
			// What ends the tag is the last character of the mask of a block, when the source does not close the tag
			if (blockEnd(blocksInTag.at(-1)!) === endOf(node)) {
				Object.assign(node, { tagCloseChar: '' });
			}
		} else {
			// What an end tag has after its name is dropped
			for (const tag of blocksInTag) {
				tag.resolved = true;
			}
		}
		parser.updateRaw(node, source.slice(node.offset, endOf(node)));
	}

	if (throwErrorWhenTagHasUnresolved) {
		for (const tag of stack) {
			if (!tag.resolved) {
				const { line, column } = getPosition(source, tag.index);
				throw new ParserError('Parsing failed. Unsupported syntax detected', {
					line,
					col: column,
					raw: tag.startTag + tag.taggedCode + (tag.endTag ?? ''),
				});
			}
		}
	}

	return newNodeList;
}

/**
 * Puts the source back in the name of a tag that a block is in or directly after. A block that is directly after it stands
 * for attributes. An element whose name has a block in it is one that the markup does not tell, as a component is.
 *
 * @param parser - The parser
 * @param node - A tag that has a block in it
 * @param ignoreBlock - The masked blocks
 * @param blocks - The same blocks, found by the range that they are in
 */
function restoreTagName(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	parser: Parser<any, any>,
	node: MLASTElement | MLASTElementCloseTag,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	{ source, tagNames, tagsOfStatements }: IgnoreBlock,
	blocks: BlockIndex,
) {
	const name = tagNames?.get(node.offset);
	if (!name) {
		return;
	}
	const writtenName = source.slice(name.start, name.end);
	// A name that has a block in it is not one that the HTML parser changes
	const isRenamed = node.type === 'starttag' && node.renamedFrom !== undefined;
	Object.assign(node, isRenamed ? { renamedFrom: writtenName } : { nodeName: writtenName, renamedFrom: undefined });
	for (const tag of blocks.overlapping(name.start, name.end)) {
		tag.resolved = true;
	}
	if (node.type === 'endtag') {
		return;
	}
	if (name.hasBlock) {
		Object.assign(node, { elementType: 'authored', partialName: name.literal });
	}
	// A line break in the block of a name ends the name for the tokenizer, which takes what is after it for attributes
	const attributes = node.attributes.filter(attr => attr.offset >= name.end);
	const after = blocks.overlapping(name.end, name.end + 1)[0];
	if (after && !attributes.some(attr => attr.offset < blockEnd(after))) {
		// The mask of the block is what ends a tag that the source does not close, and it is read as a part of the name
		after.resolved = true;
		if (!rendersNothing(after, tagsOfStatements)) {
			const raw = source.slice(after.index, blockEnd(after));
			const { line, column } = getPosition(source, after.index);
			const spread: MLASTSpreadAttr = {
				...parser.createToken(raw, after.index, line, column),
				type: 'spread',
				nodeName: '#spread',
			};
			attributes.unshift(spread);
		}
	}
	Object.assign(node, { attributes });
}

/**
 * The attributes with the blocks of the template language in the place of a name restored: a block that gives
 * the element attributes, or a name, that the markup does not show is a spread attribute, and one that renders nothing
 * ({@link rendersNothing}) is no attribute. The attributes that one block covers (a block that has
 * a line break in it is two names to the tokenizer) are one. The blocks are resolved.
 *
 * @param parser - The parser
 * @param attributes - The attributes of a start tag
 * @param ignoreBlock - The masked blocks
 * @param blocksOfCode - The same blocks, found by the range that they are in
 * @returns The attributes, or the same array when no name has a block
 */
function restoreBlocksInNames(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	parser: Parser<any, any>,
	attributes: readonly MLASTAttr[],
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	ignoreBlock: IgnoreBlock,
	blocksOfCode: BlockIndex,
): readonly MLASTAttr[] {
	const end = (attr: MLASTAttr) => attr.offset + attr.raw.length;
	const blocksOf = (attr: MLASTAttr) => blocksOfCode.overlapping(attr.offset, end(attr));

	if (!attributes.some(attr => attr.type !== 'spread' && hasIgnoreBlock(attr.name.raw, ignoreBlock.maskChar))) {
		return attributes;
	}

	const result: MLASTAttr[] = [];
	let index = 0;
	while (index < attributes.length) {
		const attr = attributes[index]!;
		// A block in an unquoted value that has a line break in it is the rest of the value, which the tokenizer
		// took for names: the value holds the whole block
		if (
			attr.type !== 'spread' &&
			attr.startQuote.raw === '' &&
			hasIgnoreBlock(attr.value.raw, ignoreBlock.maskChar) &&
			!hasIgnoreBlock(attr.name.raw, ignoreBlock.maskChar)
		) {
			const valueEnd = Math.max(end(attr), ...blocksOf(attr).map(blockEnd));
			let next = index + 1;
			while (next < attributes.length && attributes[next]!.offset < valueEnd) {
				next++;
			}
			if (next > index + 1) {
				const raw = ignoreBlock.replaced.slice(attr.offset, valueEnd);
				result.push({
					...attr,
					raw,
					value: { ...attr.value, raw: ignoreBlock.replaced.slice(attr.value.offset, valueEnd) },
				});
				index = next;
				continue;
			}
		}
		if (attr.type === 'spread' || !hasIgnoreBlock(attr.name.raw, ignoreBlock.maskChar)) {
			result.push(attr);
			index++;
			continue;
		}
		// The attributes that the blocks of this one reach
		const group: MLASTAttr[] = [attr];
		let blocks = blocksOf(attr);
		let groupEnd = Math.max(end(attr), ...blocks.map(blockEnd));
		while (index + group.length < attributes.length && attributes[index + group.length]!.offset < groupEnd) {
			const next = attributes[index + group.length]!;
			group.push(next);
			blocks = [...new Set([...blocks, ...blocksOf(next)])];
			groupEnd = Math.max(groupEnd, end(next), ...blocks.map(blockEnd));
		}
		index += group.length;
		for (const tag of blocks) {
			tag.resolved = true;
		}
		// A block that is directly after the name of the tag has a space for the first character of its mask
		const groupStart = Math.min(attr.offset, ...blocks.map(tag => tag.index));
		const raw = ignoreBlock.source.slice(groupStart, groupEnd);
		let rest = raw;
		for (const tag of blocks) {
			rest = rest.replace(tag.startTag + tag.taggedCode + (tag.endTag ?? ''), '');
		}
		if (
			blocks.length > 0 &&
			blocks.every(tag => rendersNothing(tag, ignoreBlock.tagsOfStatements)) &&
			rest.trim() === ''
		) {
			continue;
		}
		const { line, column } =
			groupStart === attr.offset
				? { line: attr.line, column: attr.col }
				: getPosition(ignoreBlock.source, groupStart);
		const spread: MLASTSpreadAttr = {
			...parser.createToken(raw, groupStart, line, column),
			type: 'spread',
			nodeName: '#spread',
		};
		result.push(spread);
	}
	return result;
}

/**
 * Whether the block is a comment of the template language, a code that renders nothing or the tag of a statement that is
 * read. None of them renders anything, so in a tag it is no attribute.
 */
function rendersNothing(block: Code, tagsOfStatements: IgnoreBlock['tagsOfStatements']) {
	return block.type.endsWith('-comment') || !!block.rendersNothing || (tagsOfStatements?.has(block.index) ?? false);
}

/**
 * Tells whether a position of a code is in content, in a tag or in a quoted value of an attribute, read as the
 * tokenizer of HTML reads tags: a `<` or a `</`, and a letter, open a tag, which a `>` closes outside quotes. A comment, a bogus comment
 * (`<!…>`, `<?…>`) and the content of `script` and `style` are skipped. The content of the other elements of raw text
 * and of escapable raw text (`textarea`, `title`, `xmp`, `iframe`, `noembed`, `noframes`) is not: a `<` and a letter
 * in it are taken for a tag (see {@link StartTagScanner.closesTag}, which keeps a block there a bogus comment when no `>` closes it).
 * What a block in the name of a tag is (`<h<?= $a ?>>`, `<div<?= $a ?>>`) is told to it, as the source around the tag
 * tells it (see `findTagNamesWithBlocks`).
 *
 * It scans a code once: each call goes on from where the one before stopped, as the blocks are asked about in the
 * order of the code, and what is before the position does not change after it is asked about.
 *
 * @see https://html.spec.whatwg.org/multipage/parsing.html#tag-open-state
 */
class StartTagScanner {
	#pos = 0;
	#state: 'data' | 'tag-name' | 'tag' | 'dq' | 'sq' | 'comment' | 'bogus' | 'raw-text' = 'data';
	readonly #maskChar: string;
	#rawTextEnd = '';
	#lastInTag = '';
	#isInUnquotedValue = false;
	/** The last answer of {@link StartTagScanner.closesTag}, and the offset of the character that gave it */
	#closing = { until: -1, closes: false };

	/**
	 * @param maskChar - The character that the blocks are masked with
	 */
	constructor(maskChar: string) {
		this.#maskChar = maskChar;
	}

	/** Whether the position that `placeAt` was asked about last is in an unquoted value of an attribute, or where one starts */
	get isInUnquotedValue() {
		return this.#state === 'tag' && (this.#isInUnquotedValue || this.#lastInTag === '=');
	}

	/** The block at the position starts a tag, or goes on with the name of one. */
	enterTagName() {
		this.#rawTextEnd = '';
		this.#state = 'tag-name';
	}

	/** The block at the position is not a part of the name before it. */
	leaveTagName() {
		this.#enterTag();
	}

	#enterTag() {
		this.#state = 'tag';
		this.#lastInTag = '';
		this.#isInUnquotedValue = false;
	}

	/**
	 * @param code - The code; the part before the position the call before was given does not change
	 * @param position - The offset of a block, not before the one of the call before
	 * @returns Where the position is: `data` is content, `tag-name` is the name of a tag, `tag` is the place of an
	 *   attribute, and `dq` and `sq` are a quoted value
	 */
	placeAt(code: string, position: number) {
		let i = this.#pos;
		while (i < position) {
			const char = code[i]!;
			switch (this.#state) {
				case 'data': {
					if (code.startsWith('<!--', i)) {
						this.#state = 'comment';
						i += 4;
						continue;
					}
					if (char === '<' && (code[i + 1] === '!' || code[i + 1] === '?')) {
						this.#state = 'bogus';
						i += 2;
						continue;
					}
					if (char === '<' && /[A-Z]/i.test(code[i + 1] ?? '')) {
						const written =
							/^[A-Z][^\t\n\f\r />]*/i.exec(code.slice(i + 1, i + 65))?.[0].toLowerCase() ?? '';
						const name = written.split(this.#maskChar, 1)[0];
						this.#rawTextEnd = name === 'script' || name === 'style' ? `</${name}` : '';
						this.#state = 'tag-name';
						i++;
						continue;
					}
					if (char === '<' && code[i + 1] === '/' && /[A-Z]/i.test(code[i + 2] ?? '')) {
						this.#rawTextEnd = '';
						this.#state = 'tag-name';
						i += 2;
						continue;
					}
					break;
				}
				case 'tag-name': {
					if (/[\t\n\f\r /]/.test(char)) {
						this.#enterTag();
					} else if (char === '>') {
						this.#state = this.#rawTextEnd ? 'raw-text' : 'data';
					}
					break;
				}
				case 'tag': {
					if (char === '>') {
						this.#state = this.#rawTextEnd ? 'raw-text' : 'data';
					} else if ((char === '"' || char === "'") && this.#lastInTag === '=') {
						this.#state = char === '"' ? 'dq' : 'sq';
					} else if (/[\t\n\f\r ]/.test(char)) {
						this.#isInUnquotedValue = false;
					} else if (this.#lastInTag === '=') {
						this.#isInUnquotedValue = true;
					}
					if (!/[\t\n\f\r ]/.test(char)) {
						this.#lastInTag = char;
					}
					break;
				}
				case 'dq':
				case 'sq': {
					if (char === (this.#state === 'dq' ? '"' : "'")) {
						this.#state = 'tag';
						this.#lastInTag = char;
					}
					break;
				}
				case 'comment': {
					if (code.startsWith('-->', i)) {
						this.#state = 'data';
						i += 3;
						continue;
					}
					break;
				}
				case 'bogus': {
					if (char === '>') {
						this.#state = 'data';
					}
					break;
				}
				case 'raw-text': {
					if (char === '<' && code.slice(i, i + this.#rawTextEnd.length).toLowerCase() === this.#rawTextEnd) {
						this.#state = 'tag-name';
						this.#rawTextEnd = '';
						i += 2;
						continue;
					}
					break;
				}
			}
			i++;
		}
		this.#pos = Math.max(i, this.#pos);
		return this.#state;
	}

	/**
	 * Whether a `>` closes the start tag after a position before another tag opens: a block in what only looks like a
	 * tag (`<p>a<b <?= $a ?></p>`, a `<` and a letter in text) is left a bogus comment, as it was.
	 *
	 * The answer is the same for every block up to the character that gives it, so a tag of many blocks is read once.
	 *
	 * @param code - The masked code, the same one in each call
	 * @param from - The offset after a block that is in the place of an attribute or in the name of the tag, not before
	 *   the one of the call before
	 * @returns `true` if the tag closes
	 */
	closesTag(code: string, from: number): boolean {
		if (from <= this.#closing.until) {
			return this.#closing.closes;
		}
		let quote: '"' | "'" | null = null;
		let last = '';
		let i = from;
		for (; i < code.length; i++) {
			const char = code[i]!;
			if (quote) {
				if (char === quote) {
					quote = null;
					last = char;
				}
				continue;
			}
			if (char === '>' || char === '<') {
				break;
			}
			if ((char === '"' || char === "'") && last === '=') {
				quote = char;
			}
			if (!/[\t\n\f\r ]/.test(char)) {
				last = char;
			}
		}
		this.#closing = { until: i, closes: code[i] === '>' };
		return this.#closing.closes;
	}
}

/** The blocks of a code, found by a range without a look at each of them. No block overlaps another one. */
export class BlockIndex {
	readonly #blocks: readonly Code[];

	/**
	 * @param blocks - The blocks in the order of the code
	 */
	constructor(blocks: readonly Code[]) {
		this.#blocks = blocks;
	}

	/** The blocks that have a character in the range, in the order of the code */
	overlapping(start: number, end: number): Code[] {
		let low = 0;
		let high = this.#blocks.length;
		while (low < high) {
			const middle = Math.floor((low + high) / 2);
			if (blockEnd(this.#blocks[middle]!) <= start) {
				low = middle + 1;
			} else {
				high = middle;
			}
		}
		const found: Code[] = [];
		for (let i = low; i < this.#blocks.length && this.#blocks[i]!.index < end; i++) {
			found.push(this.#blocks[i]!);
		}
		return found;
	}
}

/**
 * The nodes of a list, looked through once while the blocks are put back in the order of the code: a node that ends
 * before every block that is left is not looked at again.
 */
class NodeQueue {
	readonly #skipped: MLASTNodeTreeItem[] = [];
	/** The nodes that a block may be in, the first one last, so that the nodes there are replaced without a shift */
	readonly #rest: MLASTNodeTreeItem[];
	readonly #isSorted: boolean;
	#found = -1;

	constructor(nodeList: readonly MLASTNodeTreeItem[]) {
		this.#rest = nodeList.toReversed();
		this.#isSorted = nodeList.every((node, i) => i === 0 || nodeList[i - 1]!.offset <= node.offset);
	}

	/** Leaves the nodes at the front that end before the offset. */
	skipUntil(offset: number) {
		while (this.#rest.length > 0 && endOf(this.#rest.at(-1)!) < offset) {
			this.#skipped.push(this.#rest.pop()!);
		}
	}

	/** The first node that has the whole range in it */
	findAround(start: number, end: number): MLASTNodeTreeItem | null {
		for (let i = this.#rest.length - 1; i >= 0; i--) {
			const node = this.#rest[i]!;
			if (node.offset > start) {
				if (this.#isSorted) {
					break;
				}
				continue;
			}
			if (endOf(node) >= end) {
				this.#found = i;
				return node;
			}
		}
		return null;
	}

	/** Puts nodes in the place of the one that was found last. */
	replaceFound(nodes: readonly MLASTNodeTreeItem[]) {
		this.#rest.splice(this.#found, 1, ...nodes.toReversed());
	}

	toArray(): MLASTNodeTreeItem[] {
		return [...this.#skipped, ...this.#rest.toReversed()];
	}
}

/**
 * Puts the replacements in the place of the children of a node. A replacement may be replaced as well: the text after a
 * block has the next block in it.
 */
function replaceChildren(
	parentNode: MLASTParentNode,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	replacements: ReadonlyMap<string, readonly MLASTChildNode[]>,
) {
	const childNodes: MLASTChildNode[] = [];
	const rest = parentNode.childNodes.toReversed();
	let child: MLASTChildNode | undefined;
	while ((child = rest.pop())) {
		const replacement = replacements.get(child.uuid);
		if (replacement) {
			rest.push(...replacement.toReversed());
		} else {
			childNodes.push(child);
		}
	}
	Object.assign(parentNode, { childNodes });
}

/** The line and the column of an offset in the raw of a node; the column of the node counts only on its first line. */
function getPlaceInNode(node: MLASTNodeTreeItem, offset: number) {
	const { line, column } = getPosition(node.raw, offset);
	return { line: node.line + line - 1, col: line === 1 ? node.col + column - 1 : column };
}

function endOf(node: MLASTNodeTreeItem) {
	return node.offset + node.raw.length;
}

function blockEnd(block: Omit<Code, 'type'>) {
	return block.index + block.startTag.length + block.taggedCode.length + (block.endTag ?? '').length;
}

/** The pattern without the options that carry a state from one match to the next, and with the ones given. */
function toPattern(pattern: Readonly<RegExp> | string, flags = '') {
	if (typeof pattern === 'string') {
		return new RegExp(escapeRegExpForStr(pattern), flags);
	}
	return new RegExp(pattern.source, pattern.flags.replaceAll(/[gy]/g, '') + flags);
}

function hasIgnoreBlock(textContent: string, maskChar: string) {
	return textContent.includes(maskChar);
}

function escapeRegExpForStr(str: string) {
	return str.replaceAll(/[!$()*+./:=?[\\\]^{|}]/g, '\\$&');
}

/** What is known of the output of a block, for the parts that are */
function whatItRenders({
	renderedText,
	rendersUnknownElement,
	rendersNothing,
}: Pick<Code, 'renderedText' | 'rendersUnknownElement' | 'rendersNothing'>) {
	return {
		...(renderedText ? { renderedText } : {}),
		...(rendersUnknownElement === undefined ? {} : { rendersUnknownElement }),
		...(rendersNothing ? { renderedText: [], rendersNothing } : {}),
	};
}
