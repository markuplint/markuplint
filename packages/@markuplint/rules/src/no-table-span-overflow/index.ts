import { createRule } from '@markuplint/ml-core';

import { getReportScope, isAttrUnknown } from '../helpers.js';
import { checkGrids } from '../table-row-column-alignment/check-grids.js';
import { getMostRowsAfter } from '../table-row-column-alignment/unknown-cells.js';

import meta from './meta.js';

/**
 * HTML LS §4.9.12 ("A cell cannot cover slots that are from two or more row groups."): a cell
 * whose `rowspan` reaches past the last row of its `<thead>` / `<tbody>` / `<tfoot>` is clipped
 * to the row group by the *ending a row group* algorithm, which is itself the table model error
 * this rule reports.
 *
 * Split from the original `table-row-column-alignment` rule. Skips a table that
 * `no-table-cell-overlap` already reports on — once two cells claim the same slot, the grid
 * model's row groups are no longer reliable. A cell may cover the rows that the markup shows in the branches after it, and
 * is not judged when code may render any number of rows there (`getMostRowsAfter`).
 */
export default createRule<boolean>({
	meta,
	verify({ document, report, t }) {
		const tables = document.deepQuerySelectorAll('table');

		for (const table of tables) {
			const violations = checkGrids(table, grid =>
				grid.hasOverlapped()
					? []
					: grid.rowGroups.flatMap(({ overflows, rows }) =>
							overflows.flatMap(({ cell, y, rowspan }) => {
								const attr = cell.getAttributeNode('rowspan');
								// A value that is not known (a prop that the component may take for itself, one that a
								// spread after it may override) may not reach past the row group
								if (
									!attr ||
									isAttrUnknown(attr) ||
									rowspan <= 1 + getMostRowsAfter(cell, rows[y]!.element)
								) {
									return [];
								}
								return [{ of: cell, violation: getReportScope(attr, table) }];
							}),
						),
			);
			for (const scope of violations) {
				if (scope) {
					report({ ...scope, message: t('Exceeds the number of available {0}', 'rows') });
				}
			}
		}
	},
});
