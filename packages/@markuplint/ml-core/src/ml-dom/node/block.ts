import type { MLChildNode } from './child-node.js';
import type { MLDocument } from './document.js';
import type { MLElement } from './element.js';
import type { MarkuplintPreprocessorBlockType } from './types.js';
import type { MLASTPreprocessorSpecificBlock, MLASTBlockBehavior } from '@markuplint/ml-ast';
import type { PlainData, RuleConfigValue } from '@markuplint/ml-config';

import { getAssignedSlot, getFlatTreeSlot } from '../helper/slot-assignment.js';
import { after, before, remove, replaceWith } from '../manipulations/child-node-methods.js';

import { toNodeList } from './node-list.js';
import { MLNode } from './node.js';

/**
 * Represents a preprocessor-specific block node in the markuplint DOM tree.
 * These nodes correspond to template engine constructs such as conditionals (`if`/`else`),
 * loops (`each`), and other preprocessor directives that are not part of standard HTML.
 *
 * Serves as the bridge between template syntax and HTML content model
 * validation. `isTransparent` is true, so `parentNode` walks through
 * the preprocessor block and an element inside a block keeps the element
 * that contains the block as its parent. The one exception is a block whose
 * content is rendered in another place (`rendersElsewhere`).
 *
 * `childNodes` does not follow that. Only fragments and blocks whose
 * `blockBehavior.type` is `each` or `end` are flattened into the parent.
 * A conditional block stays in `childNodes` so `conditionalChildNodes()` can
 * tell its branches apart. Flattening those branches would make elements
 * that never render together into siblings.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 */
export class MLBlock<T extends RuleConfigValue, O extends PlainData = undefined> extends MLNode<
	T,
	O,
	MLASTPreprocessorSpecificBlock
> {
	/**
	 * Block behavior associated with this block, if any.
	 */
	readonly blockBehavior: MLASTBlockBehavior | null;

	/**
	 * Whether `parentNode` walks through this block, so that an
	 * element inside the block keeps the element that contains the block as
	 * its parent. It is false for a block that {@link MLBlock.rendersElsewhere}
	 * alone, where what is in the block has no parent that is known.
	 * This flag does not decide `childNodes` flattening: only
	 * fragments and blocks whose `blockBehavior.type` is `each` or `end` are
	 * flattened, and a conditional block stays so its branches can be told
	 * apart.
	 */
	readonly isTransparent: boolean;

	/**
	 * Whether what is written in the block is rendered in the document, but in a place that the markup does not tell
	 * (`createPortal(<div />, document.body)` of React). See `MLASTPreprocessorSpecificBlock#rendersElsewhere`.
	 *
	 * Where it is written, the block is code that renders nothing: {@link MLBlock.childNodes} is empty, it has no
	 * {@link MLBlock.blockBehavior}, and it is no fragment. What is written in it is `getPureChildNodes()`, whose nodes are
	 * in the tree of the document and at the top of it (`MLNode#isRenderedElsewhere`).
	 *
	 * @implements `@markuplint/ml-core` API: `MLBlock`
	 */
	readonly rendersElsewhere: boolean;

	/**
	 * See `MLNode#childNodes`. It is empty for a block that {@link MLBlock.rendersElsewhere}.
	 *
	 * @implements DOM API: `Node`
	 */
	override get childNodes(): NodeListOf<MLChildNode<T, O>> {
		return this.rendersElsewhere ? toNodeList([]) : super.childNodes;
	}

	/**
	 * The text that the block renders, as far as its code tells: nothing, a text, or parts of one with a `null` for
	 * what is not told. `undefined` when no text is told. See `MLASTPreprocessorSpecificBlock#renderedText`.
	 *
	 * @implements `@markuplint/ml-core` API: `MLBlock`
	 */
	get renderedText(): MLASTPreprocessorSpecificBlock['renderedText'] {
		return this.#isInCutElement ? [null] : this.#renderedText;
	}

	/**
	 * The text that the code writes where it is (`{"OK"}` of JSX), which is empty for code that writes nothing. `null`
	 * when not all of it is told ({@link MLBlock.renderedText}), and for a block that holds nodes, whose texts are theirs. A
	 * block that {@link MLBlock.rendersElsewhere} is no such node: nothing of it is here.
	 *
	 * @implements DOM API: `Node`
	 */
	get textContent(): string | null {
		const pieces = this.renderedText;
		const holdsNodes =
			!this.rendersElsewhere &&
			[...this.getPureChildNodes()].some(
				child =>
					!child.is(child.COMMENT_NODE) &&
					!(child.is(child.MARKUPLINT_PREPROCESSOR_BLOCK) && child.rendersElsewhere),
			);
		return holdsNodes || !pieces?.every(piece => piece !== null) ? null : pieces.map(({ text }) => text).join('');
	}

	/**
	 * The slot of an open declarative shadow root that the block is assigned to, or `null`. Only an expression of JSX
	 * that tells its text (`{"OK"}`) is assigned, as the text that it writes is.
	 *
	 * @implements `@markuplint/ml-core` API: `MLBlock`
	 */
	get assignedSlot(): HTMLSlotElement | null {
		return getAssignedSlot(this) as HTMLSlotElement | null;
	}

	/**
	 * The slot that places the block in the flat tree. See {@link MLElement.getFlatTreeSlot}.
	 *
	 * @implements `@markuplint/ml-core` API: `MLBlock`
	 */
	getFlatTreeSlot(): MLElement<T, O> | null | undefined {
		return getFlatTreeSlot(this);
	}

	/**
	 * Whether the block may render an element that is not one of its child nodes. `undefined` when the parser does not
	 * say. See `MLASTPreprocessorSpecificBlock#rendersUnknownElement`, and `isRenderedByAnotherPart` for a child that renders
	 * nothing where the block is.
	 *
	 * @implements `@markuplint/ml-core` API: `MLBlock`
	 */
	get rendersUnknownElement(): boolean | undefined {
		return this.#isInCutElement || this.#rendersUnknownElement;
	}

	/**
	 * Which of its child nodes the block renders: all of them, all of them or none, or `undefined` when the parser does
	 * not say. See `MLASTPreprocessorSpecificBlock#rendersChildNodes`.
	 *
	 * @implements `@markuplint/ml-core` API: `MLBlock`
	 */
	readonly rendersChildNodes: MLASTPreprocessorSpecificBlock['rendersChildNodes'];

	/**
	 * The slot of the component that the block is written in, to which what the block renders is passed; `null` when its
	 * name is not known, and `undefined` when the block tells none. See `MLASTPreprocessorSpecificBlock#slotTarget`.
	 *
	 * @implements `@markuplint/ml-core` API: `MLBlock`
	 */
	readonly slotTarget: string | null | undefined;

	/**
	 * Whether it is known that the block renders nothing and has no part in what is around it: a comment of the
	 * template language (its parser names it `…-comment`), an expression that has nothing but comments, the front matter,
	 * the end of a block that {@link MLBlock.isUnread} names, a tag of a statement whose branches are read by their place
	 * in the source (`<% } else { %>`, `MLASTDocument#flatStatements`), or a block that {@link MLBlock.rendersElsewhere}.
	 */
	get rendersNothing(): boolean {
		return this.#rendersNothing && !this.#isInCutElement;
	}

	/**
	 * Whether the block defines what other code renders (`{@render a()}` for `{#snippet a()}` of Svelte), so that nothing
	 * of it is rendered where it is written in an element. One that is written in a component is given to it.
	 *
	 * @implements `@markuplint/ml-core` API: `MLBlock`
	 */
	readonly isDefinition: boolean;

	/**
	 * Whether what the block renders is not known from the markup: a value (`{name}`), an `include`, an expression that
	 * may give what is written in it or not (`{a && <br />}`), or a marker of a language whose blocks the syntax tree does
	 * not nest and whose statement is not understood (`<% if (a) { %>` without an end).
	 *
	 * A block in an element that a branch cuts ({@link MLElement.isCutByBranch}) is one: it stands for the content that the syntax
	 * tree has in the element of the other branch.
	 *
	 * It is `false` for a block with a {@link MLBlock.blockBehavior}, for one that {@link MLBlock.rendersNothing}, and for
	 * one that renders what is written in it and nothing else: `{#key}` of Svelte, which renders it anew when a value
	 * changes, and `case` of Pug, whose `when`s have the behavior.
	 *
	 * @see https://svelte.dev/docs/svelte/key
	 * @see https://pugjs.org/language/case.html
	 */
	get isUnread(): boolean {
		return this.#isUnread || this.#isInCutElement;
	}

	readonly #renderedText: MLASTPreprocessorSpecificBlock['renderedText'];
	readonly #rendersUnknownElement: boolean | undefined;
	readonly #rendersNothing: boolean;
	readonly #isUnread: boolean;

	/**
	 * Creates a new MLBlock instance.
	 *
	 * @param astNode - The AST preprocessor block node to wrap
	 * @param document - The owning document
	 */
	constructor(
		astNode: MLASTPreprocessorSpecificBlock,
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		document: MLDocument<T, O>,
	) {
		// What a fragment, a branch or a loop holds is rendered in its place
		super(astNode, document, astNode.isFragment && !astNode.rendersElsewhere);
		this.rendersElsewhere = !!astNode.rendersElsewhere;
		// `childNodes` flattens only `each` and `end`; see the class comment.
		this.isTransparent = !this.rendersElsewhere;
		this.blockBehavior = this.rendersElsewhere ? null : astNode.blockBehavior;
		this.#renderedText = this.rendersElsewhere ? [] : astNode.renderedText;
		this.#rendersUnknownElement = this.rendersElsewhere ? false : astNode.rendersUnknownElement;
		this.rendersChildNodes = astNode.rendersChildNodes;
		this.slotTarget = astNode.slotTarget;
		this.isDefinition = ['#ps:snippet', '#ps:/snippet'].includes(astNode.nodeName);
		this.#rendersNothing =
			this.rendersElsewhere ||
			!!astNode.rendersNothing ||
			['#ps:front-matter', '#ps:/key'].includes(astNode.nodeName) ||
			astNode.nodeName.endsWith('-comment') ||
			hasOnlyComments(astNode.raw);
		this.#isUnread =
			!astNode.blockBehavior && !this.#rendersNothing && !['#ps:key', '#ps:Case'].includes(astNode.nodeName);
	}

	get #isInCutElement(): boolean {
		const parent = this.syntacticalParentNode;
		return !!parent?.is(parent.ELEMENT_NODE) && parent.isCutByBranch;
	}

	/**
	 * Returns a string appropriate for the type of node as `MLBlock`
	 *
	 * @implements `@markuplint/ml-core` API: `MLBlock`
	 */
	get nodeName() {
		return '#ml-block' as const;
	}

	/**
	 * The name that the parser gave the block (`#ps:ExpressionTag` of Svelte), which tells what a block of a language is.
	 * {@link MLBlock.nodeName} is the same for every block.
	 *
	 * @implements `@markuplint/ml-core` API: `MLBlock`
	 */
	get parserNodeName(): string {
		return this._astToken.nodeName;
	}

	/**
	 * Returns a number appropriate for the type of `MLBlock`
	 *
	 * @implements `@markuplint/ml-core` API: `MLBlock`
	 */
	get nodeType(): MarkuplintPreprocessorBlockType {
		return this.MARKUPLINT_PREPROCESSOR_BLOCK;
	}

	/**
	 * @implements DOM API: `ChildNode`
	 */
	after(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		...nodes: (string | MLElement<any, any>)[]
	): void {
		after(this, ...nodes);
	}

	/**
	 * @implements DOM API: `ChildNode`
	 */
	before(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		...nodes: (string | MLElement<any, any>)[]
	): void {
		before(this, ...nodes);
	}

	/**
	 * @implements DOM API: `ChildNode`
	 */
	remove(): void {
		remove(this);
	}

	/**
	 * @implements DOM API: `ChildNode`
	 */
	replaceWith(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		...nodes: (string | MLElement<any, any>)[]
	): void {
		replaceWith(this, ...nodes);
	}
}

/** Whether the code is an expression in braces that has nothing in it but comments: `{/* a *\/}` of JSX */
function hasOnlyComments(raw: string): boolean {
	return (
		raw.startsWith('{') &&
		raw.endsWith('}') &&
		raw
			.slice(1, -1)
			.replaceAll(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '')
			.trim() === ''
	);
}
