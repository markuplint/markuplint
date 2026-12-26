import type { ChildNode, Element, RenderedPart } from '@markuplint/ml-core';

import { getRenderedParts } from '@markuplint/ml-core';

import { mayRenderUnknownElement } from '../helpers.js';
import { tellsRenderedChildren } from '../rendered-children.js';

import { parseColspan, parseRowspan } from './parse-span.js';

/** A cell of a row, or a place in it where any number of cells may be. */
export type RowItem = {
	/** `null` for a place. */
	readonly cell: Element<boolean> | null;
	/** The cells of other branches that are in the place of the cell, in a render that is the same but for them. */
	readonly alternatives: readonly Element<boolean>[];
	readonly colspan: number;
	/** The clamped `rowspan`, `Infinity` for a downward-growing cell. The largest that a cell in the place may have. */
	readonly rowspan: number;
};

const UNKNOWN: RowItem = { cell: null, alternatives: [], colspan: 0, rowspan: Number.POSITIVE_INFINITY };

/**
 * How many renders of a row are told apart. Branches that render cells with the same spans are one, so a row reaches it
 * only with many conditions in it, whose cells differ. What is after them is not told, then.
 */
const MAX_RENDERS = 64;

/**
 * Reads the cells of a row from the left, in each way that a render has them: with one branch of each condition. Two that
 * have cells with the same spans are one, with the cells of the first and, beside them, those of the other.
 *
 * @param row - A `<tr>` element.
 * @returns The cells of each, one at least.
 */
export function readRowItems(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	row: Element<boolean>,
): readonly (readonly RowItem[])[] {
	const renders = readParts(getRenderedParts(row));
	return tellsRenderedChildren(row) ? renders : renders.map(items => [UNKNOWN, ...items]);
}

/**
 * Counts the items that every render of a row has at its left.
 *
 * @param renders - What {@link readRowItems} gives.
 * @returns The number of cells, before a place where any number may be.
 */
export function countCommonItems([first, ...others]: readonly (readonly RowItem[])[]): number {
	const end = first?.findIndex(
		(item, i) =>
			!item.cell ||
			others.some(
				items => !items[i]?.cell || items[i].colspan !== item.colspan || items[i].rowspan !== item.rowspan,
			),
	);
	return end === undefined || end === -1 ? (first?.length ?? 0) : end;
}

function readParts(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	parts: readonly RenderedPart<boolean>[],
): readonly (readonly RowItem[])[] {
	let renders: RowItem[][] = [[]];
	for (const part of parts) {
		if ('branches' in part) {
			const choices = part.branches.flatMap(branch => readParts(branch));
			renders = combine(renders, part.isExhaustive ? choices : [...choices, []]);
			continue;
		}
		const item = 'node' in part ? readItem(part.node, part.isAlwaysRendered) : null;
		if (item) {
			for (const items of renders) {
				items.push(item);
			}
		}
	}
	return renders;
}

function readItem(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: ChildNode<boolean>,
	isAlwaysRendered: boolean,
): RowItem | null {
	if (!node.is(node.ELEMENT_NODE) || !node.matches('th, td')) {
		return mayRenderUnknownElement(node) ? UNKNOWN : null;
	}
	return {
		cell: isAlwaysRendered ? node : null,
		alternatives: [],
		colspan: parseColspan(node.getAttribute('colspan')),
		rowspan: parseRowspan(node.getAttribute('rowspan')),
	};
}

function combine(renders: readonly (readonly RowItem[])[], choices: readonly (readonly RowItem[])[]): RowItem[][] {
	if (renders.length * choices.length > MAX_RENDERS) {
		const rowspan = Math.max(1, ...choices.flat().map(item => item.rowspan));
		return renders.map(items => [...items, { cell: null, alternatives: [], colspan: 0, rowspan }]);
	}
	const combined = new Map<string, RowItem[]>();
	for (const items of renders) {
		for (const choice of choices) {
			const all = [...items, ...choice];
			const spans = all.map(({ cell, colspan, rowspan }) => `${cell ? colspan : '*'}x${rowspan}`).join(' ');
			const same = combined.get(spans);
			combined.set(spans, same ? same.map((item, i) => join(item, all[i]!)) : all);
		}
	}
	return [...combined.values()];
}

function join(item: RowItem, other: RowItem): RowItem {
	const cells = [item, other].flatMap(({ cell, alternatives }) => (cell ? [cell, ...alternatives] : []));
	return { ...item, alternatives: [...new Set(cells)].filter(cell => cell !== item.cell) };
}
