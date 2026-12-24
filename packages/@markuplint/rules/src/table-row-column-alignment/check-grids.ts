import type { RowGroupSource, RowSource } from './grid.js';
import type { ChildNode, Element } from '@markuplint/ml-core';

import { filterElements } from './find-children.js';
import { Grid } from './grid.js';

/**
 * How many ways to render the rows and the cells a table is read in at most. The choices of the row groups and of the rows
 * multiply.
 */
const MAX_GRIDS = 64;

/** What a rule finds in one grid of a table. */
export type Finding<V> = {
	/** What it is about: a row, a cell, or the markup of the columns. */
	readonly of: Element<boolean>;
	/** What the rule makes of it. */
	readonly violation: V;
};

/**
 * Checks a table in each way that its rows are rendered: `<tr v-if>` and `<tr v-else>` are never in one table, and
 * neither are the two of `{a ? <tr /> : <tr />}`, so the spans of one do not reach the other. The same goes for the cells
 * of a row.
 *
 * The same condition may be written twice (`v-if="a"` on two rows), and the markup does not tell it, so that a grid may
 * be one that is never rendered. What is found is given only when it is found in every grid that has the row or the
 * cell. A table with more ways than {@link MAX_GRIDS} for its rows is not checked. When it is the cells that make them too
 * many, the ones of every branch are in the grid, side by side, and `readCells` tells of such a row.
 *
 * @template V - What the rule makes of a finding
 * @param table - A `table` element
 * @param check - Gives what the rule finds in a grid
 * @returns What it finds in every grid, in the order of the first one
 */
export function checkGrids<V>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	table: Element<boolean>,
	check: (grid: Grid) => readonly Finding<V>[],
): V[] {
	const checked = readRowGroups(table).map(rowGroups => {
		const grid = new Grid(table, rowGroups);
		const findings = check(grid);
		return { grid, findings, found: new Set(findings.map(({ of }) => of)) };
	});
	const seen = new Set<Element<boolean>>();
	const violations: V[] = [];
	for (const { findings, found } of checked) {
		violations.push(
			...findings
				.filter(({ of }) => !seen.has(of) && checked.every(other => other.found.has(of) || !other.grid.has(of)))
				.map(({ violation }) => violation),
		);
		for (const of of found) {
			seen.add(of);
		}
	}
	return violations;
}

/**
 * The row groups and their rows, in each way that they are rendered. There is none for a table with too many.
 */
function readRowGroups(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	table: Element<boolean>,
): readonly (readonly RowGroupSource[])[] {
	const all: RowGroupSource[][] = [];
	for (const nodes of table.alternativeChildNodes()) {
		let patterns: RowGroupSource[][] = [[]];
		const children = filterElements(nodes, 'thead, tbody, tfoot, tr');
		for (const [index, element] of children.entries()) {
			if (!element.matches('tr')) {
				const choices = element.alternativeChildNodes().map(childNodes => readRows(childNodes));
				patterns = patterns.flatMap(pattern => choices.map(rows => [...pattern, { element, rows }]));
			} else if (!children[index - 1]?.matches('tr')) {
				const end = children.findIndex((child, i) => i > index && !child.matches('tr'));
				const rows = readRows(children.slice(index, end === -1 ? undefined : end));
				patterns = patterns.map(pattern => [...pattern, { element: table, rows }]);
			}
			if (patterns.length > MAX_GRIDS) {
				return [];
			}
		}
		all.push(...patterns);
	}
	return all.length > MAX_GRIDS ? [] : (readCellChoices(all) ?? all);
}

function readRows(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	nodes: Iterable<ChildNode<boolean>>,
): RowSource[] {
	return filterElements(nodes, 'tr').map(element => ({ element, nodes: [...element.childNodes] }));
}

/**
 * @param patterns - The row groups, in each way that their rows are rendered
 * @returns The same in each way that the cells of the rows are rendered as well, or `null` when they are too many
 */
function readCellChoices(patterns: readonly (readonly RowGroupSource[])[]): RowGroupSource[][] | null {
	const all: RowGroupSource[][] = [];
	for (const groups of patterns) {
		const choices = groups.map(({ element, rows }) => ({
			element,
			rows: rows.map(row =>
				row.element
					.alternativeChildNodes()
					.map((nodes): RowSource => ({ element: row.element, nodes: [...nodes] })),
			),
		}));
		if (all.length + countCombinations(choices.flatMap(({ rows }) => rows)) > MAX_GRIDS) {
			return null;
		}
		all.push(
			...combine(choices.map(({ element, rows }) => combine(rows).map(chosen => ({ element, rows: chosen })))),
		);
	}
	return all;
}

function countCombinations(lists: readonly (readonly unknown[])[]) {
	return lists.reduce((count, { length }) => count * length, 1);
}

/**
 * @template T - What is chosen
 * @param lists - The choices for each place
 * @returns Each combination of one of each list
 */
function combine<T>(lists: readonly (readonly T[])[]): T[][] {
	return Array.from({ length: countCombinations(lists) }, (_, index) => {
		let rest = index;
		return lists.map(list => {
			const chosen = list[rest % list.length]!;
			rest = Math.floor(rest / list.length);
			return chosen;
		});
	});
}
