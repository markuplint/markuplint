import type { ASTNode } from './types.js';
import type {
	MLASTAttr,
	MLASTBlockBehavior,
	MLASTElement,
	MLASTNodeTreeItem,
	MLASTParentNode,
	MLASTPreprocessorSpecificBlock,
} from '@markuplint/ml-ast';
import type { ChildToken, ParseOptions, Token } from '@markuplint/parser-utils';

import { HtmlParser } from '@markuplint/html-parser';
import { ParserError, Parser, AttrState, getNamespace, parseEmbedded } from '@markuplint/parser-utils';

import { PUG_LITERAL_VALUES } from './literal-values.js';
import { pugParse } from './pug-parser/index.js';

class HtmlInPugParser extends HtmlParser {
	constructor() {
		super({
			ignoreTags: [
				/**
				 * Tag Interpolation
				 *
				 * @see https://pugjs.org/language/interpolation.html#tag-interpolation
				 */
				{
					type: 'tag-interpolation',
					start: '#[',
					end: ']',
				},
			],
		});
	}
}

/**
 * Which of the nodes in a block of Pug a render has. A `case` renders one of the `when` blocks in it. What a mixin
 * renders stands where the mixin is called.
 *
 * @see https://pugjs.org/language/mixins.html
 */
function rendersChildNodes(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	block: ASTNode,
): MLASTPreprocessorSpecificBlock['rendersChildNodes'] {
	switch (block.type) {
		case 'Each':
		case 'Include':
		case 'InterpolatedTag':
		case 'NamedBlock': {
			return 'always';
		}
		case 'Mixin': {
			return block.call ? 'always' : 'together';
		}
		// `- while (a)` and `- if (a)` take a block, as `if` does
		case 'Code':
		case 'Conditional':
		case 'When': {
			return 'together';
		}
		default: {
			return undefined;
		}
	}
}

/**
 * Parser implementation for Pug templates.
 * Extends the base Parser to handle Pug's indentation-based syntax, including tags,
 * inline HTML, tag interpolation (`#[...]`), Pug attributes (including shorthand
 * `#id` and `.class`), `&attributes` spread syntax, mixins, conditionals,
 * and other Pug-specific constructs. Uses pug-lexer and pug-parser for
 * initial tokenization before mapping to markuplint's node tree.
 */
class PugParser extends Parser<ASTNode> {
	constructor() {
		super({
			// Pug expresses nesting through indentation and never emits explicit closing tags.
			endTagType: 'never',
			// A value of `=` is JavaScript ("their values are just regular JavaScript")
			attrExpressionLanguage: 'javascript',
			literalValues: PUG_LITERAL_VALUES,
			// pug-lexer strips a leading BOM itself, and a space in its place would be indentation
			leadingBom: 'strip',
		});
	}

	tokenize(options?: ParseOptions) {
		const offsetOffset = options?.offsetOffset ?? 0;
		const ast = pugParse(this.rawCode, offsetOffset >= 1).nodes;
		return {
			ast: [...ast],
			isFragment: true,
		};
	}

	parseError(error: any) {
		if (error instanceof Error && 'msg' in error && 'line' in error && 'column' in error && 'src' in error) {
			return new ParserError(error.msg as string, {
				line: error.line as number,
				col: error.column as number,
				raw: error.src as string,
			});
		}
		return super.parseError(error);
	}

	nodeize(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		originNode: ASTNode,
		parentNode: MLASTParentNode | null,
		depth: number,
	) {
		const token = this.sliceFragment(originNode.offset, originNode.endOffset);

		switch (originNode.type) {
			case 'Doctype': {
				return this.visitDoctype({
					...token,
					depth,
					parentNode,
					name: originNode.raw ?? '',
					// Pug doctypes use shorthand keywords (e.g. `doctype html`),
					// so no public/system IDs exist in the source.
					publicId: '',
					systemId: '',
				});
			}
			case 'Text': {
				if (originNode.raw.trim() === '') {
					return [];
				}

				if (!originNode.raw.includes('<') && !originNode.raw.includes('#[')) {
					return this.visitText({
						...token,
						depth,
						parentNode,
					});
				}

				// The place of the token: the column of the node is one of the code that pug-lexer reads, where CRLF is LF
				const htmlDoc = parseEmbedded(originNode.raw, token, (rawCode, offsets) =>
					new HtmlInPugParser().parse(rawCode, {
						...offsets,
						depth,
						// HTML emitted by a single Pug line is always a partial —
						// Pug itself owns the document boundary (`doctype html`,
						// `html(...)`, etc.). Force fragment parsing so parse5
						// doesn't fire `missing-doctype` on every inline HTML
						// chunk.
						documentMode: 'fragment',
					}),
				);
				// Surface tokenizer-level parse errors from the embedded
				// HtmlInPugParser so users who opt in via
				// `severity.parseError` see them on the outer Pug document.
				this.accumulateParseErrors(htmlDoc.parseErrors);

				const newNodeList: MLASTNodeTreeItem[] = [];
				for (const node of htmlDoc.nodeList) {
					if (node.nodeName === '#ps:tag-interpolation') {
						// Remove `#[` and `]`
						const raw = node.raw.slice(2, -1);
						const place = { offset: node.offset + 2, line: node.line, col: node.col + 2 };
						const innerNodes = parseEmbedded(raw, place, (rawCode, offsets) =>
							new PugParser().parse(rawCode, { ...offsets, depth: node.depth }),
						);
						newNodeList.push(...innerNodes.nodeList);
						continue;
					}

					newNodeList.push(node);
				}

				return newNodeList;
			}
			case 'Comment': {
				return this.visitComment(
					{
						...token,
						depth,
						parentNode,
					},
					{
						isBogus: false,
					},
				);
			}
			case 'BlockComment': {
				const lastBlock = originNode.block?.nodes.at(-1);
				const endOffset = lastBlock ? lastBlock.endOffset : originNode.endOffset;
				const token = this.sliceFragment(originNode.offset, endOffset);
				return this.visitComment(
					{
						...token,
						depth,
						parentNode,
					},
					{
						isBogus: false,
					},
				);
			}
			case 'Tag': {
				const attrs = originNode.attrs.map(attr => {
					// eslint-disable-next-line prefer-const
					let { offset, endOffset } = this.getOffsetsFromCode(
						attr.line,
						attr.column,
						attr.endLine,
						attr.endColumn,
					);

					if (
						(attr.name === 'id' || attr.name === 'class') &&
						attr.offset === attr.endOffset &&
						typeof attr.val === 'string'
					) {
						/**
						 * pug-parser reports shorthand `#id`/`.class` attributes with a
						 * zero-width location span (offset === endOffset), so the end
						 * offset must be recalculated from the value length.
						 *
						 * #value =>
						 * {
						 *   name: 'id',
						 *   val: "'value'",
						 * }
						 * Remove single quotes and add (#|.) prefix
						 */
						endOffset = attr.offset + attr.val.length - 1;
					}

					const token = this.sliceFragment(offset, endOffset);
					return this.visitAttr(token);
				});

				// &attributes(syntax)
				const andAttr = originNode.attributeBlocks.map(block => {
					const blockLength = '&attributes('.length;
					const { offset, endOffset } = this.getOffsetsFromCode(
						block.line,
						block.column + blockLength,
						block.line,
						block.column + blockLength + block.val.length,
					);
					const token = this.sliceFragment(offset, endOffset);
					const node = this.createToken(token.raw, token.offset, token.line, token.col);
					return {
						...node,
						type: 'spread',
						nodeName: '#spread',
					} as const;
				});

				return this.visitElement(
					{
						...token,
						depth,
						parentNode,
						nodeName: originNode.name,
						isFragment: false,
					},
					originNode.block?.nodes ?? [],
					{
						overwriteProps: {
							attributes: [...attrs, ...andAttr],
						},
					},
				);
			}
			default: {
				let tokenIncludesFile = token;

				if ('file' in originNode && originNode.file.column != null) {
					const interval = originNode.file.column - originNode.endColumn;
					const fileOffset = originNode.endOffset + interval;
					const fileEndOffset = fileOffset + originNode.file.path.length;
					tokenIncludesFile = this.sliceFragment(originNode.offset, fileEndOffset);
				}

				let blockBehavior: MLASTBlockBehavior | null = null;

				switch (originNode.type) {
					case 'Each': {
						blockBehavior = {
							type: 'each',
							expression: originNode.val,
						};
						break;
					}
				}

				return this.visitPsBlock(
					{
						...tokenIncludesFile,
						depth,
						parentNode,
						nodeName: originNode.type,
						isFragment: true,
						rendersChildNodes: rendersChildNodes(originNode),
					},
					'block' in originNode && originNode.block
						? originNode.block.nodes
						: 'nodes' in originNode
							? originNode.nodes
							: [],
					blockBehavior,
				);
			}
		}
	}

	afterFlattenNodes(nodeList: readonly MLASTNodeTreeItem[]) {
		return super.afterFlattenNodes(nodeList, {
			exposeInvalidNode: false,
			exposeWhiteSpace: false,
		});
	}

	visitElement(
		token: ChildToken & {
			readonly nodeName: string;
			readonly isFragment: false;
		},
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		childNodes: readonly ASTNode[],
		options: {
			readonly overwriteProps: {
				readonly attributes: readonly MLASTAttr[];
			};
		},
	) {
		const elementType = this.detectElementType(token.nodeName);
		const startTag: MLASTElement = {
			...token,
			...this.createToken(token),
			...options.overwriteProps,
			type: 'starttag',
			elementType,
			namespace: getNamespace(elementType === 'authored' ? null : token.nodeName, token.parentNode),
			childNodes: [],
			blockBehavior: null,
			parentNodeUuid: token.parentNode?.uuid ?? null,
			pairNode: null,
			pairNodeUuid: null,
			tagOpenChar: '',
			tagCloseChar: '',
			isGhost: false,
		};

		const siblings = this.visitChildren(childNodes, startTag);

		return [startTag, ...siblings];
	}

	/**
	 * Intentionally a no-op: `&attributes` spread syntax is converted inline
	 * in the `Tag` case of `nodeize()`, so the base-class spread attribute
	 * visitor must not produce a node.
	 */
	visitSpreadAttr(): null {
		return null;
	}

	visitAttr(token: Token): MLASTAttr {
		if (token.raw[0] === '#' || token.raw[0] === '.') {
			const attr = super.visitAttr(token, {
				startState: AttrState.BeforeValue,
				quoteSet: [],
				endOfUnquotedValueChars: [],
			});

			if (attr.type === 'spread') {
				return attr;
			}

			const potentialName = token.raw[0] === '#' ? 'id' : 'class';

			this.updateAttr(attr, {
				potentialName,
				potentialValue: attr.raw.slice(1),
				isDuplicatable: potentialName === 'class',
			});

			return attr;
		}

		const attr = super.visitAttr(token, {
			quoteSet: [],
			noQuoteValueType: 'script',
			endOfUnquotedValueChars: [],
		});

		if (attr.type === 'spread') {
			return attr;
		}

		if (attr.name.raw.toLowerCase() === 'class') {
			this.updateAttr(attr, { isDuplicatable: true });
		}

		/**
		 * Pug allows attribute names to be wrapped in quotes (e.g. `'data-value'="foo"`), and a trailing `!` on the
		 * attribute name marks the value as unescaped. Neither changes what the value is: it is the value of the
		 * attribute that the name without them names (`isValueOfPotentialName`).
		 *
		 * @see https://pugjs.org/language/attributes.html#quoted-attributes
		 * @see https://pugjs.org/language/attributes.html#unescaped-attributes
		 */
		const written = attr.name.raw;
		const isUnescaped = written.endsWith('!');
		const unescapedName = isUnescaped ? written.slice(0, -1) : written;
		// A name is quoted on both sides with one kind of quote: the lexer gives no other form
		const isQuoted = /^(["']).+\1$/.test(unescapedName);
		if (isQuoted || isUnescaped) {
			this.updateAttr(attr, {
				potentialName: isQuoted ? unescapedName.slice(1, -1) : unescapedName,
				isValueOfPotentialName: true,
				...(isUnescaped ? { isUnescapedValue: true } : {}),
			});
		}

		// An attribute without a value (`disabled`) is `true` and is not written as code, while any value after
		// `=` is JavaScript (the introduction of the page below, which has no heading to cite, says that the
		// values of the attributes are regular JavaScript): whether it is a literal, and what Pug renders it
		// as, is up to `@markuplint/ml-core`, which reads it as it reads the code of any language.
		// @see https://pugjs.org/language/attributes.html
		if (attr.equal.raw === '') {
			return attr;
		}

		// The value is code. `@markuplint/ml-core` reads a literal from it, and an unescaped string (`href!="x"`)
		// as markup (see `MLASTAttr#isUnescapedValue`); any other code stays code.
		return {
			...attr,
			isDynamicValue: true,
			valueType: 'code',
		};
	}
}

export const parser = new PugParser();
