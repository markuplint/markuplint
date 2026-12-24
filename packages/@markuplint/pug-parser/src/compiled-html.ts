import type { ParsedPug } from './pug-parser/index.js';
import type { ASTNode } from './types.js';
import type { StatementEvent } from '@markuplint/parser-utils';

import { findStatements, getEndOfStatement, getEventsOfBranch } from './statements.js';

/**
 * The elements that Pug outputs without an end tag
 *
 * @see https://github.com/pugjs/pug/blob/master/packages/pug-code-gen/index.js#selfClosing
 */
export const VOID_ELEMENTS: ReadonlySet<string> = new Set([
	'area',
	'base',
	'br',
	'col',
	'embed',
	'hr',
	'img',
	'input',
	'link',
	'meta',
	'param',
	'source',
	'track',
	'wbr',
]);

/** A tag of Pug can start with a digit or `_` too, which starts no tag in HTML */
const HTML_TAG_NAME = /^[a-z]/i;

/** What a part of the HTML is made from */
export type PartKind =
	/** What Pug outputs for a text */
	| 'text'
	/** White space that is not in the AST. It is one between two names of a tag, and no text (see {@link CompiledHtml.trim}) */
	| 'white-space'
	/** The start tag and the end tag of an element that is written as a tag of Pug */
	| 'start-tag'
	| 'end-tag'
	/** What stands for a node that is no element of the source: a code, a block, a comment. `hole-end` is after its content */
	| 'hole'
	| 'hole-end'
	/** The element that the HTML is in, which is not of the list of nodes that the HTML is made from */
	| 'context';

export type Part = {
	readonly kind: PartKind;
	readonly node: ASTNode | null;
	/** The range in the HTML */
	readonly start: number;
	readonly end: number;
	/** The range in the source */
	readonly offset: number;
	readonly endOffset: number;
};

/** What a hole starts and ends with */
export type HoleDelimiters = readonly [start: string, end: string];

/** A branch of a statement of Pug whose content is a part of the HTML */
export type CompiledBranch = {
	readonly node: ASTNode;
	/** Whether it has no content in the HTML */
	readonly isEmpty: boolean;
	/** The range of its content in the source */
	readonly startOffset: number;
	readonly endOffset: number;
};

export type CompileOptions = {
	/** The ones of the source ({@link getHoleDelimiters}) */
	readonly delimiters: HoleDelimiters;
	/** The nodes whose content is a part of the HTML. The others are empty in it. */
	readonly expanded: ReadonlySet<ASTNode> | 'all';
	/** The elements that are holes, as the HTML would have no element for their tags */
	readonly holes?: ReadonlySet<ASTNode>;
	/** The start tag of the element that the nodes are in, when it changes how the HTML is read (`<svg>`) */
	readonly context?: string;
	/** Whether the HTML is a document, which starts with a doctype */
	readonly isDocument?: boolean;
};

/**
 * The HTML that Pug compiles a list of nodes to, with each part of it mapped to the source.
 *
 * It is what a parser of HTML has to read when one element of the source is written in several nodes (`<div>` in a text, a
 * tag of Pug, `</div>` in another text). Only what the tree of the elements depends on is the same as in the output of Pug:
 * a tag of Pug has no attributes, and a code or a block, whose output is not known, is a hole (see {@link getHoleDelimiters}).
 */
export class CompiledHtml {
	readonly html: string;
	readonly parts: readonly Part[];
	/** The branches of the statements, in the order of the source */
	readonly statements: readonly (readonly CompiledBranch[])[];
	/** What the holes do to the statements, by the number of the hole */
	readonly #events: ReadonlyMap<number, readonly StatementEvent[]>;
	readonly #code: string;
	readonly #delimiters: HoleDelimiters;

	/**
	 * @param nodes - A list of nodes: the children of a node, or the ones at the top of the document
	 * @param code - The source
	 * @param pug - What Pug outputs for each text of the source, and between the nodes
	 * @param options - How the nodes are compiled
	 */
	constructor(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		nodes: readonly ASTNode[],
		code: string,
		{ texts, whiteSpaces }: Pick<ParsedPug, 'texts' | 'whiteSpaces'>,
		options: CompileOptions,
	) {
		this.#code = code;
		this.#delimiters = options.delimiters;
		const pieces: string[] = [];
		const parts: Part[] = [];
		const holes = new Map<string, number>();
		const statements: CompiledBranch[][] = [];
		const events = new Map<number, StatementEvent[]>();
		let length = 0;
		let lastEndOffset = nodes[0]?.offset ?? 0;

		const add = (kind: PartKind, node: ASTNode | null, html: string, offset: number, endOffset: number) => {
			if (html === '') {
				return;
			}
			parts.push({ kind, node, start: length, end: length + html.length, offset, endOffset });
			pieces.push(html);
			length += html.length;
			lastEndOffset = endOffset;
		};
		const addHole = (kind: 'hole' | 'hole-end', node: ASTNode, offset: number, endOffset: number) => {
			// The same code is the same hole: `<h#{n}>` and `</h#{n}>` have one name
			const key = node.type === 'Code' && kind === 'hole' ? node.raw : `${kind} ${node.offset}`;
			const id = holes.get(key) ?? holes.size;
			holes.set(key, id);
			add(kind, node, `${this.#delimiters[0]}${id}${this.#delimiters[1]}`, offset, endOffset);
			return id;
		};
		/**
		 * The last hole that a branch has is the one that goes to the next branch, so that the next block is not in what the
		 * branch leaves open.
		 */
		const addBranch = (
			// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
			branches: readonly ASTNode[],
			index: number,
			id: number,
			endId: number | null,
			compiled: CompiledBranch[],
		) => {
			if (index === 0) {
				events.set(id, [...getEventsOfBranch(branches, 0)]);
			}
			const last = endId ?? id;
			events.set(last, [
				...(events.get(last) ?? []),
				...(index === branches.length - 1
					? [getEndOfStatement(branches)]
					: getEventsOfBranch(branches, index + 1)),
			]);
			const node = branches[index]!;
			compiled.push({
				node,
				isEmpty: endId === null,
				startOffset: node.endOffset,
				endOffset: getEndOfContent(node),
			});
		};
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		const addNodes = (nodes: readonly ASTNode[]) => {
			const branchOf = new Map<ASTNode, Parameters<typeof addBranch>>();
			const { expanded } = options;
			for (const branches of findStatements(nodes)) {
				if (expanded !== 'all' && branches.some(node => expanded.has(node))) {
					const compiled: CompiledBranch[] = [];
					statements.push(compiled);
					for (const [index, node] of branches.entries()) {
						branchOf.set(node, [branches, index, 0, null, compiled]);
					}
				}
			}
			for (const [index, node] of nodes.entries()) {
				// What is before the first one is at the edge of the content of the element that they are in
				for (const { text, offset, endOffset } of (index > 0 && whiteSpaces.get(node)) || []) {
					add('white-space', node, text, offset, endOffset);
				}
				if (node.type === 'Text') {
					for (const { text, offset, endOffset } of texts.get(node) ?? []) {
						add('text', node, text, offset, endOffset);
					}
					continue;
				}
				if (node.type === 'Doctype' && options.isDocument) {
					add('hole', node, '<!doctype html>', node.offset, node.endOffset);
					continue;
				}
				const children =
					options.expanded === 'all' || options.expanded.has(node) ? getMarkupChildren(node) : null;
				const isElement =
					node.type === 'Tag' && HTML_TAG_NAME.test(node.name) && !options.holes?.has(node)
						? node.name
						: null;
				if (isElement) {
					add('start-tag', node, `<${isElement}>`, node.offset, node.endOffset);
					addNodes(children ?? []);
					if (!VOID_ELEMENTS.has(isElement.toLowerCase())) {
						add('end-tag', node, `</${isElement}>`, lastEndOffset, lastEndOffset);
					}
					continue;
				}
				const id = addHole('hole', node, node.offset, node.endOffset);
				let endId: number | null = null;
				if (children && children.length > 0) {
					addNodes(children);
					endId = addHole('hole-end', node, lastEndOffset, lastEndOffset);
				}
				const branch = branchOf.get(node);
				if (branch) {
					addBranch(branch[0], branch[1], id, endId, branch[4]);
				}
			}
		};

		if (options.context) {
			add('context', null, options.context, lastEndOffset, lastEndOffset);
		}
		addNodes(nodes);

		this.html = pieces.join('');
		this.parts = parts;
		this.statements = statements;
		this.#events = events;
	}

	/**
	 * @param id - The number of a hole
	 * @returns What the hole does to the statements that the HTML is written in the branches of
	 */
	eventsOf(id: number): readonly StatementEvent[] {
		return this.#events.get(id) ?? [];
	}

	/**
	 * @param start - An offset in the HTML
	 * @returns The part that the character at the offset is in, or `null` at the end
	 */
	partAt(start: number): Part | null {
		let low = 0;
		let high = this.parts.length;
		while (low < high) {
			const middle = Math.floor((low + high) / 2);
			if (this.parts[middle]!.end <= start) {
				low = middle + 1;
			} else {
				high = middle;
			}
		}
		return this.parts[low] ?? null;
	}

	/**
	 * Takes the white space that is not in the AST away from the start and the end of a range.
	 *
	 * @param start - Where the range starts in the HTML
	 * @param end - Where it ends
	 * @returns The range
	 */
	trim(start: number, end: number): { readonly start: number; readonly end: number } {
		for (let part = this.partAt(start); part?.kind === 'white-space' && start < end; part = this.partAt(start)) {
			start = Math.min(part.end, end);
		}
		for (
			let part = this.partAt(end - 1);
			part?.kind === 'white-space' && start < end;
			part = this.partAt(end - 1)
		) {
			end = Math.max(part.start, start);
		}
		return { start, end };
	}

	/**
	 * Finds where a range of the HTML is in the source. When the range has what is not in one place of the source (a line
	 * break, the `|` of the lines of a text, a tag of Pug), it goes from the first of its characters to the last one.
	 *
	 * @param start - Where the range starts in the HTML
	 * @param end - Where it ends
	 * @returns The range in the source
	 */
	toSource(start: number, end: number): { readonly offset: number; readonly endOffset: number } {
		const first = this.partAt(start);
		if (!first) {
			const endOfAll = this.parts.at(-1)?.endOffset ?? 0;
			return { offset: endOfAll, endOffset: endOfAll };
		}
		const offset = isAsWritten(first) ? first.offset + (start - first.start) : first.offset;
		if (end <= start) {
			return { offset, endOffset: offset };
		}
		const last = this.partAt(end - 1)!;
		return { offset, endOffset: isAsWritten(last) ? last.offset + (end - last.start) : last.endOffset };
	}

	/** Puts the source in the place of the holes in a name or a value */
	restoreHoles(value: string): string {
		const [start, end] = this.#delimiters;
		if (!value.includes(start)) {
			return value;
		}
		const sources = new Map(
			this.parts
				.filter(part => part.kind === 'hole')
				.map(part => [this.html.slice(part.start, part.end), this.#code.slice(part.offset, part.endOffset)]),
		);
		return value.replaceAll(new RegExp(`${start}\\d+${end}`, 'g'), hole => sources.get(hole) ?? '');
	}
}

/** Where the last node that is in the node ends in the source */
function getEndOfContent(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: ASTNode,
): number {
	return Math.max(node.endOffset, ...(getMarkupChildren(node) ?? []).map(child => getEndOfContent(child)));
}

/** Whether each character of a part is at its own place in the source */
function isAsWritten(part: Part) {
	return (
		(part.kind === 'text' || part.kind === 'white-space') && part.end - part.start === part.endOffset - part.offset
	);
}

/** U+FDD0, in decimal: oxlint and oxfmt write the letters of a hexadecimal number differently */
const FIRST_NONCHARACTER = 64_976;

/** U+FDEF */
const LAST_NONCHARACTER = 65_007;

/**
 * A hole is a number between two of the noncharacters that Unicode has for the use in a program, ones that the source does
 * not have. A parser of HTML does not get to see them: a hole is given to it as a block of a template language (`ignoreTags`).
 *
 * @param code - The source
 * @returns The two characters
 * @see https://www.unicode.org/faq/private_use.html#noncharacters
 */
export function getHoleDelimiters(code: string): HoleDelimiters {
	const unused: string[] = [];
	for (let point = FIRST_NONCHARACTER; point <= LAST_NONCHARACTER && unused.length < 2; point++) {
		const char = String.fromCodePoint(point);
		if (!code.includes(char)) {
			unused.push(char);
		}
	}
	return [unused[0] ?? '\uFDD0', unused[1] ?? '\uFDD1'];
}

/**
 * The children of a node that are markup, in the place of the node.
 *
 * @param node - A node
 * @returns The children, or `null` for a node that has none (a comment, a filter)
 */
export function getMarkupChildren(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: ASTNode,
): readonly ASTNode[] | null {
	switch (node.type) {
		case 'NamedBlock': {
			return node.nodes;
		}
		case 'BlockComment':
		case 'Filter': {
			return null;
		}
		default: {
			return 'block' in node ? (node.block?.nodes ?? null) : null;
		}
	}
}
