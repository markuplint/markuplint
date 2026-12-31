import type { SvelteNamespace, SvelteNode } from './svelte-parser/index.js';
import type {
	NamespaceURI,
	MLASTNodeTreeItem,
	MLASTParentNode,
	MLASTPreprocessorSpecificBlock,
	MLASTBlockBehavior,
} from '@markuplint/ml-ast';
import type { ChildToken, ParseOptions, RenderedValues, Token, ValueName } from '@markuplint/parser-utils';

import {
	ParserError,
	Parser,
	AttrState,
	getNamespace,
	inferFragmentNamespace,
	isBracedExpression,
	isMathMLElement,
	isPotentialCustomElementName,
	isSVGElement,
	readRenderedText,
} from '@markuplint/parser-utils';

import { readBlockTags } from './block-tags.js';
import { svelteParseComponent } from './svelte-parser/index.js';

/**
 * What Svelte shows of a value: it writes `value + ''`, and nothing for `null` and `undefined`, so that a boolean is a
 * word and a list is its items with commas between them, which is not what the items are.
 *
 * @see https://github.com/sveltejs/svelte/blob/main/packages/svelte/src/internal/client/render.js#set_text
 */
const RENDERED_VALUES: RenderedValues = { shownBooleans: [true, false], rendersItems: false };

/**
 * The opening of an attachment (`{@attach expr}`), up to the keyword, with the braces and spaces as
 * Svelte allows. A shorthand (`{attach}`) is not one: the keyword is followed by a space.
 */
const ATTACHMENT = /^(\s*\{\s*)@attach(?=\s)/;

/**
 * Replaces the keyword of an attachment with spaces of the same length.
 *
 * @param raw - The source that starts with an attachment
 * @returns The source whose keyword is spaces
 */
function maskAttachKeyword(raw: string): string {
	return raw.replace(ATTACHMENT, (_match, opening: string) => opening + ' '.repeat('@attach'.length));
}

const NAMESPACES: Readonly<Record<SvelteNamespace, NamespaceURI>> = {
	html: 'http://www.w3.org/1999/xhtml',
	svg: 'http://www.w3.org/2000/svg',
	mathml: 'http://www.w3.org/1998/Math/MathML',
};

/** The names of SVG that Svelte takes for elements of HTML unless what is around them, or in them, tells otherwise */
const HTML_BY_ITSELF: ReadonlySet<string> = new Set(['a', 'script', 'style', 'title']);

/** The blocks whose content is no part of what is around them, for the namespace */
const FRAGMENTS: ReadonlySet<string> = new Set(['#ps:SlotElement', '#ps:SvelteFragment', '#ps:snippet']);

/**
 * The nodes that render something that is not written in them: `{@html}`, `{@render}`, and a `slot`. The others render what
 * is written in them (`<svelte:head>`), or nothing (`{@const}`, `{@debug}`).
 */
const RENDERS_WHAT_IS_NOT_WRITTEN: ReadonlySet<string> = new Set(['HtmlTag', 'RenderTag', 'SlotElement']);

/**
 * What the compiler skips between the attributes of a tag: the characters of `\s` in JavaScript, not the white space of HTML.
 *
 * @see https://tc39.es/ecma262/#prod-WhiteSpace
 * @see https://tc39.es/ecma262/#prod-LineTerminator
 */
const WHITE_SPACE: readonly string[] = [
	...'\t\n\v\f\r \u00A0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200A\u2028\u2029\u202F\u205F\u3000\uFEFF',
];

/**
 * Parser implementation for Svelte component templates.
 * Extends the base Parser to handle Svelte elements, text, comments,
 * expression tags, control flow blocks (`{#if}`, `{#each}`, `{#await}`,
 * `{#key}`, `{#snippet}`), directives (`bind:`, `class:`, `on:`),
 * and shorthand attribute syntax.
 */
export class SvelteParser extends Parser<SvelteNode> {
	constructor() {
		super({
			endTagType: 'xml',
			commentsInTag: true,
			spaceChars: WHITE_SPACE,
			tagNameCaseSensitive: true,
			// A value in `{…}` is JavaScript
			attrExpressionLanguage: 'javascript',
			// A static attribute is in the HTML string that the compiler hands to the browser's parser,
			// and a dynamic one is set by `set_attribute` under the name as written.
			attrNameRoute: 'dom-api-when-dynamic',
			// `<slot>` is replaced with what the parent component passes to it, not the HTML `slot` element
			// of a shadow tree
			// @see https://svelte.dev/docs/svelte/legacy-slots
			slotElement: 'framework',
			hasChildrenProp: true,
			// The compiler removes white space from the texts
			textReading: 'svelte',
			// No `ignoreTags`:
			// - The script tag needs to be passed with the lang attribute to the parser, so instead of
			//   masking it, it is converted to PSBlock in visitText.
			// - The top-level style is kept out of Svelte's CSS parse in `svelteParseComponent`; nested ones stay elements.
			// `svelte/compiler` strips a leading BOM and counts positions from the next character
			leadingBom: 'mask',
		});
	}

	/**
	 * A top-level `<style>` is masked as a comment before Svelte parses it (see `svelteParseComponent`),
	 * so `nodeize` needs to know which comments stand for one. The parser object is reused, so this is
	 * set again by every `tokenize`.
	 */
	#topLevelStyleStarts: ReadonlySet<number> = new Set();

	/** What the component says of its namespace, set again by every `tokenize`. `html` is what Svelte does without it. */
	#namespace: SvelteNamespace = 'html';

	tokenize() {
		const { nodes, topLevelStyleStarts, namespace = 'html' } = svelteParseComponent(this.rawCode);
		this.#namespace = namespace;
		this.#topLevelStyleStarts = topLevelStyleStarts;
		return {
			ast: nodes,
			isFragment: true,
		};
	}

	parse(raw: string, options?: ParseOptions) {
		return super.parse(raw, {
			...options,
			ignoreFrontMatter: false,
		});
	}

	parseError(error: any) {
		if (error instanceof Error && 'start' in error && 'end' in error && 'frame' in error) {
			// @ts-ignore
			const token = this.sliceFragment(error.start.character, error.end.character);
			throw new ParserError(error.message + '\n' + error.frame, token);
		}

		return super.parseError(error);
	}

	nodeize(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		originNode: SvelteNode,
		parentNode: MLASTParentNode | null,
		depth: number,
	) {
		const token = this.sliceFragment(originNode.start, originNode.end);

		switch (originNode.type) {
			case 'Text': {
				// The text as the compiler of Svelte reads it (`data`, with the character references decoded), which
				// differs from the tokenizer of HTML (in `iframe`, `noembed`, …)
				return this.visitText({
					...token,
					depth,
					parentNode,
				}).map(node => (node.type === 'text' ? Object.assign(node, { data: originNode.data }) : node));
			}
			case 'Comment': {
				// The mask of a top-level `<style>`, the CSS of the component (see `svelteParseComponent`)
				if (this.#topLevelStyleStarts.has(originNode.start)) {
					return this.visitPsBlock({
						...token,
						depth,
						parentNode,
						nodeName: 'Style',
						isFragment: false,
						renderedText: [],
					});
				}
				return this.visitComment({
					...token,
					depth,
					parentNode,
				});
			}
			/**
			 * It renders a text and never an element.
			 *
			 * @see https://svelte.dev/docs/svelte/basic-markup#Text-expressions
			 * > The expression will be stringified and escaped to prevent code injections.
			 */
			case 'ExpressionTag': {
				const renderedText = readRenderedText(
					originNode.expression,
					this.rawCode,
					originNode.start,
					RENDERED_VALUES,
				);
				return this.visitPsBlock({
					...token,
					depth,
					parentNode,
					nodeName: 'ExpressionTag',
					isFragment: false,
					rendersUnknownElement: false,
					...(renderedText ? { renderedText } : {}),
				});
			}
			case 'Component':
			case 'RegularElement':
			case 'SvelteComponent':
			case 'SvelteElement':
			case 'SvelteSelf': {
				if (isDoctype(originNode)) {
					if (parentNode) {
						// It is a doctype at the top alone
						return this.visitInvalid({ ...token, depth, parentNode }, 'doctype');
					}
					return this.visitDoctype({
						...token,
						depth,
						parentNode,
						name: token.raw.replace(/^<!doctype\s*/i, '').replace(/\s*>$/, ''),
						publicId: '',
						systemId: '',
					});
				}
				const children = originNode.fragment.nodes ?? [];
				const valueName = getValueName(originNode);
				const reEndTag = new RegExp(`</${originNode.name}\\s*>$`, 'i');
				const startTagEndOffset =
					children.length > 0
						? (children[0]?.start ?? 0)
						: token.raw.replace(reEndTag, '').length + token.offset;
				const startTagLocation = this.sliceFragment(token.offset, startTagEndOffset);

				return this.visitElement(
					{
						...startTagLocation,
						depth,
						parentNode,
						nodeName: originNode.name,
						...(originNode.type === 'SvelteElement'
							? { namespace: this.#getNamespaceOfDynamicElement(originNode, parentNode) }
							: {}),
					},
					originNode.fragment.nodes,
					{
						overwriteProps: {
							...getSlotTarget(originNode, parentNode),
							...(originNode.type.startsWith('Svelte') && !valueName ? { elementType: 'authored' } : {}),
							// It may be a heading (`<svelte:element this={`h${level}`}>`)
							...(originNode.type === 'SvelteElement' && !valueName ? { partialName: '' } : {}),
						},
						valueName,
						createEndTagToken: () => {
							if (!reEndTag.test(token.raw)) {
								return null;
							}
							const endTagRawMatched = token.raw.match(reEndTag);
							if (!endTagRawMatched) {
								throw new Error('Parse error');
							}
							const endTagRaw = endTagRawMatched[0];
							const endTagStartOffset = token.offset + token.raw.lastIndexOf(endTagRaw);
							const endTagEndOffset = endTagStartOffset + endTagRaw.length;
							const endTagLocation = this.sliceFragment(endTagStartOffset, endTagEndOffset);

							return {
								...endTagLocation,
								depth,
								parentNode,
							};
						},
					},
				);
			}
			case 'IfBlock':
			case 'EachBlock':
			case 'AwaitBlock':
			case 'KeyBlock':
			case 'SnippetBlock': {
				const slotTarget = getSlotTarget(originNode, parentNode);
				return readBlockTags(this.rawCode, originNode).map(tag => {
					const tagToken = this.sliceFragment(tag.start, tag.end);
					return this.visitPsBlock(
						{
							...tagToken,
							depth,
							parentNode,
							nodeName: tag.nodeName,
							isFragment: originNode.type === 'KeyBlock',
							...(originNode.type === 'KeyBlock' ? { rendersChildNodes: 'always' } : {}),
							// `{@render}` renders it, which may be in another component
							...(originNode.type === 'SnippetBlock'
								? { rendersChildNodes: 'together', rendersUnknownElement: false }
								: {}),
							...slotTarget,
						},
						tag.nodes,
						tag.behavior && { type: tag.behavior, expression: tagToken.raw },
					)[0];
				});
			}
			default: {
				const childNodes = 'fragment' in originNode ? originNode.fragment.nodes : [];

				return this.visitPsBlock(
					{
						...token,
						depth,
						parentNode,
						nodeName: originNode.type,
						isFragment: true,
						// What is in a `slot` is rendered when nothing is passed to it
						rendersChildNodes: originNode.type === 'SlotElement' ? 'together' : 'always',
						...(RENDERS_WHAT_IS_NOT_WRITTEN.has(originNode.type) ? {} : { rendersUnknownElement: false }),
						...(originNode.type === 'ConstTag' || originNode.type === 'DebugTag'
							? { renderedText: [] }
							: {}),
						...getSlotTarget(originNode, parentNode),
					},
					childNodes,
				);
			}
		}
	}

	/**
	 * What the compiler of Svelte does (`infer_namespace`), but for two things that it does not tell: a `font` alone, which
	 * it makes in SVG, and an element of MathML without the option.
	 *
	 * @see https://github.com/sveltejs/svelte/blob/main/packages/svelte/src/compiler/phases/3-transform/utils.js#infer_namespace
	 */
	detectFragmentNamespace(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		nodes: readonly SvelteNode[],
		parentNode: MLASTParentNode | null,
	): NamespaceURI | null {
		if (parentNode?.nodeName === '#ps:SvelteHead') {
			return NAMESPACES.html;
		}
		// The compiler looks at the elements directly in a block alone, and into the blocks elsewhere
		const isInBlock = parentNode?.type === 'psblock' && !this.rendersElsewhere(parentNode);
		const elements = isInBlock ? nodes.filter(node => node.type === 'RegularElement') : [...getElements(nodes)];
		const namespaces = new Set(elements.flatMap(element => this.#inferNamespace(element, parentNode) ?? []));
		if (namespaces.has(NAMESPACES.html) || (isInBlock && namespaces.size > 1)) {
			return NAMESPACES.html;
		}
		const [first] = namespaces;
		if (first) {
			return first;
		}
		return isInBlock || this.#namespace === 'html' ? null : NAMESPACES[this.#namespace];
	}

	/** The namespace that an element tells by itself, or `null` when it does not tell */
	#inferNamespace(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		element: SvelteElement,
		parentNode: MLASTParentNode | null,
	): NamespaceURI | null {
		if (element.type === 'SvelteElement') {
			const isEntering = /^(?:svg|math)$/.test(getValueName(element)?.name ?? '');
			return isEntering ? null : this.#getNamespaceOfDynamicElement(element, parentNode);
		}
		const { name } = element;
		if (isDoctype(element)) {
			return null;
		}
		if (this.#namespace === 'mathml' && name !== 'math' && isMathMLElement(name)) {
			return NAMESPACES.mathml;
		}
		if (name === 'a' && !this.#getElementAround(parentNode) && hasSVGChild(element)) {
			return NAMESPACES.svg;
		}
		return HTML_BY_ITSELF.has(name) ? NAMESPACES.html : inferFragmentNamespace([name]);
	}

	/**
	 * The namespace of a `<svelte:element>`, which does not depend on what is beside it: its `xmlns`, or that of the element
	 * around it, or the one of the option.
	 *
	 * @see https://github.com/sveltejs/svelte/blob/main/packages/svelte/src/compiler/phases/2-analyze/visitors/SvelteElement.js#SvelteElement
	 */
	#getNamespaceOfDynamicElement(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		element: SvelteElement,
		parentNode: MLASTParentNode | null,
	): NamespaceURI {
		const name = getValueName(element)?.name ?? null;
		const xmlns = getXmlns(element);
		if (xmlns !== undefined) {
			return xmlns === NAMESPACES.svg || xmlns === NAMESPACES.mathml ? xmlns : getNamespace(name, null);
		}
		const around = this.#getElementAround(parentNode);
		if (around) {
			return getNamespace(name, around);
		}
		const entered = getNamespace(name, null);
		return entered === NAMESPACES.html ? NAMESPACES[this.#namespace] : entered;
	}

	/** The element around, which the compiler looks for further than a block and a `<slot>`, but not than a component */
	#getElementAround(parentNode: MLASTParentNode | null): MLASTParentNode | null {
		let around = parentNode;
		while (
			around?.type === 'psblock' &&
			(!this.rendersElsewhere(around) || around.nodeName === '#ps:SlotElement')
		) {
			around = around.parentNode ?? null;
		}
		return around && !this.rendersElsewhere(around) ? around : null;
	}

	/**
	 * What is in a snippet is rendered where a render tag calls it. The compiler reads what is in a `<slot>` and a
	 * `<svelte:fragment>` by itself too.
	 */
	rendersElsewhere(node: MLASTParentNode): boolean {
		return super.rendersElsewhere(node) || (node.type === 'psblock' && FRAGMENTS.has(node.nodeName));
	}

	visitText(token: ChildToken): readonly MLASTNodeTreeItem[] {
		const nodes = super.visitText(token, {
			researchTags: false,
			invalidTagAsText: false,
		});

		return nodes.flatMap(node => {
			// What the syntax tree of Svelte has apart from the nodes: it is left as a text of its own
			const [, name] = node.nodeName === '#text' ? (/^<(script|svelte:options)[\s/>]/i.exec(node.raw) ?? []) : [];
			if (name) {
				return this.visitPsBlock({
					...node,
					parentNode: node.parentNode ?? null,
					nodeName: name.toLowerCase() === 'script' ? 'Script' : 'SvelteOptions',
					isFragment: false,
					renderedText: [],
				});
			}
			return node;
		});
	}

	/**
	 * Invariant: exactly one block node must be produced; an empty or
	 * multi-node result indicates a parse error.
	 */
	visitPsBlock(
		token: ChildToken & {
			readonly nodeName: string;
			readonly isFragment: boolean;
			readonly renderedText?: MLASTPreprocessorSpecificBlock['renderedText'];
			readonly rendersUnknownElement?: MLASTPreprocessorSpecificBlock['rendersUnknownElement'];
			readonly rendersChildNodes?: MLASTPreprocessorSpecificBlock['rendersChildNodes'];
			readonly slotTarget?: MLASTPreprocessorSpecificBlock['slotTarget'];
		},
		childNodes: readonly SvelteNode[] = [],
		blockBehavior: MLASTBlockBehavior | null = null,
	): readonly [MLASTPreprocessorSpecificBlock] {
		const nodes = super.visitPsBlock(token, childNodes, blockBehavior);
		const block = nodes.at(0);

		if (!block || block.type !== 'psblock') {
			throw new ParserError('Parse error', token);
		}

		if (nodes.length > 1) {
			throw new ParserError('Parse error', nodes.at(1)!);
		}

		return [block];
	}

	/**
	 * Visits child nodes and verifies that no sibling nodes with differing
	 * hierarchy levels are produced. Throws a ParserError if unexpected
	 * sibling nodes are discovered.
	 *
	 * @param children - The child Svelte AST nodes to visit
	 * @param parentNode - The parent node in the markuplint tree
	 * @returns An empty array (all children are attached via the visitor)
	 */
	visitChildren(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		children: readonly SvelteNode[],
		parentNode: MLASTParentNode | null,
	): never[] {
		const siblings = super.visitChildren(children, parentNode);
		if (siblings.length > 0) {
			throw new ParserError('Discovered child nodes with differing hierarchy levels', siblings[0]!);
		}
		return [];
	}

	/**
	 * Visits an attribute token, handling Svelte-specific syntax including
	 * curly-brace expression values and shorthand attributes (`{name}`).
	 * Directive resolution (`bind:`, `class:`, `on:`, etc.) and IDL attribute
	 * mapping are now handled declaratively by svelte-spec's directivePatterns
	 * and ml-core's acceptedAttrNames.
	 * Because directivePatterns are applied later by ml-core's MLAttr
	 * constructor, the attribute returned here carries only parser-detectable
	 * flags; for example, `on:click` without a value shows
	 * `isDynamicValue: false` at the parser level but resolves to `true`
	 * at the core level.
	 *
	 * @param token - The token representing the attribute
	 * @returns The parsed attribute node with Svelte-specific metadata
	 */
	visitAttr(token: Token) {
		// `@attach` is not JavaScript, so the tokenizer, which finds the end of `{…}` by reading it as
		// JavaScript, cannot read it. Spaces of the same length stand for it, which makes the attachment
		// a shorthand (`{expr}`) whose end the tokenizer finds, and every offset stays the source's.
		const isAttachment = ATTACHMENT.test(token.raw);
		const attr = super.visitAttr(isAttachment ? { ...token, raw: maskAttachKeyword(token.raw) } : token, {
			quoteSet: [
				{ start: '"', end: '"', type: 'string' },
				{ start: "'", end: "'", type: 'string' },
				{ start: '{', end: '}', type: 'script' },
			],
			startState:
				// is shorthand attribute
				token.raw.trim().startsWith('{') ? AttrState.BeforeValue : AttrState.BeforeName,
			hasExpressions: true,
		});

		if (attr.type === 'spread') {
			return attr;
		}

		// `{@attach expr}`: "Attachments are functions that run in an effect when an
		// element is mounted". The function gets the element and can do anything to it, its attributes
		// included, so it is read as a spread.
		if (isAttachment) {
			// The token of the attribute starts at its `{`: the spaces before it are not in `attr.raw`, nor in
			// `source`, so the length of the attribute is the length of the text of `source` that it takes
			const source = token.raw.trimStart();
			const attachmentLength = attr.raw.length;
			const rightText = source.slice(attachmentLength);
			return {
				...this.createToken(source.slice(0, attachmentLength), attr.offset, attr.line, attr.col),
				type: 'spread' as const,
				nodeName: '#spread' as const,
				...(rightText === '' ? {} : { __rightText: rightText }),
			};
		}

		let isDynamicValue = attr.startQuote.raw === '{' || undefined;
		let potentialName: string | undefined;
		let potentialValue: string | undefined;

		// Shorthand {name} → potentialName = value
		if (isDynamicValue && attr.name.raw === '') {
			potentialName = attr.value.raw;
		}

		// Final curly brace check
		if (attr.startQuote.raw === '{' && attr.endQuote.raw === '}') {
			isDynamicValue = true;
		}

		// A single expression in quotes is the expression: `disabled="{false}"` is `disabled={false}`:
		//
		// > Quoting a singular expression does not affect how the value is parsed, but in Svelte 6 it
		// > will cause the value to be coerced to a string:
		//
		// @see https://svelte.dev/docs/svelte/basic-markup#Element-attributes
		//
		// The tokens stay those of the source (the quotes are the quotes), and the expression is
		// `potentialValue`. A value with text around the expression (`page/{p}`) or several expressions is a string:
		// `expressionRanges` tells where they are in it.
		if (
			!isDynamicValue &&
			attr.name.raw !== '' &&
			(attr.startQuote.raw === '"' || attr.startQuote.raw === "'") &&
			attr.endQuote.raw === attr.startQuote.raw &&
			isBracedExpression(attr.value.raw)
		) {
			isDynamicValue = true;
			potentialValue = attr.value.raw.slice(1, -1);
		}

		const { expressionRanges, ...rest } = attr;
		return {
			...rest,
			...(expressionRanges && potentialValue == null ? { expressionRanges } : {}),
			isDynamicValue,
			potentialName,
			...(potentialValue == null ? {} : { potentialValue }),
		};
	}

	/**
	 * > A lowercase tag, like `<div>`, denotes a regular HTML element.
	 * A capitalised tag, such as `<Widget>` or `<Namespace.Widget>`, indicates a component.
	 *
	 * @see https://svelte.io/docs/basic-markup#tags
	 * @param nodeName
	 * @returns
	 */
	detectElementType(nodeName: string) {
		return super.detectElementType(nodeName, /^[A-Z]|\./);
	}
}

type SvelteElement = Extract<SvelteNode, { readonly type: 'RegularElement' | 'SvelteElement' }>;

/**
 * The elements that are rendered side by side, as `check_nodes_for_namespace` of the compiler looks for them. What is in a
 * snippet, a `<slot>` or a component is judged by itself.
 */
function* getElements(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	nodes: readonly SvelteNode[],
): Generator<SvelteElement, void> {
	for (const node of nodes) {
		switch (node.type) {
			case 'RegularElement':
			case 'SvelteElement': {
				yield node;
				break;
			}
			case 'IfBlock': {
				yield* getElements([...node.consequent.nodes, ...(node.alternate?.nodes ?? [])]);
				break;
			}
			case 'EachBlock': {
				yield* getElements([...node.body.nodes, ...(node.fallback?.nodes ?? [])]);
				break;
			}
			case 'AwaitBlock': {
				const fragments = [node.pending, node.then, node.catch];
				yield* getElements(fragments.flatMap(fragment => fragment?.nodes ?? []));
				break;
			}
			case 'KeyBlock': {
				yield* getElements(node.fragment.nodes);
				break;
			}
		}
	}
}

/**
 * > Special case: `<a>` tags are valid in both the SVG and HTML namespace.
 *
 * > If there's no parent, look downwards to see if it's the parent of a SVG or HTML element.
 *
 * @see https://github.com/sveltejs/svelte/blob/main/packages/svelte/src/compiler/phases/2-analyze/visitors/RegularElement.js#RegularElement
 */
function hasSVGChild(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	{ fragment }: SvelteElement,
): boolean {
	return fragment.nodes.some(
		({ type, name }: { readonly type: string; readonly name?: unknown }) =>
			type === 'RegularElement' &&
			typeof name === 'string' &&
			name !== 'svg' &&
			isSVGElement(name) &&
			!HTML_BY_ITSELF.has(name),
	);
}

/**
 * The `xmlns` of an element: `undefined` when it has none, and `null` when code gives it.
 */
function getXmlns(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	{ attributes }: SvelteElement,
): string | null | undefined {
	const attr = attributes.find(attr => attr.type === 'Attribute' && attr.name === 'xmlns');
	if (attr?.type !== 'Attribute') {
		return;
	}
	const [value, ...rest] = Array.isArray(attr.value) ? attr.value : [];
	return value?.type === 'Text' && rest.length === 0 ? value.data : null;
}

/** The compiler takes a doctype, in any case, for an element */
function isDoctype(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	{ type, name }: Extract<SvelteNode, { readonly name: string }>,
): boolean {
	return type === 'RegularElement' && name.toLowerCase() === '!doctype';
}

/**
 * The name that a `<svelte:element>` gets from a string. It is that of an element of the DOM, never that of a component.
 * Of a string with code in it (`this="h{level}"`), the compiler takes what is before the code, and so does this.
 *
 * @see https://svelte.dev/docs/svelte/svelte-element
 */
function getValueName(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: SvelteNode,
): ValueName | undefined {
	if (node.type !== 'SvelteElement') {
		return;
	}
	// The namespace is not known, and with it which element the name stands for
	if (getXmlns(node) === null) {
		return;
	}
	const { tag } = node;
	const name =
		tag.type === 'Literal'
			? tag.value
			: tag.type === 'TemplateLiteral' && tag.expressions.length === 0
				? tag.quasis[0]?.value.cooked
				: undefined;
	return typeof name === 'string' && /^[a-z][^\s/>]*$/i.test(name)
		? { name, elementType: isPotentialCustomElementName(name) ? 'web-component' : 'html', attrName: /^this$/ }
		: undefined;
}

/**
 * The slot that a node written directly in a component is passed to. The compiler reads the `slot` attribute of an
 * element only there (elsewhere but in a custom element it is a syntax error), and only a text in it. A snippet is
 * passed as a prop of its name, and `children` is the prop of what the component holds beside the snippets and the
 * elements with a `slot`, which a `<slot>` without a name renders as well.
 *
 * @see https://github.com/sveltejs/svelte/blob/main/packages/svelte/src/compiler/utils/slot.js#determine_slot
 * @see https://svelte.dev/docs/svelte/snippet#Passing-snippets-to-components-Implicit-children-snippet
 */
function getSlotTarget(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	originNode: SvelteNode,
	parentNode: MLASTParentNode | null,
): Pick<MLASTPreprocessorSpecificBlock, 'slotTarget'> {
	const isInComponent =
		parentNode?.type === 'starttag' &&
		parentNode.elementType === 'authored' &&
		parentNode.nodeName !== 'svelte:element';
	if (!isInComponent) {
		return {};
	}
	if (originNode.type === 'SnippetBlock') {
		const { name } = originNode.expression;
		return { slotTarget: name === 'children' ? 'default' : name };
	}
	if (!('attributes' in originNode)) {
		return {};
	}
	for (const attr of originNode.attributes) {
		if (attr.type === 'Attribute' && attr.name === 'slot' && Array.isArray(attr.value)) {
			const [value] = attr.value;
			if (attr.value.length === 1 && value?.type === 'Text') {
				return { slotTarget: value.data };
			}
		}
	}
	return {};
}

export const parser = new SvelteParser();
