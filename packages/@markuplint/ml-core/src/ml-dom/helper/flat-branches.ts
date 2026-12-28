/**
 * The branches of the statements whose tags are blocks beside their content (`<% if (a) { %>…<% } else { %>…<% } %>`,
 * `MLASTDocument#flatStatements`).
 *
 * The syntax tree does not nest them, so what is in a branch is told by the place in the source. The other form, a block
 * that holds its content (`{#if}` of Svelte), is read by `conditional-block.ts`, which asks this module as well: a rule
 * asks one function, whichever form the language has.
 *
 * What a branch has is what is written in it, and not what is in the elements that are written in it: the text of
 * `<% if (a) { %><b><% } %>text<% if (a) { %></b><% } %>` is always rendered.
 *
 * @module
 */
import type { MLNode } from '../node/node.js';
import type { MLASTBlockBehaviorType, MLASTFlatStatement } from '@markuplint/ml-ast';

import { keepAsRead } from './as-written.js';
import { combineChoices } from './combine-choices.js';
import { HTML_NAMESPACE } from './tree-scope.js';

/** A branch of a statement, or the body of a loop */
export type FlatBranch = {
	readonly type: MLASTBlockBehaviorType;
	readonly startOffset: number;
	readonly endOffset: number;
	/** The branches of the statement that it is one of */
	readonly statement: readonly FlatBranch[];
	/** The branch of another statement that the statement is in */
	readonly parent: FlatBranch | null;
};

/** The nodes that are in no branch, and those in the branches of one statement */
export type FlatPart<N> =
	| { readonly node: N; readonly statement?: undefined }
	| {
			readonly statement: readonly FlatBranch[];
			/** The nodes in each of the branches, in their order */
			readonly nodes: readonly (readonly N[])[];
	  };

/**
 * The elements that a document has one of, whatever the source has: the parser adds the attributes of a second tag to
 * the first one. So the one of a branch is there for the other branches as well.
 * The parser goes by the tag (`MLElement#writtenTag`): a component that stands for a `body` is where it is written.
 */
const ELEMENTS_OF_DOCUMENT: ReadonlySet<string> = new Set(['html', 'head', 'body']);

/**
 * Finds the branch that a place of the source is in.
 */
export class FlatBranchIndex {
	/** In the order of the starts, the outer one first */
	readonly #branches: readonly FlatBranch[];
	/** The document does not change after it is built, and the rules ask about a node many times */
	readonly #branchesOfNodes = new WeakMap<MLNode<any, any>, readonly FlatBranch[]>();
	readonly #branchesOfPlaces = new Map<number, readonly FlatBranch[]>();

	constructor(statements: readonly MLASTFlatStatement[]) {
		type Item = { -readonly [P in keyof FlatBranch]: FlatBranch[P] };
		const items: Item[] = [];
		for (const { branches } of statements) {
			const statement: Item[] = [];
			for (const { type, startOffset, endOffset } of branches) {
				statement.push({ type, startOffset, endOffset, statement, parent: null });
			}
			items.push(...statement);
		}
		// Two statements can start in one block. The outer one is the first already, and the sort is stable
		items.sort((a, b) => a.startOffset - b.startOffset);
		const open: Item[] = [];
		for (const item of items) {
			while (open.length > 0 && open.at(-1)!.endOffset <= item.startOffset) {
				open.pop();
			}
			item.parent = open.at(-1) ?? null;
			open.push(item);
		}
		this.#branches = items;
	}

	/**
	 * @param offset - An offset of the source
	 * @returns The branches that the place is in, from the outermost
	 */
	at(offset: number): readonly FlatBranch[] {
		let branches = this.#branchesOfPlaces.get(offset);
		if (!branches) {
			const found: FlatBranch[] = [];
			for (let branch = this.#innermostAt(offset); branch; branch = branch.parent) {
				found.unshift(branch);
			}
			branches = found;
			this.#branchesOfPlaces.set(offset, branches);
		}
		return branches;
	}

	#innermostAt(offset: number): FlatBranch | null {
		let low = 0;
		let high = this.#branches.length;
		while (low < high) {
			const middle = (low + high) >> 1;
			if (this.#branches[middle]!.startOffset <= offset) {
				low = middle + 1;
			} else {
				high = middle;
			}
		}
		let branch = this.#branches[low - 1] ?? null;
		while (branch && branch.endOffset <= offset) {
			branch = branch.parent;
		}
		return branch;
	}

	/**
	 * @param node - A node of the document
	 * @returns What {@link getFlatBranches} answers
	 */
	of(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		node: MLNode<any, any>,
	): readonly FlatBranch[] {
		return keepAsRead(this.#branchesOfNodes, node, node.ownerMLDocument, () => readFlatBranches(node));
	}
}

/**
 * The branches that a node is written in, from the outermost. An element whose start tag is omitted is in those that all of
 * its content is in: the `tbody` of a `tr` in each of the branches is there for all of them. An element that a pretender
 * declares is where the component is written, as it has the offsets of the component.
 *
 * @param node - A node, or an attribute
 * @returns The branches
 */
export function getFlatBranches(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLNode<any, any>,
): readonly FlatBranch[] {
	return (node.is(node.DOCUMENT_NODE) ? null : node.ownerMLDocument.flatBranches)?.of(node) ?? [];
}

function readFlatBranches(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLNode<any, any>,
): readonly FlatBranch[] {
	if (!node.is(node.ELEMENT_NODE)) {
		return getFlatBranchesOfPlace(node);
	}
	const { localName, namespaceURI } = node.writtenTag;
	if (ELEMENTS_OF_DOCUMENT.has(localName) && namespaceURI === HTML_NAMESPACE) {
		return [];
	}
	if (!node.isOmitted) {
		return getFlatBranchesOfPlace(node);
	}
	const [first, ...rest] = [...node.getPureChildNodes()]
		.filter(child => child.is(child.ELEMENT_NODE))
		.map(child => getFlatBranches(child));
	return first?.filter(branch => rest.every(branches => branches.includes(branch))) ?? [];
}

function getFlatBranchesOfPlace(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLNode<any, any>,
): readonly FlatBranch[] {
	return (node.is(node.DOCUMENT_NODE) ? null : node.ownerMLDocument.flatBranches)?.at(node.startOffset) ?? [];
}

/**
 * The branches that a node is written in, and what holds it is not: whether the node is rendered with its container, and how
 * often, depends on them.
 *
 * @param node - A node, or an attribute
 * @param container - What holds the node
 * @returns The branches, from the outermost
 */
export function getFlatBranchesIn(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLNode<any, any>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	container: MLNode<any, any>,
): readonly FlatBranch[] {
	const branches = getFlatBranches(node);
	if (branches.length === 0) {
		return branches;
	}
	const around = getFlatBranches(container);
	return branches.filter(branch => !around.includes(branch));
}

/**
 * Whether a node starts in one branch and ends in another, as an attribute whose value has no quotation marks may
 * (`<p id=a<% if (b) { %> class="c" <% } %>>`): it holds a tag of the statement, so it cannot be moved or removed.
 *
 * @param node - A node, or an attribute
 * @returns `true` if a branch starts or ends in the node
 */
export function endsInAnotherFlatBranch(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLNode<any, any>,
): boolean {
	const index = node.ownerMLDocument.flatBranches;
	const first = index?.at(node.startOffset).at(-1);
	const last = index?.at(node.endOffset).at(-1);
	return (!!first && first.endOffset < node.endOffset) || (!!last && last.startOffset > node.startOffset);
}

/**
 * Whether two nodes are in two branches of one statement, so that no render has both.
 *
 * @param a - A node
 * @param b - Another node
 * @returns `true` if they are; an element of the document (`body`) is in none
 */
export function areInOtherFlatBranches(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	a: MLNode<any, any>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	b: MLNode<any, any>,
): boolean {
	return haveOtherBranches(getFlatBranches(a), getFlatBranches(b));
}

/**
 * Whether two tags are written in two branches of one statement: `<body class="a">` and `<body class="b">` of
 * `<% if (a) { %><body class="a"><% } else { %><body class="b"><% } %>`. The `body` that the document has is in no branch, as it
 * is there for both.
 *
 * @param a - A node
 * @param b - Another node
 * @returns `true` if no render has both of the tags
 */
export function areWrittenInOtherFlatBranches(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	a: MLNode<any, any>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	b: MLNode<any, any>,
): boolean {
	return haveOtherBranches(getFlatBranchesOfPlace(a), getFlatBranchesOfPlace(b));
}

/**
 * Whether two places are in two branches of one statement.
 *
 * @param a - The branches of a place
 * @param b - Those of another one
 * @returns `true` if no render has both of the places
 */
export function haveOtherBranches(a: readonly FlatBranch[], b: readonly FlatBranch[]): boolean {
	return a.some(branch => b.some(other => other !== branch && other.statement === branch.statement));
}

/**
 * Puts the nodes of each statement together.
 *
 * @template N - The type of the nodes
 * @param nodes - Nodes in the order that they are rendered in, such as the children of an element
 * @param around - The branches that are known to be rendered: those that the parent is in. The statements that they are
 *   of are not read
 * @returns The parts, in the order of the nodes. The tags of a statement, which are in none of its branches, come after it
 *   apart from the first one
 */
export function groupByFlatStatement<N extends MLNode<any, any>>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	nodes: readonly N[],
	around: readonly FlatBranch[],
): readonly FlatPart<N>[] {
	const parts: FlatPart<N>[] = [];
	const found = new Map<readonly FlatBranch[], N[][]>();
	for (const node of nodes) {
		const branch = getFlatBranches(node).find(
			({ statement }) => !around.some(other => other.statement === statement),
		);
		if (!branch) {
			parts.push({ node });
			continue;
		}
		let nodesOfBranches = found.get(branch.statement);
		if (!nodesOfBranches) {
			nodesOfBranches = branch.statement.map(() => []);
			found.set(branch.statement, nodesOfBranches);
			parts.push({ statement: branch.statement, nodes: nodesOfBranches });
		}
		nodesOfBranches[branch.statement.indexOf(branch)]!.push(node);
	}
	return parts;
}

/**
 * The nodes in each way that the statements are rendered, a statement being a choice of one of its branches.
 *
 * @template N - The type of the nodes
 * @param nodes - Nodes in the order that they are rendered in
 * @param around - See {@link groupByFlatStatement}
 * @param limit - See {@link combineChoices}
 * @param canRenderNone - Whether a conditional that does not have a branch for when no other is rendered (`else`) is
 *   one that may render nothing. Otherwise the nodes of the only branch of an `if` are as if they were always there, as those of a
 *   loop are in either case
 * @returns The nodes of each way
 */
export function getFlatPatterns<N extends MLNode<any, any>>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	nodes: readonly N[],
	around: readonly FlatBranch[],
	limit: number,
	canRenderNone: boolean,
): N[][] {
	const parts = groupByFlatStatement(nodes, around).map(part => {
		if (!part.statement) {
			return [[part.node]];
		}
		const { statement } = part;
		const choices = part.nodes.flatMap((nodesOfBranch, index) =>
			getFlatPatterns(nodesOfBranch, [...around, statement[index]!], limit, canRenderNone),
		);
		const types = statement.map(({ type }) => type);
		if (canRenderNone && !types.includes('each') && !rendersOneOf(types)) {
			choices.push([]);
		}
		return choices.filter((choice, index) => choice.length > 0 || index === choices.findIndex(c => c.length === 0));
	});
	return combineChoices(parts, limit);
}

/**
 * Whether a conditional with branches of the types always renders one of them: it has one for when no other is (`else`,
 * `default`, the one of an empty list), or one for each state of a promise.
 *
 * @param types - The types of its branches
 * @returns `false` when it may render nothing
 */
export function rendersOneOf(types: readonly (MLASTBlockBehaviorType | undefined)[]): boolean {
	return (
		types.includes('if:else') ||
		types.includes('switch:default') ||
		types.includes('each:empty') ||
		(types.includes('await') && types.includes('await:then') && types.includes('await:catch'))
	);
}
