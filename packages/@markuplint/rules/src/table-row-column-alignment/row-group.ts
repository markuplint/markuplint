import type { RowItem } from './row-items.js';
import type { CellType } from './types.js';
import type { ChildNode, Element } from '@markuplint/ml-core';

import { mayBeRepeatedWith } from '@markuplint/ml-core';

import { mayRenderUnknownElement } from '../helpers.js';
import { getRenderedChildrenOfEveryBranch, tellsRenderedChildren } from '../rendered-children.js';

import { findChildren } from './find-children.js';
import { parseRowspan } from './parse-span.js';
import { countCommonItems, readRowItems } from './row-items.js';

/** The elements that are a row group. */
export const ROW_GROUPS = 'thead, tbody, tfoot';

/** A `<th>` / `<td>` anchored to a slot, together with the slots it covers. */
export type Anchor = {
	/** The cell element. */
	readonly cell: Element<boolean>;
	/** The slot column the cell is anchored to (spec: xcurrent when the cell was placed). */
	readonly x: number;
	/** The clamped `colspan`. */
	readonly colspan: number;
	/** The clamped `rowspan`, or `Infinity` for a downward-growing cell. */
	readonly rowspan: number;
};

/** The cells of a row in one of the ways that a render has them. */
export type RowRender = {
	/** The cells of which the markup tells the slot, in document order. */
	readonly anchors: readonly Anchor[];
	/**
	 * The slots the row occupies. Its length is the row's width, which mirrors
	 * nu-validator's insertion point at the end of the row: the cells anchored in
	 * the row plus the run of slots that spans from earlier rows continue into.
	 * Where the markup does not tell all of them, the row is at least that wide.
	 */
	readonly slots: readonly CellType[];
	/**
	 * How many columns, from the left, the markup tells of whether a cell of the row begins in them and what occupies
	 * their slots. `Infinity` when it tells everything of the row.
	 */
	readonly knownColumns: number;
};

/** One row of slots, paired with the `<tr>` that established it. */
export type Row = {
	/** The `<tr>` element. */
	readonly element: Element<boolean>;
	/** Each way that a render has its cells, one at least. */
	readonly renders: readonly RowRender[];
	/** The one of them that has the fewest slots: the row is at least that wide. */
	readonly narrowest: RowRender;
	/** The most slots that a render has. `Infinity` when the markup does not tell. */
	readonly mostSlots: number;
	/** Whether the row has no cell in any render. */
	readonly isEmpty: boolean;
	/**
	 * The row that every render has in which the slots are occupied like that: the row itself, or one above it in a
	 * condition or a loop.
	 */
	readonly renderedWith: Element<boolean>;
};

/** One row group — `<thead>`, `<tbody>`, `<tfoot>`, or the rows that are in none ({@link readRowGroups}). */
export type RowGroup = {
	/** The tag name of the element that established the group, lowercased. `tbody` for the rows that are in none. */
	readonly tagName: string;
	/** The rows of the group, in document order. */
	readonly rows: readonly Row[];
	/** Every cell written in the group, in document order. */
	readonly cells: readonly Element<boolean>[];
	/**
	 * The cells whose `rowspan` reaches past the last row of the group, whichever of its rows are rendered. HTML LS
	 * §4.9.12 forbids this ("A cell cannot cover slots that are from two or more
	 * row groups."), and the *ending a row group* algorithm clips the cell instead.
	 */
	readonly overflows: readonly Element<boolean>[];
	/** Whether any slot of the group is covered twice (spec Step 14), as far as the markup tells. */
	readonly hasOverlap: boolean;
};

/** What a row group is made of. */
type RowGroupSource = {
	/** See {@link RowGroup.tagName} */
	readonly tagName: string;
	/** The element that holds it: the row group, or the table for the rows that are in none. */
	readonly holder: Element<boolean>;
	/** What is rendered in it, in every branch of a condition. */
	readonly nodes: readonly ChildNode<boolean>[];
	/** Whether the pretenders tell every node. */
	readonly tellsNodes: boolean;
};

/** What a cell occupies in the row that it is in and in those below it. */
type Span = {
	readonly x: number;
	/** `null` when it is not told what occupies the slots from `x` on. */
	readonly colspan: number | null;
	/** The number of rows, the one that is asked about included. */
	readonly rowspan: number;
	/** The row that has to be rendered for it, when the one that is asked about may be rendered without that row. */
	readonly renderedWith?: Element<boolean>;
};

/**
 * Tells that what spans a row is that of the renders that have another row: a cell above it spans it in others. It is
 * one that occupies nothing.
 */
const onlyWith = (renderedWith: Element<boolean>, rowspan: number): Span => ({
	x: 0,
	colspan: 0,
	rowspan,
	renderedWith,
});

/** What a row group renders: a row whose cells are placed, or something that may render any number of rows (`{rows}`). */
type Placed = {
	readonly node: ChildNode<boolean>;
	/** The spans that begin in the row, and those that begin above it. `null` for what is not told to be a row. */
	readonly spans: { readonly own: readonly Span[]; readonly fromAbove: readonly Span[] } | null;
	/** Whether the node before is a row that every render has that has this one, and the other way around. */
	readonly isWithPrevious: boolean;
	/** The largest `rowspan` that begins in the node or above it. */
	readonly reach: number;
	/** Whether it is a row group among rows that are in none. No cell above it spans what is below it. */
	readonly endsRows?: true;
};

/**
 * Finds the row groups of a table, in document order.
 *
 * A row may be a child of the `<table>`: a parser that adds no `<tbody>` (JSX, Vue) leaves it there, as the DOM that
 * the framework creates does. In the specification it is in no row group, and a cell of it ends where one begins (the
 * *ending a row group* algorithm runs there). So the rows between two row groups are read as one. A row group that a
 * condition may leave out is among them ({@link Placed.endsRows}).
 *
 * @param table - The `<table>` element.
 * @returns What each of them is made of.
 */
export function readRowGroups(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	table: Element<boolean>,
): readonly RowGroupSource[] {
	const groups: RowGroupSource[] = [];
	let rows: ChildNode<boolean>[] | null = null;
	for (const child of getRenderedChildrenOfEveryBranch(table)) {
		if (isRowGroup(child)) {
			groups.push({
				tagName: child.localName,
				holder: child,
				nodes: getRenderedChildrenOfEveryBranch(child),
				tellsNodes: tellsRenderedChildren(child),
			});
			if (child.isRenderedWith(table) === 'always') {
				rows = null;
			}
		} else if (!rows && child.is(child.ELEMENT_NODE) && child.matches('tr')) {
			rows = [];
			groups.push({ tagName: 'tbody', holder: table, nodes: rows, tellsNodes: tellsRenderedChildren(table) });
		}
		rows?.push(child);
	}
	return groups;
}

function isRowGroup(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: ChildNode<boolean>,
): node is Element<boolean> {
	return node.is(node.ELEMENT_NODE) && node.matches(ROW_GROUPS);
}

/**
 * Runs the spec's *algorithm for processing rows* over one row group.
 *
 * Two rows of different branches of a condition are never in one table, so what occupies a row is read in one of the
 * renders that have it ({@link findSpansFromAbove}). The cells of a row are read from the left as far as every render has
 * the same ({@link placeCells}).
 *
 * What may render any number of rows is taken to hold the cells that begin in them.
 *
 * @param source - What {@link readRowGroups} gives.
 * @param initialXwidth - The table's xwidth before this group is processed.
 * @returns The modelled row group and the xwidth the group grew the table to.
 */
export function processRowGroup(
	{ tagName, holder, nodes, tellsNodes }: RowGroupSource,
	initialXwidth: number,
): { readonly rowGroup: RowGroup; readonly xwidth: number } {
	const placed: Placed[] = [];
	const rows: Row[] = [];
	const cells: Element<boolean>[] = [];
	let hasOverlap = false;
	let xwidth = initialXwidth;

	for (const node of nodes) {
		const previous = placed.at(-1);
		const reach = previous?.reach ?? 1;
		if (!node.is(node.ELEMENT_NODE) || !node.matches('tr')) {
			if (isRowGroup(node)) {
				placed.push({ node, spans: null, isWithPrevious: false, reach, endsRows: true });
			} else if (mayRenderUnknownElement(node)) {
				placed.push({ node, spans: null, isWithPrevious: false, reach });
			}
			continue;
		}

		const isWithPrevious =
			!!previous?.spans &&
			previous.node.isRenderedWith(node) === 'always' &&
			node.isRenderedWith(previous.node) === 'always';
		const fromAbove = isWithPrevious ? passDown(previous.spans!) : findSpansFromAbove(node, placed);
		const row = placeCells(node, fromAbove);
		const own = [
			...row.common.filter(({ rowspan }) => rowspan > 1),
			...(row.unknownReach > 1 ? [{ x: row.commonColumns, colspan: null, rowspan: row.unknownReach }] : []),
		];

		placed.push({
			node,
			spans: { own, fromAbove },
			isWithPrevious,
			reach: Math.max(reach, ...own.map(({ rowspan }) => rowspan)),
		});
		rows.push({
			element: node,
			renders: row.renders,
			narrowest: row.narrowest,
			mostSlots: row.mostSlots,
			isEmpty: row.isEmpty,
			renderedWith: fromAbove.findLast(span => span.renderedWith)?.renderedWith ?? node,
		});
		cells.push(...findChildren(node, 'th, td'));
		hasOverlap ||= row.hasOverlap;
		for (const { anchors } of row.renders) {
			xwidth = Math.max(xwidth, ...anchors.map(({ x, colspan }) => x + colspan));
		}
	}

	const overflows = tellsNodes ? findOverflows(placed, holder) : [];
	return { rowGroup: { tagName, rows, cells, overflows, hasOverlap }, xwidth };
}

/**
 * Places the cells of a row in the slots that the cells of the rows above leave free (Steps 6 to 14).
 *
 * In which slot a cell is depends on the cells before it, so it is told up to the first place where any number of cells may
 * be, and up to the first slot of which it is not told whether a cell of a row above covers it. What the rows below are
 * read with is what every render of the row has: the cells before the first that is in another slot, or that has other
 * spans, in another branch.
 */
function placeCells(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	row: Element<boolean>,
	fromAbove: readonly Span[],
) {
	const items = readRowItems(row);
	const [first] = items;
	const commonItems = countCommonItems(items);
	const isKnown = items.length === 1 && commonItems === first!.length;
	const limit = Math.min(
		Number.POSITIVE_INFINITY,
		...fromAbove.flatMap(({ x, colspan }) => (colspan === null ? [x] : [])),
	);

	const renders = items.map<RowRender>(cells => {
		const place = cells.findIndex(({ cell }) => !cell);
		return {
			...fillSlots(cells, fromAbove),
			knownColumns:
				place === -1 ? limit : Math.min(limit, fillSlots(cells.slice(0, place), fromAbove).slots.length),
		};
	});
	const [narrowest] = renders.toSorted((one, other) => one.slots.length - other.slots.length);
	const common = renders[0]!.anchors.slice(0, commonItems).filter(({ x }) => x < limit);

	return {
		renders,
		narrowest: narrowest!,
		mostSlots: Math.max(
			...renders.map(({ slots, knownColumns }) =>
				knownColumns === Number.POSITIVE_INFINITY ? slots.length : Number.POSITIVE_INFINITY,
			),
		),
		isEmpty: isKnown && commonItems === 0,
		common,
		/** How many columns, from the left, are the same in every render. */
		commonColumns: isKnown
			? limit
			: Math.min(limit, fillSlots(first!.slice(0, commonItems), fromAbove).slots.length),
		/** The largest `rowspan` of the cells of which it is not told in which slots they are. */
		unknownReach: Math.max(1, ...items.flatMap(cells => cells.slice(common.length).map(({ rowspan }) => rowspan))),
		hasOverlap: common.some(({ x, colspan }) =>
			fromAbove.some(span => span.colspan !== null && x < span.x + span.colspan && span.x < x + colspan),
		),
	};
}

/**
 * An overlap is found in the row of the cell that is placed on a covered slot: a cell of a row above that covers a slot
 * of the rows below covers the one of this row as well.
 */
function fillSlots(items: readonly RowItem[], fromAbove: readonly Span[]) {
	const slots: (CellType | undefined)[] = [];
	for (const { x, colspan } of fromAbove) {
		for (let column = x; column < x + (colspan ?? 0); column++) {
			slots[column] = '↓';
		}
	}
	const anchors: Anchor[] = [];
	let xcurrent = 0;
	for (const { cell, colspan, rowspan } of items) {
		if (!cell) {
			continue;
		}
		while (slots[xcurrent]) {
			xcurrent += 1;
		}
		anchors.push({ cell, x: xcurrent, colspan, rowspan });
		for (let column = xcurrent; column < xcurrent + colspan; column++) {
			const type = column > xcurrent ? '→' : colspan > 1 || rowspan > 1 ? '◎' : '●';
			slots[column] = slots[column] ? 'x' : type;
		}
		xcurrent += colspan;
	}
	// A slot that is covered after a free one is not in the row
	const end = slots.findIndex(slot => !slot);
	return { anchors, slots: (end === -1 ? slots : slots.slice(0, end)) as CellType[] };
}

/**
 * What spans a row, given the spans of the row right above it, which is rendered with it in any case.
 *
 * It is what {@link findSpansFromAbove} finds, without a walk through the rows above: a table is not written with many
 * rows in conditions, but a rendered one may have thousands.
 */
function passDown({ own, fromAbove }: NonNullable<Placed['spans']>): readonly Span[] {
	return [...own, ...fromAbove].flatMap(span => (span.rowspan > 1 ? [{ ...span, rowspan: span.rowspan - 1 }] : []));
}

/**
 * Finds what of the rows above spans a row.
 *
 * What is written in a condition or a loop is taken as rendered, once, so the rows above are those of one render that has
 * the row. A row of another branch than one below it is left out, and so is one of an independent condition, as it is not
 * told whether the two are rendered together. What may be there any number of times, or not at all, makes the distance to
 * the rows above it unknown.
 *
 * @param row - A row.
 * @param above - What is above it in its group, from the top.
 * @returns The spans, from the nearest row to the farthest.
 */
function findSpansFromAbove(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	row: Element<boolean>,
	above: readonly Placed[],
): readonly Span[] {
	const found: Span[] = [];
	const repeated: Element<boolean>[] = [];
	/** The row that is not rendered without the others that are taken as rendered. */
	let innermost = row;
	/** How many rows there are between, in the render that is read and in every render. */
	let distance = 0;
	let leastDistance = 0;
	let isDistanceKnown = true;

	for (let i = above.length - 1; i >= 0; i--) {
		const { node, spans, reach, endsRows } = above[i]!;
		if (reach <= leastDistance + 1) {
			break;
		}
		const relation = node.isRenderedWith(innermost);
		if (relation === 'never') {
			const mostRows = Math.max(0, ...(spans?.own ?? []).map(({ rowspan }) => rowspan)) - leastDistance - 1;
			if (mostRows > 0 && node.isRenderedWith(row) !== 'never') {
				found.push(onlyWith(innermost, mostRows));
			}
			continue;
		}
		if (endsRows && relation === 'always') {
			break;
		}
		if (!spans || !node.is(node.ELEMENT_NODE)) {
			isDistanceKnown = false;
			continue;
		}
		const isRendered = relation === 'always' || innermost.isRenderedWith(node) === 'always';
		if (isRendered && relation === 'maybe') {
			innermost = node;
		}

		const isPlaceKnown = isDistanceKnown && !repeated.some(other => mayBeRepeatedWith(other, node));
		for (const { x, colspan, rowspan } of spans.own) {
			const mostRows = rowspan - leastDistance - 1;
			const rows = rowspan - distance - 1;
			if (mostRows <= 0) {
				continue;
			}
			if (!isRendered || (rows > 0 && !isPlaceKnown && rowspan !== Number.POSITIVE_INFINITY)) {
				found.push({ x, colspan: null, rowspan: mostRows });
				continue;
			}
			if (rows > 0) {
				found.push({ x, colspan, rowspan: rows });
			}
			if (innermost !== row) {
				found.push(onlyWith(innermost, mostRows));
			}
		}

		if (!isRendered) {
			isDistanceKnown = false;
			continue;
		}
		distance += 1;
		if (node.isRenderedWith(row) === 'always') {
			leastDistance += 1;
		}
		if (mayBeRepeatedWith(node, row)) {
			repeated.push(node);
		}
	}
	return found;
}

/** The cells for whose `rowspan` the rows below are too few, those that may be left out included. */
function findOverflows(
	placed: readonly Placed[],
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	holder: Element<boolean>,
): readonly Element<boolean>[] {
	if ((placed.at(-1)?.reach ?? 1) === 1) {
		return [];
	}
	const mostRowsBelow = countMostRowsBelow(placed);
	return placed.flatMap(({ node, spans }, i) => {
		if (!spans || !node.is(node.ELEMENT_NODE)) {
			return [];
		}
		return findChildren(node, 'th, td').filter(cell => {
			const rowspan = parseRowspan(cell.getAttribute('rowspan'));
			return (
				rowspan !== Number.POSITIVE_INFINITY &&
				rowspan > 1 + mostRowsBelow[i]! &&
				// One that not every repetition of the row has (`<td v-if="i === 0">`) may cover the other repetitions
				(cell.isRenderedWith(node) === 'always' || !mayBeRepeatedWith(node, holder))
			);
		});
	});
}

/**
 * Counts the rows that may be below each row in its group, in the render that has the most: of two branches of a condition,
 * the one with more rows. It is `Infinity` where something may render any number of them.
 *
 * A row in a loop is followed by what is written after it only, the last time that the loop repeats, so the loop that the
 * row is in does not count.
 */
function countMostRowsBelow(placed: readonly Placed[]): readonly number[] {
	const counts: number[] = placed.map(() => 0);
	for (const [i, { node }] of [...placed.entries()].toReversed()) {
		for (let j = i + 1; j < placed.length; j++) {
			const below = placed[j]!;
			const relation = j === i + 1 && below.isWithPrevious ? 'always' : below.node.isRenderedWith(node);
			if (relation === 'never') {
				continue;
			}
			if (!below.endsRows) {
				const isRow = !!below.spans && !mayBeRepeatedWith(below.node, node);
				counts[i] = Math.max(counts[i]!, isRow ? 1 + counts[j]! : Number.POSITIVE_INFINITY);
			}
			if (relation === 'always' || counts[i] === Number.POSITIVE_INFINITY) {
				break;
			}
		}
	}
	return counts;
}
