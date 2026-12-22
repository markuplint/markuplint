import lexer from 'pug-lexer';
// @ts-ignore
import { Parser } from 'pug-parser';

import { getOffsetFromLineAndCol } from '../utils/get-offset-from-line-and-col.js';
import { PugSource } from './pug-source.js';
import { TokenQueue } from './token-queue.js';
import type {
	ASTAttr,
	ASTBlock,
	ASTBlockComment,
	ASTCase,
	ASTCode,
	ASTComment,
	ASTConditional,
	ASTDoctype,
	ASTEach,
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

export function pugParse(pug: string, useOffset = false) {
	let lexOrigin = lexer(pug);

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
	const ast = optimizeAST(originAst, new PugSource(pug, lex));
	return ast;
}

/**
 * What the default function of pug-parser does, with a `TokenQueue` as the stream of the tokens. `tokens` is a property
 * that pug-parser does not document: `token-queue.spec.ts` compares the result with the one of the default function.
 *
 * @see https://github.com/pugjs/pug/blob/master/packages/pug-parser/index.js
 */
function parseTokens(tokens: readonly lexer.Token[]): PugAST.Block {
	const parser = new Parser(tokens);
	parser.tokens = new TokenQueue(tokens);
	// The keys whose value is `undefined` (`filename`) are to be dropped
	// eslint-disable-next-line unicorn/prefer-structured-clone
	return JSON.parse(JSON.stringify(parser.parse()));
}

function mergeTextNode(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	nodes: readonly ASTNode[],
	pug: string,
): readonly ASTNode[] {
	const baseNodes: ASTNode[] = [];
	for (const node of nodes) {
		const prevNode: ASTNode | null = baseNodes.at(-1) ?? null;
		if (prevNode && prevNode.type === 'Text' && node.type === 'Text') {
			prevNode.raw = pug.slice(prevNode.offset, node.endOffset);
			prevNode.endColumn = node.endColumn;
			prevNode.endLine = node.endLine;
			prevNode.endOffset = node.endOffset;
			continue;
		}
		baseNodes.push(node);
	}
	return baseNodes;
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
		const line = node.line;
		const column = node.column ?? 0;
		const offset = source.offsetOf(line, column);

		const { endLine, endColumn, endOffset } = getLocationFromToken(offset, line, column, source);
		const raw = source.code.slice(offset, endOffset);

		switch (node.type) {
			case 'Block': {
				const block = optimizeAST(node, source);
				nodes.push(...block.nodes);
				continue;
			}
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
				const block = optimizeAST(node.consequent, source);

				const condNode: ASTConditional = {
					type: node.type,
					raw,
					test: node.test,
					offset,
					endOffset,
					line,
					endLine,
					column,
					endColumn,
					block,
					filename: node.filename ?? null,
				};

				nodes.push(condNode);

				const altNodes = optimizeASTOfConditionalNode(node, source, 0);
				nodes.push(...altNodes);
				continue;
			}
			case 'Each': {
				const block = optimizeAST(node.block, source);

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
					block,
					filename: node.filename ?? null,
				};
				nodes.push(eachNode);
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
				// TODO: Mixin call arguments are dynamic expressions, not static HTML attributes.
				// Parsing them as attributes would require evaluating Pug/JS expressions at build time.
				// const attrs = getAttrs(node.attrs, source);
				const attrs: ASTAttr[] = [];

				const { endLine, endColumn, endOffset } = getLocationFromToken(offset, line, column, source, [
					'mixin',
					'call',
				]);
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
				const pipelessText = getPipelessText(node, source);
				if (pipelessText) {
					const textNode: ASTText = {
						...node,
						...pipelessText,
					};
					nodes.push(textNode);
					break;
				}

				const textNodes = getRawTextAndLocationEnd(node.val, offset, line, column, source);

				nodes.push(...textNodes);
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
					block,
				};

				nodes.push(optimizedNode);
				continue;
			}
			case 'While': {
				const optimizedNode: ASTWhile = {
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

	const mergedNodes = mergeTextNode(nodes, source.code);

	return {
		type: 'Block',
		nodes: mergedNodes,
		line: originalAST.line,
	};
}

function optimizeASTOfConditionalNode(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: PugAST.CodeHelpers.Conditional,
	source: PugSource,
	depth: number,
) {
	const altNodes: ASTNode[] = [];

	const tokenOfCurrentNode = source.tokenOnLine('else-if', node.consequent.line - 1);

	if (tokenOfCurrentNode) {
		// console.log(JSON.stringify(node, null, 2));
		const offset = source.offsetOf(node.line, node.column ?? 0);

		const length = tokenOfCurrentNode.loc.end.column - tokenOfCurrentNode.loc.start.column;
		const endOffset = offset + length;
		const raw = source.code.slice(offset, endOffset);
		const block = optimizeAST(node.consequent, source);

		altNodes.push({
			type: 'Conditional',
			raw,
			test: node.test,
			offset,
			endOffset,
			line: tokenOfCurrentNode.loc.start.line,
			endLine: tokenOfCurrentNode.loc.end.line,
			column: tokenOfCurrentNode.loc.start.column,
			endColumn: tokenOfCurrentNode.loc.end.column,
			block,
			filename: node.filename ?? null,
		});
	}

	if ('alternate' in node && node.alternate) {
		switch (node.alternate.type) {
			case 'Block': {
				const tokenOfCurrentNode = source.tokenOnLine('else', node.alternate.line - 1);

				if (!tokenOfCurrentNode) {
					return [];
				}

				const { line, column } = tokenOfCurrentNode.loc.start;
				const offset = source.offsetOf(line, column);
				const length = tokenOfCurrentNode.loc.end.column - tokenOfCurrentNode.loc.start.column;
				const endOffset = offset + length;
				const raw = source.code.slice(offset, endOffset);
				const block = optimizeAST(node.alternate, source);

				altNodes.push({
					type: 'Conditional',
					raw,
					test: node.test,
					offset,
					endOffset,
					line: tokenOfCurrentNode.loc.start.line,
					endLine: tokenOfCurrentNode.loc.end.line,
					column: tokenOfCurrentNode.loc.start.column,
					endColumn: tokenOfCurrentNode.loc.end.column,
					block,
					filename: node.filename ?? null,
				});
				break;
			}
			case 'Conditional': {
				const nodes = optimizeASTOfConditionalNode(node.alternate, source, depth + 1);
				altNodes.push(...nodes);
			}
		}
	}

	return altNodes;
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

	const length = tokenOfCurrentNode.loc.end.column - tokenOfCurrentNode.loc.start.column;

	return {
		endLine: tokenOfCurrentNode.loc.end.line,
		endColumn: tokenOfCurrentNode.loc.end.column,
		endOffset: offset + length,
		length,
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

function getPipelessText(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: PugAST.Text,
	source: PugSource,
) {
	if (!source.pipelessText) {
		return null;
	}

	const { start: startPipelessText, end: endPipelessText } = source.pipelessText;

	if (startPipelessText.loc.start.line < node.line && node.line < endPipelessText.loc.start.line) {
		const { line, column } = startPipelessText.loc.start;
		const { line: endLine, column: endColumn } = endPipelessText.loc.end;
		const offset = getOffsetFromLineAndCol(source.code, line, column);
		const endOffset = getOffsetFromLineAndCol(source.code, endLine, endColumn);
		const raw = source.code.slice(offset, endOffset);
		return {
			raw,
			offset,
			endOffset,
			line,
			endLine,
			column,
			endColumn,
		};
	}

	return null;
}

function getRawTextAndLocationEnd(
	val: string,
	offset: number,
	line: number,
	column: number,
	source: PugSource,
): ASTText[] {
	if (val.trim() === '') {
		return [];
	}

	let depth = 0;
	let endLine = line;
	let endColumn = column;

	const result: ASTText[] = [];

	for (const { token } of source.tokensFrom(line, column)) {
		if (token.loc.start.line < line || (token.loc.start.line === line && token.loc.start.column < column)) {
			continue;
		}

		switch (token.type) {
			case 'text':
			case 'text-html': {
				endLine = token.loc.end.line;
				endColumn = token.loc.end.column;
				break;
			}
			case 'indent': {
				depth++;
				break;
			}
			case 'outdent': {
				depth--;
				break;
			}
			case 'newline': {
				break;
			}
			default: {
				depth = -1;
				break;
			}
		}

		const endOffset = source.offsetOf(endLine, endColumn);
		const raw = source.code.slice(offset, endOffset);

		if (raw.trim().startsWith('|')) {
			// It is a piped text
			break;
		}

		if (raw !== '') {
			result.push({
				type: 'Text',
				raw,
				val: raw,
				offset,
				endOffset,
				line,
				endLine,
				column,
				endColumn,
				filename: null,
			});
		}

		offset = endOffset;
		line = endLine;
		column = endColumn;

		if (depth <= -1) {
			break;
		}
	}

	return result;
}
