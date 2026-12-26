import type lexer from 'pug-lexer';
// @ts-ignore
import { Parser } from 'pug-parser';

import { getOffsetFromLineAndCol } from '../utils/get-offset-from-line-and-col.js';
import { PugSource } from './pug-source.js';
import { readTokens, runParser } from './syntax-error.js';
import { getTextPieces } from './text-pieces.js';
import { TokenQueue } from './token-queue.js';
import type { TextPiece } from './text-pieces.js';
import type {
	AdditionalASTData,
	ASTAttr,
	ASTBlock,
	ASTBlockComment,
	ASTCase,
	ASTCode,
	ASTComment,
	ASTConditional,
	ASTDoctype,
	ASTEach,
	ASTEachElse,
	ASTEachOf,
	ASTExtends,
	ASTFileReference,
	ASTFilter,
	ASTInclude,
	ASTIncludeFilter,
	ASTInterpolatedTag,
	ASTMixin,
	ASTMixinBlock,
	ASTNamedBlock,
	ASTNode,
	ASTRawInclude,
	ASTTag,
	ASTText,
	ASTWhen,
	ASTWhile,
	ASTYieldBlock,
	PugAST,
} from '../types.js';

/** The AST of a Pug code, and what the AST does not have */
export type ParsedPug = {
	readonly ast: ASTBlock;
	/** What Pug outputs for each text of the AST */
	readonly texts: ReadonlyMap<ASTText, readonly TextPiece[]>;
	/** The white space that Pug outputs before a node and that is no text of the AST: the one in `#{a} #{b}` */
	readonly whiteSpaces: ReadonlyMap<ASTNode, readonly TextPiece[]>;
};

export function pugParse(pug: string, useOffset = false) {
	return parsePug(pug, useOffset).ast;
}

/**
 * Reads a Pug code into the AST that the parser makes the nodes from, with what Pug outputs for the texts.
 *
 * @param pug - The code
 * @param useOffset - Whether the code is a part of another one, whose indentation it is written with
 * @returns The AST and the texts
 */
export function parsePug(pug: string, useOffset = false): ParsedPug {
	let lexOrigin = readTokens(pug);

	/**
	 * Exclude indent and outdent tokens when offset is received to avoid indentation errors:
	 * a sub-template parsed at a non-zero offset (e.g. tag interpolation content) inherits
	 * its indentation context from the parent template, so its own indent/outdent tokens
	 * are spurious.
	 */
	if (useOffset) {
		const newLexOrigin: lexer.Token[] = [];
		for (const token of lexOrigin) {
			if (token.type === 'indent' || token.type === 'outdent') {
				continue;
			}
			newLexOrigin.push(token);
		}
		lexOrigin = newLexOrigin;
	}

	// pug-parser mutates the tokens it consumes, so clone them first to keep
	// an independent reference for correlating AST nodes with lexer tokens afterwards.
	const lex: lexer.Token[] = structuredClone(lexOrigin);
	const originAst = parseTokens(lexOrigin);
	const source = new PugSource(pug, lex);
	const ast = optimizeAST(originAst, source);
	return { ast, texts: source.texts, whiteSpaces: source.whiteSpaces };
}

/**
 * What the default function of pug-parser does, with a `TokenQueue` as the stream of the tokens. `tokens` is a property
 * that pug-parser does not document: `token-queue.spec.ts` compares the result with the one of the default function.
 *
 * @see https://github.com/pugjs/pug/blob/master/packages/pug-parser/index.js#parse
 */
function parseTokens(tokens: readonly lexer.Token[]): PugAST.Block {
	const parser = new Parser(tokens);
	const queue = new TokenQueue(tokens);
	parser.tokens = queue;
	const ast = runParser(
		() => parser.parse(),
		() => queue.last ?? queue.peek(),
	);
	// The keys whose value is `undefined` (`filename`) are to be dropped
	// eslint-disable-next-line unicorn/prefer-structured-clone
	return JSON.parse(JSON.stringify(ast));
}

/**
 * Joins the texts that follow one another. White space at the start and at the end of a text is a part of it in a block of
 * text (`p.`) only: elsewhere it is what `|` alone on a line, or the space between two interpolations, gives.
 */
function mergeTextNodes(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	nodes: readonly ASTNode[],
	source: PugSource,
): readonly ASTNode[] {
	const mergedNodes: ASTNode[] = [];
	let texts: ASTText[] = [];
	let whiteSpace: readonly TextPiece[] = [];
	const push = (node: ASTNode) => {
		if (whiteSpace.length > 0) {
			source.whiteSpaces.set(node, whiteSpace);
			whiteSpace = [];
		}
		mergedNodes.push(node);
	};
	const flush = () => {
		const piecesOf = (parts: readonly ASTText[]) => parts.flatMap(text => source.texts.get(text)!);
		const isContent = (text: ASTText) =>
			source.texts.get(text)!.some(piece => (piece.inTextBlock ? piece.text : piece.text.trim()) !== '');
		const start = texts.findIndex(isContent);
		if (start === -1) {
			whiteSpace = piecesOf(texts);
		} else {
			const end = texts.findLastIndex(isContent) + 1;
			whiteSpace = piecesOf(texts.slice(0, start));
			push(
				end - start === 1
					? texts[start]!
					: createTextNode({ val: texts[start]!.val }, piecesOf(texts.slice(start, end)), source),
			);
			whiteSpace = piecesOf(texts.slice(end));
		}
		texts = [];
	};
	for (const node of nodes) {
		if (node.type === 'Text') {
			texts.push(node);
			continue;
		}
		flush();
		push(node);
	}
	flush();
	return mergedNodes;
}

function createTextNode(
	props: Pick<ASTText, 'val' | 'filename'>,
	pieces: readonly TextPiece[],
	source: PugSource,
): ASTText {
	const { offset } = pieces[0]!;
	const { endOffset } = pieces.at(-1)!;
	const { line: endLine, column: endColumn } = source.placeOf(endOffset);
	const node: ASTText = {
		type: 'Text',
		raw: source.code.slice(offset, endOffset),
		...props,
		offset,
		endOffset,
		...source.placeOf(offset),
		endLine,
		endColumn,
	};
	source.texts.set(node, pieces);
	return node;
}

/**
 * The text of the last block of text of the code (`p.`) has the line break before it, when the block has two lines or
 * more. Pug does not output it.
 */
function getLineBreakBeforeTextBlock(first: TextPiece, source: PugSource): TextPiece | null {
	if (!source.pipelessText || !first.inTextBlock) {
		return null;
	}
	const { start, end } = source.pipelessText;
	const { line } = source.placeOf(first.offset);
	const token = source.nextOf(start);
	if (
		!token ||
		source.rangeOf(token).offset !== first.offset ||
		line <= start.loc.start.line ||
		end.loc.start.line <= line
	) {
		return null;
	}
	const offset = getOffsetFromLineAndCol(source.code, start.loc.start.line, start.loc.start.column);
	return { text: source.code.slice(offset, first.offset), offset, endOffset: first.offset, inTextBlock: true };
}

function optimizeAST(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	originalAST: PugAST.Block | null,
	source: PugSource,
): ASTBlock {
	const nodes: ASTNode[] = [];

	if (!originalAST) {
		return {
			type: 'Block',
			nodes: [],
			line: 0,
		};
	}

	for (const node of originalAST.nodes) {
		// That of HTML in `#[…]` has no column, and there is no token where it is
		if (node.type === 'Block') {
			nodes.push(...optimizeAST(node, source).nodes);
			continue;
		}

		const line = node.line;
		const column = node.column ?? 0;
		const offset = source.offsetOf(line, column);

		const { endLine, endColumn, endOffset } = getLocationFromToken(offset, line, column, source);
		const raw = source.code.slice(offset, endOffset);

		switch (node.type) {
			case 'Tag': {
				const attrs = getAttrs(node.attrs, source);

				const { endOffset, endLine, endColumn } = getEndAttributeLocation(
					node.name,
					offset,
					line,
					column,
					source,
				);

				const raw = source.code.slice(offset, endOffset);
				const block = optimizeAST(node.block, source);

				const tagNode: ASTTag = {
					type: 'Tag',
					name: node.name,
					raw,
					offset,
					endOffset,
					line,
					endLine,
					column,
					endColumn,
					block,
					attrs,
					attributeBlocks: node.attributeBlocks ?? [],
					selfClosing: node.selfClosing,
					isInline: node.isInline,
					filename: node.filename ?? null,
				};

				nodes.push(tagNode);
				continue;
			}
			case 'Conditional': {
				nodes.push(...getBranches(node, source));
				continue;
			}
			case 'Each': {
				const eachNode: ASTEach = {
					type: node.type,
					val: node.val,
					obj: node.obj,
					key: node.key,
					raw,
					offset,
					endOffset,
					line,
					endLine,
					column,
					endColumn,
					block: optimizeAST(node.block, source),
					filename: node.filename ?? null,
				};
				nodes.push(eachNode);

				const elseToken = node.alternate && findElse(node.alternate, source);
				if (node.alternate && elseToken) {
					const elseNode: ASTEachElse = {
						type: 'EachElse',
						...getPlaceOfToken(elseToken, source),
						block: optimizeAST(node.alternate, source),
						filename: node.filename ?? null,
					};
					nodes.push(elseNode);
				}
				continue;
			}
			case 'EachOf':
			case 'While': {
				const loopNode: ASTEachOf | ASTWhile = {
					...node,
					raw,
					offset,
					endOffset,
					line,
					endLine,
					column,
					endColumn,
					block: optimizeAST(node.block, source),
					filename: node.filename ?? null,
				};
				nodes.push(loopNode);
				continue;
			}
			case 'Include': {
				const block = optimizeAST(node.block, source);

				const includeNode: ASTInclude = {
					type: node.type,
					file: node.file,
					raw,
					offset,
					endOffset,
					line,
					endLine,
					column,
					endColumn,
					block,
					filename: node.filename ?? null,
				};

				nodes.push(includeNode);
				continue;
			}
			case 'RawInclude': {
				const includeNode: ASTRawInclude = {
					type: node.type,
					file: node.file,
					raw,
					offset,
					endOffset,
					line,
					endLine,
					column,
					endColumn,
					filters: node.filters,
					filename: node.filename ?? null,
				};

				nodes.push(includeNode);
				continue;
			}
			case 'Mixin': {
				// The arguments (`args`) are JavaScript. The attributes of a call are written after them, as those of a tag are.
				// A definition has none.
				const attrs = node.call ? getAttrs(node.attrs, source) : [];

				const { endLine, endColumn, endOffset } = node.call
					? getEndAttributeLocation(`+${node.name}`, offset, line, column, source)
					: getLocationFromToken(offset, line, column, source, ['mixin']);
				const raw = source.code.slice(offset, endOffset);

				const block = node.block && optimizeAST(node.block, source);

				const mixinNode: ASTMixin = {
					type: 'Mixin',
					name: node.name,
					args: node.args,
					call: node.call,
					raw,
					offset,
					endOffset,
					line,
					endLine,
					column,
					endColumn,
					block,
					attrs,
					attributeBlocks: node.attributeBlocks ?? [],
					filename: node.filename ?? null,
				};

				nodes.push(mixinNode);
				continue;
			}
			case 'MixinBlock': {
				const mixinNode: ASTMixinBlock = {
					type: 'MixinBlock',
					raw,
					offset,
					endOffset,
					line,
					endLine,
					column,
					endColumn,
					filename: node.filename ?? null,
				};

				nodes.push(mixinNode);
				continue;
			}
			case 'NamedBlock': {
				const namedBlockNode: ASTNamedBlock = {
					...node,
					nodes: optimizeAST(
						{
							...node,
							type: 'Block',
						},
						source,
					).nodes,
					raw,
					offset,
					endOffset,
					line,
					endLine,
					column,
					endColumn,
				};

				nodes.push(namedBlockNode);
				continue;
			}
			case 'Comment': {
				const commentNode: ASTComment = {
					type: node.type,
					val: node.val,
					buffer: node.buffer,
					raw,
					offset,
					endOffset,
					line,
					endLine,
					column,
					endColumn,
					filename: node.filename ?? null,
				};
				nodes.push(commentNode);
				continue;
			}
			case 'BlockComment': {
				const block = optimizeAST(node.block, source);

				const commentNode: ASTBlockComment = {
					type: node.type,
					val: node.val,
					buffer: node.buffer,
					block,
					raw,
					offset,
					endOffset,
					line,
					endLine,
					column,
					endColumn,
					filename: node.filename ?? null,
				};
				nodes.push(commentNode);
				continue;
			}
			case 'Code': {
				const block = optimizeAST(node.block, source);

				const newNode: ASTCode = {
					type: node.type,
					raw,
					val: node.val,
					buffer: node.buffer,
					mustEscape: node.mustEscape,
					isInline: node.isInline,
					offset,
					endOffset,
					line,
					endLine,
					column,
					endColumn,
					block,
					filename: node.filename ?? null,
				};

				nodes.push(newNode);
				continue;
			}
			case 'Text': {
				const pieces = getTextPieces(node, source);
				const lineBreak = getLineBreakBeforeTextBlock(pieces[0]!, source);
				nodes.push(
					createTextNode(
						{ val: pieces[0]!.text, filename: null },
						lineBreak ? [lineBreak, ...pieces] : pieces,
						source,
					),
				);
				continue;
			}
			case 'Doctype': {
				const commentNode: ASTDoctype = {
					type: node.type,
					raw,
					offset,
					endOffset,
					line,
					endLine,
					column,
					endColumn,
					filename: node.filename ?? null,
				};
				nodes.push(commentNode);
				continue;
			}
			case 'Case':
			case 'When': {
				const block = optimizeAST(node.block, source);

				const caseNode: ASTCase | ASTWhen = {
					type: node.type,
					expr: node.expr,
					raw,
					offset,
					endOffset,
					line,
					endLine,
					column,
					endColumn,
					block,
					filename: node.filename ?? null,
				};
				nodes.push(caseNode);
				continue;
			}
			case 'Filter': {
				const attrs = getAttrs(node.attrs, source);

				const { endOffset, endLine, endColumn } = getEndAttributeLocation(
					node.name,
					offset,
					line,
					column,
					source,
				);

				const raw = source.code.slice(offset, endOffset);
				const block = optimizeAST(node.block, source);

				const filterNode: ASTFilter = {
					type: node.type,
					name: node.name,
					raw,
					offset,
					endOffset,
					line,
					endLine,
					column,
					endColumn,
					block,
					attrs,
					filename: node.filename ?? null,
				};
				nodes.push(filterNode);
				continue;
			}
			case 'Extends': {
				const optimizedNode: ASTExtends = {
					...node,
					raw,
					offset,
					endOffset,
					line,
					endLine,
					column,
					endColumn,
				};

				nodes.push(optimizedNode);
				continue;
			}
			case 'FileReference': {
				const optimizedNode: ASTFileReference = {
					...node,
					raw,
					offset,
					endOffset,
					line,
					endLine,
					column,
					endColumn,
				};

				nodes.push(optimizedNode);
				continue;
			}
			case 'IncludeFilter': {
				const optimizedNode: ASTIncludeFilter = {
					...node,
					raw,
					offset,
					endOffset,
					line,
					endLine,
					column,
					endColumn,
				};

				nodes.push(optimizedNode);
				continue;
			}
			case 'InterpolatedTag': {
				const attrs = getAttrs(node.attrs, source);
				const { endOffset, endLine, endColumn } = getEndAttributeLocation(
					`#{${node.expr}}`,
					offset,
					line,
					column,
					source,
				);
				const raw = source.code.slice(offset, endOffset);
				const block = optimizeAST(node.block, source);

				const optimizedNode: ASTInterpolatedTag = {
					...node,
					raw,
					offset,
					endOffset,
					line,
					endLine,
					column,
					endColumn,
					attrs,
					attributeBlocks: node.attributeBlocks ?? [],
					block,
				};

				nodes.push(optimizedNode);
				continue;
			}
			case 'YieldBlock': {
				const optimizedNode: ASTYieldBlock = {
					...node,
					raw,
					offset,
					endOffset,
					line,
					endLine,
					column,
					endColumn,
				};

				nodes.push(optimizedNode);
				continue;
			}
			default: {
				// @ts-expect-error
				throw new Error(`Unsupported syntax: The "${node.type}" node\n${JSON.stringify(node, null, 2)}`);
			}
		}
	}

	const mergedNodes = mergeTextNodes(nodes, source);

	return {
		type: 'Block',
		nodes: mergedNodes,
		line: originalAST.line,
	};
}

/**
 * The branches of a condition (`if` … `else if` … `else`), each as a node. pug-parser has each branch in the one before it.
 */
function getBranches(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: PugAST.CodeHelpers.Conditional,
	source: PugSource,
): readonly ASTConditional[] {
	const branches: ASTConditional[] = [];
	const push = (token: lexer.Token | null, test: string, block: PugAST.Block) => {
		if (!token) {
			throw new Error('Parse error: Not found pair of token and AST node.');
		}
		branches.push({
			type: 'Conditional',
			...getPlaceOfToken(token, source),
			test,
			block: optimizeAST(block, source),
			filename: node.filename ?? null,
		});
	};
	let current = node;
	push(source.tokenAt(current.line, current.column ?? 0), current.test, current.consequent);
	while (current.alternate?.type === 'Conditional') {
		current = current.alternate;
		push(source.tokenAt(current.line, current.column ?? 0), current.test, current.consequent);
	}
	if (current.alternate) {
		push(findElse(current.alternate, source), current.test, current.alternate);
	}
	return branches;
}

/**
 * Finds the `else` that a block belongs to, which pug-parser does not tell. The block starts at the indentation after it,
 * which may be some blank lines below.
 */
function findElse(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	block: PugAST.Block,
	source: PugSource,
): lexer.Token | null {
	const indent = source.tokenOnLine('indent', block.line);
	return indent && source.previousOf(indent);
}

function getPlaceOfToken(
	token: lexer.Token,
	source: PugSource,
): AdditionalASTData & { readonly line: number; readonly column: number } {
	const { offset, endOffset } = source.rangeOf(token);
	const { start, end } = token.loc;
	return {
		raw: source.code.slice(offset, endOffset),
		offset,
		endOffset,
		line: start.line,
		endLine: end.line,
		column: start.column,
		endColumn: end.column,
	};
}

function getLocationFromToken(
	offset: number,
	line: number,
	column: number,
	source: PugSource,
	tokenTypes?: readonly string[],
) {
	const tokenOfCurrentNode = source.tokenAt(line, column, tokenTypes);

	if (!tokenOfCurrentNode) {
		throw new Error('Parse error: Not found pair of token and AST node.');
	}

	return {
		endLine: tokenOfCurrentNode.loc.end.line,
		endColumn: tokenOfCurrentNode.loc.end.column,
		endOffset: source.rangeOf(tokenOfCurrentNode).endOffset,
	};
}

function getAttrs(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	originalAttrs: readonly PugAST.AbstractNodeTypes.Attribute[],
	source: PugSource,
) {
	const attrs: ASTAttr[] = [];

	for (const attr of originalAttrs) {
		const attrOffset = source.offsetOf(attr.line, attr.column);

		const tokenOfCurrentAttr = source.tokenAt(attr.line, attr.column);

		if (!tokenOfCurrentAttr) {
			throw new Error('Parse error');
		}

		const length = tokenOfCurrentAttr.loc.end.column - tokenOfCurrentAttr.loc.start.column;
		const attrEndOffset = attrOffset + length;
		const raw = source.code.slice(attrOffset, attrEndOffset);

		attrs.push({
			name: attr.name,
			val: attr.val,
			mustEscape: attr.mustEscape,
			offset: attrOffset,
			endOffset: attrEndOffset,
			line: attr.line,
			endLine: tokenOfCurrentAttr.loc.end.line,
			column: attr.column,
			endColumn: tokenOfCurrentAttr.loc.end.column,
			raw,
		});
	}

	return attrs;
}

function getEndAttributeLocation(nodeName: string, offset: number, line: number, column: number, source: PugSource) {
	for (const { token, previous: beforeNewlineToken } of source.tokensFrom(line, column + 1)) {
		if (
			beforeNewlineToken &&
			(token.loc.start.line > line || (token.loc.start.line >= line && token.loc.start.column > column)) &&
			token.type !== 'attribute' &&
			token.type !== 'start-attributes' &&
			token.type !== 'end-attributes' &&
			token.type !== 'id' &&
			token.type !== 'class'
		) {
			return {
				endOffset: source.offsetOf(beforeNewlineToken.loc.end.line, beforeNewlineToken.loc.end.column),
				endLine: beforeNewlineToken.loc.end.line,
				endColumn: beforeNewlineToken.loc.end.column,
			};
		}
	}
	return {
		endOffset: offset + nodeName.length,
		endLine: line,
		endColumn: column + nodeName.length,
	};
}
