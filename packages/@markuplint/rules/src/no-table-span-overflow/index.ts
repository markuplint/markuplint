import { createRule } from '@markuplint/ml-core';

import { getReportScope, isAttrUnknown } from '../helpers.js';
import { getReportedAttr, selectContentOwners } from '../rendered-children.js';
import { getGrid } from '../table-row-column-alignment/grid.js';

import meta from './meta.js';

/**
 * HTML LS §4.9.12 ("A cell cannot cover slots that are from two or more row groups."): a cell
 * whose `rowspan` reaches past the last row of its `<thead>` / `<tbody>` / `<tfoot>` is clipped
 * to the row group by the *ending a row group* algorithm, which is itself the table model error
 * this rule reports.
 *
 * Split from the original `table-row-column-alignment` rule. Skips a table that
 * `no-table-cell-overlap` already reports on — once two cells claim the same slot, the grid
 * model's row groups are no longer reliable. Where a component, an expression or a loop may render any number of rows
 * below the cell, there may be enough of them.
 */
export default createRule<boolean>({
	meta,
	verify({ document, report, t }) {
		for (const table of selectContentOwners(document, 'table')) {
			const grid = getGrid(table);

			if (grid.hasOverlapped()) {
				continue;
			}

			for (const rowGroup of grid.rowGroups) {
				for (const overflow of rowGroup.overflows) {
					const rowSpan = overflow.getAttributeNode('rowspan');
					// A value that is not known (a prop that the component may take for itself, one that a spread
					// after it may override) may not reach past the row group
					if (!rowSpan || isAttrUnknown(rowSpan)) {
						continue;
					}
					const scope = getReportScope(getReportedAttr(rowSpan), table);
					if (!scope) {
						continue;
					}
					report({
						...scope,
						message: t('Exceeds the number of available {0}', 'rows'),
					});
				}
			}
		}
	},
});
