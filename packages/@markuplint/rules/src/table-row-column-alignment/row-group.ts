import type { RowItem } from './row-items.js';
import type { CellType } from './types.js';
import type { ChildNode, Element } from '@markuplint/ml-core';

import { mayBeRepeatedWith } from '@markuplint/ml-core';

import { mayRenderUnknownElement } from '../helpers.js';
import { getUnmovedChildrenOfEveryBranch, tellsRenderedChildren } from '../rendered-children.js';

import { findChildren } from './find-children.js';
import { parseRowspan } from './parse-span.js';
import { countCommonItems, readRowItems } from './row-items.js';

/** The elements that are a row group. */
export const ROW_GROUPS = 'thead, tbody, tfoot';

/** A `<th>` / `<td>` anchored to a slot, together with the slots it covers. */
export type Anchor = {
	/** The cell element. */
	readonly cell: Element<boolean>;
	/** See {@link RowItem.alternatives} */
	readonly alternatives: readonly Element<boolean>[];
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
	/**
	 * The cells that such a render does not have, of those that others have in their place: in the row, or in one above it
	 * that every render has together with it.
	 */
	readonly without: ReadonlySet<Element<boolean>>;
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

/** What spans a row in one of the ways that a render has the rows above it. */
type WayAbove = Pick<RowRender, 'without'> & {
	readonly spans: readonly Span[];
};

const NONE: ReadonlySet<Element<boolean>> = new Set();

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

/**
 * In how many ways a row is read: with the cells of each render of it, below those of each render of the rows above it. A
 * row reaches it only below or with many conditions whose cells have other spans. What every render has is read then.
 */
const MAX_WAYS = 64;

/** What a row group renders: a row whose cells are placed, or something that may render any number of rows (`{rows}`). */
type Placed = {
	readonly node: ChildNode<boolean>;
	/** `null` for what is not told to be a row. */
	readonly spans: {
		/** The spans that begin in the row, as far as every render has the same. */
		readonly own: readonly Span[];
		/** Those that begin above it, as far as every render has the same. */
		readonly fromAbove: readonly Span[];
		/** What spans the next row when every render that has one of the two has the other, in each way that one has it. */
		readonly below: readonly WayAbove[];
	} | null;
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
	for (const child of getUnmovedChildrenOfEveryBranch(table)) {
		if (isRowGroup(child)) {
			groups.push({
				tagName: child.localName,
				holder: child,
				nodes: getUnmovedChildrenOfEveryBranch(child),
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
 * renders that have it ({@link findSpansFromAbove}). A row that every render has together with the one right above it is
 * read below each render of that one ({@link placeCells}).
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
		const above = isWithPrevious ? previous.spans! : null;
		const fromAbove = above ? passDown([...above.own, ...above.fromAbove]) : findSpansFromAbove(node, placed);
		const items = readRowItems(node);
		const isToldApart = !!above && above.below.length * items.length <= MAX_WAYS;
		const row = placeCells(items, isToldApart ? above.below : [{ spans: fromAbove, without: NONE }]);

		placed.push({
			node,
			spans: { own: row.own, fromAbove, below: row.below },
			isWithPrevious,
			reach: Math.max(reach, ...row.own.map(({ rowspan }) => rowspan)),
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
 * The next row is read below each way that the cells are placed in, when the two are always rendered together. Any other
 * row below is read with what every render of this one has: the cells before the first that is in another slot, or that
 * has other spans, in another branch.
 *
 * @param items - The cells of the row, in each way that a render has them.
 * @param waysAbove - What spans the row, in each way that a render has it. One at least.
 */
function placeCells(items: readonly (readonly RowItem[])[], waysAbove: readonly WayAbove[]) {
	const missing = findMissingCells(items);
	const ways = waysAbove.flatMap(({ spans, without }) =>
		items.map(
			(cells, i) => new PlacedCells(cells, spans, missing[i]!.size > 0 ? without.union(missing[i]!) : without),
		),
	);
	const [first] = ways;
	const [narrowest] = ways.toSorted((one, other) => one.slots.length - other.slots.length);
	const commonItems = countCommonItems(items);
	const end = first!.known.findIndex(({ x }, i) => i >= commonItems || ways.some(({ known }) => known[i]?.x !== x));
	const common = end === -1 ? first!.known.length : end;

	return {
		renders: ways,
		narrowest: narrowest!,
		mostSlots: Math.max(
			...ways.map(({ slots, knownColumns }) =>
				knownColumns === Number.POSITIVE_INFINITY ? slots.length : Number.POSITIVE_INFINITY,
			),
		),
		isEmpty: items.length === 1 && items[0]!.length === 0,
		own: joinSpans(ways.map(way => way.getSpans(ways.length === 1 ? way.known.length : common))),
		below: distinguish(
			ways.map(way => ({
				spans: passDown([...way.getSpans(way.known.length), ...way.fromAbove]),
				without: way.without,
			})),
		),
		hasOverlap: ways.every(way => way.hasOverlap()),
	};
}

/** Finds for each render of a row the cells that only the others have. */
function findMissingCells(items: readonly (readonly RowItem[])[]): readonly ReadonlySet<Element<boolean>>[] {
	if (items.length === 1) {
		return [NONE];
	}
	const written = items.map(
		cells => new Set(cells.flatMap(({ cell, alternatives }) => (cell ? [cell, ...alternatives] : alternatives))),
	);
	const all = new Set(written.flatMap(cells => [...cells]));
	return written.map(cells => all.difference(cells));
}

/**
 * The cells of one render of a row, placed below what spans it in one render.
 *
 * In which slot a cell is depends on the cells before it, so it is told up to the first place where any number of cells may
 * be, and up to the first slot of which it is not told whether a cell of a row above covers it.
 */
class PlacedCells implements RowRender {
	readonly anchors: readonly Anchor[];
	readonly fromAbove: readonly Span[];
	/** The anchors of which it is told in which slots they are: the first ones */
	readonly known: readonly Anchor[];
	readonly knownColumns: number;
	readonly slots: readonly CellType[];
	readonly without: ReadonlySet<Element<boolean>>;
	readonly #items: readonly RowItem[];

	constructor(items: readonly RowItem[], fromAbove: readonly Span[], without: ReadonlySet<Element<boolean>>) {
		const { anchors, slots } = fillSlots(items, fromAbove);
		const place = items.findIndex(({ cell }) => !cell);
		this.#items = items;
		this.fromAbove = fromAbove;
		this.without = without;
		this.anchors = anchors;
		this.slots = slots;
		this.knownColumns = Math.min(
			place === -1 ? Number.POSITIVE_INFINITY : this.#countColumns(place),
			...fromAbove.flatMap(({ x, colspan }) => (colspan === null ? [x] : [])),
		);
		this.known = anchors.filter(({ x }) => x < this.knownColumns);
	}

	/**
	 * @param count - The number of cells that are told, from the left
	 * @returns The spans that begin in the row: those of these cells, and what is not told of the others
	 */
	getSpans(count: number): readonly Span[] {
		const reach = Math.max(1, ...this.#items.slice(count).map(({ rowspan }) => rowspan));
		const spans: Span[] = this.known.slice(0, count).filter(({ rowspan }) => rowspan > 1);
		return reach === 1
			? spans
			: [...spans, { x: Math.min(this.knownColumns, this.#countColumns(count)), colspan: null, rowspan: reach }];
	}

	hasOverlap() {
		return this.known.some(({ x, colspan }) =>
			this.fromAbove.some(span => span.colspan !== null && x < span.x + span.colspan && span.x < x + colspan),
		);
	}

	/** The number of columns that the first cells and what spans the row occupy, from the left */
	#countColumns(count: number) {
		return fillSlots(this.#items.slice(0, count), this.fromAbove).slots.length;
	}
}

/**
 * What begins in a row in every render of it, given what does in each. What is told of the cells is the same in each: it is
 * of those before the first that differs.
 */
function joinSpans([first, ...others]: readonly (readonly Span[])[]): readonly Span[] {
	const unknown = [first!, ...others].flatMap(spans => spans.filter(({ colspan }) => colspan === null));
	return [
		...first!.filter(({ colspan }) => colspan !== null),
		...(unknown.length > 0
			? [
					{
						x: Math.min(...unknown.map(({ x }) => x)),
						colspan: null,
						rowspan: Math.max(...unknown.map(({ rowspan }) => rowspan)),
					},
				]
			: []),
	];
}

/** Makes one of the ways in which the same slots are occupied for as many rows. It is without the cells that none has. */
function distinguish(ways: readonly WayAbove[]): readonly WayAbove[] {
	if (ways.length === 1) {
		return ways;
	}
	const distinct = new Map<string, WayAbove>();
	for (const way of ways) {
		const key = way.spans.map(({ x, colspan, rowspan }) => `${x} ${colspan} ${rowspan}`).join(',');
		const same = distinct.get(key);
		distinct.set(key, same ? { ...same, without: same.without.intersection(way.without) } : way);
	}
	return [...distinct.values()];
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
	for (const { cell, alternatives, colspan, rowspan } of items) {
		if (!cell) {
			continue;
		}
		while (slots[xcurrent]) {
			xcurrent += 1;
		}
		anchors.push({ cell, alternatives, x: xcurrent, colspan, rowspan });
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
 * What spans a row, given what begins in or spans the row right above it, which is rendered with it in any case.
 *
 * It is what {@link findSpansFromAbove} finds, without a walk through the rows above: a table is not written with many
 * rows in conditions, but a rendered one may have thousands. So what one row does not tell takes the place of what those
 * above it do not, where it reaches as far.
 */
function passDown(spans: readonly Span[]): readonly Span[] {
	const below: Span[] = [];
	for (const { rowspan, ...span } of spans) {
		const isTold =
			span.colspan === null &&
			below.some(other => other.colspan === null && other.x <= span.x && other.rowspan >= rowspan - 1);
		if (rowspan > 1 && !isTold) {
			below.push({ ...span, rowspan: rowspan - 1 });
		}
	}
	return below;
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
