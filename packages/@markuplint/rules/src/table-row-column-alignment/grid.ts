import type { CellType } from './types.js';
import type { Anchor, Row, RowGroup } from './row-group.js';
import type { Element } from '@markuplint/ml-core';

import { areRenderedTogether } from '../helpers.js';

import { findChildren, hasKnownChildren, mayHaveUnknownChildren } from './find-children.js';
import { parseColspan } from './parse-span.js';
import { processRowGroup, readRowGroups, ROW_GROUPS } from './row-group.js';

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

	/** How many columns, from the left, the markup tells of whether a cell begins in them: `Infinity` for all. */
	readonly knownColumns: number;

	/** The number of columns that rows should have ({@link getExpectedColLength}), and the rows that decide it */
	#base: { readonly colLength: number | null; readonly rows: readonly Row[] } | undefined;

	/**
	 * Constructs a grid model from a `<table>` element.
	 *
	 * @param table - The table element to model.
	 */
	constructor(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		table: Element<boolean>,
	) {
		this.columnMarkup = collectColumnMarkup(table);

		// Column markup establishes the initial xwidth (spec: the *processing column groups* step).
		let xwidth = this.columnMarkup.at(-1)?.right ?? 0;

		const rowGroups: RowGroup[] = [];

		for (const source of readRowGroups(table)) {
			const group = processRowGroup(source, xwidth);
			xwidth = group.xwidth;
			rowGroups.push(group.rowGroup);
		}

		this.rowGroups = rowGroups;
		this.xwidth = xwidth;

		const [firstColumn, ...columns] = findChildren(table, 'colgroup, col');
		const hasKnownMarkup =
			!mayHaveUnknownChildren(table) &&
			columns.every(
				column =>
					column.isRenderedWith(firstColumn!) === 'always' &&
					firstColumn!.isRenderedWith(column) === 'always',
			) &&
			findChildren(table, 'colgroup').every(group => hasKnownChildren(group, 'col')) &&
			findChildren(table, ROW_GROUPS).every(group => !mayHaveUnknownChildren(group));
		let knownColumns = hasKnownMarkup ? Number.POSITIVE_INFINITY : 0;
		for (const row of this.getRows()) {
			knownColumns = Math.min(knownColumns, row.knownColumns);
		}
		this.knownColumns = knownColumns;
	}

	/** @returns Every cell anchored in the table of which the markup tells the slot, in document order. */
	getAnchors() {
		return this.rowGroups.flatMap(group => group.anchors);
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
		return rows.some(other => other.slots.length === colLength && isInOneRender(other))
			? colLength
			: decideColLength(this.rowGroups, isInOneRender).colLength;
	}

	/**
	 * Collects the columns that no cell is anchored to (spec Step 20), as far as the markup tells, merging
	 * neighbouring columns that the same element established into one range so a
	 * `colspan` overshooting by four columns is reported once, not four times.
	 *
	 * A cell adds no column to a render that does not have it, so the slots of every row have to be told in one that does
	 * ({@link Row.renderedWith}).
	 *
	 * @returns The offending ranges, in column order.
	 */
	getColumnsWithoutAnchor() {
		const anchors = this.getAnchors();
		const anchored = new Set(anchors.map(anchor => anchor.x));
		const ranges: ColumnRange[] = [];

		for (let x = 0; x < Math.min(this.xwidth, this.knownColumns); x++) {
			if (anchored.has(x)) {
				continue;
			}

			const source = this.#findColumnSource(x, anchors);
			if (!source || this.#hasRowOfOtherRender(source)) {
				continue;
			}

			const last = ranges.at(-1);
			if (last && last.source === source && last.right === x) {
				ranges[ranges.length - 1] = { source, left: last.left, right: x + 1 };
				continue;
			}

			ranges.push({ source, left: x, right: x + 1 });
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

	/** Whether the slots of a row are told in a render that does not have an element, while another one may have both. */
	#hasRowOfOtherRender(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		el: Element<boolean>,
	) {
		return this.getRows().some(
			({ element, renderedWith }) => renderedWith !== element && renderedWith.isRenderedWith(el) === 'never',
		);
	}

	/**
	 * Resolves which element is answerable for a column: the column markup that
	 * declared it, or else the cell whose `colspan` stretched the table over it.
	 *
	 * @param x - The column index.
	 * @param anchors - The anchors of the table.
	 * @returns The element, or `null` when nothing covers the column.
	 */
	#findColumnSource(x: number, anchors: readonly Anchor[]) {
		const markup = this.columnMarkup.find(range => range.left <= x && x < range.right);
		if (markup) {
			return markup.source;
		}

		const spanning = anchors.find(anchor => anchor.x < x && x < anchor.x + anchor.colspan);

		return spanning?.cell ?? null;
	}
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
 * Collects the column ranges that `<col>` and `<colgroup>` establish.
 *
 * A `<colgroup>` contributes its own `span` only when it has no `<col>` children,
 * mirroring HTML LS §4.9.3: the `span` attribute of a `<colgroup>` "must not be
 * specified if the element contains one or more `col` elements".
 *
 * @param table - The table element.
 * @returns The ranges in document order.
 */
function collectColumnMarkup(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	table: Element<boolean>,
) {
	const ranges: ColumnRange[] = [];
	let left = 0;

	const append = (
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		source: Element<boolean>,
	) => {
		const span = parseColspan(source.getAttribute('span'));
		ranges.push({ source, left, right: left + span });
		left += span;
	};

	for (const child of findChildren(table, 'colgroup, col')) {
		if (child.localName === 'col') {
			append(child);
			continue;
		}

		const cols = findChildren(child, 'col');
		if (cols.length === 0) {
			append(child);
			continue;
		}

		for (const col of cols) {
			append(col);
		}
	}

	return ranges;
}

/**
 * Finds the rows of the row group that decides how many columns a row should have, and that number.
 *
 * @param rowGroups - The row groups of the table.
 * @param isAsked - Which of their rows are asked.
 * @returns The base number of columns, `null` when there is no such row, and the rows.
 */
function decideColLength(rowGroups: readonly RowGroup[], isAsked: (row: Row) => boolean) {
	const groups = rowGroups
		.map(({ tagName, rows }) => ({
			tagName,
			rows: rows.filter(row => row.knownColumns === Number.POSITIVE_INFINITY && isAsked(row)),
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
		return rows[0]?.slots.length ?? 0;
	}

	let totalCols = 0;
	for (const row of rows) {
		totalCols += row.slots.length;
	}

	const average = Math.round(totalCols / rows.length);

	let closest = rows[0]?.slots.length ?? 0;
	for (const row of rows) {
		if (Math.abs(row.slots.length - average) < Math.abs(closest - average)) {
			closest = row.slots.length;
		}
	}

	return closest;
}
