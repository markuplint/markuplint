import type { CellType } from './types.js';
import type { Row, RowGroup, RowRender } from './row-group.js';
import type { Element, RenderedPart } from '@markuplint/ml-core';

import { getRenderedParts, mayBeRenderedTogether } from '@markuplint/ml-core';

import { areRenderedTogether } from '../helpers.js';

import { findChildren, mayHaveUnknownChildren } from './find-children.js';
import { parseColspan } from './parse-span.js';
import { processRowGroup, readRowGroups, ROW_GROUPS } from './row-group.js';

/**
 * For how many elements the rows are read once more, in the renders that have the element
 * ({@link Grid.getColumnsWithoutAnchor}). Each reads the whole table.
 */
const MAX_GRIDS_OF_ELEMENTS = 64;

/** In how many ways the column markup of a table is read ({@link readColumnMarkup}). Each reads the whole table. */
const MAX_WAYS_OF_COLUMNS = 16;

/** Kept by the element, weakly, for the reason that `findChildren` tells. */
const grids = new WeakMap<Element<boolean>, Grid>();

/**
 * Models a table, once for all the rules that judge it.
 *
 * @param table - The table element to model.
 * @returns The grid of the table.
 */
export function getGrid(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	table: Element<boolean>,
): Grid {
	let grid = grids.get(table);
	if (!grid) {
		grid = new Grid(table);
		grids.set(table, grid);
	}
	return grid;
}

/** A contiguous slot column range together with the element that established it. */
export type ColumnRange = {
	/**
	 * The element the range is attributed to: a `<col>` / `<colgroup>` for column markup,
	 * or the `<th>` / `<td>` whose `colspan` stretched the table to cover the range.
	 */
	readonly source: Element<boolean>;
	/** The leftmost column that is part of the range. */
	readonly left: number;
	/** The first column to the right that is not part of the range. */
	readonly right: number;
};

/**
 * Models a `<table>` as the slot grid of HTML LS
 * [§4.9.12.1 *Forming a table*](https://html.spec.whatwg.org/multipage/tables.html#forming-a-table).
 *
 * Shared by `no-table-cell-overlap`, `no-table-span-overflow`, `no-empty-table-track`, and
 * `consistent-table-row-length` — the four rules split out of the former
 * `table-row-column-alignment` rule, one per table model error / diagnostic this class models.
 *
 * The algorithm is followed rather than approximated because every table model error those rules
 * report is defined in terms of it: Step 6 decides which slot a cell is anchored to (a `colspan`
 * after a `rowspan` continuation does *not* start at the cell's ordinal position), Steps 7 and 11
 * decide how wide the table becomes, Step 14 defines cell overlap, and Step 20 defines rows and
 * columns that no cell is anchored to.
 *
 * Two things the spec has no name for are tracked alongside:
 *
 * - **Row width** ({@link Row.slots} length). Rows narrower or wider than the rest of the
 *   table are not a table model error — nu-validator reports them as warnings unless column
 *   markup fixes the width — but they are `consistent-table-row-length`'s diagnostic and predate
 *   the spec-level checks.
 * - **Row group boundaries**. The spec's *ending a row group* algorithm clips a cell to its
 *   row group, so slots are covered per group; {@link RowGroup.overflows} keeps the cells that
 *   were clipped so `no-table-span-overflow` can report them.
 *
 * The rows and cells are those that the table is rendered with ({@link findChildren}), those of every branch of a
 * condition included. The model tells what the markup does not decide, and which rows are in one render: a rule does not
 * judge a row by another one that is never rendered with it.
 */
class Grid {
	/** Column ranges established by `<col>` / `<colgroup>`, in document order. */
	readonly columnMarkup: readonly ColumnRange[];

	/** The row groups of the table, in document order. */
	readonly rowGroups: readonly RowGroup[];

	/** The number of slot columns in the table (spec: xwidth). */
	readonly xwidth: number;

	/** Whether the markup tells every row of the table. */
	readonly #tellsRows: boolean;

	readonly #table: Element<boolean>;

	/** The table without the rows that are never rendered with an element, by the element */
	readonly #gridsOfElements = new Map<Element<boolean>, Grid>();

	/** The number of columns that rows should have ({@link getExpectedColLength}), and the rows that decide it */
	#base: { readonly colLength: number | null; readonly rows: readonly Row[] } | undefined;

	/**
	 * Constructs a grid model from a `<table>` element.
	 *
	 * @param table - The table element to model.
	 * @param element - An element in it, to model only what may be rendered together with that element.
	 * @param columnMarkup - What establishes the columns, when the table is modelled in one of the ways that a render has it.
	 */
	constructor(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		table: Element<boolean>,
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		element?: Element<boolean>,
		columnMarkup = collectColumnMarkup(table),
	) {
		this.#table = table;
		this.columnMarkup = columnMarkup;

		// Column markup establishes the initial xwidth (spec: the *processing column groups* step).
		let xwidth = this.columnMarkup.at(-1)?.right ?? 0;

		const rowGroups: RowGroup[] = [];

		for (const source of readRowGroups(table)) {
			const nodes = element
				? source.nodes.filter(node => node.isRenderedWith(element) !== 'never')
				: source.nodes;
			const group = processRowGroup({ ...source, nodes }, xwidth);
			xwidth = group.xwidth;
			rowGroups.push(group.rowGroup);
		}

		this.rowGroups = rowGroups;
		this.xwidth = xwidth;

		this.#tellsRows =
			!mayHaveUnknownChildren(table) &&
			findChildren(table, ROW_GROUPS).every(group => !mayHaveUnknownChildren(group));
	}

	/** @returns Every cell written in the table, in document order. */
	getCells() {
		return this.rowGroups.flatMap(group => group.cells);
	}

	/**
	 * Determines the expected (base) column count that a row is compared with.
	 *
	 * Rows whose width is known decide it, preferring `<thead>` then `<tfoot>` since a heading or footing
	 * row is the more deliberate declaration. Column markup is deliberately *not*
	 * consulted: HTML LS §4.9.12.1 Step 7 grows xwidth to fit a row that is wider
	 * than the `<col>` markup, so such a row is not an error (tracked as a
	 * nu-validator over-detection in `tests/external/snapshots/excluded-ids.json`).
	 * A row narrower than the column markup is caught by the Step 20 column scan
	 * instead, which reports the `<col>` that no cell ever starts in.
	 *
	 * When none of the rows that have the number of columns so decided is in one render with the given row (they are in
	 * another branch of a condition), those that are decide it.
	 *
	 * @param row - A row.
	 * @returns The base number of columns that the row should have, or `null` when no row decides it.
	 */
	getExpectedColLength(row: Row) {
		const isInOneRender = (other: Row) => areRenderedTogether(other.renderedWith, row.renderedWith);
		this.#base ??= decideColLength(this.rowGroups, () => true);
		const { colLength, rows } = this.#base;
		return rows.some(other => other.mostSlots === colLength && isInOneRender(other))
			? colLength
			: decideColLength(this.rowGroups, isInOneRender).colLength;
	}

	/**
	 * Collects the columns that no cell is anchored to (spec Step 20), as far as the markup tells, merging
	 * neighbouring columns that the same element established into one range so a
	 * `colspan` overshooting by four columns is reported once, not four times.
	 *
	 * A cell adds no column to a render that does not have it, so the rows that count are those that a render may have with
	 * it, and the slots of every row have to be told in one that does ({@link Row.renderedWith}). An element is answerable
	 * when no such render has a cell that begins in the column. Of those that one render may have, the first is.
	 *
	 * Which column an element of the column markup establishes depends on those before it, so the table is read with the
	 * markup of each render, and such an element is answerable for the columns of it that have no cell in any of them.
	 *
	 * @returns The offending ranges, in column order.
	 */
	getColumnsWithoutAnchor(): readonly ColumnRange[] {
		const ways = this.#tellsRows ? readColumnMarkup(this.#table) : null;
		if (!ways) {
			return [];
		}
		if (ways.length === 1) {
			return this.#findColumnsWithoutAnchor();
		}
		return joinColumnsWithoutAnchor(
			ways.map(columnMarkup => ({
				columnMarkup,
				ranges: new Grid(this.#table, undefined, columnMarkup).#findColumnsWithoutAnchor(),
			})),
		);
	}

	#findColumnsWithoutAnchor(): readonly ColumnRange[] {
		const ranges: ColumnRange[] = [];
		const rows = this.getRows();
		const known = getAnchoredColumns(
			rows.filter(
				({ element, renderedWith }) =>
					renderedWith === element && element.isRenderedWith(this.#table) === 'always',
			),
		);

		for (let x = 0; x < this.xwidth; x++) {
			if (known.has(x)) {
				continue;
			}

			const sources: Element<boolean>[] = [];

			for (const source of this.#getColumnSources(x)) {
				if (sources.some(other => mayBeRenderedTogether(other, source)) || this.#mayHaveCellWith(source, x)) {
					continue;
				}

				sources.push(source);
				const last = ranges.findLast(range => range.source === source);
				if (last?.right === x) {
					ranges[ranges.indexOf(last)] = { source, left: last.left, right: x + 1 };
					continue;
				}

				ranges.push({ source, left: x, right: x + 1 });
			}
		}

		return ranges;
	}

	/** @returns Every row of the table, in document order. */
	getRows() {
		return this.rowGroups.flatMap(group => group.rows);
	}

	/**
	 * Checks whether any slot of the table is covered by more than one cell.
	 *
	 * @returns `true` if the table has a Step 14 cell overlap.
	 */
	hasOverlapped() {
		return this.rowGroups.some(group => group.hasOverlap);
	}

	/**
	 * Whether a render that has an element which covers a column may have a cell that begins in the column. The slots of a
	 * row may be told in a render that does not have the element (the row after `<tr v-if>` and `<tr v-else>`), so the rows
	 * are read below those that may be rendered with it, then.
	 */
	#mayHaveCellWith(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		el: Element<boolean>,
		x: number,
	): boolean {
		const isOfOtherRender = this.getRows().some(
			({ element, renderedWith }) => renderedWith !== element && renderedWith.isRenderedWith(el) === 'never',
		);
		if (!isOfOtherRender) {
			return this.getRows().some(row => mayHaveCellWith(row, x, el));
		}
		let grid = this.#gridsOfElements.get(el);
		if (!grid) {
			if (this.#gridsOfElements.size >= MAX_GRIDS_OF_ELEMENTS) {
				return true;
			}
			grid = new Grid(this.#table, el, this.columnMarkup);
			this.#gridsOfElements.set(el, grid);
		}
		return !grid.#getColumnSources(x).includes(el) || grid.#mayHaveCellWith(el, x);
	}

	/**
	 * Resolves which elements may be answerable for a column: the column markup that
	 * declared it, or else the cells whose `colspan` stretched the table over it.
	 *
	 * @param x - The column index.
	 * @returns The elements, in document order.
	 */
	#getColumnSources(x: number): readonly Element<boolean>[] {
		const markup = this.columnMarkup.find(range => range.left <= x && x < range.right);
		if (markup) {
			return [markup.source];
		}

		const spanning = this.getRows().flatMap(row =>
			row.renders.flatMap(({ anchors }) =>
				anchors.filter(anchor => anchor.x < x && x < anchor.x + anchor.colspan),
			),
		);

		return [...new Set(spanning.flatMap(({ cell, alternatives }) => [cell, ...alternatives]))];
	}
}

/** Whether a cell may begin in a column of a row, as far as the markup tells of one of its renders. */
function mayAnchorCell({ anchors, knownColumns }: RowRender, x: number) {
	return x >= knownColumns || anchors.some(anchor => anchor.x === x);
}

/** Whether a render that has an element may have a cell that begins in a column of a row. */
function mayHaveCellWith(
	{ element, renders }: Row,
	x: number,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<boolean>,
) {
	return (
		renders.some(render => !render.without.has(el) && mayAnchorCell(render, x)) &&
		mayBeRenderedTogether(element, el)
	);
}

/** The columns in which a cell of the rows begins in any case. */
function getAnchoredColumns(rows: readonly Row[]): ReadonlySet<number> {
	const columns = new Set<number>();
	for (const { renders } of rows) {
		const [render] = renders;
		if (renders.length === 1 && render!.knownColumns === Number.POSITIVE_INFINITY) {
			for (const { x } of render!.anchors) {
				columns.add(x);
			}
		}
	}
	return columns;
}

/**
 * Maps each slot of a row to the index of the `<th>` / `<td>` anchored to it
 * (counted among the row's own cells), or `null` for a slot the row does not anchor a cell to.
 *
 * @param slots - The slots of a single row.
 * @returns An array of cell indices or `null` values, one per slot.
 */
export function getIndexes(slots: readonly CellType[]) {
	let indexCounter = 0;
	return slots.map(slot => (slot === '●' || slot === '◎' ? indexCounter++ : null));
}

/**
 * Collects the column ranges that `<col>` and `<colgroup>` establish, those of every branch of a condition included.
 *
 * @param table - The table element.
 * @returns The ranges in document order.
 */
function collectColumnMarkup(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	table: Element<boolean>,
) {
	return toRanges(
		findChildren(table, 'colgroup, col').flatMap(child =>
			child.localName === 'col' ? [child] : colsOrGroup(child, findChildren(child, 'col')),
		),
	);
}

/**
 * Reads the column ranges that `<col>` and `<colgroup>` establish in each way that a render has them.
 *
 * @param table - The table element.
 * @returns The ranges of each way, or `null` when the markup does not tell them: a loop renders any number of them, a
 *   component one that is not known, or there are too many conditions.
 */
function readColumnMarkup(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	table: Element<boolean>,
): readonly (readonly ColumnRange[])[] | null {
	const ways = readWays(getRenderedParts(table), 'colgroup, col', child =>
		child.localName === 'col'
			? [[child]]
			: mayHaveUnknownChildren(child)
				? null
				: (readWays(getRenderedParts(child), 'col', col => [[col]])?.map(cols => colsOrGroup(child, cols)) ??
					null),
	);
	return ways?.map(sources => toRanges(sources)) ?? null;
}

function readWays(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	parts: readonly RenderedPart<boolean>[],
	selector: string,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	readElement: (el: Element<boolean>) => readonly (readonly Element<boolean>[])[] | null,
): readonly (readonly Element<boolean>[])[] | null {
	let ways: readonly (readonly Element<boolean>[])[] = [[]];
	for (const part of parts) {
		let choices: readonly (readonly Element<boolean>[])[] | null;
		if ('branches' in part) {
			const written: (readonly Element<boolean>[])[] = [];
			for (const branch of part.branches) {
				const waysOfBranch = readWays(branch, selector, readElement);
				if (!waysOfBranch) {
					return null;
				}
				written.push(...waysOfBranch);
			}
			const all = part.isExhaustive ? written : [...written, []];
			// A condition that has none of them is not a choice between them
			choices = all.every(sources => sources.length === 0) ? [[]] : all;
		} else if ('node' in part && part.node.is(part.node.ELEMENT_NODE) && part.node.matches(selector)) {
			choices = part.isAlwaysRendered ? readElement(part.node) : null;
		} else {
			continue;
		}
		if (!choices || ways.length * choices.length > MAX_WAYS_OF_COLUMNS) {
			return null;
		}
		const found = choices;
		ways = ways.flatMap(way => found.map(sources => [...way, ...sources]));
	}
	return ways;
}

/**
 * A `<colgroup>` contributes its own `span` only when it has no `<col>` children.
 *
 * > If the colgroup element contains no col elements, then the element may have a span content attribute specified
 *
 * @see https://html.spec.whatwg.org/multipage/tables.html#the-colgroup-element
 */
function colsOrGroup(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	group: Element<boolean>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	cols: readonly Element<boolean>[],
): readonly Element<boolean>[] {
	return cols.length > 0 ? cols : [group];
}

function toRanges(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	sources: readonly Element<boolean>[],
): readonly ColumnRange[] {
	const ranges: ColumnRange[] = [];
	let left = 0;
	for (const source of sources) {
		const right = left + parseColspan(source.getAttribute('span'));
		ranges.push({ source, left, right });
		left = right;
	}
	return ranges;
}

/**
 * Joins the columns without a cell that a table has in each way that a render has its column markup: those of an element
 * that are in every way that has the element. The columns of the column markup are counted from the first one of the
 * element, as another way may have others before it, and those of a cell as they are.
 */
function joinColumnsWithoutAnchor(
	ways: readonly { readonly columnMarkup: readonly ColumnRange[]; readonly ranges: readonly ColumnRange[] }[],
): readonly ColumnRange[] {
	const joined: ColumnRange[] = [];
	for (const source of new Set(ways.flatMap(({ ranges }) => ranges.map(range => range.source)))) {
		const isColumnMarkup = ways.some(({ columnMarkup }) => columnMarkup.some(range => range.source === source));
		const columnsOfWays = ways.flatMap(({ columnMarkup, ranges }) => {
			const own = columnMarkup.find(range => range.source === source);
			if (isColumnMarkup && !own) {
				return [];
			}
			const start = own?.left ?? 0;
			return [
				new Set(
					ranges
						.filter(range => range.source === source)
						.flatMap(({ left, right }) => Array.from({ length: right - left }, (_, i) => left + i - start)),
				),
			];
		});
		const [first, ...others] = columnsOfWays;
		const common = [...(first ?? [])].filter(column => others.every(columns => columns.has(column)));
		for (const column of common.toSorted((one, other) => one - other)) {
			const last = joined.at(-1);
			if (last?.source === source && last.right === column) {
				joined[joined.length - 1] = { ...last, right: column + 1 };
			} else {
				joined.push({ source, left: column, right: column + 1 });
			}
		}
	}
	return joined;
}

/**
 * Finds the rows of the row group that decides how many columns a row should have, and that number. A row without a cell
 * decides nothing: that it has none is what is wrong with it.
 *
 * @param rowGroups - The row groups of the table.
 * @param isAsked - Which of their rows are asked.
 * @returns The base number of columns, `null` when there is no such row, and the rows.
 */
function decideColLength(rowGroups: readonly RowGroup[], isAsked: (row: Row) => boolean) {
	const groups = rowGroups
		.map(({ tagName, rows }) => ({
			tagName,
			rows: rows.filter(row => !row.isEmpty && row.mostSlots === row.narrowest.slots.length && isAsked(row)),
		}))
		.filter(group => group.rows.length > 0);
	const preferred =
		groups.find(group => group.tagName === 'thead') ?? groups.find(group => group.tagName === 'tfoot') ?? groups[0];
	const rows = preferred?.rows ?? [];
	return { colLength: rows.length > 0 ? getBaseColLength(rows) : null, rows };
}

/**
 * Calculates the base (expected) column count from the rows of a row group.
 *
 * For groups with 3 or more rows, uses the row width closest to the average so a
 * single malformed row does not become the baseline. Otherwise uses the first row.
 *
 * @param rows - The rows of a row group.
 * @returns The base number of columns.
 */
function getBaseColLength(rows: readonly Row[]) {
	if (rows.length < 3) {
		return rows[0]?.mostSlots ?? 0;
	}

	let totalCols = 0;
	for (const row of rows) {
		totalCols += row.mostSlots;
	}

	const average = Math.round(totalCols / rows.length);

	let closest = rows[0]?.mostSlots ?? 0;
	for (const row of rows) {
		if (Math.abs(row.mostSlots - average) < Math.abs(closest - average)) {
			closest = row.mostSlots;
		}
	}

	return closest;
}
