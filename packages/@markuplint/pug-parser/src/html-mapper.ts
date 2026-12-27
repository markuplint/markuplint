import type { CompiledBranch, CompiledHtml, Part } from './compiled-html.js';
import type { ASTNode } from './types.js';
import type { MLASTDocument, MLASTNodeTreeItem, MLASTParseError } from '@markuplint/ml-ast';
import type { Token } from '@markuplint/parser-utils';

import { findTags } from '@markuplint/html-parser';
import { decodeAttrValue, endsInCDATASection, splitAtCDATASections } from '@markuplint/shared';

/** A node that the parser of HTML made, with its place in the source */
export type MappedNode = {
	/** The node. Its tokens have the raw and the place of the source. */
	readonly node: MLASTNodeTreeItem;
	/** The part of the HTML that the node is, when it is one of a node of Pug and not of a text */
	readonly part: Part | null;
	/** The HTML of the node */
	readonly html: string;
	/** Whether a CDATA section is open where the node starts, when its parent is not in the HTML namespace */
	readonly startsInCDATASection: boolean;
	readonly children: readonly MappedNode[];
};

/** Gives the source of a range, with its line and column */
type SliceSource = (offset: number, endOffset: number) => Token;

/**
 * What is no token with a place of its own: the links between the nodes, which are made again, and what a hole renders,
 * which the node of Pug in its place tells
 */
const NO_TOKENS: ReadonlySet<string> = new Set(['parentNode', 'childNodes', 'pairNode', 'renderedText']);

/**
 * Gives the nodes that the parser of HTML made of {@link CompiledHtml} their places in the source.
 *
 * @param compiled - The HTML
 * @param htmlDoc - What the parser made of it. The nodes are changed.
 * @param sliceSource - Gives the source of a range
 * @returns The nodes that have no parent, and the parse errors that are in a text of the source
 */
export function mapToSource(
	compiled: CompiledHtml,
	htmlDoc: MLASTDocument,
	sliceSource: SliceSource,
): { readonly nodes: readonly MappedNode[]; readonly parseErrors: readonly MLASTParseError[] } {
	const childrenOf = new Map<string | null, MLASTNodeTreeItem[]>();
	const addedEndTags = new Set<string>();
	for (const node of htmlDoc.nodeList) {
		const parentUuid = node.parentNodeUuid ?? null;
		const siblings = childrenOf.get(parentUuid) ?? [];
		siblings.push(node);
		childrenOf.set(parentUuid, siblings);
		if (node.type === 'endtag' && compiled.partAt(node.offset)?.kind === 'end-tag') {
			addedEndTags.add(node.uuid);
		}
	}

	/** The statement of each branch that has content in the HTML */
	const statementOf = new Map<ASTNode, readonly CompiledBranch[]>();
	for (const branches of compiled.statements) {
		for (const { node, isEmpty } of branches) {
			if (!isEmpty) {
				statementOf.set(node, branches);
			}
		}
	}

	const mapNodes = (nodes: readonly MLASTNodeTreeItem[]): readonly MappedNode[] => {
		let isInSection = false;
		// A branch goes on from what is before the statement, not from the branch before it. What follows the statement
		// goes on from the last delimiter in it, as the parser reads the HTML.
		const states = new Map<readonly CompiledBranch[], { readonly before: boolean; after: boolean }>();
		const open = new Set<readonly CompiledBranch[]>();
		return nodes.flatMap(node => {
			const part = getPartOfPug(node, compiled);
			const children = mapNodes(childrenOf.get(node.uuid) ?? []);
			if (part?.kind === 'context') {
				return children;
			}
			const statement = part?.node && statementOf.get(part.node);
			if (statement && part.kind === 'hole') {
				const state = states.get(statement) ?? { before: isInSection, after: isInSection };
				states.set(statement, state);
				open.add(statement);
				isInSection = state.before;
			} else if (statement && part.kind === 'hole-end') {
				open.delete(statement);
				isInSection = states.get(statement)?.after ?? isInSection;
			}
			const startsInCDATASection = isInSection;
			let html = node.raw;
			if (node.type === 'text') {
				isInSection = endsInCDATASection(html, isInSection);
				for (const statement of open) {
					const state = states.get(statement)!;
					state.after = endsInCDATASection(html, state.after);
				}
				const { start, end } = compiled.trim(node.offset, node.offset + html.length);
				if (start === end) {
					return [];
				}
				html = compiled.html.slice(start, end);
				Object.assign(node, { offset: start, raw: html });
			}
			mapTokens(node, compiled, sliceSource);
			if (node.type === 'starttag' && node.pairNodeUuid && addedEndTags.has(node.pairNodeUuid)) {
				Object.assign(node, { pairNodeUuid: null });
			}
			return [{ node, part, html, startsInCDATASection, children }];
		});
	};

	return {
		nodes: mapNodes(childrenOf.get(null) ?? []),
		parseErrors: mapParseErrors(htmlDoc.parseErrors ?? [], compiled, sliceSource),
	};
}

/**
 * Finds the tags of Pug that the parser of HTML makes no element of, though they are tags for it: one that is not
 * allowed where it is (`tr` in a `<div>`). A tag that is in a comment, in a `<title>` or in a CDATA section is not one of
 * them: it is text.
 *
 * @param compiled - The HTML
 * @param nodeList - The nodes that the parser made
 * @returns The tags
 */
export function findIgnoredTags(compiled: CompiledHtml, nodeList: readonly MLASTNodeTreeItem[]): readonly ASTNode[] {
	const elements = new Set(
		nodeList.filter(node => node.type === 'starttag' && node.raw !== '').map(node => node.offset),
	);
	const sections = findCDATASections(nodeList);
	const ignored: ASTNode[] = [];
	for (const { kind, offset } of findTags(compiled.html)) {
		while (sections[0] && sections[0].endOffset <= offset) {
			sections.shift();
		}
		if (kind !== 'starttag' || elements.has(offset) || (sections[0] && sections[0].offset <= offset)) {
			continue;
		}
		const part = compiled.partAt(offset);
		if (part?.kind === 'start-tag' && part.node) {
			ignored.push(part.node);
		}
	}
	return ignored;
}

/** The ranges of the HTML that are in a CDATA section, in their order. Code in a section divides it. */
function findCDATASections(nodeList: readonly MLASTNodeTreeItem[]): { offset: number; endOffset: number }[] {
	const foreignElements = new Set(
		nodeList
			.filter(node => node.type === 'starttag' && node.namespace !== 'http://www.w3.org/1999/xhtml')
			.map(node => node.uuid),
	);
	const sections: { offset: number; endOffset: number }[] = [];
	/** The elements that a section is open in, as the parser reads the HTML */
	const open = new Set<string>();
	for (const { type, raw, offset, parentNodeUuid } of nodeList) {
		if (type !== 'text' || !parentNodeUuid || !foreignElements.has(parentNodeUuid)) {
			continue;
		}
		for (const piece of splitAtCDATASections(raw, open.has(parentNodeUuid))) {
			if (piece.isInSection) {
				sections.push({ offset: offset + piece.start, endOffset: offset + piece.end });
			}
		}
		if (endsInCDATASection(raw, open.has(parentNodeUuid))) {
			open.add(parentNodeUuid);
		} else {
			open.delete(parentNodeUuid);
		}
	}
	return sections;
}

function getPartOfPug(node: MLASTNodeTreeItem, compiled: CompiledHtml): Part | null {
	if (node.raw === '' || node.type === 'text' || node.type === 'comment') {
		return null;
	}
	const part = compiled.partAt(node.offset);
	return part?.kind === 'text' ? null : part;
}

function mapTokens(token: object, compiled: CompiledHtml, sliceSource: SliceSource) {
	const record = token as Record<string, unknown>;
	const { offset, raw } = record;
	for (const [key, value] of Object.entries(record)) {
		if (NO_TOKENS.has(key)) {
			continue;
		}
		if (typeof value === 'string' && key !== 'raw') {
			record[key] = compiled.restoreHoles(value);
		} else if (Array.isArray(value)) {
			for (const item of value) {
				mapTokens(item, compiled, sliceSource);
			}
		} else if (typeof value === 'object' && value !== null) {
			const html = 'raw' in value && typeof value.raw === 'string' ? value.raw : '';
			mapTokens(value, compiled, sliceSource);
			if (key === 'value' && record.type === 'attr' && !record.isDynamicValue && (value as Token).raw !== html) {
				// The value goes over some lines of a text, whose `|` and indentation are not in the value
				record.potentialValue = decodeAttrValue(html).value;
			}
		}
	}
	if (typeof offset === 'number' && typeof raw === 'string') {
		const range = compiled.toSource(offset, offset + raw.length);
		Object.assign(record, sliceSource(range.offset, range.endOffset));
	}
}

/**
 * An error of a tag that Pug has written, or of the mask of a hole, is none of the source. Neither is a missing doctype:
 * the document is not one that is written in HTML.
 */
function mapParseErrors(
	errors: readonly MLASTParseError[],
	compiled: CompiledHtml,
	sliceSource: SliceSource,
): readonly MLASTParseError[] {
	return errors
		.filter(error => {
			const part = compiled.partAt(error.startOffset);
			return error.code !== 'missing-doctype' && (part === null || part.kind === 'text');
		})
		.map(error => {
			const { offset, endOffset } = compiled.toSource(error.startOffset, error.endOffset);
			const start = sliceSource(offset, endOffset);
			const end = sliceSource(endOffset, endOffset);
			return {
				...error,
				startOffset: offset,
				startLine: start.line,
				startCol: start.col,
				endOffset,
				endLine: end.line,
				endCol: end.col,
				// An error at a place without a width has the word around it
				raw: error.startOffset === error.endOffset ? compiled.restoreHoles(error.raw) : start.raw,
			};
		});
}
