import type { ParsedPug } from './pug-parser/index.js';
import type { ASTNode, ASTText } from './types.js';
import type { Part } from './compiled-html.js';

import { findTags } from '@markuplint/html-parser';

import { CompiledHtml, VOID_ELEMENTS, getHoleDelimiters, getMarkupChildren } from './compiled-html.js';
import { findStatements } from './statements.js';

/** The lists of nodes that have to be read as one HTML, as an element of the HTML is written in several of the nodes */
export type SplitHtml = {
	/** The lists, each of which is the children of a node, or the nodes at the top of the document */
	readonly lists: ReadonlySet<readonly ASTNode[]>;
	/** The nodes in them that a tag of such an element is in, with other markup or in a block (`if`) */
	readonly expanded: ReadonlySet<ASTNode>;
	/** Whether the nodes at the top have the `<html>` of a document in a text */
	readonly hasHtmlTag: boolean;
};

/** What is open at a place of the HTML */
type Open =
	| { readonly kind: 'tag'; readonly name: string; readonly text: ASTText }
	| { readonly kind: 'node'; readonly name: string | null; readonly node: ASTNode };

/**
 * The nodes whose content is rendered somewhere else, or for which something else may be rendered (the `block` of a
 * template that another one extends). An element does not go from there to what is around the node.
 */
const RENDERED_APART: ReadonlySet<ASTNode['type']> = new Set([
	'Mixin',
	'NamedBlock',
	'Include',
	'InterpolatedTag',
	'Code',
]);

/**
 * Finds the elements of HTML that a Pug code writes in several nodes:
 *
 * ```pug
 * <div>
 * p a
 * </div>
 * ```
 *
 * Each text of the code that no such element is in can be read on its own, which gives the same tree.
 *
 * An end tag in a text is not taken for the one of the tag of Pug that the text is in: Pug writes the end tag of that one
 * itself, after the content. So the nodes after `| </div>` in a `div` stay in the `div`, as they are in the source, where the
 * browser has them after it.
 *
 * @param nodes - The nodes at the top of the document
 * @param code - The source
 * @param pug - What Pug outputs for each text of the source, and between the nodes
 * @returns The lists of nodes that have such an element
 */
export function findSplitHtml(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	nodes: readonly ASTNode[],
	code: string,
	pug: Pick<ParsedPug, 'texts' | 'whiteSpaces'>,
): SplitHtml {
	const lists = new Set<readonly ASTNode[]>();
	const expanded = new Set<ASTNode>();
	let hasHtmlTag = false;

	if (![...pug.texts.values()].some(pieces => pieces.some(piece => piece.text.includes('<')))) {
		return { lists, expanded, hasHtmlTag };
	}

	const tree = new PugTree(nodes);
	const compiled = new CompiledHtml(nodes, code, pug, { expanded: 'all', delimiters: getHoleDelimiters(code) });
	const { html, parts } = compiled;

	/** Has the nodes from one text to another read as one, unless a part of them is rendered apart */
	const join = (a: ASTText, b: ASTText): boolean => {
		const joined = tree.findCommonList(a, b);
		if (!joined || joined.owners.some(owner => RENDERED_APART.has(owner.type))) {
			return false;
		}
		lists.add(joined.list);
		for (const owner of joined.owners) {
			expanded.add(owner);
		}
		return true;
	};

	/** The texts that have a start tag without its end tag, or the other way around */
	const unpaired = new Set<ASTText>();
	for (const text of joinCDATASections(parts, pug.texts, tree, join)) {
		unpaired.add(text);
	}
	const opens: Open[] = [];
	/** An element that nothing closes has the nodes after its start tag in it, up to the end of the list */
	const leaveOpen = ({ text }: Open & { kind: 'tag' }) => {
		unpaired.add(text);
		const list = tree.listOf(text);
		if (list.at(-1) !== text) {
			lists.add(list);
		}
	};
	/** An element that a text in the node opens ends with the node. A block (`if`) is not open: the element goes on after it */
	const closeNode = (node: ASTNode) => {
		const index = opens.findLastIndex(open => open.kind === 'node' && open.node === node);
		for (const open of opens.splice(index === -1 ? opens.length : index)) {
			if (open.kind === 'tag') {
				leaveOpen(open);
			}
		}
	};
	const closeTag = (name: string, text: ASTText) => {
		for (let i = opens.length - 1; i >= 0; i--) {
			const open = opens[i]!;
			if (open.kind === 'node') {
				if (open.name === name || RENDERED_APART.has(open.node.type)) {
					break;
				}
				continue;
			}
			if (open.name !== name) {
				continue;
			}
			if (open.text !== text) {
				join(open.text, text);
			}
			for (const inner of opens.splice(i)) {
				if (inner === open) {
					continue;
				}
				if (inner.kind === 'tag') {
					leaveOpen(inner);
				} else {
					// The node ends after the end tag that is in it
					opens.push(inner);
				}
			}
			return;
		}
		unpaired.add(text);
	};

	/** Opens and closes the nodes whose start or end is before an offset of the HTML */
	let passed = 0;
	const passNodes = (offset: number) => {
		for (; passed < parts.length && parts[passed]!.start < offset; passed++) {
			const { kind, node } = parts[passed]!;
			if (!node) {
				continue;
			}
			if (kind === 'start-tag' || kind === 'hole') {
				const name = kind === 'start-tag' && node.type === 'Tag' ? node.name.toLowerCase() : null;
				if (!isRenderedInPlace(node) && !(name && VOID_ELEMENTS.has(name))) {
					opens.push({ kind: 'node', name, node });
				}
			} else if (kind === 'end-tag' || kind === 'hole-end') {
				closeNode(node);
			}
		}
	};

	let start = 0;
	while (start < html.length) {
		let last: Part | null = null;
		for (const tag of findTags(html, start)) {
			passNodes(tag.offset);
			const part = compiled.partAt(tag.offset)!;
			last = part;
			if (part.kind !== 'text' || part.node?.type !== 'Text') {
				continue;
			}
			const text = part.node;
			const endPart = tag.endOffset === null ? null : compiled.partAt(tag.endOffset - 1);
			if (endPart?.kind !== 'text' || endPart.node?.type !== 'Text') {
				// The text ends in the tag: `a <b` is no tag that the author closes
				break;
			}
			if (endPart.node !== text && !join(text, endPart.node)) {
				break;
			}
			if (tag.kind === 'starttag') {
				if (tag.name === 'html' && opens.every(open => open.kind === 'tag')) {
					hasHtmlTag = true;
					lists.add(nodes);
					for (const owner of tree.ownersOf(text)) {
						expanded.add(owner);
					}
				}
				if (!VOID_ELEMENTS.has(tag.name)) {
					opens.push({ kind: 'tag', name: tag.name, text });
				}
			} else if (tag.kind === 'endtag') {
				closeTag(tag.name, text);
			}
		}
		// What the text ends in is not closed in the text, and the nodes after the text are read all the same
		start = last ? endOfText(parts, last) : html.length;
	}
	passNodes(html.length);
	for (const open of opens) {
		if (open.kind === 'tag') {
			leaveOpen(open);
		}
	}

	expandBranches(tree, expanded, unpaired);
	return { lists, expanded, hasHtmlTag };
}

/**
 * Adds the other branches of the statements that a tag of a split element is in, as each of the branches may start or end
 * the same element. The one of another branch has no pair of its own, and it may be in a statement in the branch.
 */
function expandBranches(tree: PugTree, expanded: Set<ASTNode>, unpaired: ReadonlySet<ASTText>) {
	// A node that is added to a set is visited by the loop that goes over the set
	for (const node of expanded) {
		for (const branch of findStatements(tree.listOf(node)).find(branches => branches.includes(node)) ?? []) {
			expanded.add(branch);
		}
		for (const text of unpaired) {
			const owners = [...tree.ownersOf(text)];
			const blocks = owners.slice(0, Math.max(owners.indexOf(node), 0));
			if (blocks.every(block => isRenderedInPlace(block))) {
				for (const block of blocks) {
					expanded.add(block);
				}
			}
		}
	}
}

/**
 * Has the texts from the start of a CDATA section to its end read as one: a tag in the section is none. What is read as a
 * section is decided when the HTML is read, as `<![CDATA[` starts a comment in an element of HTML.
 *
 * A section that a tag of Pug does not close in its content ends with the tag, as an element of HTML that a text opens does.
 *
 * @returns The texts of the other branches of the statements that a section ends in: it is open where each of them starts
 */
function joinCDATASections(
	parts: readonly Part[],
	texts: ParsedPug['texts'],
	tree: PugTree,
	join: (a: ASTText, b: ASTText) => boolean,
): ReadonlySet<ASTText> {
	const textsOfOtherBranches = new Set<ASTText>();
	let open: ASTText[] = [];
	for (const { kind, node } of parts) {
		if (kind !== 'text' || node?.type !== 'Text' || open.at(-1) === node) {
			continue;
		}
		const html = (texts.get(node) ?? []).map(piece => piece.text).join('');
		const [start] = open;
		if (start && html.includes(']]>')) {
			if (tree.isInElementOf(start, node) && join(start, node)) {
				for (const text of open.slice(1)) {
					join(start, text);
				}
				for (const text of tree.textsOfOtherBranches(node)) {
					textsOfOtherBranches.add(text);
				}
			}
			open = [];
		}
		if (open.length > 0 || html.lastIndexOf('<![CDATA[') > html.lastIndexOf(']]>')) {
			open.push(node);
		}
	}
	return textsOfOtherBranches;
}

/** Whether the content of the node is rendered in its place, with no element around it (`if`, `each`) */
function isRenderedInPlace(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: ASTNode,
) {
	return node.type !== 'Tag' && !RENDERED_APART.has(node.type);
}

function endOfText(parts: readonly Part[], part: Part) {
	const index = parts.indexOf(part);
	const next = parts.slice(index).find(({ node }) => node !== part.node);
	return next?.start ?? Number.POSITIVE_INFINITY;
}

function* textsIn(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: ASTNode,
): Generator<ASTText, void, undefined> {
	for (const child of getMarkupChildren(node) ?? []) {
		if (child.type === 'Text') {
			yield child;
		} else {
			yield* textsIn(child);
		}
	}
}

/** The lists of the nodes, and the nodes that the lists are in */
class PugTree {
	readonly #lists = new Map<ASTNode, readonly ASTNode[]>();
	readonly #owners = new Map<readonly ASTNode[], ASTNode>();

	constructor(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		nodes: readonly ASTNode[],
	) {
		this.#add(nodes);
	}

	#add(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		nodes: readonly ASTNode[],
	) {
		for (const node of nodes) {
			this.#lists.set(node, nodes);
			const children = getMarkupChildren(node);
			if (children) {
				this.#owners.set(children, node);
				this.#add(children);
			}
		}
	}

	/** The list that a node is in */
	listOf(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		node: ASTNode,
	): readonly ASTNode[] {
		return this.#lists.get(node)!;
	}

	/** The nodes that a node is in, the innermost one first */
	*ownersOf(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		node: ASTNode,
	): Generator<ASTNode, void, undefined> {
		let owner = this.#owners.get(this.listOf(node));
		while (owner) {
			yield owner;
			owner = this.#owners.get(this.listOf(owner));
		}
	}

	/** Whether a node is in the innermost element that a text is in, at any depth. At the top, every node is */
	isInElementOf(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		text: ASTText,
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		node: ASTNode,
	): boolean {
		const element = [...this.ownersOf(text)].find(owner => !isRenderedInPlace(owner));
		return !element || [...this.ownersOf(node)].includes(element);
	}

	/** The texts in the branches that are not rendered with a node, up to the innermost element that the node is in */
	*textsOfOtherBranches(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		node: ASTNode,
	): Generator<ASTText, void, undefined> {
		for (const owner of this.ownersOf(node)) {
			if (!isRenderedInPlace(owner)) {
				return;
			}
			const statement = findStatements(this.listOf(owner)).find(branches => branches.includes(owner)) ?? [];
			for (const branch of statement) {
				if (branch !== owner) {
					yield* textsIn(branch);
				}
			}
		}
	}

	/**
	 * Finds the innermost list that two nodes are in.
	 *
	 * @param a - A node
	 * @param b - Another node
	 * @returns The list, and the nodes of it, or in them, that the two nodes are in
	 */
	findCommonList(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		a: ASTNode,
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		b: ASTNode,
	): { readonly list: readonly ASTNode[]; readonly owners: readonly ASTNode[] } | null {
		const ownersOfA = [...this.ownersOf(a)];
		const ownersOfB = [...this.ownersOf(b)];
		const listsOfA = [a, ...ownersOfA].map(node => this.listOf(node));
		for (const [i, node] of [b, ...ownersOfB].entries()) {
			const list = this.listOf(node);
			const index = listsOfA.indexOf(list);
			if (index !== -1) {
				return { list, owners: [...ownersOfA.slice(0, index), ...ownersOfB.slice(0, i)] };
			}
		}
		return null;
	}
}
