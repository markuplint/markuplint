import type { JSXComment, JSXNode } from './jsx.js';
import type {
	MLASTBlockBehavior,
	MLASTChildNode,
	MLASTNodeTreeItem,
	MLASTParentNode,
	MLASTPreprocessorSpecificBlock,
	MLASTTextPiece,
} from '@markuplint/ml-ast';
import type { ChildToken, Token } from '@markuplint/parser-utils';

import {
	Parser,
	ParserError,
	PositionFinder,
	getNamespace,
	isPotentialCustomElementName,
	rendersChildNodes,
} from '@markuplint/parser-utils';
import { readText } from '@markuplint/shared';

import { jsxParser, attrParser, getName } from './jsx.js';
import { extractJSXFromCall } from './extract-jsx-from-call.js';
import { readRenderedText } from './rendered-text.js';
import { rendersUnknownElement } from './unknown-element.js';

type State = {
	/** In the order of the code */
	comments: readonly JSXComment[];
	/** The psblocks by the id of the element that they are in, each list in the order of the code */
	blocks: Map<number | null, MLASTPreprocessorSpecificBlock[]>;
};

/** Which integration points React follows ({@link JSXParser}) */
const INTEGRATION_POINTS = 'foreign-object';

/**
 * ECMAScript `IdentifierStart`, as `JSXIdentifier` starts (https://react.github.io/jsx/#prod-JSXIdentifier).
 * `@markuplint/mdx-parser` has the same constant: keep the two in step.
 */
const JSX_IDENTIFIER_START = /^[\p{ID_Start}$_]/u;

/**
 * Unlike most framework parsers, this extends the base `Parser` class directly
 * rather than `HtmlParser`: tokenization is done by
 * `@typescript-eslint/typescript-estree` instead of parse5, so the HTML-specific
 * behaviors of `HtmlParser` (ghost elements, head/body optimization, fragment
 * detection) are not needed.
 */
class JSXParser extends Parser<JSXNode, State> {
	#parentIdMap = new WeakMap<MLASTNodeTreeItem, number | null>();

	constructor() {
		super(
			{
				endTagType: 'xml',
				spaceInSelfClosing: true,
				booleanish: true,
				// A value in `{…}` is JavaScript
				attrExpressionLanguage: 'javascript',
				tagNameCaseSensitive: true,
				attrNameCaseSensitive: true,
				attrNameRoute: 'dom-api',
				// The attributes are the props object of the element, where a later key replaces an earlier one
				duplicateAttrPrecedence: 'last',
				// A string attribute is decoded by the rules of JSX
				attrValueDecoding: 'jsx',
				textReading: 'jsx',
				// React makes an element in the namespace of its parent, and one in `foreignObject` in the HTML namespace
				// @see https://github.com/facebook/react/blob/main/packages/react-dom-bindings/src/client/ReactFiberConfigDOM.js#getChildHostContextProd
				integrationPoints: INTEGRATION_POINTS,
				markupInCode: true,
			},
			{
				comments: [],
				blocks: new Map(),
			},
		);
	}

	/**
	 * The text that the children of a raw-text element render: a `JSXText` with its white space collapsed as JSX
	 * collapses it, and a literal (`{'{"imports":{}}'}`, a template literal without substitutions) as its value. Any
	 * other expression, and an element, is code whose text the markup does not tell (`null`).
	 *
	 * @param children - The children of the raw-text element
	 * @returns The text, or `null` when it is not known
	 * @see https://react.github.io/jsx/#prod-JSXChild
	 */
	renderRawText(children: readonly JSXNode[]): string | null {
		let text = '';
		for (const child of children) {
			switch (child.type) {
				case 'JSXText': {
					// Babel makes a space of a tab, wherever it is
					text += textOf(readText(child.raw, 'jsx')).replaceAll('\t', ' ');
					break;
				}
				case 'JSXExpressionContainer': {
					const pieces = readRenderedText(child, this.rawCode);
					if (!pieces || !isKnown(pieces)) {
						return null;
					}
					text += textOf(pieces);
					break;
				}
				default: {
					return null;
				}
			}
		}
		return text;
	}

	tokenize() {
		const ast = jsxParser(this.rawCode);
		this.state.comments = ast
			.filter((node): node is JSXComment => node.type === 'Block' || node.type === 'Line')
			.toSorted((a, b) => a.range[0] - b.range[0]);
		return {
			ast,
			isFragment: true,
		};
	}

	parseError(error: any) {
		// TSError from @typescript-eslint/typescript-estree exposes
		// `index` as a prototype getter property.
		// Some runtimes (e.g. Bun) may fail the `in` check for a
		// getter, so we read `error.location.start` (an own property
		// on TSError) directly instead.
		if (error instanceof Error && 'location' in error) {
			const loc = error.location as { start?: { offset: number } };
			if (loc.start) {
				// Its `line` and `column` are not used: the column is 0-based, and a CR without an LF, U+2028 and
				// U+2029 start a line
				return new ParserError(error.message, new PositionFinder(this.rawCode).at(loc.start.offset));
			}
		}
		return super.parseError(error);
	}

	/**
	 * Rebuilds parent-child relationships for psblock nodes
	 * (e.g. `JSXExpressionContainer`). This is necessary because `jsxParser()`
	 * returns a flat list: JSX elements found inside expression containers are
	 * collected separately from their containers, so the containment recorded
	 * via `__parentId` in `#parentIdMap` must be re-applied here by adopting
	 * orphan nodes as children of the corresponding psblock: of the psblocks that
	 * are in the same element, the one that the node is written in.
	 *
	 * @param nodeTree - The traversed node tree
	 * @returns The node tree with psblock children re-attached
	 */
	afterTraverse(nodeTree: readonly MLASTNodeTreeItem[]) {
		nodeTree = super.afterTraverse(nodeTree);

		// Grouped by the id of the element around them, each group in reverse order so that `pop()` gives the first one
		const orphans = new Map<number | null, MLASTChildNode[]>();
		for (const node of nodeTree.toReversed()) {
			const parentId = this.#parentIdMap.get(node);
			if (parentId === undefined || node.type === 'doctype' || node.parentNode) {
				continue;
			}
			const siblings = orphans.get(parentId) ?? [];
			siblings.push(node);
			orphans.set(parentId, siblings);
		}

		this.walk(nodeTree, psBlockNode => {
			if (psBlockNode.type !== 'psblock') {
				return;
			}

			// The psblocks of one element come in the order of the code, so a node before the end of this one is in it
			const siblings = orphans.get(this.#parentIdMap.get(psBlockNode) ?? null);
			const endOffset = psBlockNode.offset + psBlockNode.raw.length;
			const adopted: MLASTChildNode[] = [];
			let node: MLASTChildNode | undefined;
			while ((node = siblings?.at(-1)) && node.offset < endOffset) {
				siblings?.pop();
				this.#deepen(node, psBlockNode.depth + 1 - node.depth);
				adopted.push(node);
			}

			this.appendChild(psBlockNode, ...adopted);
		});

		return nodeTree;
	}

	nodeize(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		originNode: JSXNode,
		parentNode: MLASTParentNode | null,
		depth: number,
	) {
		if (originNode.__alreadyNodeized) {
			return [];
		}

		originNode.__alreadyNodeized = true;

		switch (originNode.type) {
			case 'Block':
			case 'Line': {
				const token = this.sliceFragment(originNode.range[0], originNode.range[1]);
				return this.visitComment({
					...token,
					depth,
					parentNode,
				});
			}
			case 'JSXText': {
				const token = this.sliceFragment(originNode.range[0], originNode.range[1]);
				const nodes = this.visitText({
					...token,
					depth,
					parentNode,
				});

				for (const node of nodes) {
					this.#parentIdMap.set(node, originNode.__parentId ?? null);
					// JSX decodes the character references of its text by its own rules (the XHTML set, with a
					// semicolon), which `value` of typescript-estree has. `visitText` without searching for tags
					// makes one text node of the token, so the value is the data of that node.
					if (node.type === 'text') {
						Object.assign(node, { data: originNode.value });
					}
				}

				return nodes;
			}
			case 'JSXElement':
			case 'JSXFragment': {
				const isFragment = originNode.type === 'JSXFragment';
				const openTag = isFragment ? originNode.openingFragment : originNode.openingElement;
				const nodeName = isFragment ? '#jsx-fragment' : getName(originNode.openingElement.name);

				let token = this.sliceFragment(openTag.range[0], openTag.range[1]);

				// Masks comments that fall within the opening tag with spaces
				// so that comment syntax does not confuse the tag attribute
				// parser. The replacement must keep the same string length
				// (offset positions depend on it) and must preserve newlines
				// (line numbers depend on them).
				for (const comment of this.#getCommentsIn(openTag.range[0], openTag.range[1])) {
					const raw = token.raw;
					const commentToken = this.sliceFragment(comment.range[0], comment.range[1]);

					const startOffset = comment.range[0] - openTag.range[0];
					const endOffset = startOffset + commentToken.raw.length;

					const maskedCode =
						raw.slice(0, startOffset) + commentToken.raw.replaceAll(/[^\n]/g, ' ') + raw.slice(endOffset);

					token = {
						...token,
						raw: maskedCode,
					};
				}

				// `afterTraverse()` puts the element in the block that it is written in, which is too late for what is
				// read by its namespace
				const block = parentNode ? null : this.#findBlockAround(originNode);
				const nameOfElement = this.detectElementType(nodeName) === 'authored' ? null : nodeName;

				const nodes = this.visitElement(
					{
						...token,
						depth,
						parentNode,
						nodeName,
					},
					originNode.children,
					{
						namelessFragment: true,
						overwriteProps: {
							// `<React.Fragment>` and `<Fragment>` are the long forms of `<>`: React renders no element for them
							// @see https://react.dev/reference/react/Fragment
							...(/^(?:React\.)?Fragment$/.test(nodeName) ? { isFragment: true } : {}),
							...(block ? { namespace: getNamespace(nameOfElement, block, INTEGRATION_POINTS) } : {}),
						},
						createEndTagToken: () => {
							const closeTag = isFragment ? originNode.closingFragment : originNode.closingElement;

							if (!closeTag) {
								return null;
							}
							const token = this.sliceFragment(closeTag.range[0], closeTag.range[1]);

							return {
								...token,
								depth,
								parentNode,
							};
						},
					},
				);

				for (const node of nodes) {
					this.#parentIdMap.set(node, originNode.__parentId ?? null);
				}

				return nodes;
			}
			default: {
				const token = this.sliceFragment(originNode.range[0], originNode.range[1]);

				const childNodes: JSXNode[] = [];
				let blockBehavior: MLASTBlockBehavior | null = null;

				const renderedText =
					originNode.type === 'JSXExpressionContainer'
						? readRenderedText(originNode, this.rawCode)
						: undefined;

				const mapReturn = extractJSXFromCall(originNode, 'map');

				if (mapReturn) {
					childNodes.push(mapReturn);
					blockBehavior = {
						type: 'each',
						expression: token.raw,
					};
				}

				const nodes = this.visitPsBlock(
					{
						...token,
						depth,
						parentNode,
						nodeName: originNode.type,
						isFragment: true,
						...(renderedText ? { renderedText } : {}),
						rendersUnknownElement: rendersUnknownElement(originNode),
						rendersChildNodes:
							originNode.type === 'JSXExpressionContainer'
								? rendersChildNodes(originNode.expression)
								: undefined,
					},
					childNodes,
					blockBehavior,
					originNode,
				);

				for (const node of nodes) {
					this.#parentIdMap.set(node, originNode.__parentId ?? null);
				}

				const [block] = nodes;
				if (block?.type === 'psblock') {
					const parentId = originNode.__parentId ?? null;
					const blocks = this.state.blocks.get(parentId) ?? [];
					blocks.push(block);
					this.state.blocks.set(parentId, blocks);
				}

				return nodes;
			}
		}
	}

	/**
	 * The psblock that an element is written in, when that is not another element: the last of those of the element
	 * around it that starts before it, when it does not end before it too (an element in an attribute is in none).
	 */
	#findBlockAround({ range, __parentId }: JSXNode): MLASTPreprocessorSpecificBlock | null {
		const blocks = this.state.blocks.get(__parentId ?? null) ?? [];
		let low = 0;
		let high = blocks.length;
		while (low < high) {
			const middle = Math.floor((low + high) / 2);
			if (blocks[middle]!.offset < range[0]) {
				low = middle + 1;
			} else {
				high = middle;
			}
		}
		const block = blocks[low - 1];
		return block && range[0] < block.offset + block.raw.length ? block : null;
	}

	afterFlattenNodes(nodeList: readonly MLASTNodeTreeItem[]) {
		return super.afterFlattenNodes(nodeList, {
			exposeWhiteSpace: false,
			exposeInvalidNode: false,
		});
	}

	/** Adds the levels to the depth of the node and of all that is in it. */
	#deepen(node: MLASTChildNode, levels: number) {
		this.updateLocation(node, { depth: node.depth + levels });
		for (const child of 'childNodes' in node ? node.childNodes : []) {
			this.#deepen(child, levels);
		}
	}

	#getCommentsIn(start: number, end: number): readonly JSXComment[] {
		const { comments } = this.state;
		let low = 0;
		let high = comments.length;
		while (low < high) {
			const middle = Math.floor((low + high) / 2);
			if (comments[middle]!.range[0] < start) {
				low = middle + 1;
			} else {
				high = middle;
			}
		}
		let last = low;
		while (last < comments.length && comments[last]!.range[0] < end) {
			last++;
		}
		return comments.slice(low, last);
	}

	/**
	 * JSX comments use JavaScript syntax rather than HTML bogus comments,
	 * so the resulting comment nodes must not be flagged as bogus.
	 */
	visitComment(token: ChildToken) {
		return super.visitComment(token).map(node => {
			if (node.type === 'comment') {
				return {
					...node,
					isBogus: false,
				};
			}
			return node;
		});
	}

	/**
	 * IDL attribute name mapping is not performed here; it is handled
	 * declaratively by react-spec's acceptedAttrNames and ml-core's attr
	 * resolution.
	 */
	visitAttr(token: Token) {
		const attr = super.visitAttr(token, {
			quoteSet: [
				{ start: '"', end: '"', type: 'string' },
				{ start: "'", end: "'", type: 'string' },
				{ start: '{', end: '}', type: 'script', parser: attrParser },
			],
		});

		if (attr.type === 'spread') {
			return attr;
		}

		if (attr.startQuote.raw === '{' && attr.endQuote.raw === '}') {
			this.updateAttr(attr, {
				isDynamicValue: true,
			});
		}

		return attr;
	}

	parseCodeFragment(token: ChildToken, options?: Parameters<Parser<JSXNode, State>['parseCodeFragment']>[1]) {
		return super.parseCodeFragment(token, {
			...options,
			namelessFragment: true,
		});
	}

	/**
	 * > We recommend naming components with a capital letter.
	 * > If you do have a component that starts with a lowercase letter,
	 * > assign it to a capitalized variable before using it in JSX.
	 *
	 * A name is a component's by `isComponentName` below, which also takes `$`, `_` and a non-ASCII
	 * initial, and not a name with a `-`.
	 *
	 * @see https://reactjs.org/docs/jsx-in-depth.html#user-defined-components-must-be-capitalized
	 */
	detectElementType(nodeName: string) {
		return super.detectElementType(nodeName, (name: string) => this.isComponentName(name));
	}

	/**
	 * A JSX element name starts with an ECMAScript `IdentifierStart`: `$`, `_` and a letter of any
	 * script, not only an ASCII letter. The tag scanner of `@markuplint/parser-utils` reads a tag
	 * only after this says so, so `<$Ui>`, `<_Ui>` and `<Éa>` are elements named as written.
	 *
	 * @see https://react.github.io/jsx/#prod-JSXIdentifier
	 */
	isTagNameStart(char: string): boolean {
		return JSX_IDENTIFIER_START.test(char);
	}

	/**
	 * A JSX element name is a component, a reference to a variable, unless it starts with a lowercase
	 * ASCII letter or has a `-`; a `.` makes it a member expression. That is what the JSX compilers
	 * decide (`isIntrinsicJsxName` of TypeScript is `ch >= 'a' && ch <= 'z' || name.includes('-')`), so
	 * `_Layout`, `$Ui` and `Ärger` are components, and `detectElementType` above asks this method, so
	 * the element type of a tag and the binding of an import of the same name agree.
	 *
	 * A name of a custom element (`my-widget.v2`) and the name of a fragment (`#jsx-fragment`) are not.
	 *
	 * Kept in step with `@markuplint/mdx-parser`, which has the same rule.
	 *
	 * @see https://www.typescriptlang.org/docs/handbook/jsx.html#intrinsic-elements
	 * @see https://react.github.io/jsx/#prod-JSXIdentifier
	 */
	isComponentName(name: string): boolean {
		if (isPotentialCustomElementName(name)) {
			return false;
		}
		return name.includes('.') || (JSX_IDENTIFIER_START.test(name) && !/^[a-z]/.test(name) && !name.includes('-'));
	}
}

export const parser = new JSXParser();

function isKnown(pieces: readonly (MLASTTextPiece | null)[]): pieces is readonly MLASTTextPiece[] {
	return !pieces.includes(null);
}

function textOf(pieces: readonly { readonly text: string }[]): string {
	return pieces.map(({ text }) => text).join('');
}
