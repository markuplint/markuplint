import type { SvelteNamespaceOption, SvelteNode } from './svelte-parser/index.js';
import type {
	MLASTNodeTreeItem,
	MLASTParentNode,
	MLASTPreprocessorSpecificBlock,
	MLASTBlockBehavior,
	NamespaceURI,
} from '@markuplint/ml-ast';
import type { ChildToken, ParseOptions, Token } from '@markuplint/parser-utils';

import { ParserError, Parser, AttrState, applyRootNamespace, isBracedExpression } from '@markuplint/parser-utils';

import { readBlockTags } from './block-tags.js';
import { svelteParseComponent } from './svelte-parser/index.js';

/**
 * The opening of an attachment (`{@attach expr}`), up to the keyword, with the braces and spaces as
 * Svelte allows. A shorthand (`{attach}`) is not one: the keyword is followed by a space.
 */
const ATTACHMENT = /^(\s*\{\s*)@attach(?=\s)/;

const SVELTE_OPTION_NAMESPACES: Readonly<Record<SvelteNamespaceOption, NamespaceURI>> = {
	html: 'http://www.w3.org/1999/xhtml',
	svg: 'http://www.w3.org/2000/svg',
	mathml: 'http://www.w3.org/1998/Math/MathML',
};

/**
 * Svelte special elements whose children are outside the component's root namespace
 * (for example, `<svelte:head>` always renders into the HTML `<head>`).
 */
const SVELTE_NON_ROOT_BLOCKS: ReadonlySet<string> = new Set([
	'#ps:SvelteHead',
	'#ps:SvelteWindow',
	'#ps:SvelteDocument',
	'#ps:SvelteBody',
]);

/**
 * Replaces the keyword of an attachment with spaces of the same length.
 *
 * @param raw - The source that starts with an attachment
 * @returns The source whose keyword is spaces
 */
function maskAttachKeyword(raw: string): string {
	return raw.replace(ATTACHMENT, (_match, opening: string) => opening + ' '.repeat('@attach'.length));
}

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

	/**
	 * The namespace declared by `<svelte:options namespace="..." />` in the current component,
	 * reset on every `tokenize`.
	 */
	#namespaceOption: NamespaceURI | null = null;

	tokenize() {
		this.#namespaceOption = null;
		const { nodes, topLevelStyleStarts, namespace } = svelteParseComponent(this.rawCode);
		this.#topLevelStyleStarts = topLevelStyleStarts;
		this.#namespaceOption = namespace ? SVELTE_OPTION_NAMESPACES[namespace] : null;
		return {
			ast: nodes,
			isFragment: true,
		};
	}

	afterFlattenNodes(nodeList: readonly MLASTNodeTreeItem[]) {
		const result = super.afterFlattenNodes(nodeList);
		applyRootNamespace(result, {
			namespace: this.#namespaceOption,
			isIgnoredBlock: block => SVELTE_NON_ROOT_BLOCKS.has(block.nodeName),
		});
		return result;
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
			case 'ExpressionTag': {
				return this.visitPsBlock({
					...token,
					depth,
					parentNode,
					nodeName: 'ExpressionTag',
					isFragment: false,
				});
			}
			case 'Component':
			case 'RegularElement':
			case 'SvelteComponent':
			case 'SvelteElement':
			case 'SvelteSelf': {
				const children = originNode.fragment.nodes ?? [];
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
					},
					originNode.fragment.nodes,
					{
						overwriteProps: {
							...getSlotTarget(originNode, parentNode),
							...(originNode.type.startsWith('Svelte') ? { elementType: 'authored' } : {}),
							// It may be a heading (`<svelte:element this={`h${level}`}>`)
							...(originNode.type === 'SvelteElement' ? { partialName: '' } : {}),
						},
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
							...(originNode.type === 'SnippetBlock' ? { rendersChildNodes: 'together' } : {}),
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
						...getSlotTarget(originNode, parentNode),
					},
					childNodes,
				);
			}
		}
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
		// A value with text around the expression (`page/{p}`) or several expressions is a string. The
		// tokens stay those of the source (the quotes are the quotes), and the expression is
		// `potentialValue`.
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

		return {
			...attr,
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
