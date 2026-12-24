import type { Facts } from './branch-conditions.js';
import type { OpenElement } from './source-tags.js';
import type { Element, Node, SourceRange } from './types.js';
import type { MLASTFlatBranch, MLASTFlatStatement } from '@markuplint/ml-ast';
import type { DefaultTreeAdapterMap, Parser, Token } from 'parse5';

import { html, Token as Parse5Token } from 'parse5';

import { BranchConditions } from './branch-conditions.js';
import { closeByStartTag, closeFormattingElement, findOpenElement, FORMATTING_ELEMENTS } from './open-elements.js';
import { SourceRecordingParser } from './source-tags.js';

/** What the tree construction knows of what is before a point of the source */
type State = {
	/** The stack of open elements, from the root */
	readonly openElements: readonly OpenElement[];
	/** The list of active formatting elements, from the oldest. A marker is `null`. */
	readonly formattingElements: readonly ({ readonly element: Element; readonly token: Token.TagToken } | null)[];
	/** Not that of the text of an element or a table: parse5 has left it when it reads a block */
	readonly insertionMode: number;
	readonly tmplInsertionModeStack: readonly number[];
	readonly formElement: Element | null;
	/** What holds for the page that the parser reads, as far as it tells the page from that of another path */
	readonly known: Facts;
	/** Whether that page has the branch that the parser is in. If not, one of the others has it. */
	readonly isInMain: boolean;
	readonly otherPaths: readonly OtherPath[];
};

/** The end of a branch */
type BranchEnd = {
	readonly state: State;
	/** Whether the branch opened or closed an element that is around what follows */
	readonly isChanged: boolean;
	/** The elements that the branch has the start tags of and that are open at its end, from the outermost */
	readonly opened: readonly Element[];
};

/** A statement that the parser is in */
type ActiveStatement = {
	readonly branches: readonly MLASTFlatBranch[];
	/** The state before the first branch */
	readonly before: State;
	branchIndex: number;
	/** The ends of the branches that are read, by their index. The `else` that the statement does not have is one as well. */
	readonly ends: Map<number, BranchEnd>;
};

/** What is open at a place in a page */
type Page = {
	/** What holds for the page */
	readonly known: Facts;
	/** The stack of open elements, from the root */
	readonly openElements: readonly Element[];
	/**
	 * The elements that the page has open though their end tag is read, and the one that it closed in the page: the second
	 * `</div>` of `<div>{if a}<div><div>{else}<div>{/if}</div></div>` closes the `div` around the statement, and in a page
	 * with the first branch, the first `div` of the branch.
	 */
	readonly displaced: ReadonlyMap<Element, Element>;
};

/**
 * What is open when the page has a branch that the parser did not go on from: after
 * `{if a}<section><div>{else}<div>{/if}`, the parser is in the second `div`, and a page with the first branch is in
 * the `section` and its `div`.
 */
type OtherPath = Page & {
	/**
	 * The offset where the elements were read. One that starts after it is open in the path when it is for the parser, and is
	 * not in `openElements`.
	 */
	readonly since: number;
	/** The elements that were open for the parser as well. One is closed in the path when the parser closes it. */
	readonly shared: ReadonlySet<Element>;
};

/**
 * The most paths that are kept. Each statement on a condition of its own that opens an element in both branches, and
 * closes it only after the others, makes them twice as many.
 */
const MAX_PATHS = 64;

/**
 * The elements that a document has one of, whatever the source has. The attributes of a second tag are added to the
 * first one, and the insertion modes do not go back to before it.
 */
export const ELEMENTS_OF_DOCUMENT: ReadonlySet<string> = new Set(['html', 'head', 'body']);

/**
 * The elements that need no end tag.
 *
 * @see https://html.spec.whatwg.org/multipage/syntax.html#optional-tags
 */
const ELEMENTS_WITH_OPTIONAL_END_TAG: ReadonlySet<string> = new Set([
	'caption',
	'colgroup',
	'dd',
	'dt',
	'li',
	'optgroup',
	'option',
	'p',
	'rp',
	'rt',
	'tbody',
	'td',
	'tfoot',
	'th',
	'thead',
	'tr',
]);

/**
 * `Parser` of parse5 that reads each branch of a conditional of a template language from the same place of the tree.
 *
 * At most one of the branches is rendered, so what is in one is not in an element that another one opened:
 *
 * ```erb
 * <% if a %><ul class="a"><% else %><ul><% end %><li>…</li></ul>
 * ```
 *
 * Read one after the other, the second `ul` would be in the first one, which nothing would close, and the end tags
 * that each branch has for the same element (`<% if a %></div><% else %></div><hr><% end %>`) would close one more
 * element each. So the state of the tree construction is put back to what it was before the first branch at each other
 * one, when the one before it left an element open or closed one that was open.
 *
 * What follows the statement goes on from the last branch that did so: it is in the second `ul` above. The first one
 * has only what is in its branch, and the block after it. What is open in a page with that branch is kept beside the tree
 * ({@link OtherPath}), and an end tag closes an element there as well: that of the second `ul`
 * ({@link BranchParser.sharesEndTag}), or the one that a branch of a later statement has for it
 * (`<% if a %></ul><% else %></ol><% end %>`).
 *
 * It uses what parse5 has for its own parser: the stack is changed with `push` and `pop`, and the list of active
 * formatting elements is made again. A parse5 update that changes them fails the specs in `branches.spec.ts`.
 *
 * @see https://html.spec.whatwg.org/multipage/parsing.html#parse-state
 */
export class BranchParser extends SourceRecordingParser {
	/** The statements, by the offset where the content of the first branch starts */
	readonly #statements = new Map<number, (readonly MLASTFlatBranch[])[]>();

	/** The statements that the parser is in, from the outermost */
	readonly #active: ActiveStatement[] = [];

	#conditions = new BranchConditions([]);

	#known: Facts = new Map();

	#isInMain = true;

	#otherPaths: readonly OtherPath[] = [];

	/** A number for each element, to compare stacks by */
	readonly #elementIds = new WeakMap<Element, number>();

	#elementCount = 0;

	/** The elements whose end tag is that of an element of another path */
	readonly #sharing = new WeakSet<object>();

	/** The elements whose content goes on in one of another branch */
	readonly #cutElements = new WeakSet<object>();

	/** The offsets of the end tags that close nothing in a page, and an element in another */
	readonly #orphanedInBranch = new Set<number>();

	/** What each end tag closes, by its offset */
	readonly #closedBy = new Map<number, Node>();

	#lastToken: Token.Token | null = null;

	#isRestoring = false;

	/**
	 * @param statements - The statements of the template language in the source
	 */
	setStatements(statements: readonly MLASTFlatStatement[]) {
		this.#conditions = new BranchConditions(statements);
		for (const { branches } of statements) {
			const start = branches[0]?.startOffset;
			if (start !== undefined) {
				this.#statements.set(start, [...(this.#statements.get(start) ?? []), branches]);
			}
		}
	}

	/**
	 * @param offset - The offset of an end tag
	 * @returns The element that the end tag closes, or `null`. An element has one for each branch that closes it.
	 */
	getElementClosedBy(offset: number): Node | null {
		return this.#closedBy.get(offset) ?? null;
	}

	/**
	 * @param node - An element of the tree
	 * @returns Whether what follows the statement that the element is in a branch of is in an element of another branch,
	 *   though the element is open at the end of its branch
	 */
	isCutByBranch(node: Node): boolean {
		return this.#cutElements.has(node);
	}

	/**
	 * @param node - An element of the tree
	 * @returns Whether the end tag of the element is the one of the element that another branch has in its place
	 */
	sharesEndTag(node: Node): boolean {
		return this.#sharing.has(node);
	}

	/**
	 * @param offset - The offset of an end tag that closes an element
	 * @returns Whether it closes nothing in a page with another branch than the element is in: the last end tag of
	 *   `{if a}<div>{else}<section><div>{/if}</div></section>`
	 */
	isOrphanedInBranch(offset: number): boolean {
		return this.#orphanedInBranch.has(offset);
	}

	/** Reads what each of the pages leaves open, before the parser closes everything */
	override onEof(token: Token.EOFToken) {
		const main = this.getOpenElements().map(toElement);
		this.#leaveUnclosed(this.#otherPaths.map(page => ({ page, left: getOpenElementsOfPath(page, main) })));
		super.onEof(token);
	}

	/** Goes to the next branch, or out of the statement, at a block of the template language, which is a comment here */
	override onComment(token: Token.CommentToken) {
		// parse5 calls it again for a token that it processes with the rules of another insertion mode
		const isNew = token !== this.#lastToken;
		this.#lastToken = token;
		super.onComment(token);
		if (isNew && token.location && (this.#statements.size > 0 || this.#active.length > 0)) {
			this.#readBlock(token.location);
		}
	}

	/**
	 * Closes the elements that end where the element starts in each of the pages, which may be others than the parser
	 * closes: the `p` of `{if a}<p>{else}<div>{/if}<ul>`.
	 */
	override onStartTag(token: Token.TagToken) {
		if (!token.location || this.#otherPaths.length === 0) {
			super.onStartTag(token);
			return;
		}
		const { startOffset, endOffset } = token.location;
		const main = this.getOpenElements().map(toElement);
		super.onStartTag(token);
		const isQuirks = this.treeAdapter.getDocumentMode(this.document) === html.DOCUMENT_MODE.QUIRKS;
		const mainAfter = this.getOpenElements().map(toElement);
		const added = mainAfter.filter(element => isAfter(element, startOffset));
		let isChanged = false;
		const pages = this.#otherPaths.map(path => {
			const before = getOpenElementsOfPath(path, main);
			const openElements = [...closeByStartTag(before, token, isQuirks), ...added];
			const read = getOpenElementsOfPath(path, mainAfter);
			isChanged ||=
				read.length !== openElements.length || read.some((element, index) => element !== openElements[index]);
			return { ...path, openElements };
		});
		if (isChanged) {
			this.#setOtherPaths(pages, endOffset);
		}
	}

	/** Closes the element that the end tag is for in each of the pages, which may be another one than the parser closes */
	override onEndTag(token: Token.TagToken) {
		const isNew = token !== this.#lastToken;
		this.#lastToken = token;
		const tagName = this.getNameOfEndTag(token);
		if (!isNew || !token.location || this.#otherPaths.length === 0 || ELEMENTS_OF_DOCUMENT.has(tagName)) {
			super.onEndTag(token);
			return;
		}
		const { startOffset } = token.location;
		const main = this.getOpenElements().map(toElement);
		const isOrphaned = this.#isOrphanedInOnePage(tagName);
		const paths = this.#findPathsToClose(tagName);
		if (paths) {
			const closed = this.#closeInOtherPaths(paths, tagName, main);
			if (closed) {
				this.#closedBy.set(startOffset, closed);
				if (isOrphaned) {
					this.#orphanedInBranch.add(startOffset);
				}
			}
			this.recordEndTag(token.location);
			return;
		}
		const isClosedClean = this.#isClosedClean(main, tagName);
		super.onEndTag(token);
		const element = this.#closedBy.get(startOffset) as Element | undefined;
		if (element && isOrphaned) {
			this.#orphanedInBranch.add(startOffset);
		}
		// An element that starts after the pages parted is the same one in each, and is closed in them as it is for the parser
		const others = this.#otherPaths.filter(path => !element || isBefore(element, path.since));
		if (others.length > 0) {
			this.#closeInOtherPaths(
				isClosedClean && this.#isUndecided()
					? others.filter(({ openElements }) => this.#isClosedClean(openElements, tagName))
					: others,
				tagName,
				main,
				element,
			);
		}
	}

	/** Records which element the end tag closes. parse5 calls it for each element that is popped, as `#restore` pops some. */
	override _setEndLocation(
		element: Parameters<Parser<DefaultTreeAdapterMap>['_setEndLocation']>[0],
		closingToken: Token.Token,
	) {
		if (this.#isRestoring) {
			return;
		}
		if (
			closingToken.type === Parse5Token.TokenType.END_TAG &&
			closingToken.location &&
			// An element that the end tag itself makes (`</p>`) has none, and the end tag closes nothing
			this.treeAdapter.getNodeSourceCodeLocation(element) &&
			closingToken.tagName === this.treeAdapter.getTagName(element)
		) {
			this.#closedBy.set(closingToken.location.startOffset, element);
		}
		super._setEndLocation(element, closingToken);
	}

	/**
	 * Whether two places of the source are in two branches of a statement, so that at most one of them is rendered.
	 *
	 * @param a - An offset
	 * @param b - Another offset
	 * @returns `false` when one of them is in no branch of a statement that the other is in
	 */
	areAlternatives(a: number, b: number): boolean {
		return this.#statements.values().some(statements =>
			statements.some(branches => {
				const branchOf = (offset: number) =>
					branches.findIndex(({ startOffset, endOffset }) => startOffset <= offset && offset < endOffset);
				const branchOfA = branchOf(a);
				return branchOfA !== -1 && ![-1, branchOfA].includes(branchOf(b));
			}),
		);
	}

	/**
	 * A block of the template language is a comment for parse5. One block may end a statement, go to the next branch of
	 * the one around it, and start another one.
	 */
	#readBlock({ startOffset, endOffset }: SourceRange) {
		for (const statement of this.#active.toReversed()) {
			const last = statement.branches.at(-1)!;
			if (last.endOffset <= startOffset || (last.startOffset === endOffset && last.endOffset === endOffset)) {
				this.#endStatement(statement);
				continue;
			}
			const branchIndex = statement.branches.findLastIndex(branch => branch.startOffset === endOffset);
			if (branchIndex !== -1) {
				this.#endBranch(statement);
				statement.branchIndex = branchIndex;
				this.#startBranch(statement, branchIndex);
			}
		}
		const statements = this.#statements.get(endOffset) ?? [];
		if (statements.length > 0 && this.#otherPaths.length > 0) {
			// The start tags since then may have closed what made the pages different: the `p` at the `<div>` of `{if a}<p>{/if}<div>`
			const main = this.getOpenElements().map(toElement);
			this.#setOtherPaths(
				this.#otherPaths.map(path => ({ ...path, openElements: getOpenElementsOfPath(path, main) })),
				endOffset,
			);
		}
		for (const branches of statements) {
			const statement: ActiveStatement = {
				branches,
				before: this.#getState(),
				branchIndex: branches.findLastIndex(branch => branch.startOffset === endOffset),
				ends: new Map(),
			};
			this.#active.push(statement);
			this.#startBranch(statement, statement.branchIndex);
		}
	}

	/** Whether one of the pages can have the branch, by what is known of them */
	#mayBeRendered({ branches, before }: ActiveStatement, index: number): boolean {
		return [...(before.isInMain ? [before] : []), ...before.otherPaths].some(({ known }) =>
			this.#conditions.mayBeRendered(branches, index, known),
		);
	}

	/** Leaves the pages that have the branch */
	#startBranch({ branches, before }: ActiveStatement, index: number) {
		const mayHave = (known: Facts) => this.#conditions.mayBeRendered(branches, index, known);
		const isInMain = before.isInMain && mayHave(before.known);
		const otherPaths = before.otherPaths.filter(({ known }) => mayHave(known));
		if (!isInMain && otherPaths.length === 0) {
			// The value of the condition is another one here than it was
			this.#setPaths(before);
			return;
		}
		this.#known = this.#conditions.add(before.known, branches, index);
		this.#isInMain = isInMain;
		this.#otherPaths = otherPaths.map(path => ({
			...path,
			known: this.#conditions.add(path.known, branches, index),
		}));
	}

	/** Puts the state back to the one before the statement, when the branch changed which elements are open. */
	#endBranch({ branches, before, branchIndex, ends }: ActiveStatement) {
		const state = this.#getState();
		const depth = commonDepth(before, state);
		const inBranch = state.openElements.slice(depth).map(({ element }) => element);
		const start = branches[0]!.startOffset;
		const opened = inBranch.filter(
			// A formatting element that the parser makes again has the start tag of the first one, which is before the branch
			(element): element is Element =>
				!this.#isOfDocument(element) &&
				((element as Element).sourceCodeLocation?.startTag?.startOffset ?? -1) >= start,
		);
		const hasClosed = before.openElements.slice(depth).some(({ element }) => !this.#isOfDocument(element));
		const isChanged = opened.length > 0 || hasClosed;
		ends.set(branchIndex, { state, isChanged, opened });
		if (!isChanged) {
			this.#setPaths(before);
			return;
		}
		if (hasClosed) {
			this.#restore(before);
			return;
		}
		// What the parser inserted for the element is there for that of the next branch: the `tbody` of a `tr`
		const written = inBranch.findIndex(
			element => !this.#isOfDocument(element) && (element as Element).sourceCodeLocation,
		);
		const openElements = state.openElements.slice(0, depth + written);
		this.#restore({ ...before, openElements });
		if (depth !== before.openElements.length || depth !== openElements.length) {
			this._resetInsertionMode();
		}
	}

	#endStatement(statement: ActiveStatement) {
		const { branches, before, ends, branchIndex } = statement;
		this.#active.splice(this.#active.indexOf(statement), 1);
		const state = this.#getState();
		this.#endBranch(statement);
		// A branch that has nothing is not read when the statement ends in its block
		const count = this.#conditions.hasElse(branches) ? branches.length : branches.length + 1;
		for (let index = 0; index < count; index++) {
			if (!ends.has(index)) {
				if (!this.#mayBeRendered(statement, index)) {
					continue;
				}
				this.#startBranch(statement, index);
				const { known, isInMain, otherPaths } = this.#getPaths();
				ends.set(index, {
					state: { ...before, known, isInMain, otherPaths },
					isChanged: false,
					opened: [],
				});
			}
		}
		const mainIndex = this.#findMainBranch(statement);
		this.#setPaths(before);
		if (mainIndex !== null) {
			this.#restore(mainIndex === branchIndex ? state : ends.get(mainIndex)!.state);
		}
		this.#setOtherPaths(this.#getPagesAfter(statement, mainIndex), branches.at(-1)!.endOffset);
	}

	/**
	 * Finds the branch that what follows a statement goes on from: the last one that changed which elements are open, of
	 * those that a page can have which the parser reads.
	 *
	 * @param statement - The statement
	 * @returns The index of the branch, or `null` when no branch changed them
	 */
	#findMainBranch({ before, ends }: ActiveStatement): number | null {
		const changed = [...ends].filter(
			([, { state, isChanged }]) =>
				isChanged && (state.isInMain || (!before.isInMain && state.otherPaths.length > 0)),
		);
		return changed.at(-1)?.[0] ?? null;
	}

	/**
	 * @param statement - A statement, whose branches have all been read
	 * @param mainIndex - The index of the branch that the parser goes on from
	 * @returns The pages that have other elements open than the parser. When no other statement has its condition, a branch
	 *   that changed nothing is not told from the one that the parser goes on from: `{if a}<div>{/if}…{if b}</div>{/if}` is
	 *   read as if both were rendered.
	 */
	#getPagesAfter({ branches, ends }: ActiveStatement, mainIndex: number | null): readonly Page[] {
		const told = [...ends].filter(
			([index, { isChanged }]) =>
				// The main one is changed
				isChanged || mainIndex === null || this.#conditions.isRepeated(branches, index),
		);
		// Whether the statement has another branch than the one that is told, and so its condition tells nothing
		const isForgotten = told.length === 1 && ends.size > 1;
		const getKnown = (known: Facts) => (isForgotten ? this.#conditions.remove(known, branches) : known);
		this.#known = getKnown(this.#known);
		const pages: Page[] = [];
		for (const [index, { state, opened }] of told) {
			const isMain = index === mainIndex;
			for (const element of isMain ? [] : opened) {
				this.#cutElements.add(element);
			}
			const openElements = toElements(state);
			for (const path of state.otherPaths) {
				pages.push({
					known: getKnown(path.known),
					openElements: getOpenElementsOfPath(path, openElements),
					displaced: path.displaced,
				});
			}
			if (!isMain && state.isInMain && mainIndex !== null) {
				pages.push({ known: state.known, openElements, displaced: new Map() });
			}
		}
		return pages;
	}

	/**
	 * Makes one of the pages that have the same elements open, as they are one from here on: also of the one that the parser
	 * reads and the others.
	 *
	 * @param pages - The pages that have other branches than the parser went on from
	 * @param since - The offset of the place
	 */
	#setOtherPaths(pages: readonly Page[], since: number) {
		if (pages.length === 0) {
			this.#otherPaths = [];
			this.#known = new Map();
			return;
		}
		const main: Page = {
			known: this.#known,
			openElements: this.getOpenElements().map(toElement),
			displaced: new Map(),
		};
		const groups = Map.groupBy(this.#isInMain ? [main, ...pages] : pages, ({ openElements }) =>
			openElements.map(element => this.#getElementId(element)).join(' '),
		);
		const merged = [...groups.values()].flatMap(group =>
			this.#conditions.merge(group.map(({ known }) => known)).map(({ known, indexes }) => ({
				known,
				openElements: group[0]!.openElements,
				isMain: indexes.some(index => group[index] === main),
				displaced: new Map(indexes.flatMap(index => [...group[index]!.displaced])),
			})),
		);
		const shared = new Set(main.openElements);
		this.#known = merged.find(({ isMain }) => isMain)?.known ?? this.#known;
		this.#otherPaths = merged
			.filter(({ isMain }) => !isMain)
			.slice(0, MAX_PATHS)
			.map(page => ({
				...page,
				since,
				shared: new Set(page.openElements.filter(element => shared.has(element))),
			}));
	}

	#getElementId(element: Element): number {
		const id = this.#elementIds.get(element) ?? this.#elementCount++;
		this.#elementIds.set(element, id);
		return id;
	}

	/**
	 * @param tagName - The name of an end tag
	 * @returns Whether the end tag has nothing to close in one of the pages that have it
	 */
	#isOrphanedInOnePage(tagName: string): boolean {
		const name = tagName.toLowerCase();
		const main = this.getOpenElements().map(toElement);
		return this.#canOneHold(
			[
				...(this.#isInMain && this.#otherPaths.length > 0 ? [{ known: this.#known, openElements: main }] : []),
				...this.#otherPaths.map(path => ({
					known: path.known,
					openElements: getOpenElementsOfPath(path, main),
				})),
			].filter(({ openElements }) => findOpenElement(openElements, name) === -1),
		);
	}

	/**
	 * Tells, for each of the elements that a page leaves open, that the one of the branch which took its end tag
	 * ({@link Page.displaced}) is the one without an end tag: the author wrote the end tag for the other.
	 *
	 * @param pages - The pages, each with the elements that it leaves open
	 */
	#leaveUnclosed(pages: readonly { readonly page: Page; readonly left: readonly Element[] }[]) {
		const pagesOf = Map.groupBy(
			pages.flatMap(({ page, left }) =>
				left.flatMap(element => {
					const displaced = page.displaced.get(element);
					return displaced ? [{ page, displaced }] : [];
				}),
			),
			({ displaced }) => displaced,
		);
		for (const [displaced, group] of pagesOf) {
			if (this.#canOneHold(group.map(({ page }) => page))) {
				this.#sharing.delete(displaced);
			}
		}
	}

	/**
	 * Whether the source tells that a page can be one of those given ({@link BranchConditions.canHold}). What they have in
	 * common is enough for that: when it is so whether `b` is met or not, `b` need not be told together with the rest.
	 */
	#canOneHold(pages: readonly Pick<Page, 'known'>[]): boolean {
		return this.#conditions
			.merge(pages.map(({ known }) => known))
			.some(({ known }) => this.#conditions.canHold(known));
	}

	/** Whether all the pages have what the parser reads: they part after the start of the branch that it is in */
	#isInEveryPage() {
		return this.#isInMain && !this.#active.at(-1)?.before.otherPaths.length;
	}

	/** Whether nothing tells which of the pages have the branch that the parser is in, as no other statement has its condition */
	#isUndecided() {
		const statement = this.#active.at(-1);
		return (
			!!statement &&
			!this.#isInEveryPage() &&
			!this.#conditions.isRepeated(statement.branches, statement.branchIndex)
		);
	}

	/**
	 * @param openElements - A stack of open elements, from the root
	 * @param tagName - The name of an end tag
	 * @returns Whether the element that the end tag closes has no other in it that needs an end tag of its own
	 */
	#isClosedClean(openElements: readonly Element[], tagName: string): boolean {
		const index = findOpenElement(openElements, tagName);
		return (
			index !== -1 &&
			openElements
				.slice(index + 1)
				.every(element => ELEMENTS_WITH_OPTIONAL_END_TAG.has(element.tagName.toLowerCase()))
		);
	}

	/**
	 * Finds the paths that an end tag was written for, when it is for none of the elements that the parser has open: `</i>` in
	 * `{if a}<i>{else}<b>{/if}…{if a}</i>{else}</b>{/if}`.
	 *
	 * @param tagName - The name of the end tag
	 * @returns The paths, or `null` when the end tag is for an element that the parser has open. There is none when it closes
	 *   nothing in the pages that have it.
	 */
	#findPathsToClose(tagName: string): readonly OtherPath[] | null {
		const openElements = this.getOpenElements().map(toElement);
		const open = openElements[findOpenElement(openElements, tagName)];
		if (open && this.#isInEveryPage()) {
			return null;
		}
		const elementOf = new Map(
			this.#otherPaths.map(path => {
				const openInPath = getOpenElementsOfPath(path, openElements);
				return [path, openInPath[findOpenElement(openInPath, tagName)]];
			}),
		);
		const paths = this.#otherPaths.filter(path => {
			if (open && !isBefore(open, path.since)) {
				return false;
			}
			const element = elementOf.get(path);
			return (
				element &&
				(!this.#isInMain || (this.#cutElements.has(element) && (!open || path.openElements.includes(open))))
			);
		});
		if (
			paths.length === 0 &&
			!this.#isInMain &&
			// `</p>` makes an element where none is open
			(open || tagName !== 'p') &&
			!this.#otherPaths.some(path => open && !isBefore(open, path.since))
		) {
			return [];
		}
		if (paths.length === 0 || (open && paths.some(path => elementOf.get(path) === open))) {
			return null;
		}
		const clean = this.#isUndecided() ? paths.filter(path => this.#isClosedClean(path.openElements, tagName)) : [];
		return clean.length > 0 ? clean : paths;
	}

	/**
	 * Closes the element that an end tag is for in each of the paths.
	 *
	 * @param paths - The paths that have the end tag
	 * @param tagName - The name of the end tag
	 * @param main - The stack of open elements of the parser before the end tag
	 * @param closed - The element that the end tag closes for the parser
	 * @returns The element that the end tag is the one of: `closed`, or else the last one of the paths. The others share it.
	 */
	#closeInOtherPaths(
		paths: readonly OtherPath[],
		tagName: string,
		main: readonly Element[],
		closed?: Element,
	): Element | null {
		const elements = new Set<Element>();
		const mainAfter = this.getOpenElements().map(toElement);
		const pages = new Map<OtherPath, Page>(
			this.#otherPaths.map(path => [path, { ...path, openElements: getOpenElementsOfPath(path, mainAfter) }]),
		);
		const leftOpen: { readonly page: Page; readonly left: readonly Element[] }[] = [];
		for (const path of paths) {
			// What the end tag closes for the parser is open in the page until it is closed there
			const page = { ...path, openElements: getOpenElementsOfPath(path, main) };
			pages.set(path, page);
			const open = findOpenElement(page.openElements, tagName);
			const element = page.openElements[open];
			if (!element) {
				continue;
			}
			elements.add(element);
			const isFormatting = FORMATTING_ELEMENTS.has(tagName);
			if (!isFormatting) {
				leftOpen.push({ page, left: page.openElements.slice(open + 1) });
			}
			const left = isFormatting
				? closeFormattingElement(page.openElements, open)
				: page.openElements.slice(0, open);
			const isDisplaced =
				closed !== undefined &&
				left.includes(closed) &&
				!ELEMENTS_WITH_OPTIONAL_END_TAG.has(closed.tagName.toLowerCase());
			pages.set(path, {
				...page,
				openElements: left,
				displaced: isDisplaced
					? new Map([...page.displaced, [closed, page.displaced.get(element) ?? element]])
					: page.displaced,
			});
		}
		this.#leaveUnclosed(leftOpen);
		this.#setOtherPaths([...pages.values()], this.#lastToken!.location!.endOffset);
		const owner = closed ?? [...elements].at(-1);
		if (!owner) {
			return null;
		}
		for (const element of elements) {
			if (element !== owner && this.#cutElements.has(element)) {
				this.#sharing.add(element);
			}
		}
		return owner;
	}

	#getState(): State {
		const formattingElements: ({ readonly element: Element; readonly token: Token.TagToken } | null)[] = [];
		for (let entry = this.activeFormattingElements.newest; entry; entry = entry.older) {
			formattingElements.push('token' in entry ? { element: entry.element, token: entry.token } : null);
		}
		return {
			openElements: this.getOpenElements(),
			formattingElements: formattingElements.toReversed(),
			insertionMode: this.insertionMode,
			tmplInsertionModeStack: [...this.tmplInsertionModeStack],
			formElement: this.formElement,
			...this.#getPaths(),
		};
	}

	#getPaths(): Pick<State, 'known' | 'isInMain' | 'otherPaths'> {
		return { known: this.#known, isInMain: this.#isInMain, otherPaths: this.#otherPaths };
	}

	#setPaths({ known, isInMain, otherPaths }: Pick<State, 'known' | 'isInMain' | 'otherPaths'>) {
		this.#known = known;
		this.#isInMain = isInMain;
		this.#otherPaths = otherPaths;
	}

	#restore(state: State) {
		const depth = commonDepth(state, { openElements: this.getOpenElements() });
		this.#isRestoring = true;
		while (this.openElements.depth > depth) {
			this.openElements.pop();
		}
		for (const { element, tagID } of state.openElements.slice(depth)) {
			this.openElements.push(element as Element, tagID);
		}
		this.#isRestoring = false;
		while (this.activeFormattingElements.newest) {
			this.activeFormattingElements.clearToLastMarker();
		}
		for (const entry of state.formattingElements) {
			if (entry) {
				this.activeFormattingElements.pushElement(entry.element, entry.token);
			} else {
				this.activeFormattingElements.insertMarker();
			}
		}
		this.insertionMode = state.insertionMode;
		this.tmplInsertionModeStack = [...state.tmplInsertionModeStack];
		this.formElement = state.formElement;
		this.#setPaths(state);
	}

	#isOfDocument(element: DefaultTreeAdapterMap['parentNode']) {
		return ELEMENTS_OF_DOCUMENT.has(this.treeAdapter.getTagName(element as Element));
	}
}

/** The number of the open elements, from the root, that are the same */
function commonDepth(a: Pick<State, 'openElements'>, b: Pick<State, 'openElements'>) {
	const index = a.openElements.findIndex(({ element }, i) => element !== b.openElements[i]?.element);
	return index === -1 ? a.openElements.length : index;
}

function toElement({ element }: OpenElement): Element {
	return element as Element;
}

function toElements({ openElements }: State): readonly Element[] {
	return openElements.map(toElement);
}

/**
 * @param path - A path
 * @param main - The stack of open elements of the parser
 * @returns The stack of open elements of the path
 */
function getOpenElementsOfPath(
	{ openElements, since, shared }: OtherPath,
	main: readonly Element[],
): readonly Element[] {
	return [
		...openElements.filter(element => !shared.has(element) || main.includes(element)),
		...main.filter(element => isAfter(element, since)),
	];
}

/** @returns Whether the start tag of an element is before an offset. An element that the source has none for is not. */
function isBefore(element: Element, offset: number) {
	return (element.sourceCodeLocation?.startOffset ?? offset) < offset;
}

/** @returns Whether the start tag of an element is after an offset. An element that the source has none for is not. */
function isAfter(element: Element, offset: number) {
	return (element.sourceCodeLocation?.startOffset ?? -1) >= offset;
}
