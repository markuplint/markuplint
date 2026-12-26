import type { Node } from './to-nodes.js';
import type { MLASTElement, MLASTNodeTreeItem, MLASTParentNode } from '@markuplint/ml-ast';
import type { ChildToken, Token } from '@markuplint/parser-utils';

import {
	AttrState,
	Parser,
	ParserError,
	applyRootNamespace,
	isPotentialCustomElementName,
} from '@markuplint/parser-utils';

import { astroParse } from './astro-parser.js';
import { detectBlockBehavior } from './detect-block-behavior.js';
import { ASTRO_LITERAL_VALUES } from './literal-values.js';
import { extractSpreadAttribute, splitTemplateLiteralAttribute } from './spread-attr.js';
import { toNodes } from './to-nodes.js';

/**
 * Parser implementation for Astro component templates.
 * Extends the base Parser to handle Astro-specific syntax including frontmatter blocks,
 * expression containers (`{}`), component/element/fragment types, Astro directives
 * (e.g., `class:list`, `set:html`), and shorthand attributes.
 *
 * When forward-porting a fix from the `v4` branch, beware the `Token` field
 * rename: v4 uses `startOffset` / `startLine` / `startCol` where this branch
 * uses `offset` / `line` / `col` (also in AST properties asserted in spec
 * files). The build surfaces mismatches as `TS2339`.
 */
class AstroParser extends Parser<Node> {
	constructor() {
		super({
			// Astro requires explicit closing tags like XML.
			endTagType: 'xml',
			// Accepts both HTML void elements and XML-style self-closing (`<Component />`).
			selfCloseType: 'html+xml',
			spaceInSelfClosing: true,
			commentsInTag: true,
			// Distinguishes components (`<MyComp>`) from HTML elements (`<div>`).
			tagNameCaseSensitive: true,
			// A value in `{…}` is JavaScript
			attrExpressionLanguage: 'javascript',
			literalValues: ASTRO_LITERAL_VALUES,
			// The compiler of Astro 7 (`@astrojs/compiler-rs`) writes an HTML element into an HTML string (the first of
			// two attributes of one name), and passes the attributes of a component and of a custom element as a props
			// object to `$$renderComponent`, where a later key replaces an earlier one
			// @see https://github.com/withastro/compiler-rs/blob/main/crates/astro_codegen/src/printer/components.rs
			componentDuplicateAttrPrecedence: 'last',
			// and the string values of those props as written, with no character reference decoded (the Go compiler of
			// Astro 5 and earlier decoded them)
			componentAttrValueDecoding: 'none',
			// `<slot />` is replaced with the children that the page or the layout passes to the component,
			// not the HTML `slot` element of a shadow tree
			// @see https://docs.astro.build/en/basics/astro-components/#slots
			slotElement: 'framework',
		});
	}

	tokenize() {
		return {
			ast: toNodes(astroParse(this.rawCode)),
			isFragment: true,
		};
	}

	/**
	 * Converts an Astro AST node into markuplint node tree items.
	 * Handles frontmatter, doctype, text, comment, component/element/fragment,
	 * and expression nodes.
	 *
	 * @param originNode - The Astro AST node to convert
	 * @param parentNode - The parent node in the markuplint tree, or null for root nodes
	 * @param depth - The nesting depth of the node
	 * @returns An array of markuplint node tree items
	 */
	nodeize(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		originNode: Node,
		parentNode: MLASTParentNode | null,
		depth: number,
	) {
		const offset = originNode.start;
		const endOffset = originNode.end;
		const token = this.sliceFragment(offset, endOffset);

		switch (originNode.type) {
			case 'frontmatter': {
				return this.visitPsBlock({
					...token,
					depth,
					parentNode,
					nodeName: 'Frontmatter',
					isFragment: false,
					renderedText: [],
				});
			}
			case 'doctype': {
				return this.visitDoctype({
					...token,
					depth,
					parentNode,
					name: originNode.value,
					publicId: '',
					systemId: '',
				});
			}
			case 'text': {
				if (parentNode?.type === 'psblock') {
					return [];
				}
				return this.visitText({
					...token,
					depth,
					parentNode,
				});
			}
			case 'comment': {
				return this.visitComment({
					...token,
					depth,
					parentNode,
				});
			}
			case 'element': {
				return this.visitElement(
					{
						...token,
						depth,
						parentNode,
					},
					originNode.children,
					{ overwriteProps: getSlotTarget(originNode, parentNode) },
				);
			}
			case 'expression': {
				const firstChild = originNode.children.at(0);
				const lastChild = originNode.children.at(-1);

				let startExpressionRaw = token.raw;
				let startExpressionStartLine = token.line;
				let startExpressionStartCol = token.col;

				const nodes: MLASTNodeTreeItem[] = [];

				let closeExpressionLocation: Token | null = null;

				if (firstChild && lastChild && firstChild !== lastChild) {
					// The code before the first element is a text, unless it is `{` alone. So is the code after the last one.
					const startExpressionEndOffset = firstChild.type === 'text' ? firstChild.end : firstChild.start;
					const startExpressionLocation = this.sliceFragment(offset, startExpressionEndOffset);

					startExpressionRaw = startExpressionLocation.raw;
					startExpressionStartLine = startExpressionLocation.line;
					startExpressionStartCol = startExpressionLocation.col;

					closeExpressionLocation = this.sliceFragment(
						lastChild.type === 'text' ? lastChild.start : lastChild.end,
						endOffset,
					);
				}

				const blockBehavior = detectBlockBehavior(startExpressionRaw);
				const slotTarget = getSlotTarget(originNode, parentNode);

				nodes.push(
					...this.visitPsBlock(
						{
							raw: startExpressionRaw,
							offset,
							line: startExpressionStartLine,
							col: startExpressionStartCol,
							depth,
							parentNode,
							nodeName: 'MustacheTag',
							isFragment: true,
							rendersChildNodes: originNode.rendersChildNodes,
							...slotTarget,
						},
						originNode.children,
						blockBehavior,
					),
					...(closeExpressionLocation
						? this.visitPsBlock(
								{
									...closeExpressionLocation,
									depth,
									parentNode,
									nodeName: 'MustacheTag',
									isFragment: false,
									// What is after an element of the expression may be a text (`{a ? <b /> : name}`)
									renderedText: originNode.rendersOnlyElements ? [] : [null],
									...slotTarget,
								},
								[],
								blockBehavior
									? {
											type: 'end',
											expression: closeExpressionLocation.raw,
										}
									: undefined,
							)
						: []),
				);

				return nodes;
			}
			default: {
				return [];
			}
		}
	}

	afterFlattenNodes(nodeList: readonly MLASTNodeTreeItem[]) {
		const result = super.afterFlattenNodes(nodeList, {
			exposeInvalidNode: false,
		});
		applyRootNamespace(result, {
			isIgnoredRootElement: isBundled,
		});
		return result;
	}

	/**
	 * Visits an element token by first parsing the raw HTML fragment to extract
	 * the start tag, then delegating to the base visitElement with Astro-specific
	 * options including nameless fragment support.
	 *
	 * This hands the entire element source (including body and end tag) to
	 * `parseCodeFragment()`. Raw-text safety for `<script>` and `<style>`
	 * bodies is owned by parser-utils' `parseCodeFragment()` (its
	 * `rawTextElements` handling per HTML LS 13.2.5.1); without it, HTML-like
	 * substrings in a script body (e.g. a regex matching a `<br>` tag) would
	 * be re-tokenized as tags and throw `Invalid tag syntax` (#3825). If that
	 * regression reappears, the fix belongs in parser-utils, not here.
	 *
	 * @see https://github.com/markuplint/markuplint/issues/3825
	 * @see https://html.spec.whatwg.org/multipage/syntax.html#cdata-rcdata-restrictions
	 *
	 * @param token - The child token representing the element
	 * @param childNodes - The child Astro AST nodes within the element
	 * @param options - Only `overwriteProps` is read: the rest is told by the markup of the element
	 * @returns An array of markuplint node tree items
	 */
	visitElement(
		token: ChildToken,
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		childNodes: readonly Node[],
		options?: Parameters<Parser<Node>['visitElement']>[2],
	): readonly MLASTNodeTreeItem[] {
		const parsedNodes = this.parseCodeFragment(token, {
			// https://docs.astro.build/en/basics/astro-syntax/#fragments
			namelessFragment: true,
		});

		const startTagNode = parsedNodes.at(0);

		if (!startTagNode || startTagNode.type !== 'starttag') {
			throw new ParserError('Not found start tag', startTagNode ?? token);
		}

		return super.visitElement({ ...startTagNode, parentNode: startTagNode.parentNode ?? null }, childNodes, {
			// https://docs.astro.build/en/basics/astro-syntax/#fragments
			namelessFragment: true,
			// Astro renders no element for `<Fragment>`, and `<slot>` is replaced with what is passed to it
			// @see https://docs.astro.build/en/basics/astro-syntax/#fragments
			// @see https://docs.astro.build/en/basics/astro-components/#slots
			overwriteProps: {
				...(/^(?:Fragment|slot)$/.test(startTagNode.nodeName) ? { isFragment: true } : {}),
				...options?.overwriteProps,
			},
			createEndTagToken: () => {
				if (startTagNode.tagCloseChar.startsWith('/')) {
					return null;
				}

				const endTagNode = parsedNodes.at(-1);

				if (endTagNode?.type !== 'endtag') {
					return null;
				}

				return { ...endTagNode, parentNode: endTagNode.parentNode ?? null };
			},
		});
	}

	/**
	 * Visits child nodes and verifies that no sibling nodes with differing
	 * hierarchy levels are produced. Throws a ParserError if unexpected
	 * sibling nodes are discovered.
	 *
	 * @param children - The child Astro AST nodes to visit
	 * @param parentNode - The parent node in the markuplint tree
	 * @returns An empty array (all children are attached via the visitor)
	 */
	visitChildren(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		children: readonly Node[],
		parentNode: MLASTParentNode | null,
	): never[] {
		const siblings = super.visitChildren(children, parentNode);
		if (siblings.length > 0) {
			throw new ParserError('Discovered child nodes with differing hierarchy levels', siblings[0]!);
		}
		return [];
	}

	/**
	 * Visits an attribute token, handling Astro-specific syntax including
	 * curly-brace expression values, shorthand attributes (`{name}`),
	 * spread attributes (`{...expr}`, including TypeScript and nested
	 * expressions, see #3856; root cause originally reported as #3824),
	 * and template directives (e.g., `class:list`, `set:html`).
	 *
	 * @param token - The token representing the attribute
	 * @returns The parsed attribute node with Astro-specific metadata
	 */
	visitAttr(token: Token) {
		// The spread pre-pass MUST run before `super.visitAttr()`: falling
		// through to the base path routes the token through the espree-based
		// `safeScriptParser`, which reproduces the truncation and
		// `Invalid tag syntax` failures of #3824 / #3856.
		const spreadHit = extractSpreadAttribute(token.raw);
		if (spreadHit) {
			let spreadLine = token.line;
			let spreadCol = token.col;
			for (const c of spreadHit.leadingSpace) {
				if (c === '\n') {
					spreadLine++;
					spreadCol = 1;
				} else {
					spreadCol++;
				}
			}
			const spread = super.visitSpreadAttr({
				raw: spreadHit.spreadRaw,
				offset: token.offset + spreadHit.leadingSpace.length,
				line: spreadLine,
				col: spreadCol,
			});
			// `extractSpreadAttribute` already validates the `{...EXPR}` shape
			// so `super.visitSpreadAttr` is expected to return a node here.
			// Falling through to the generic attr path is a defensive safeguard
			// against future shape changes in the parent class.
			if (spread) {
				return spreadHit.leftover ? { ...spread, __rightText: spreadHit.leftover } : spread;
			}
		}

		const templateLiteralAttr = this.#visitTemplateLiteralAttr(token);
		const attr =
			templateLiteralAttr ??
			super.visitAttr(token, {
				quoteSet: [
					{ start: '"', end: '"', type: 'string' },
					{ start: "'", end: "'", type: 'string' },
					{ start: '{', end: '}', type: 'script' },
				],
				startState:
					// is shorthand attribute
					token.raw.trim().startsWith('{') ? AttrState.BeforeValue : AttrState.BeforeName,
			});

		if (attr.type === 'spread') {
			return attr;
		}

		const isDynamicValue = templateLiteralAttr !== null || attr.startQuote.raw === '{' || undefined;

		let potentialName: string | undefined;
		let isDirective: true | undefined;

		if (isDynamicValue && attr.name.raw === '') {
			potentialName = attr.value.raw;
		}

		/**
		 * Detects Template Directive
		 *
		 * `class:` is special-cased with `potentialName: 'class'` so markuplint
		 * rules for the standard `class` attribute still apply to `class:list`.
		 * Every other `prefix:name` pattern gets `isDirective: true`, which
		 * tells markuplint it is framework-specific and must not be validated
		 * as a standard HTML attribute.
		 *
		 * @see https://docs.astro.build/en/reference/directives-reference/
		 */
		// The compiler merges `class:list` with a `class` of the element into one attribute, whichever comes first
		let isDuplicatable = attr.isDuplicatable;
		let isInnerHTML: true | undefined;
		let isTextContent: true | undefined;
		const [, directive, directiveName] = attr.name.raw.match(/^([^:]+):([^:]+)$/) ?? [];
		if (directive) {
			const lowerCaseDirectiveName = directive.toLowerCase();
			/**
			 * `set:html` injects a string of HTML as the children of the element, which the template does not show.
			 *
			 * > Injects an HTML string into an element, similar to setting el.innerHTML.
			 *
			 * @see https://docs.astro.build/en/reference/directives-reference/#sethtml
			 */
			if (lowerCaseDirectiveName === 'set' && directiveName?.toLowerCase() === 'html') {
				isInnerHTML = true;
			}
			/**
			 * `set:text` injects a text as the children of the element, which the template does not show.
			 *
			 * > Injects a text string into an element, similar to setting el.innerText.
			 *
			 * @see https://docs.astro.build/en/reference/directives-reference/#settext
			 */
			if (lowerCaseDirectiveName === 'set' && directiveName?.toLowerCase() === 'text') {
				isTextContent = true;
			}
			switch (lowerCaseDirectiveName) {
				case 'class': {
					potentialName = lowerCaseDirectiveName;
					isDuplicatable = true;
					break;
				}
				default: {
					isDirective = true;
				}
			}
		}

		return {
			...attr,
			isDynamicValue,
			isDirective,
			isDuplicatable,
			potentialName,
			...(isInnerHTML ? { isInnerHTML } : {}),
			...(isTextContent ? { isTextContent } : {}),
		};
	}

	/**
	 * Visits an attribute whose value is a template literal (`` class=`a ${b}` ``), which the compiler reads to its end:
	 * white space, `>` and quotes are a part of it. The backticks belong to the value, as it is code and they are not quotes
	 * around it.
	 *
	 * @param token - The token representing the attribute
	 * @returns The attribute, or `null` when its value is not a template literal
	 */
	#visitTemplateLiteralAttr(token: Token) {
		const split = splitTemplateLiteralAttribute(token.raw);
		if (!split) {
			return null;
		}
		const { head, literal, leftover } = split;
		// A value without quotes ends at white space, so the literal is put in the place of an empty one
		const attr = super.visitAttr({ ...token, raw: `${head}\`\`` });
		if (attr.type === 'spread') {
			return null;
		}
		const { offset } = attr.value;
		const endOffset = offset + literal.length;
		return {
			...attr,
			...this.sliceFragment(attr.offset, endOffset),
			value: this.createToken(this.sliceFragment(offset, endOffset)),
			endQuote: this.createToken(this.sliceFragment(endOffset, endOffset)),
			...(leftover ? { __rightText: leftover } : {}),
		};
	}

	/**
	 * > Variable names must be capitalized. For example, use `Element`, not `element`.
	 * > Otherwise, Astro will try to render your variable name as a literal HTML tag.
	 *
	 * @see https://docs.astro.build/en/reference/astro-syntax/#dynamic-tags
	 * @param nodeName
	 * @param defaultPattern
	 */
	detectElementType(nodeName: string) {
		return super.detectElementType(nodeName, /^[A-Z]/);
	}

	/**
	 * A variable used as a tag must be capitalized in Astro, as `detectElementType` takes it. Unlike the
	 * default of the base class, a `.` alone does not make a name a component: `<ui.Item>` is an
	 * HTML element there.
	 *
	 * @param name - A tag name as written, case kept
	 * @returns Whether the name is a component's
	 */
	isComponentName(name: string): boolean {
		return /^[A-Z]/.test(name) && !isPotentialCustomElementName(name);
	}
}

/**
 * A `slot` attribute passes the element to a slot only when it is written directly in a component, or in an expression
 * that is, and the expression then has a target as well. A `<Fragment>` is no component: it has no slot to name.
 */
function getSlotTarget(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	{ slotTarget }: Extract<Node, { readonly type: 'element' | 'expression' }>,
	parentNode: MLASTParentNode | null,
): Pick<MLASTElement, 'slotTarget'> {
	const isInComponent =
		parentNode?.type === 'psblock'
			? parentNode.slotTarget !== undefined
			: parentNode?.elementType === 'authored' && !parentNode.isFragment;
	return isInComponent && slotTarget !== undefined ? { slotTarget } : {};
}

/**
 * Whether Astro bundles an element with those of other components, so that it is no part of what the component renders
 * where it is used: a style sheet, and a script that has no other attribute than `src`.
 *
 * @see https://docs.astro.build/en/reference/directives-reference/#isinline
 * @see https://docs.astro.build/en/guides/client-side-scripts/#script-processing
 */
export function isBundled({ nodeName, attributes }: MLASTElement): boolean {
	const names = attributes.map(attr => (attr.type === 'attr' ? attr.nodeName : null));
	return nodeName === 'style'
		? !names.includes('is:inline')
		: nodeName === 'script' && names.every(name => name === 'src');
}

export const parser = new AstroParser();
