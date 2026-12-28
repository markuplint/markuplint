import type { FlatBranch } from '../helper/flat-branches.js';
import type { MLElement } from './element.js';
import type { MLNode } from './node.js';
import type { PretenderContextPretended, TextNodeType } from './types.js';
import type { MLASTInvalid, MLASTText, MLASTTextPiece } from '@markuplint/ml-ast';
import type { PlainData, RuleConfigValue } from '@markuplint/ml-config';

import { preservesWhiteSpaceOfSvelte, readAsSvelteRenders, readAsVueRenders } from '../helper/compiler-white-space.js';
import { getFlatBranches } from '../helper/flat-branches.js';
import { getAssignedSlot, getFlatTreeSlot } from '../helper/slot-assignment.js';

import { MLCharacterData } from './character-data.js';
import { hasNoCharacterReference } from '@markuplint/ml-spec';
import {
	UnexpectedCallError,
	decodeEntities,
	endsInCDATASection,
	hasText,
	keepsWhiteSpaceOfAstro,
	normalizeNewlines,
	readText,
	readTextOfForeignElement,
} from '@markuplint/shared';

/**
 * Raw text elements
 *
 * @see https://html.spec.whatwg.org/multipage/syntax.html#raw-text-elements
 */
const rawTextElements = new Set(['script', 'style']);

/**
 * Represents a DOM Text node wrapper in the markuplint DOM tree.
 * Wraps an AST text token and provides text-specific operations such as
 * detecting raw text element content and whitespace-only nodes.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 */
export class MLText<T extends RuleConfigValue, O extends PlainData = undefined>
	extends MLCharacterData<T, O, MLASTText>
	implements Text
{
	/**
	 * The component that renders the text, when a pretender declares it (`{ text }` in `contents`): the text is in no
	 * source and in no `nodeList`, and a report on it is one on the component. `null` for a text of the markup.
	 *
	 * @implements `@markuplint/ml-core` API: `MLText`
	 */
	pretenderContext: PretenderContextPretended<MLElement<T, O>, T, O> | null = null;

	/**
	 * The slot of an open declarative shadow root that this text is assigned to, or `null` when no
	 * slot takes it, the root is closed (the DOM does not expose it), or the assignment is not known.
	 *
	 * @implements DOM API: `Text`
	 * @see https://dom.spec.whatwg.org/#dom-slotable-assignedslot
	 */
	get assignedSlot(): HTMLSlotElement | null {
		return getAssignedSlot(this) as HTMLSlotElement | null;
	}

	/**
	 * The characters of the text, as the DOM has them: the character references of the source (`&#32;`,
	 * `&nbsp;`, `&lt;`) are decoded, as the tokenizer decodes them in the data and RCDATA states, except in the
	 * content of an element whose content the tokenizer reads without one (`script`, `style`, …). `raw` stays the
	 * source text, which a rule that points at a position reads. A CDATA section of SVG and MathML is its characters as
	 * written, without its delimiters, also where code divides it ({@link MLText.startsInCDATASection}).
	 *
	 * A text that a template language interpolates (`{{ … }}`, `{…}`) is not a text node: its parser hands it over
	 * as a block, so it is not decoded here.
	 *
	 * A language that reads its text otherwise (JSX decodes its own set of character references in every element;
	 * Markdown keeps a code span as written; Vue and Svelte decode in `iframe` and the like) hands the characters
	 * over itself (`MLASTText#data`), and they are the data.
	 *
	 * @implements DOM API: `CharacterData`
	 * @see https://dom.spec.whatwg.org/#dom-characterdata-data
	 * @see https://html.spec.whatwg.org/multipage/parsing.html#data-state
	 * @see https://html.spec.whatwg.org/multipage/parsing.html#character-reference-state
	 */
	get data(): string {
		this.#data ??= this.#readData();
		return this.#data;
	}

	#data: string | undefined;

	#readData(): string {
		// The language read the text otherwise than the tokenizer of HTML (JSX, Markdown, Vue, Svelte)
		if (this._astToken.data !== undefined) {
			return this._astToken.data;
		}
		const parent = this.#parsedParent;
		if (parent && hasNoCharacterReference(parent)) {
			return this.raw;
		}
		if (this.#hasCDATASection()) {
			return textOf(readTextOfForeignElement(this.raw, this.startsInCDATASection));
		}
		return decode(this.raw);
	}

	/**
	 * What the text renders, piece by piece, each with the part of `raw` that gives it, so that a character can be found
	 * again in the source. The white space that a style sheet collapses is in it.
	 *
	 * The pieces have the characters of {@link MLText.data}, but for a text of a language whose compiler takes white space
	 * away (`TextReading`: JSX, Astro, Vue and Svelte), so that the indentation, which `data` has, is not in the DOM.
	 *
	 * Where the parser hands over the data and it is not what HTML would make of the source (a backslash escape of
	 * Markdown), the only thing known is that the whole source gives the whole data: it is one piece.
	 *
	 * @implements `@markuplint/ml-core` API: `MLText`
	 */
	get renderedText(): readonly MLASTTextPiece[] {
		this.#renderedText ??= this.#readRenderedText();
		return this.#renderedText;
	}

	#renderedText: readonly MLASTTextPiece[] | undefined;

	#readRenderedText(): readonly MLASTTextPiece[] {
		// The text that a component renders is in no source that a language reads
		const reading = this.pretenderContext ? 'html' : this.ownerMLDocument.textReading;
		if (reading === 'jsx' || (reading === 'astro' && !this.#isKeptByAstro())) {
			return readText(this.raw, reading);
		}
		if (reading === 'vue' && !this.#isKeptByVue()) {
			return readAsVueRenders(this, this.#readAsHTML());
		}
		if (reading === 'svelte' && !this.#isKeptBySvelte()) {
			return readAsSvelteRenders(this, this.#readAsHTML());
		}
		return this.#readAsHTML();
	}

	#readAsHTML(): readonly MLASTTextPiece[] {
		const { data, raw } = this;
		if (data === '') {
			return [];
		}
		if (data !== raw) {
			let pieces = this.#hasCDATASection()
				? readTextOfForeignElement(raw, this.startsInCDATASection)
				: readText(raw);
			// A parser can hand over the data with its newlines normalized (Vue)
			if (textOf(pieces) !== data) {
				pieces = normalizeNewlines(pieces);
			}
			if (textOf(pieces) === data) {
				return pieces;
			}
		}
		return [{ text: data, start: 0, end: raw.length }];
	}

	/**
	 * Whether the compiler of Astro leaves the white space of the text as it is written, by an element around it
	 * ({@link keepsWhiteSpaceOfAstro})
	 */
	#isKeptByAstro() {
		// A text in the braces of an expression is not directly in the element around them
		const parent = this.syntacticalParentNode;
		for (let element = this.parentElement; element; element = element.parentElement) {
			// The tag as written, which a pretender does not change for the compiler
			const { elementType, rawName: name } = element;
			const isRaw = element.readAsWritten(() => element.hasAttribute('is:raw'));
			if (keepsWhiteSpaceOfAstro({ elementType, name, isRaw }, element === parent)) {
				return true;
			}
		}
		return false;
	}

	/**
	 * Whether the compiler of Vue leaves the white space of the text as it is written: it is in a `pre`, or in an element
	 * whose content the tokenizer reads as RCDATA. The compiler goes by the tag: `<component is="pre">` is no `pre` to it, and
	 * neither is a component that a pretender makes one.
	 *
	 * @see https://github.com/vuejs/core/blob/main/packages/compiler-dom/src/parserOptions.ts
	 */
	#isKeptByVue() {
		const parent = this.parentElement;
		if (!parent) {
			return false;
		}
		if (parent.elementType === 'html' && (parent.rawName === 'textarea' || parent.rawName === 'title')) {
			return true;
		}
		for (let element: MLElement<T, O> | null = parent; element; element = element.parentElement) {
			if (element.elementType === 'html' && element.rawName === 'pre') {
				return true;
			}
		}
		return false;
	}

	/**
	 * Whether the compiler of Svelte leaves the white space of the text as it is written: it is in a `pre` or a
	 * `textarea`, or the component has `<svelte:options preserveWhitespace />`. The compiler goes by the tag:
	 * `<svelte:element this="pre">` is no `pre` to it, and neither is a component that a pretender makes one.
	 *
	 * @see https://github.com/sveltejs/svelte/blob/main/packages/svelte/src/compiler/phases/3-transform/server/visitors/RegularElement.js
	 */
	#isKeptBySvelte() {
		for (let element = this.parentElement; element; element = element.parentElement) {
			if (element.elementType === 'html' && (element.rawName === 'pre' || element.rawName === 'textarea')) {
				return true;
			}
		}
		return preservesWhiteSpaceOfSvelte(this.ownerMLDocument);
	}

	/**
	 * Whether the text is, from its first character on, in a CDATA section that a text before it opens. A parser divides
	 * a text at the code of a template language (`<![CDATA[a <?= $x ?> b]]>`), so the delimiter of the section is in
	 * another node.
	 *
	 * @implements `@markuplint/ml-core` API: `MLText`
	 */
	get startsInCDATASection(): boolean {
		if (!this.#isInForeignElement()) {
			return false;
		}
		const parent = this.syntacticalParentNode;
		return this._astToken.startsInCDATASection ?? (parent !== null && getTextsInOpenSection(parent).has(this));
	}

	#hasCDATASection() {
		return this.startsInCDATASection || (this.raw.includes(CDATA_OPEN) && this.#isInForeignElement());
	}

	#isInForeignElement() {
		const parent = this.#parsedParent;
		return parent !== null && parent.namespaceURI !== 'http://www.w3.org/1999/xhtml';
	}

	/**
	 * The parent element as the tokenizer takes it to read the text: by the tags that are written. Neither what a
	 * component stands for nor the namespace of where it renders its children changes that.
	 */
	get #parsedParent(): { readonly localName: string; readonly namespaceURI: string } | null {
		const parent = this.parentElement;
		if (!parent) {
			return null;
		}
		const parsed = this.ownerMLDocument.getAstNodeByUuid(parent.uuid);
		return {
			localName: parent.readAsWritten(() => parent.localName),
			namespaceURI: parsed?.type === 'starttag' ? parsed.namespace : parent.namespaceURI,
		};
	}

	/**
	 * The slot that places this text in the flat tree. See {@link MLElement.getFlatTreeSlot}.
	 *
	 * @implements `@markuplint/ml-core` API: `MLText`
	 * @see https://dom.spec.whatwg.org/#find-a-slot
	 */
	getFlatTreeSlot(): MLElement<T, O> | null | undefined {
		return getFlatTreeSlot(this);
	}

	/**
	 * Returns `true` if this text node originated from an invalid (bogus) AST
	 * node: source that no node of the document is made from, such as an orphaned end tag, a start tag that the
	 * parser ignores where it is (`<td>` in a `div`), and a tag that the source ends in.
	 *
	 * @implements `@markuplint/ml-core` API: `MLText`
	 */
	get isBogus(): boolean {
		return this.#bogusToken !== null;
	}

	/**
	 * What the source of a bogus text is written as (`MLASTInvalid#kind`): `'starttag'`, `'endtag'`, `'doctype'`, or
	 * `'text'` for a tag that nothing tells to be wrong. `null` for a text that is not bogus, and for one whose
	 * parser does not say.
	 *
	 * @implements `@markuplint/ml-core` API: `MLText`
	 */
	get bogusKind(): NonNullable<MLASTInvalid['kind']> | null {
		return this.#bogusToken?.kind ?? null;
	}

	/**
	 * Whether this text is a tag that the source ends in (`<b class="c`), which is bogus.
	 *
	 * @implements `@markuplint/ml-core` API: `MLText`
	 * @see https://html.spec.whatwg.org/multipage/parsing.html#parse-error-eof-in-tag
	 */
	get isUnclosedTag(): boolean {
		return this.#bogusToken?.isUnclosed ?? false;
	}

	/** `createNode` makes a text of an `MLASTInvalid`, with what only that has */
	get #bogusToken(): Partial<Pick<MLASTInvalid, 'isBogus' | 'kind' | 'isUnclosed'>> | null {
		const token = this._astToken as MLASTText & Partial<Pick<MLASTInvalid, 'isBogus' | 'kind' | 'isUnclosed'>>;
		return token.isBogus ? token : null;
	}

	/**
	 * Returns a string appropriate for the type of node as `Text`
	 *
	 * @see https://dom.spec.whatwg.org/#ref-for-attr%E2%91%A4
	 */
	get nodeName() {
		return '#text' as const;
	}

	/**
	 * Returns a number appropriate for the type of `Text`
	 */
	get nodeType(): TextNodeType {
		return this.TEXT_NODE;
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Text`
	 * @see https://dom.spec.whatwg.org/#ref-for-dom-text-splittext%E2%91%A0
	 */
	get wholeText(): string {
		throw new UnexpectedCallError('Not supported "wholeText" property');
	}

	/**
	 * Returns `true` if the parent element is the `<script>` or `<style>` of HTML
	 *
	 * @implements `@markuplint/ml-core` API: `MLText`
	 * @see https://html.spec.whatwg.org/multipage/syntax.html#raw-text-elements
	 * @returns True if this text node is the content of a raw text element
	 */
	isRawTextElementContent() {
		const parent = this.parentElement;
		// In SVG and MathML (foreign content) `script` and `style` are ordinary elements whose content is markup
		return parent?.namespaceURI === 'http://www.w3.org/1999/xhtml' && rawTextElements.has(parent.localName);
	}

	/**
	 * Checks whether this text node contains only ASCII white space characters: U+00A0 and the other
	 * non-ASCII white space are characters of the text, not white space. A text of ASCII white space only is
	 * inter-element whitespace for HTML.
	 *
	 * @see https://html.spec.whatwg.org/multipage/dom.html#inter-element-whitespace
	 * @implements `@markuplint/ml-core` API: `MLText`
	 * @returns True if the characters of the text (`data`, with the character references decoded) are ASCII white
	 *   space only
	 */
	isWhitespace() {
		const data = this.data;
		return data !== '' && !hasText(data);
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Text`
	 * @see https://dom.spec.whatwg.org/#ref-for-dom-text-wholetext%E2%91%A0
	 */
	splitText(offset: number): Text {
		throw new UnexpectedCallError('Not supported "splitText" method');
	}
}

const CDATA_OPEN = '<![CDATA[';

/** The texts of each parent that start in a CDATA section: read once, as each text would go through its siblings */
const textsInOpenSection = new WeakMap<object, ReadonlySet<unknown>>();

/**
 * A branch of a statement (`<?php else: ?>`) goes on from what is before the statement, not from the branch before it.
 * What follows the statement goes on from the last delimiter in it, as the parser reads the source.
 *
 * @param parent - The parent of texts, which is not in the HTML namespace
 * @returns Those of its texts that start in a CDATA section that a text before them opens
 */
function getTextsInOpenSection<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	parent: MLNode<T, O>,
): ReadonlySet<unknown> {
	const known = textsInOpenSection.get(parent);
	if (known) {
		return known;
	}
	const texts = new Set<unknown>();
	const statements = new Map<FlatBranch['statement'], { readonly isOpenBefore: boolean; isOpenAfter: boolean }>();
	let branches: readonly FlatBranch[] = [];
	let isOpen = false;
	for (const node of parent.getPureChildNodes()) {
		if (!node.is(node.TEXT_NODE)) {
			continue;
		}
		const previous = branches;
		branches = getFlatBranches(node);
		const left = previous.find((branch, depth) => branch !== branches[depth]);
		const state = left && statements.get(left.statement);
		if (state) {
			const isInOtherBranch = branches.some(({ statement }) => statement === left.statement);
			isOpen = isInOtherBranch ? state.isOpenBefore : state.isOpenAfter;
		}
		for (const { statement } of branches) {
			if (!statements.has(statement)) {
				statements.set(statement, { isOpenBefore: isOpen, isOpenAfter: isOpen });
			}
		}
		if (isOpen) {
			texts.add(node);
		}
		isOpen = endsInCDATASection(node.raw, isOpen);
		for (const { statement } of branches) {
			const state = statements.get(statement)!;
			state.isOpenAfter = endsInCDATASection(node.raw, state.isOpenAfter);
		}
	}
	textsInOpenSection.set(parent, texts);
	return texts;
}

function decode(raw: string) {
	return raw.includes('&') ? decodeEntities(raw) : raw;
}

function textOf(pieces: readonly MLASTTextPiece[]) {
	return pieces.map(({ text }) => text).join('');
}
