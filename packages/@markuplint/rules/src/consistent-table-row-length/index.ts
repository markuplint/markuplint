import type { Row } from '../table-row-column-alignment/grid.js';

import { createRule } from '@markuplint/ml-core';

import { getReportScope } from '../helpers.js';
import { findChildren } from '../table-row-column-alignment/find-children.js';
import { checkGrids } from '../table-row-column-alignment/check-grids.js';
import { getIndexes } from '../table-row-column-alignment/grid.js';
import { readCells } from '../table-row-column-alignment/unknown-cells.js';
import { hasUnknownSpan } from '../table-row-column-alignment/unknown-span.js';

import meta from './meta.js';
import { parseNonNegativeInteger } from '@markuplint/ml-spec';

/**
 * Flags rows whose width disagrees with the table's base column count.
 *
 * Unlike the sibling splits of `table-row-column-alignment`, this is not a table model error:
 * HTML LS §4.9.12.1 Step 7 grows `xwidth` to fit a wider row, and a narrower row is only a table
 * model error where {@link import('../no-empty-table-track/index.js')} already catches it (a
 * column no cell ever anchors to). A ragged table is nevertheless almost always a mistake, which
 * is why this check exists and why it stays a `warning` rather than the `error` of its siblings.
 *
 * Skips a table that `no-table-cell-overlap` already reports on — once two cells claim the same
 * slot, row widths derived from the grid model are no longer reliable.
 *
 * Skips a table whose width the markup does not tell, too: a cell whose `colspan` or `rowspan` is known only
 * when it is rendered, is a prop that a component may take for itself, or may be set or overridden by a spread
 * (`hasUnknownSpan`) makes the width of every row it reaches unknown.
 *
 * A row may have cells that the markup does not tell: cells in a branch of a conditional (`{#if}`, `v-if`), in a loop, or
 * that a component or an expression renders (`readCells`). Such a row does not declare how many columns the others need,
 * and is reported only when it has too few or too many whatever is rendered.
 */
export default createRule<boolean>({
	meta,
	defaultSeverity: 'warning',
	verify({ document, report, t }) {
		const tables = document.deepQuerySelectorAll('table');

		for (const table of tables) {
			const violations = checkGrids(table, grid => {
				if (grid.hasOverlapped() || grid.getAnchors().some(anchor => hasUnknownSpan(anchor.cell))) {
					return [];
				}

				const cellsOf = new Map(grid.getRows().map(row => [row, readCells(row.element)]));
				if ([...cellsOf.values()].some(cells => cells.mayReachBelow)) {
					return [];
				}

				/** The least and the greatest width of a row: its own cells, and those of the rows above that reach into it */
				const widthOf = (row: Row) => {
					const { written, min, max } = cellsOf.get(row)!;
					const fromAbove = row.slots.length - written;
					return { min: fromAbove + min, max: fromAbove + max };
				};

				const baseColLength = grid.getBaseColLength(row => {
					const { min, max } = widthOf(row);
					return min === max ? min : null;
				});

				if (baseColLength === null) {
					return [];
				}

				return grid
					.getRows()
					.filter(row => cellsOf.get(row)!.max > 0)
					.flatMap(row => {
						const { min, max } = widthOf(row);
						const violation =
							min > baseColLength
								? getExtraColumns(row, min, baseColLength)
								: max < baseColLength
									? { at: row.element, missing: baseColLength - max }
									: null;
						return violation ? [{ of: row.element, violation }] : [];
					});
			});

			for (const violation of violations) {
				const scope = getReportScope(violation.at, table);
				if (!scope) {
					continue;
				}

				if ('missing' in violation) {
					report({
						...scope,
						message: t(
							'{0} missing {1} in {2}',
							t(`${violation.missing}`),
							t(violation.missing === 1 ? 'column' : 'columns'),
							t('a {0}', t('row')),
						),
					});
				} else if ('extra' in violation) {
					report({
						...scope,
						message: t(
							'{0} extra {1} in {2}',
							t(`${violation.extra}`),
							t(violation.extra === 1 ? 'column' : 'columns'),
							t('a {0}', t('row')),
						),
					});
				} else {
					report({ ...scope, message: t('Exceeds the number of available {0}', 'columns') });
				}
			}
		}
	},
});

/**
 * What a row that is too wide is reported for: the cell that the first extra column begins with, or the `colspan` that
 * goes past the last column.
 *
 * @param row - The row
 * @param width - The least number of columns that it has
 * @param baseColLength - The number of columns that it should have
 */
function getExtraColumns(row: Row, width: number, baseColLength: number) {
	const cells = findChildren(row.element, 'th, td');
	const index = getIndexes(row.slots).slice(baseColLength)[0];
	// The cells of a conditional block are not among those that are read
	const unexpected = row.slots.length <= baseColLength ? row.element : index == null ? null : cells[index];

	if (unexpected) {
		return { at: unexpected, extra: width - baseColLength };
	}

	// The overshoot starts inside a spanned cell, so the `colspan` is the culprit.
	const spanStart = cells.findLast(cell => (parseNonNegativeInteger(cell.getAttribute('colspan')) ?? 1) > 1);
	const colSpan = spanStart?.getAttributeNode('colspan');
	return colSpan ? { at: colSpan } : null;
}
