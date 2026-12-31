import type { MLASTNodeTreeItem, MLASTParentNode } from '@markuplint/ml-ast';
import type { Token } from '@markuplint/parser-utils';
import type { RootContent } from 'mdast';
import type { MdxJsxFlowElement, MdxJsxTextElement } from 'mdast-util-mdx-jsx';

import { MarkdownAwareParser } from '@markuplint/markdown-parser';
import { ParserError, isPotentialCustomElementName } from '@markuplint/parser-utils';
import remarkFrontmatter from 'remark-frontmatter';
import remarkGfm from 'remark-gfm';
import remarkMdx from 'remark-mdx';
import remarkParse from 'remark-parse';
import { unified } from 'unified';

type MdastNode = RootContent;

/**
 * ECMAScript `IdentifierStart`, as `JSXIdentifier` starts (https://react.github.io/jsx/#prod-JSXIdentifier).
 * `@markuplint/jsx-parser` has the same constant: keep the two in step.
 */
const JSX_IDENTIFIER_START = /^[\p{ID_Start}$_]/u;

/**
 * Parser for MDX files that maps JSX elements to markuplint's AST.
 *
 * Uses remark-parse + remark-mdx to produce an MDX-extended mdast,
 * then converts JSX elements to MLASTElement nodes and delegates
 * Markdown content to the shared MarkdownAwareParser base class.
 *
 * remark-parse + remark-mdx was chosen over `@mdx-js/mdx`, which wraps the
 * same two packages and adds about 24 unnecessary dependencies for JS
 * compilation that linting does not need; the parse-stage mdast is identical
 * either way.
 *
 * Targets MDX v2/v3 only: MDX v1 uses a fundamentally different parser
 * architecture with no shared code, is deprecated, and the ecosystem has
 * migrated to v2/v3.
 *
 * No dedicated `@markuplint/mdx-spec` package exists because MDX uses React
 * JSX syntax; pair this parser with `@markuplint/react-spec`, which provides
 * the JSX attribute mappings (e.g. `className` -> `class`).
 */
class MDXParser extends MarkdownAwareParser {
	constructor() {
		super({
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
			// A string attribute is decoded with the HTML set of names and a semicolon
			// @see https://github.com/syntax-tree/mdast-util-mdx-jsx/blob/main/lib/index.js#exitMdxJsxTagAttributeValueLiteral
			attrValueDecoding: 'mdx',
			// The JSX of MDX is rendered by React or another JSX runtime, which follows `foreignObject` only
			integrationPoints: 'foreign-object',
			// remark strips a leading BOM itself and counts from the next character
			leadingBom: 'strip',
			hasChildrenProp: true,
		});
	}

	/**
	 * Tokenizes the raw MDX source into an mdast tree.
	 *
	 * Resets parser state, parses via remark (with GFM, MDX, and frontmatter
	 * plugins), collects link/image reference definitions, and flattens
	 * JSX elements out of paragraph wrappers.
	 *
	 * @returns The flattened mdast children and fragment flag.
	 */
	tokenize() {
		this.resetMarkdownState();

		const processor = unified().use(remarkParse).use(remarkGfm).use(remarkMdx).use(remarkFrontmatter, ['yaml']);

		const mdast = processor.parse(this.rawCode);

		this.collectDefinitions(mdast.children);

		return {
			ast: flattenMdastChildren(mdast.children),
			isFragment: true,
		};
	}

	/**
	 * mdast-util-mdx-jsx gives no place to its error for a tag that is open at the end of the document. The place is
	 * only in the message, and vfile-message puts `1:1`, which stands for no place, before it.
	 */
	parseError(error: any): ParserError {
		if (error?.ruleId === 'end-tag-mismatch' && !error.place) {
			const [, line, col] = /\((\d+):(\d+)-\d+:\d+\)$/.exec(error.reason) ?? [];
			if (line && col) {
				return new ParserError(error.reason, { line: Number(line), col: Number(col) });
			}
		}
		return super.parseError(error);
	}

	/**
	 * Converts a single mdast node into markuplint AST nodes.
	 *
	 * Handles MDX-specific nodes (JSX elements, expressions, ESM imports/exports)
	 * first, then delegates to the shared `nodeizeMarkdownNode()` for common
	 * Markdown constructs.
	 *
	 * @param originNode - The mdast node to convert.
	 * @param parentNode - Parent AST node, or `null` for top-level.
	 * @param depth - Current nesting depth.
	 * @returns An array of markuplint AST nodes.
	 */
	nodeize(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		originNode: MdastNode,
		parentNode: MLASTParentNode | null,
		depth: number,
	) {
		const position = originNode.position;
		if (!position) {
			return [];
		}

		const offset = position.start.offset ?? 0;
		const endOffset = position.end.offset ?? offset;
		const token = this.sliceFragment(offset, endOffset);

		// MDX-specific node types first
		switch (originNode.type) {
			case 'mdxJsxFlowElement':
			case 'mdxJsxTextElement': {
				return this.#visitJsxElement(originNode, token, depth, parentNode);
			}
			case 'mdxFlowExpression':
			case 'mdxTextExpression': {
				return this.visitPsBlock({
					...token,
					depth,
					parentNode,
					nodeName: originNode.type,
					isFragment: false,
				});
			}
			case 'mdxjsEsm': {
				// `readMdxEsm` of `@markuplint/pretenders`, which can be of another release, finds the imports by this name
				return this.visitPsBlock({
					...token,
					depth,
					parentNode,
					nodeName: 'mdxjsEsm',
					isFragment: false,
				});
			}
		}

		// Try common Markdown node handling
		const result = this.nodeizeMarkdownNode(originNode, token, offset, endOffset, depth, parentNode);
		if (result !== null) {
			return result;
		}

		switch (originNode.type) {
			case 'text': {
				// The text as Markdown reads it: character references decoded, backslash escapes removed. `visitText`
				// without searching for tags makes one text node of the token, so the value is the data of that node.
				return this.visitText({
					...token,
					depth,
					parentNode,
				}).map(node => (node.type === 'text' ? Object.assign(node, { data: originNode.value }) : node));
			}
			case 'html': {
				return this.parseCodeFragment({
					...token,
					depth,
					parentNode,
				});
			}
			default: {
				// Unhandled node types fallback to psblock
				return this.visitPsBlock({
					...token,
					depth,
					parentNode,
					nodeName: originNode.type,
					isFragment: false,
				});
			}
		}
	}

	/**
	 * Processes a JSX attribute token with dynamic value detection.
	 * IDL attribute name mapping is now handled declaratively by the spec's
	 * acceptedAttrNames and ml-core's attr resolution.
	 *
	 * @param token - The raw attribute token from the source.
	 * @returns The processed attribute node.
	 */
	visitAttr(token: Token) {
		const attr = super.visitAttr(token, {
			quoteSet: [
				{ start: '"', end: '"', type: 'string' },
				{ start: "'", end: "'", type: 'string' },
				{ start: '{', end: '}', type: 'script' },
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

	/**
	 * An MDX element is `authored` when its name is a component's (`isComponentName` below: a name that
	 * does not start with a lowercase ASCII letter, or a member expression), a web component when it
	 * is a custom element name, and `html` otherwise.
	 *
	 * @param nodeName - The element name to classify.
	 * @returns The element type (`'html'`, `'web-component'` or `'authored'`).
	 */
	detectElementType(nodeName: string) {
		return super.detectElementType(nodeName, (name: string) => this.isComponentName(name));
	}

	/**
	 * An MDX element name starts with an ECMAScript `IdentifierStart` as a JSX one does: `$`, `_` and a letter of any
	 * script, not only an ASCII letter.
	 *
	 * @param char - The character that follows `<`
	 * @returns Whether it starts a tag name
	 */
	isTagNameStart(char: string): boolean {
		return JSX_IDENTIFIER_START.test(char);
	}

	/**
	 * An MDX component is a JSX element, so a name is a component unless it starts with a lowercase
	 * ASCII letter or has a `-`; a `.` makes it a member expression. The rule is the one of
	 * `@markuplint/jsx-parser` (see `JSXParser#isComponentName` there for the grounds), which this
	 * package does not depend on: keep the two in step.
	 *
	 * @param name - A tag name as written, case kept
	 * @returns Whether the name is a component's
	 */
	isComponentName(name: string): boolean {
		if (isPotentialCustomElementName(name)) {
			return false;
		}
		return name.includes('.') || (JSX_IDENTIFIER_START.test(name) && !/^[a-z]/.test(name) && !name.includes('-'));
	}

	#visitJsxElement(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		originNode: MdxJsxFlowElement | MdxJsxTextElement,
		token: Token,
		depth: number,
		parentNode: MLASTParentNode | null,
	): readonly MLASTNodeTreeItem[] {
		const children = originNode.children;
		const isSelfClosing = /\/\s*>\s*$/.test(token.raw);

		if (isSelfClosing || children.length === 0) {
			const parsedNodes = this.parseCodeFragment(
				{
					...token,
					depth,
					parentNode,
				},
				{ namelessFragment: true },
			);

			const startTag = parsedNodes.at(0);
			if (!startTag || startTag.type !== 'starttag') {
				return this.visitPsBlock({
					...token,
					depth,
					parentNode,
					nodeName: originNode.type,
					isFragment: false,
				});
			}

			return super.visitElement({ ...startTag, parentNode: startTag.parentNode ?? null }, [], {
				namelessFragment: true,
				createEndTagToken: () => null,
			});
		}

		const firstChild = children[0];
		const lastChild = children.at(-1);
		const firstChildOffset = firstChild?.position?.start.offset ?? token.offset + token.raw.length;
		const lastChildEndOffset = lastChild?.position?.end.offset ?? firstChildOffset;
		const elementEndOffset = originNode.position?.end.offset ?? 0;

		const startTagToken = this.sliceFragment(token.offset, firstChildOffset);

		const parsedNodes = this.parseCodeFragment(
			{
				...startTagToken,
				depth,
				parentNode,
			},
			{ namelessFragment: true },
		);

		const startTag = parsedNodes.at(0);
		if (!startTag || startTag.type !== 'starttag') {
			return this.visitPsBlock({
				...token,
				depth,
				parentNode,
				nodeName: originNode.type,
				isFragment: false,
			});
		}

		return super.visitElement(
			{ ...startTag, parentNode: startTag.parentNode ?? null },
			[...children] as MdastNode[],
			{
				namelessFragment: true,
				createEndTagToken: () => {
					if (lastChildEndOffset >= elementEndOffset) {
						return null;
					}
					const endTagToken = this.sliceFragment(lastChildEndOffset, elementEndOffset);
					if (!endTagToken.raw.trim()) {
						return null;
					}
					return {
						...endTagToken,
						depth,
						parentNode,
					};
				},
			},
		);
	}
}

/**
 * remark-mdx wraps inline JSX elements that appear in flowing text in
 * `paragraph` nodes; unwrapping them keeps the JSX elements directly
 * accessible to lint rules, while pure-Markdown paragraphs are kept as-is.
 *
 * Only inspects direct children of root; does not recurse into nested nodes.
 */
// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
function flattenMdastChildren(children: MdastNode[]): MdastNode[] {
	const result: MdastNode[] = [];

	for (const child of children) {
		if (child.type === 'paragraph' && 'children' in child) {
			const pgChildren = (child as { children: MdastNode[] }).children;
			const hasJsx = pgChildren.some(c => c.type === 'mdxJsxTextElement' || c.type === 'mdxTextExpression');

			if (hasJsx) {
				result.push(...pgChildren);
			} else {
				result.push(child);
			}
		} else {
			result.push(child);
		}
	}

	return result;
}

export const parser = new MDXParser();
