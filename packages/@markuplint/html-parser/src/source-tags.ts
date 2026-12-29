import type { Node, SourceRange } from './types.js';
import type { DefaultTreeAdapterMap, Parser } from 'parse5';

import { html, InsertionMode, Token } from 'parse5';

import { ContentPatchingParser } from './content-patching.js';

/** A tag or a doctype of the source, as the tokenizer read it */
export type SourceTag = SourceRange & {
	/** `text` is a tag that parse5 ignores and the Standard does not (see `#isKept`) */
	readonly kind: 'starttag' | 'endtag' | 'doctype' | 'text';
	/** The current node when the tag was read: the element that the tag is written in, or `null` at the top */
	readonly writtenIn: Node | null;
	/** Whether the source ends in the tag (the parse error `eof-in-tag`) */
	readonly isCut: boolean;
};

/** An element of the stack of open elements */
export type OpenElement = {
	readonly element: DefaultTreeAdapterMap['parentNode'];
	readonly tagID: html.TAG_ID;
};

/** What is known of the name of a tag that a template language gives a part of (`h` of `<h<%= level %>>`) */
export type UnknownName = {
	/** What the name starts with, in lower case */
	readonly literal: string;
	/** The same for two tags that have the same code in their name */
	readonly key: string;
};

const { TAG_ID } = html;

/**
 * The start tags in a `select` for which parse5 and the Standard do the same: those that parse5 makes an element of, and
 * those that the "in body" insertion mode ignores wherever they are. The `select` in a `select` closes the outer one,
 * and is ignored as well.
 *
 * @see https://html.spec.whatwg.org/multipage/parsing.html#parsing-main-inbody
 */
const READ_IN_SELECT: ReadonlySet<number> = new Set([
	TAG_ID.HR,
	TAG_ID.INPUT,
	TAG_ID.KEYGEN,
	TAG_ID.OPTGROUP,
	TAG_ID.OPTION,
	TAG_ID.SCRIPT,
	TAG_ID.TEMPLATE,
	TAG_ID.TEXTAREA,

	TAG_ID.BODY,
	TAG_ID.CAPTION,
	TAG_ID.COL,
	TAG_ID.COLGROUP,
	TAG_ID.FRAME,
	TAG_ID.FRAMESET,
	TAG_ID.HEAD,
	TAG_ID.HTML,
	TAG_ID.SELECT,
	TAG_ID.TBODY,
	TAG_ID.TD,
	TAG_ID.TFOOT,
	TAG_ID.TH,
	TAG_ID.THEAD,
	TAG_ID.TR,
]);

/** The start tags that open no element in a `select` for the Standard either: the elements have no content. */
const VOID_IN_SELECT: ReadonlySet<number> = new Set([
	TAG_ID.AREA,
	TAG_ID.BASE,
	TAG_ID.BR,
	TAG_ID.EMBED,
	TAG_ID.IMG,
	TAG_ID.LINK,
	TAG_ID.META,
	TAG_ID.PARAM,
	TAG_ID.SOURCE,
	TAG_ID.TRACK,
	TAG_ID.WBR,
]);

/**
 * The parts of a table, which `<template>` can have at its top: parse5 parses a fragment as the content of one.
 *
 * @see https://html.spec.whatwg.org/multipage/parsing.html#parsing-main-intemplate
 */
const TABLE_PARTS: ReadonlySet<number> = new Set([
	TAG_ID.CAPTION,
	TAG_ID.COL,
	TAG_ID.COLGROUP,
	TAG_ID.TBODY,
	TAG_ID.TD,
	TAG_ID.TFOOT,
	TAG_ID.TH,
	TAG_ID.THEAD,
	TAG_ID.TR,
]);

/**
 * The elements that the insertion modes of a table and of a `select` make an element of. Any other start tag is
 * ignored there, or its element is moved out of the table.
 */
const ELEMENTS_OF_MODE: Readonly<Partial<Record<InsertionMode, Readonly<Record<string, html.TAG_ID>>>>> = {
	[InsertionMode.IN_TABLE]: {
		tbody: TAG_ID.TBODY,
		thead: TAG_ID.THEAD,
		tfoot: TAG_ID.TFOOT,
		caption: TAG_ID.CAPTION,
		colgroup: TAG_ID.COLGROUP,
	},
	[InsertionMode.IN_COLUMN_GROUP]: { col: TAG_ID.COL },
	[InsertionMode.IN_TABLE_BODY]: { tr: TAG_ID.TR },
	[InsertionMode.IN_ROW]: { td: TAG_ID.TD, th: TAG_ID.TH },
	[InsertionMode.IN_SELECT]: { option: TAG_ID.OPTION, optgroup: TAG_ID.OPTGROUP },
	[InsertionMode.IN_SELECT_IN_TABLE]: { option: TAG_ID.OPTION, optgroup: TAG_ID.OPTGROUP },
};

/**
 * `Parser` of parse5 that keeps where the tokens of the source are: the tags, the doctypes and the comments, and the
 * parts of the source that each text node is made of.
 *
 * The tree of parse5 has nothing of a tag that the tree construction ignores (`<td>` in a `div`, `</b>` that closes
 * nothing), and the range that it gives a text node goes from the first of its characters to the last one, whatever is
 * between them: an ignored tag, the start tag of the table that the text is moved out of (`a<table>b`). Only the
 * tokenizer knows which `<b>` of the source is a tag: in the content of `style`, in a CDATA section or in a value it is
 * none. So what it emits is recorded, and the source is not searched for tags again.
 *
 * It also reads a tag whose name a template language gives a part of as the author means it: `<t<%= h %>>` in a `tr` is
 * a cell, which the tree construction would move out of the table if it were an element that it does not know.
 *
 * `Parser` is an `@internal` export of parse5, which its semver does not cover; that is why `package.json` takes
 * parse5 with a tilde range (see `findHtmlEndTagAfterFrameset`). A parse5 update that changes the methods that this
 * class overrides fails the specs in `ignored-tags.spec.ts`.
 */
export class SourceRecordingParser extends ContentPatchingParser {
	/** The tags, the doctypes and the comments (`tag` is `null`), in the order of the source */
	readonly #tokens: (SourceRange & { readonly tag: SourceTag | null })[] = [];

	/** The parts of the source that a text node is made of, one for each token of characters */
	readonly #textRanges = new Map<Node, SourceRange[]>();

	/** The end tags that make an element, by the element ({@link SourceRecordingParser.getEndTagThatMakes}) */
	readonly #endTagsThatMake = new Map<Node, SourceRange>();

	#sourceLength = 0;

	#lastToken: Token.Token | null = null;

	/** The text node that the characters of the last token are in (see {@link SourceRecordingParser.recordText}) */
	#lastText: Node | null = null;

	/** The names of the elements that are open in a `select` for the Standard and not for parse5 (see `#isKept`) */
	#openInSelect: string[] = [];

	#getUnknownName: (offset: number) => UnknownName | null = () => null;

	/** The names that the elements of the tree have for the keys of {@link UnknownName} */
	readonly #unknownNames = new Map<string, string>();

	override setSource(source: string) {
		super.setSource(source);
		this.#sourceLength = source.length;
	}

	/**
	 * @param getUnknownName - Tells whether the name of the tag at an offset is one that the source does not tell
	 */
	setUnknownNames(getUnknownName: (offset: number) => UnknownName | null) {
		this.#getUnknownName = getUnknownName;
	}

	/**
	 * Called by the tree adapter, which is what parse5 gives the location of a token of characters to.
	 *
	 * @param node - The text node that has the characters
	 */
	recordText(node: Node) {
		this.#lastText = node;
	}

	/**
	 * Called for each parse error. Two of them are of a tag that the tokenizer drops, so that it is no token:
	 * `eof-in-tag` (the source ends in the tag) and `missing-end-tag-name` (`</>`).
	 *
	 * @param code - The code of the parse error
	 * @param offset - Where the error is
	 */
	recordError(code: string, offset: number) {
		if (code === 'eof-in-tag') {
			const { currentToken } = this.tokenizer as unknown as { readonly currentToken: Token.Token | null };
			if (currentToken?.location) {
				this.#record(
					currentToken.type === Token.TokenType.END_TAG ? 'endtag' : 'starttag',
					{ startOffset: currentToken.location.startOffset, endOffset: this.#sourceLength },
					true,
				);
			}
		} else if (code === 'missing-end-tag-name') {
			this.#record('endtag', { startOffset: offset - '</'.length, endOffset: offset + '>'.length });
		}
	}

	/**
	 * @param owned - The offsets of the tags and the doctypes that a node of the tree is made from
	 * @returns The tags and the doctypes that the tree construction ignored, in the order of the source
	 */
	getIgnoredTags(owned: ReadonlySet<number>): readonly SourceTag[] {
		return this.#tokens.flatMap(({ tag }) => (tag && !owned.has(tag.startOffset) ? [tag] : []));
	}

	/**
	 * The parts of the source that a text node is made of: what is between two of them is a tag, a doctype or a comment.
	 * What gives no character is in the part (`]]>` of a CDATA section, a character that is dropped), and a tag that the
	 * tokenizer drops is not, though it reads the characters around it as one token (`a</>b`).
	 *
	 * @param node - A text node of the tree
	 * @returns The parts, in the order of the source
	 */
	getTextRanges(node: Node): readonly SourceRange[] {
		const ranges: SourceRange[] = [];
		for (const token of this.#textRanges.get(node) ?? []) {
			const previous = ranges.at(-1);
			let startOffset = token.startOffset;
			if (previous && !this.#nextToken(previous.endOffset, startOffset)) {
				startOffset = previous.startOffset;
				ranges.pop();
			}
			for (
				let dropped = this.#nextToken(startOffset, token.endOffset);
				dropped;
				dropped = this.#nextToken(startOffset, token.endOffset)
			) {
				if (startOffset < dropped.startOffset) {
					ranges.push({ startOffset, endOffset: dropped.startOffset });
				}
				startOffset = dropped.endOffset;
			}
			if (startOffset < token.endOffset) {
				ranges.push({ startOffset, endOffset: token.endOffset });
			}
		}
		return ranges;
	}

	/**
	 * The end tag that an element is made of: `</br>` makes a `br`, and `</p>` a `p` where none is open. parse5 gives the
	 * element no location.
	 *
	 * @param node - An element of the tree
	 * @returns The end tag, or `null` for any other element
	 * @see https://html.spec.whatwg.org/multipage/parsing.html#parsing-main-inbody
	 */
	getEndTagThatMakes(node: Node): SourceRange | null {
		return this.#endTagsThatMake.get(node) ?? null;
	}

	/**
	 * Records an end tag that the tree construction is not given, as it is for no element that is open.
	 *
	 * @param range - Where the end tag is
	 */
	protected recordEndTag(range: SourceRange) {
		this.#record('endtag', range);
	}

	/**
	 * @param token - An end tag
	 * @returns The name of the elements that it closes, which is not the one in the source where a part of that is code
	 */
	protected getNameOfEndTag(token: Token.TagToken): string {
		const name = token.location && this.#getUnknownName(token.location.startOffset);
		return name ? this.#nameOf(name) : token.tagName;
	}

	/** The stack of open elements, from the root. A slot of the stack of parse5 may be free, or have a closed element. */
	protected getOpenElements(): readonly OpenElement[] {
		const { openElements } = this;
		const elements: OpenElement[] = [];
		for (let slot = openElements.stackTop; slot !== -1; slot = openElements.slotBelow(slot)) {
			elements.push({ element: openElements.items[slot]!, tagID: openElements.tagIDs[slot]! });
		}
		return elements.toReversed();
	}

	override onStartTag(token: Token.TagToken) {
		if (this.#isNew(token)) {
			const name = token.location && this.#getUnknownName(token.location.startOffset);
			if (name) {
				token.tagName = this.#nameOf(name);
				token.tagID = this.#findElementOfMode(name) ?? TAG_ID.UNKNOWN;
			}
			if (this.#isAtTopOfFragment() && TABLE_PARTS.has(token.tagID)) {
				this.#restartTemplate();
			}
			this.#record(this.#isKept(token) ? 'text' : 'starttag', token.location);
		}
		super.onStartTag(token);
	}

	override onEndTag(token: Token.TagToken) {
		if (this.#isNew(token)) {
			const name = token.location && this.#getUnknownName(token.location.startOffset);
			if (name) {
				token.tagName = this.#nameOf(name);
				const open = this.getOpenElements().findLast(
					({ element }) => 'tagName' in element && element.tagName === token.tagName,
				);
				token.tagID = open?.tagID ?? TAG_ID.UNKNOWN;
			}
			this.#record(this.#closesKept(token) ? 'text' : 'endtag', token.location);
		}
		super.onEndTag(token);
	}

	override onDoctype(token: Token.DoctypeToken) {
		if (this.#isNew(token)) {
			this.#record('doctype', token.location);
		}
		super.onDoctype(token);
	}

	override onComment(token: Token.CommentToken) {
		if (this.#isNew(token) && token.location) {
			const { startOffset, endOffset } = token.location;
			this.#tokens.push({ startOffset, endOffset, tag: null });
		}
		super.onComment(token);
	}

	/**
	 * The end of the file closes each `template` that is open, and parse5 gives an element that it closes the end tag that
	 * is its `currentToken`. That is still the last tag of the file here, as parse5 only sets it for a tag, so the
	 * `</template>` of the innermost one would be that of all of them.
	 */
	override onEof(token: Token.EOFToken) {
		this.currentToken = token;
		super.onEof(token);
	}

	override _insertFakeElement(...args: Parameters<Parser<DefaultTreeAdapterMap>['_insertFakeElement']>) {
		super._insertFakeElement(...args);
		const { current } = this.openElements;
		const token = this.#lastToken;
		if (
			current &&
			token?.type === Token.TokenType.END_TAG &&
			token.location &&
			(token as Token.TagToken).tagID === args[1]
		) {
			const { startOffset, endOffset } = token.location;
			this.#endTagsThatMake.set(current, { startOffset, endOffset });
		}
	}

	override _insertCharacters(token: Token.CharacterToken) {
		this.#lastText = null;
		super._insertCharacters(token);
		if (this.#lastText && token.location) {
			const { startOffset, endOffset } = token.location;
			const ranges = this.#textRanges.get(this.#lastText) ?? [];
			ranges.push({ startOffset, endOffset });
			this.#textRanges.set(this.#lastText, ranges);
		}
	}

	/** parse5 calls these methods again for a token that it processes with the rules of another insertion mode. */
	#isNew(token: Token.Token) {
		const isNew = token !== this.#lastToken;
		this.#lastToken = token;
		return isNew;
	}

	/** The name in the tree is in lower case, as the names of the tokens are, and no name of an element. */
	#nameOf({ key }: UnknownName) {
		const name = this.#unknownNames.get(key) ?? `unknown name ${this.#unknownNames.size}`;
		this.#unknownNames.set(key, name);
		return name;
	}

	/**
	 * @param name - What is known of the name of a start tag
	 * @returns The first element that the name can be of and that the insertion mode takes, or `null` where every name is
	 *   an element (`div`), and where none that it can be of is taken
	 */
	#findElementOfMode({ literal }: UnknownName) {
		const mode =
			this.insertionMode === InsertionMode.IN_TABLE_TEXT ? this.originalInsertionMode : this.insertionMode;
		return Object.entries(ELEMENTS_OF_MODE[mode] ?? {}).find(([name]) => name.startsWith(literal))?.[1] ?? null;
	}

	/** parse5 parses a fragment in an `html` element that is not in the result. */
	#isAtTopOfFragment() {
		return this.fragmentContext !== null && this.openElements.depth === 1;
	}

	/**
	 * The first tag of a `template` decides which tags are ignored after it: a `<td>` after a `<p>` is, and so is a `<tr>`
	 * after a `<col>`. What a fragment is a part of is not known (a `table` with a `col` and a `tr`), so a part of a table
	 * at its top is an element whatever is before it.
	 */
	#restartTemplate() {
		this.tmplInsertionModeStack[0] = InsertionMode.IN_TEMPLATE;
		if (this.insertionMode === InsertionMode.IN_TABLE_TEXT) {
			this.originalInsertionMode = InsertionMode.IN_TEMPLATE;
		} else {
			this.insertionMode = InsertionMode.IN_TEMPLATE;
		}
	}

	#record(kind: SourceTag['kind'], range: SourceRange | null, isCut = false) {
		if (range) {
			const { startOffset, endOffset } = range;
			const writtenIn = this.#isAtTopOfFragment() ? null : (this.openElements.current ?? null);
			this.#tokens.push({ startOffset, endOffset, tag: { startOffset, endOffset, kind, writtenIn, isCut } });
		}
	}

	/**
	 * Whether a start tag is ignored by parse5 and not by the Standard. A `form` in another one is ignored by both.
	 * parse5 has the insertion modes "in select" and "in select in table", which drop every tag but a few; the Standard
	 * has no such modes, and reads the content of a `select` as that of any element. The tree has no element
	 * of the tag here until parse5 follows, so nothing is told of it: it is neither a tag that is ignored nor a text.
	 *
	 * @see https://html.spec.whatwg.org/multipage/parsing.html#parsing-main-inbody
	 */
	#isKept(token: Token.TagToken) {
		if (
			!this.#isInSelect() ||
			READ_IN_SELECT.has(token.tagID) ||
			(token.tagID === TAG_ID.FORM && this.formElement && this.openElements.tmplCount === 0)
		) {
			return false;
		}
		if (!VOID_IN_SELECT.has(token.tagID)) {
			this.#openInSelect.push(token.tagName);
		}
		return true;
	}

	#closesKept(token: Token.TagToken) {
		const index = this.#isInSelect() ? this.#openInSelect.lastIndexOf(token.tagName) : -1;
		if (index === -1) {
			return false;
		}
		this.#openInSelect.splice(index);
		return true;
	}

	#isInSelect() {
		const isInSelect =
			this.insertionMode === InsertionMode.IN_SELECT || this.insertionMode === InsertionMode.IN_SELECT_IN_TABLE;
		if (!isInSelect) {
			this.#openInSelect = [];
		}
		return isInSelect;
	}

	/**
	 * @param start - An offset
	 * @param end - An offset
	 * @returns The first tag, doctype or comment that starts from `start` on and before `end`
	 */
	#nextToken(start: number, end: number) {
		let low = 0;
		let high = this.#tokens.length;
		while (low < high) {
			const middle = Math.floor((low + high) / 2);
			if (this.#tokens[middle]!.startOffset < start) {
				low = middle + 1;
			} else {
				high = middle;
			}
		}
		const next = this.#tokens[low];
		return next && next.startOffset < end ? next : null;
	}
}
