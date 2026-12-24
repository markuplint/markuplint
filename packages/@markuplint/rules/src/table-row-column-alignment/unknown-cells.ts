import type { ChildNode, Element } from '@markuplint/ml-core';

import { expandConditionalBlocks, mayBeRenderedTogether } from '@markuplint/ml-core';

import { mayRenderUnknownChildren } from '../helpers.js';
import { getPureNodesOfBranches, getRenderPatterns, standsForBranch } from '../render-patterns.js';

import { findChildren } from './find-children.js';
import { getColspan, getRowspan } from './grid.js';
import { hasUnknownSpan } from './unknown-span.js';

/**
 * What the markup tells about the cells of a row.
 *
 * `Grid` reads the cells that are children of the `tr` as they are written: a cell in a branch of a conditional block
 * is not one of them, both the cell of a `v-if` and the one of its `v-else` are, and the cell of a loop counts once.
 */
export type CellsOfRow = {
	/** The number of columns that the cells that `Grid` reads take. */
	readonly written: number;
	/** The least number of columns that the cells take, whatever is rendered. */
	readonly min: number;
	/** The greatest number of columns that they may take. It is `Infinity` when code may render any number of cells. */
	readonly max: number;
	/** Whether a cell that may not be rendered spans rows, so that what the rows below hold is not known either. */
	readonly mayReachBelow: boolean;
};

type Node = ChildNode<boolean>;

/**
 * Reads how many columns the cells of a row may take.
 *
 * @param row - A `tr` element
 * @returns The range
 */
export function readCells(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	row: Element<boolean>,
): CellsOfRow {
	const writtenCells = findChildren(row, 'th, td');
	const written = sum(writtenCells.map(cell => getColspan(cell)));

	const nodes = expandConditionalBlocks(row.childNodes) as Node[];
	const cells = nodes.filter(node => mayBeCell(node));
	const mayReachBelow = cells.some(cell => getRowspan(cell) !== 1 && !isAlwaysOneCell(cell, row));

	const unknownNodes = getPureNodesOfBranches(row).filter(node => mayRenderUnknownChildren(node));
	// `<% if (a) { %>` is a block of its own: which of the nodes after it are rendered is not known. An expression of
	// JSX holds what it renders.
	if (unknownNodes.some(node => node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK) && !node.isFragment)) {
		return { written, min: 0, max: Infinity, mayReachBelow: cells.some(cell => getRowspan(cell) !== 1) };
	}

	const patterns = getRenderPatterns(row);
	const ranges = patterns
		? patterns.map(pattern => getRange(pattern, row))
		: [
				{
					min: sum(cells.filter(cell => isAlwaysOneCell(cell, row)).map(cell => getColspan(cell))),
					max: getRange(nodes, row).max,
				},
			];

	return {
		written,
		min: Math.min(...ranges.map(range => range.min)),
		max: unknownNodes.length > 0 ? Infinity : Math.max(...ranges.map(range => range.max)),
		mayReachBelow,
	};
}

/**
 * Whether code may render rows, or row groups, that `Grid` does not read: rows in a branch of a conditional block, what a
 * component renders, `{rows}`.
 *
 * @param table - A `table` element
 * @returns `true` if the table may have more rows than those that are read
 */
export function mayHaveMoreRows(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	table: Element<boolean>,
): boolean {
	return [table, ...findChildren(table, 'thead, tbody, tfoot')].some(container => mayHoldUnreadContent(container));
}

/**
 * The most rows that may follow a row in its row group, which a cell of the row that spans rows may cover. It is
 * `Infinity` when the markup does not tell: a loop, a component, or code after the row.
 *
 * A row in a loop is followed, the last time that the loop repeats, by what is written after it only. So the loop that
 * the row is in does not count, unless the cell is not in every repetition (`<td v-if="i === 0" rowspan="3">`).
 *
 * @param cell - A cell of the row
 * @param row - A `tr` element
 * @returns The number of rows
 */
export function getMostRowsAfter(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	cell: Element<boolean>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	row: Element<boolean>,
): number {
	if (!isAlwaysOneCell(cell, row) && isRepeated(row, row.parentElement)) {
		return Infinity;
	}
	let count = 0;
	for (const step of pathTo(row, row.parentElement)) {
		const siblings: Node[] = [...(step.syntacticalParentNode as Node).getPureChildNodes()];
		const followings = siblings.slice(siblings.indexOf(step) + 1);
		count += countMostRows(followings.filter(node => mayBeRenderedTogether(row, node)));
	}
	return count;
}

/**
 * The most rows that the nodes render. Of the branches of one conditional, the one with the most rows counts.
 */
function countMostRows(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	nodes: readonly Node[],
): number {
	let count = 0;
	let previous: { readonly node: Node; readonly rows: number } | null = null;
	for (const node of nodes) {
		const rows = countMostRowsOf(node);
		if (rows === 0) {
			continue;
		}
		if (previous && !mayBeRenderedTogether(previous.node, node)) {
			count += Math.max(rows - previous.rows, 0);
			previous = { node, rows: Math.max(rows, previous.rows) };
			continue;
		}
		count += rows;
		previous = { node, rows };
	}
	return count;
}

function countMostRowsOf(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: Node,
): number {
	if (mayRenderUnknownChildren(node)) {
		return Infinity;
	}
	const isRow = mayBe(node, ['tr']);
	const isReplacedByChildren =
		node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK) ||
		node.isFragment ||
		(node.is(node.ELEMENT_NODE) && node.isRenderedAway);
	const rows = isRow ? 1 : isReplacedByChildren ? countMostRows([...node.getPureChildNodes()]) : 0;
	return rows > 0 && isLoop(node) ? Infinity : rows;
}

/**
 * Whether the number of the elements that establish the columns is not known: a `col` or a `colgroup` that a conditional
 * or a loop renders, or code among them.
 *
 * @param table - A `table` element
 * @returns `true` if which column each of them establishes is not known
 */
export function hasUnknownColumnMarkup(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	table: Element<boolean>,
): boolean {
	const groups = findChildren(table, 'colgroup');
	const columns = [...groups.flatMap(group => findChildren(group, 'col')), ...groups, ...findChildren(table, 'col')];
	return (
		columns.some(column => !isAlwaysOneCell(column, column.parentElement)) ||
		groups.some(group => mayHoldUnreadContent(group))
	);
}

/** Whether a child of the node, or one in a loop or a fragment among them, is not read by `Grid` as it is rendered. */
function mayHoldUnreadContent(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	container: Node,
): boolean {
	return [...container.childNodes, ...container.getPureChildNodes()].some(node => isUnread(node));
}

/** Whether the node renders what is not known, or is a conditional that has something in a branch. */
function isUnread(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: Node,
): boolean {
	return (
		mayRenderUnknownChildren(node) ||
		(standsForBranch(node) &&
			getPureNodesOfBranches(node).some(child => child.is(child.ELEMENT_NODE) || isUnread(child)))
	);
}

function getRange(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	nodes: readonly Node[],
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	row: Element<boolean>,
) {
	let min = 0;
	let max = 0;
	for (const node of nodes) {
		if (!mayBeCell(node)) {
			continue;
		}
		if (isRepeated(node, row) || hasUnknownSpan(node)) {
			max = Infinity;
			continue;
		}
		const span = getColspan(node);
		min += isCell(node) ? span : 0;
		max += span;
	}
	return { min, max };
}

function isCell(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: Node,
): node is Element<boolean> {
	return node.is(node.ELEMENT_NODE) && node.matches('th, td');
}

function mayBeCell(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: Node,
): node is Element<boolean> {
	return mayBe(node, ['th', 'td']);
}

/** An element whose name has a block in it may be one of them: `<t<%= x %>>`, `<<%= cell %>>` */
function mayBe(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: Node,
	names: readonly string[],
): node is Element<boolean> {
	return (
		node.is(node.ELEMENT_NODE) &&
		(node.matches(names.join(', ')) ||
			(node.partialName !== undefined && names.some(name => name.startsWith(node.partialName!))))
	);
}

/**
 * Whether the element is rendered once whenever its container is: nothing between the two, nor the element itself, is a
 * conditional, a loop or code that is not read.
 */
function isAlwaysOneCell(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<boolean>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	container: Element<boolean> | null,
): boolean {
	return pathTo(el, container).every(
		node =>
			!(node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK) && node.isUnread) &&
			!((node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK) || node.is(node.ELEMENT_NODE)) && node.blockBehavior),
	);
}

/** Whether the node is in a loop, or in code that may be one (`{xs.map(x => <td />)}`), in its container. */
function isRepeated(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: Node,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	container: Element<boolean> | null,
): boolean {
	return pathTo(node, container).some(
		step => isLoop(step) || (step.is(step.MARKUPLINT_PREPROCESSOR_BLOCK) && step.isUnread),
	);
}

function isLoop(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: Node,
): boolean {
	return (
		(node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK) || node.is(node.ELEMENT_NODE)) &&
		node.blockBehavior?.type === 'each'
	);
}

/** The node and what holds it, up to the container, which is left out. */
function pathTo(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: Node,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	container: Element<boolean> | null,
): Node[] {
	const path: Node[] = [];
	let current: Node | null = node;
	while (current && current !== container && !current.is(current.DOCUMENT_NODE)) {
		path.push(current);
		current = current.syntacticalParentNode as Node | null;
	}
	return path;
}

function sum(numbers: readonly number[]): number {
	return numbers.reduce((total, number) => total + number, 0);
}
