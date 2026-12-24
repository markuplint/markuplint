import type { RowGroupSource } from './grid.js';
import type { ChildNode, Element } from '@markuplint/ml-core';

import { Grid } from './grid.js';

/**
 * How many ways to render the rows a table is read in at most. The choices of the row groups multiply.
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
 * neither are the two of `{a ? <tr /> : <tr />}`, so the spans of one do not reach the other.
 *
 * The same condition may be written twice (`v-if="a"` on two rows), and the markup does not tell it, so that a grid may
 * be one that is never rendered. What is found is given only when it is found in every grid that has the row or the
 * cell. A table with more ways than {@link MAX_GRIDS} is not checked.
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
		for (const element of filterElements(nodes, 'thead, tbody, tfoot')) {
			const choices = element.alternativeChildNodes().map(children => filterElements(children, 'tr'));
			patterns = patterns.flatMap(pattern => choices.map(rows => [...pattern, { element, rows }]));
			if (patterns.length > MAX_GRIDS) {
				return [];
			}
		}
		all.push(...patterns);
	}
	return all.length > MAX_GRIDS ? [] : all;
}

function filterElements(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	nodes: Iterable<ChildNode<boolean>>,
	selector: string,
): Element<boolean>[] {
	return [...nodes].filter((node): node is Element<boolean> => node.is(node.ELEMENT_NODE) && node.matches(selector));
}
