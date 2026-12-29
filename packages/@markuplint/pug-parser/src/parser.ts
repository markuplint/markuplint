import type { HoleDelimiters } from './compiled-html.js';
import type { MappedNode } from './html-mapper.js';
import type { ParsedPug } from './pug-parser/index.js';
import type { SplitHtml } from './split-html.js';
import type { ASTInterpolatedTag, ASTMixin, ASTNode, ASTTag } from './types.js';
import type {
	MLASTAttr,
	MLASTElement,
	MLASTInvalid,
	MLASTNodeTreeItem,
	MLASTParentNode,
	MLASTPreprocessorSpecificBlock,
	NamespaceURI,
} from '@markuplint/ml-ast';
import type { ChildToken, ParseOptions, StatementEvent, Token } from '@markuplint/parser-utils';

import { HtmlParser } from '@markuplint/html-parser';
import {
	ParserError,
	Parser,
	AttrState,
	createUnknownElement,
	getNamespace,
	mayCallFunctionOfTemplate,
	parseLiteralExpression,
	readBraceStatements,
	renameAsHTMLParser,
} from '@markuplint/parser-utils';
import { decodeEntities, readTextOfForeignElement } from '@markuplint/shared';

import { CompiledHtml, getHoleDelimiters } from './compiled-html.js';
import { findDoctypes } from './doctypes.js';
import { findIgnoredTags, mapToSource } from './html-mapper.js';
import { PUG_LITERAL_VALUES } from './literal-values.js';
import { parsePug } from './pug-parser/index.js';
import { findSplitHtml } from './split-html.js';
import { getBlockBehavior, isBranch } from './statements.js';

/** The elements of HTML whose content is text, whatever is in it. The first two have character references in it. */
const TEXT_ONLY_ELEMENTS: ReadonlySet<string> = new Set([
	'title',
	'textarea',
	'xmp',
	'iframe',
	'noembed',
	'noframes',
	'plaintext',
]);
const ELEMENTS_WITH_CHARACTER_REFERENCES: ReadonlySet<string> = new Set(['title', 'textarea']);

type State = {
	/** What Pug outputs for the texts of the source (set by `tokenize`) */
	texts: ParsedPug['texts'];
	/** What it outputs between the nodes (set by `tokenize`) */
	whiteSpaces: ParsedPug['whiteSpaces'];
	/** Which nodes are read together, as an element of HTML is written in several of them (set by `tokenize`) */
	splitHtml: SplitHtml;
	/** What reads the HTML of the source (set at the first part that has HTML) */
	htmlReader: { readonly parser: HtmlInPugParser; readonly delimiters: HoleDelimiters } | null;
};

/** The parser of the HTML that a part of the source is compiled to. What is not HTML in it is a block of `#ps:hole`. */
class HtmlInPugParser extends HtmlParser {
	readonly #reader: { compiled: CompiledHtml | null };

	constructor([start, end]: HoleDelimiters) {
		const reader: { compiled: CompiledHtml | null } = { compiled: null };
		super({
			ignoreTags: [
				{
					type: 'hole',
					start,
					end,
					readStatements: (id): readonly StatementEvent[] => reader.compiled?.eventsOf(Number(id)) ?? [],
				},
			],
		});
		this.#reader = reader;
	}

	/**
	 * @param compiled - The HTML, with the statements of Pug that it is written in the branches of
	 * @param options - The options of the parser
	 */
	parseCompiled(compiled: CompiledHtml, options: ParseOptions) {
		this.#reader.compiled = compiled;
		return this.parse(compiled.html, options);
	}
}

/**
 * Which of the nodes in a block of Pug a render has. A `case` renders one of the `when` blocks in it. What a mixin
 * renders stands where the mixin is called, and the call is an element (see `nodeize`).
 *
 * @see https://pugjs.org/language/mixins.html
 */
function rendersChildNodes(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	block: ASTNode,
): MLASTPreprocessorSpecificBlock['rendersChildNodes'] {
	switch (block.type) {
		case 'Each':
		case 'EachOf':
		case 'Include':
		case 'NamedBlock':
		case 'While': {
			return 'always';
		}
		// `- while (a)` and `- if (a)` take a block, as `if` does
		case 'Code':
		case 'Conditional':
		case 'EachElse':
		case 'Mixin':
		case 'When': {
			return 'together';
		}
		default: {
			return undefined;
		}
	}
}

/**
 * Whether what is in a block is rendered in another place than the one of the block: where the mixin or the function that it
 * defines is called, or where the file that it includes has its `yield`.
 *
 * @param node - A node of Pug
 * @see https://pugjs.org/language/mixins.html
 * @see https://github.com/pugjs/pug/tree/master/packages/pug-linker
 */
function rendersElsewhere(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: ASTNode,
): boolean {
	switch (node.type) {
		case 'Include':
		case 'Mixin': {
			return true;
		}
		case 'Code': {
			// Pug puts the block of a code in braces after the code, also when the code has its own: `- a(() => {`
			return readBraceStatements(`${node.val}{`, 'js').some(event => event.kind === 'open' && event.givesContent);
		}
		default: {
			return false;
		}
	}
}

/** Whether the nodes have a part of a document that is in no other element */
function isDocument(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	nodes: readonly ASTNode[],
): boolean {
	return nodes.some(
		node => node.type === 'Doctype' || (node.type === 'Tag' && /^(?:html|head|body)$/i.test(node.name)),
	);
}

/**
 * Parser implementation for Pug templates.
 * Extends the base Parser to handle Pug's indentation-based syntax, including tags,
 * inline HTML, tag interpolation (`#[...]`), Pug attributes (including shorthand
 * `#id` and `.class`), `&attributes` spread syntax, mixins, conditionals,
 * and other Pug-specific constructs. Uses pug-lexer and pug-parser for
 * initial tokenization before mapping to markuplint's node tree.
 *
 * The HTML in a text is read by the parser of HTML, from what Pug outputs for the text and not from the source: the
 * source has the `|` and the indentation of the lines in it. A list of nodes that an element of HTML goes over
 * (`<div>`, a tag of Pug, `</div>`) is compiled and read as one HTML, in which each tag of Pug stands for itself
 * (see `CompiledHtml`). So the tree is the one that the parser of HTML makes of the output of Pug.
 */
class PugParser extends Parser<ASTNode, State> {
	constructor() {
		super(
			{
				// Pug expresses nesting through indentation and never emits explicit closing tags.
				endTagType: 'never',
				// A value of `=` is JavaScript ("their values are just regular JavaScript")
				attrExpressionLanguage: 'javascript',
				literalValues: PUG_LITERAL_VALUES,
				// pug-lexer strips a leading BOM itself, and a space in its place would be indentation
				leadingBom: 'strip',
			},
			{
				texts: new Map(),
				whiteSpaces: new Map(),
				splitHtml: { lists: new Set(), expanded: new Set(), hasHtmlTag: false },
				htmlReader: null,
			},
		);
	}

	tokenize(options?: ParseOptions) {
		const offsetOffset = options?.offsetOffset ?? 0;
		const pug = parsePug(this.rawCode, offsetOffset >= 1);
		const nodes = [...pug.ast.nodes];
		this.state.texts = pug.texts;
		this.state.whiteSpaces = pug.whiteSpaces;
		this.state.splitHtml = findSplitHtml(nodes, this.rawCode, pug);
		return {
			ast: nodes,
			isFragment: true,
		};
	}

	/**
	 * Reads the nodes one by one, or as one HTML when an element of HTML goes over them.
	 *
	 * @param originNodes - The nodes of Pug
	 * @param parentNode - The parent of the nodes
	 * @param depth - The depth of the nodes
	 * @returns The nodes at the depth, and the ones that have no parent whatever the depth is (the doctype)
	 */
	traverse(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		originNodes: readonly ASTNode[],
		parentNode: MLASTParentNode | null = null,
		depth: number,
	) {
		if (!this.state.splitHtml.lists.has(originNodes)) {
			return super.traverse(originNodes, parentNode, depth);
		}
		const nodes = this.#readHtml(originNodes, parentNode, depth);
		const { siblings, ancestors } = this.afterNodeize(nodes, parentNode, depth);
		return { childNodes: siblings, siblings: ancestors };
	}

	parseError(error: any) {
		if (error instanceof Error && 'msg' in error && 'line' in error && 'column' in error) {
			// The `src` of the error is the whole document, not the text at the position
			return new ParserError(error.msg as string, {
				line: error.line as number,
				col: error.column as number,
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

		if (originNode.type === 'Mixin' && originNode.call) {
			// What the mixin renders around the block that it is given is not told here, as with a component
			const nodeName = `+${originNode.name}`;
			const props = { elementType: 'authored' } as const;
			return this.#visitTag(originNode, { ...token, depth, parentNode, nodeName }, props);
		}

		switch (originNode.type) {
			case 'Doctype': {
				// Whether it is the one of the document is known when the nodes before it are (see `afterTraverse`)
				return this.visitInvalid({ ...token, depth, parentNode }, 'doctype');
			}
			case 'Text': {
				const pieces = this.state.texts.get(originNode) ?? [];
				if (!getTextOnlyElement(parentNode) && pieces.some(piece => piece.text.includes('<'))) {
					return this.#readHtml([originNode], parentNode, depth);
				}
				return this.#visitTextOf(pieces.map(piece => piece.text).join(''), { ...token, depth, parentNode });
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
				return this.#visitTag(originNode, { ...token, depth, parentNode, nodeName: originNode.name });
			}
			case 'InterpolatedTag': {
				const nodeName = `#{${originNode.expr}}`;
				const name = parseLiteralExpression(originNode.expr)?.value;
				if (typeof name === 'string' && /^[a-z][^\s/>]*$/i.test(name)) {
					const props = { elementType: this.detectElementType(name), writtenName: nodeName };
					return this.#visitTag(originNode, { ...token, depth, parentNode, nodeName: name }, props);
				}
				// It may be a heading (`#{'h' + level}`)
				const props = { elementType: 'authored', partialName: '' } as const;
				return this.#visitTag(originNode, { ...token, depth, parentNode, nodeName }, props);
			}
			default: {
				let tokenIncludesFile = token;

				if ('file' in originNode && originNode.file.column != null) {
					const interval = originNode.file.column - originNode.endColumn;
					const fileOffset = originNode.endOffset + interval;
					const fileEndOffset = fileOffset + originNode.file.path.length;
					tokenIncludesFile = this.sliceFragment(originNode.offset, fileEndOffset);
				}

				const children =
					'block' in originNode && originNode.block
						? originNode.block.nodes
						: 'nodes' in originNode
							? originNode.nodes
							: [];
				const isGiven =
					rendersElsewhere(originNode) && !getTextOnlyElement(parentNode) && !isDocument(children);

				const blocks = this.visitPsBlock(
					{
						...tokenIncludesFile,
						depth,
						parentNode,
						nodeName: originNode.type,
						isFragment: !isBranch(originNode),
						rendersChildNodes: rendersChildNodes(originNode),
						...(rendersNoOtherElement(originNode) ? { rendersUnknownElement: false } : {}),
						...readTextOfCode(originNode, tokenIncludesFile.raw),
					},
					isGiven ? [] : children,
					getBlockBehavior(originNode),
				);
				return isGiven ? [...blocks, ...this.#visitGivenContent(children, blocks[0])] : blocks;
			}
		}
	}

	/**
	 * Puts what a block renders in another place in an element that is not known (`createUnknownElement`), so that it is not
	 * read as the content of the element around the block.
	 *
	 * @param nodes - The nodes in the block
	 * @param block - The block
	 * @returns What belongs to the ancestors of the block
	 */
	#visitGivenContent(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		nodes: readonly ASTNode[],
		block: MLASTNodeTreeItem | undefined,
	): readonly MLASTNodeTreeItem[] {
		const [first] = nodes;
		if (!first || block?.type !== 'psblock') {
			return [];
		}
		const element = createUnknownElement(this.createToken(this.sliceFragment(first.offset, first.offset)), {
			depth: block.depth + 1,
			namespace: getNamespace(null, block),
			parentNodeUuid: block.uuid,
		});
		const siblings = this.visitChildren(nodes, element);
		this.appendChild(block, element);
		return siblings;
	}

	/**
	 * @param originNode - A tag, or what is written as one: a tag whose name is code (`#{tag}`), and a call of a mixin
	 * @param token - The source of its start, and its place
	 * @param props - What its name does not tell
	 * @returns The element
	 */
	#visitTag(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		originNode: ASTTag | ASTInterpolatedTag | ASTMixin,
		token: ChildToken & { readonly nodeName: string },
		props?: Pick<MLASTElement, 'elementType' | 'partialName' | 'writtenName'>,
	) {
		const attrs = originNode.attrs.map(attr => {
			// eslint-disable-next-line prefer-const
			let { offset, endOffset } = this.getOffsetsFromCode(attr.line, attr.column, attr.endLine, attr.endColumn);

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

		return this.visitElement({ ...token, isFragment: false }, originNode.block?.nodes ?? [], {
			overwriteProps: {
				...props,
				attributes: [...attrs, ...andAttr],
			},
		});
	}

	/**
	 * @param output - What Pug outputs for the text
	 * @param token - Its source and its place
	 * @param startsInCDATASection - Whether a CDATA section is open where it starts, when it is in SVG or MathML
	 * @returns The text. It has its data (`MLASTText#data`) when the output is not what the source has.
	 */
	#visitTextOf(output: string, token: ChildToken, startsInCDATASection?: boolean): readonly MLASTNodeTreeItem[] {
		const nodes = this.visitText(token);
		if (startsInCDATASection !== undefined && isInForeignElement(token.parentNode)) {
			for (const node of nodes) {
				Object.assign(node, { startsInCDATASection });
			}
		}
		if (output !== token.raw) {
			const data = readOutput(output, token.parentNode, startsInCDATASection);
			for (const node of nodes) {
				Object.assign(node, { data });
			}
		}
		return nodes;
	}

	/**
	 * Reads what Pug compiles a list of nodes to as HTML, and gives the nodes of it the places in the source.
	 *
	 * @param originNodes - A text, or a list of nodes that an element of HTML goes over
	 * @param parentNode - The parent of the nodes
	 * @param depth - The depth of the nodes
	 * @returns The nodes at the depth, and the doctype
	 */
	#readHtml(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		originNodes: readonly ASTNode[],
		parentNode: MLASTParentNode | null,
		depth: number,
	): readonly MLASTNodeTreeItem[] {
		const { splitHtml } = this.state;
		// `<html>` alone tells that the texts are of a document. The other parts of one (`doctype html`, `body`) are
		// tags of Pug then, and the elements that a document has without a tag are not in a tree of Pug.
		const isDocument = splitHtml.hasHtmlTag && splitHtml.lists.has(originNodes) && parentNode === null;
		const context = getContextOfHtml(parentNode);

		if (!this.state.htmlReader) {
			const delimiters = getHoleDelimiters(this.rawCode);
			this.state.htmlReader = { parser: new HtmlInPugParser(delimiters), delimiters };
		}
		const { parser, delimiters } = this.state.htmlReader;

		const holes = new Set<ASTNode>();
		for (;;) {
			const compiled = new CompiledHtml(originNodes, this.rawCode, this.state, {
				expanded: splitHtml.expanded,
				holes,
				context,
				isDocument,
				delimiters,
			});
			const htmlDoc = parser.parseCompiled(compiled, {
				// HTML emitted by a part of a Pug code is a partial — Pug itself owns the document boundary
				// (`doctype html`, `html(...)`, etc.). Force fragment parsing so parse5 doesn't fire
				// `missing-doctype` on every inline HTML chunk.
				documentMode: isDocument ? 'document' : 'fragment',
			});

			const ignored = findIgnoredTags(compiled, htmlDoc.nodeList);
			if (ignored.length > 0) {
				// A tag of Pug that HTML ignores where it is (`tr` in a `<div>`) is an element in the tree of Pug
				for (const node of ignored) {
					holes.add(node);
				}
				continue;
			}

			const { nodes, parseErrors } = mapToSource(compiled, htmlDoc, (offset, endOffset) =>
				this.sliceFragment(offset, endOffset),
			);
			// Surface tokenizer-level parse errors from the embedded HtmlInPugParser so users who opt in via
			// `severity.parseError` see them on the outer Pug document.
			this.accumulateParseErrors(parseErrors);
			return this.#placeNodes(nodes, parentNode, depth, this.#findFlatBlocks(compiled, nodes));
		}
	}

	/**
	 * Finds the statements that an element of HTML starts in a branch of and ends out of it, or the other way around. The
	 * blocks of such a statement have no content: what the branches have is beside them (`MLASTDocument#flatStatements`).
	 *
	 * @param compiled - The HTML
	 * @param nodes - The nodes that are read from it
	 * @returns The blocks of the statements
	 */
	#findFlatBlocks(
		compiled: CompiledHtml,
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		nodes: readonly MappedNode[],
	): ReadonlySet<ASTNode> {
		const closed = new Set<ASTNode>();
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		const findClosed = (siblings: readonly MappedNode[]) => {
			const holes = new Set<ASTNode | null>();
			for (const { part, children } of siblings) {
				if (part?.kind === 'hole') {
					holes.add(part.node);
				} else if (part?.kind === 'hole-end' && holes.has(part.node)) {
					closed.add(part.node!);
				}
				findClosed(children);
			}
		};
		findClosed(nodes);

		const flat = new Set<ASTNode>();
		for (const branches of compiled.statements) {
			if (branches.every(({ node, isEmpty }) => isEmpty || closed.has(node))) {
				continue;
			}
			for (const { node } of branches) {
				flat.add(node);
			}
			const statement = {
				branches: branches.map(({ node, startOffset, endOffset }) => ({
					...getBlockBehavior(node)!,
					startOffset,
					endOffset,
				})),
			};
			this.flatStatements = [...this.flatStatements, statement].toSorted(
				(a, b) => a.branches[0]!.startOffset - b.branches[0]!.startOffset,
			);
		}
		return flat;
	}

	/**
	 * Puts the nodes that are read from HTML in the tree, with the nodes of Pug in the places that they are compiled to.
	 *
	 * @param nodes - The nodes that have one parent, in the order of the source
	 * @param parentNode - The parent
	 * @param depth - The depth of the nodes
	 * @param flatBlocks - The blocks whose content is beside them
	 * @returns The nodes
	 */
	#placeNodes(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		nodes: readonly MappedNode[],
		parentNode: MLASTParentNode | null,
		depth: number,
		flatBlocks: ReadonlySet<ASTNode>,
	): readonly MLASTNodeTreeItem[] {
		const placed: MLASTNodeTreeItem[] = [];
		/** The node that is in the place of each one, by its `uuid`: what a node that the HTML parser moves is before */
		const placedOf = new Map<string, string>();
		const place = ({ node }: MappedNode, placedNodes: readonly MLASTNodeTreeItem[]) => {
			const target = 'movedBeforeUuid' in node && node.movedBeforeUuid && placedOf.get(node.movedBeforeUuid);
			for (const placedNode of placedNodes) {
				Object.assign(placedNode, target ? { movedBeforeUuid: target } : {});
			}
			if (placedNodes[0]) {
				placedOf.set(node.uuid, placedNodes[0].uuid);
			}
			placed.push(...placedNodes);
		};
		for (let i = 0; i < nodes.length; i++) {
			const mapped = nodes[i]!;
			const { node, part, html, startsInCDATASection, children } = mapped;
			if (part?.kind === 'end-tag' || part?.kind === 'hole-end') {
				continue;
			}
			const originNode = part?.node;
			if (originNode) {
				if (!this.state.splitHtml.expanded.has(originNode)) {
					place(mapped, this.nodeize(originNode, parentNode, depth));
					continue;
				}
				const pugNodes = this.nodeize(withoutChildren(originNode), parentNode, depth);
				place(mapped, pugNodes);
				if (flatBlocks.has(originNode)) {
					Object.assign(pugNodes[0]!, { blockBehavior: null, rendersNothing: true, renderedText: [] });
					continue;
				}
				if (originNode.type === 'Case') {
					// The keyword renders nothing, whether its content is in it or beside it
					Object.assign(pugNodes[0]!, { rendersNothing: true });
				}
				let content = children;
				if (part.kind === 'hole') {
					const end = nodes.findIndex(
						(after, j) => j > i && after.part?.kind === 'hole-end' && after.part.node === originNode,
					);
					// The block has no content when an element starts in it and ends out of it, or the other way around
					content = end === -1 ? [] : nodes.slice(i + 1, end);
					i = end === -1 ? i : end;
				}
				this.#placeChildren(pugNodes[0], content, flatBlocks);
				continue;
			}
			if (node.type === 'text') {
				const { raw, offset, line, col } = node;
				const token = { raw, offset, line, col, depth, parentNode };
				place(mapped, this.#visitTextOf(html, token, startsInCDATASection));
				continue;
			}
			Object.assign(node, { depth, parentNode, parentNodeUuid: parentNode?.uuid ?? null });
			if ('childNodes' in node) {
				Object.assign(node, { childNodes: [] });
			}
			place(mapped, [node]);
			this.#placeChildren(node, children, flatBlocks);
		}
		return placed;
	}

	#placeChildren(
		parentNode: MLASTNodeTreeItem | undefined,
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		children: readonly MappedNode[],
		flatBlocks: ReadonlySet<ASTNode>,
	) {
		if (parentNode?.type !== 'starttag' && parentNode?.type !== 'psblock') {
			return;
		}
		const nodes = this.#placeNodes(children, parentNode, parentNode.depth + 1, flatBlocks);
		this.appendChild(parentNode, ...nodes.filter(node => node.type !== 'doctype'));
	}

	afterTraverse(nodeTree: readonly MLASTNodeTreeItem[]) {
		const doctypes = findDoctypes(nodeTree);
		for (const { parentNode, uuid } of doctypes) {
			if (parentNode) {
				// A doctype is at the top of a tree, whatever is around it
				Object.assign(parentNode, { childNodes: parentNode.childNodes.filter(child => child.uuid !== uuid) });
			}
		}
		const invalidNodes = new Set<MLASTNodeTreeItem>(doctypes);
		return super.afterTraverse([
			...nodeTree.filter(node => !invalidNodes.has(node)),
			...doctypes.flatMap(node => this.#visitDoctypeOf(node)),
		]);
	}

	#visitDoctypeOf({ raw, offset, line, col }: MLASTInvalid): readonly MLASTNodeTreeItem[] {
		const doctype = raw.startsWith('<')
			? new HtmlParser().parse(raw, { documentMode: 'document' }).nodeList.find(node => node.type === 'doctype')
			: null;
		return this.visitDoctype({
			raw,
			offset,
			line,
			col,
			depth: 0,
			parentNode: null,
			// A `doctype` of Pug has a shorthand keyword (`doctype html`), so no public or system ID is in the source
			name: doctype?.name ?? raw,
			publicId: doctype?.publicId ?? '',
			systemId: doctype?.systemId ?? '',
		});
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
			readonly overwriteProps: Pick<MLASTElement, 'attributes'> &
				Partial<Pick<MLASTElement, 'elementType' | 'partialName' | 'writtenName'>>;
		},
	) {
		const elementType = options.overwriteProps.elementType ?? this.detectElementType(token.nodeName);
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
		renameAsHTMLParser(startTag);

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

/** The characters that HTML makes of what Pug outputs for a text */
function readOutput(output: string, parentNode: MLASTParentNode | null, startsInCDATASection?: boolean): string {
	if (isInForeignElement(parentNode)) {
		return readTextOfForeignElement(output, startsInCDATASection)
			.map(piece => piece.text)
			.join('');
	}
	const name = getTextOnlyElement(parentNode);
	return name && !ELEMENTS_WITH_CHARACTER_REFERENCES.has(name) ? output : decodeEntities(output);
}

function isInForeignElement(parentNode: MLASTParentNode | null): boolean {
	const element = getElementAround(parentNode);
	return element !== null && element.namespace !== 'http://www.w3.org/1999/xhtml';
}

/** The element that a node is in, over the blocks (`if`) that are around the node */
function getElementAround(parentNode: MLASTParentNode | null | undefined): MLASTElement | null {
	while (parentNode?.type === 'psblock') {
		parentNode = parentNode.parentNode;
	}
	return parentNode?.type === 'starttag' ? parentNode : null;
}

/**
 * @param parentNode - The parent of a text
 * @returns The name of the element whose content is text only that the text is in, or `null`
 */
function getTextOnlyElement(parentNode: MLASTParentNode | null | undefined): string | null {
	const element = getElementAround(parentNode);
	const name = element?.nodeName.toLowerCase();
	return name && TEXT_ONLY_ELEMENTS.has(name) && element?.namespace === 'http://www.w3.org/1999/xhtml' ? name : null;
}

/**
 * What HTML is read in when it is not read as that of a fragment: the start tags of the elements of SVG and MathML that
 * decide on the namespace of the elements in it, and on whether `<![CDATA[` starts a section. An integration point
 * (`title` of SVG) has elements of HTML in it, and is no element of HTML itself.
 *
 * @param parentNode - The parent of what the HTML makes
 * @returns The start tags, or `undefined` in an element of HTML
 */
function getContextOfHtml(parentNode: MLASTParentNode | null): string | undefined {
	const startTag = START_TAGS_OF_FOREIGN_CONTENT[getNamespace('g', parentNode)];
	const element = getElementAround(parentNode);
	if (startTag || !element) {
		return startTag;
	}
	const startTagAround = START_TAGS_OF_FOREIGN_CONTENT[element.namespace];
	if (!startTagAround) {
		return undefined;
	}
	const { nodeName } = element;
	// The one integration point that an attribute makes one
	const attribute = nodeName.toLowerCase() === 'annotation-xml' ? ' encoding="text/html"' : '';
	return `${startTagAround}<${nodeName}${attribute}>`;
}

const START_TAGS_OF_FOREIGN_CONTENT: Readonly<Partial<Record<NamespaceURI, string>>> = {
	'http://www.w3.org/2000/svg': '<svg>',
	'http://www.w3.org/1998/Math/MathML': '<math>',
};

/** The node without its content, which is placed apart */
function withoutChildren(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: ASTNode,
): ASTNode {
	return node.type === 'NamedBlock' ? { ...node, nodes: [] } : ({ ...node, block: null } as ASTNode);
}

/**
 * What code that has no block renders, as far as it tells: nothing for one without output (`- a`) that calls no function
 * of the template, which may have a block (`- function item()`) and renders it where it is called, and the string that it
 * is (`= "a"`). A string with an escape sequence, and one that is not escaped and that may be markup, is not read.
 *
 * @param node - A node
 * @param raw - The source of the node
 */
function readTextOfCode(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: ASTNode,
	raw: string,
): Pick<MLASTPreprocessorSpecificBlock, 'renderedText'> {
	if (node.type !== 'Code' || node.block?.nodes.length) {
		return {};
	}
	if (!node.buffer) {
		return mayCallFunctionOfTemplate(node.val, 'js') ? {} : { renderedText: [] };
	}
	const text = /^(["'])((?:(?!\1)[^\\\n])*)\1$/.exec(node.val.trim())?.[2];
	if (text === undefined || (!node.mustEscape && /[&<]/.test(text))) {
		return {};
	}
	const start = raw.search(/["']/) + 1;
	return { renderedText: text === '' ? [] : [{ text, start, end: start + text.length }] };
}

/**
 * Whether a node is code that renders no element but those that are written in it: one whose output is escaped (`= a`,
 * `#{a}`), or that has none (`- a`) and calls no function of the template. One whose output is not escaped (`!= a`, `!{a}`) may render any.
 *
 * @see https://pugjs.org/language/code.html#unbuffered-code
 * > Unbuffered code starts with `-`. It does not directly add anything to the output.
 * @see https://pugjs.org/language/code.html#buffered-code
 * > For security, buffered code is first HTML escaped.
 */
function rendersNoOtherElement(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: ASTNode,
): boolean {
	return node.type === 'Code' && (node.buffer ? node.mustEscape : !mayCallFunctionOfTemplate(node.val, 'js'));
}
