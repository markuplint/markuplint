import { createRule } from '@markuplint/ml-core';

import { checkGrids } from '../table-row-column-alignment/check-grids.js';
import { readCells } from '../table-row-column-alignment/unknown-cells.js';
import { hasUnknownSpan } from '../table-row-column-alignment/unknown-span.js';
import { noTranslate } from '../no-translate.js';

import meta from './meta.js';

/**
 * HTML LS [§4.9.12.1 *Forming a table*](https://html.spec.whatwg.org/multipage/tables.html#forming-a-table)
 * Step 14 table model error: two cells anchored so that a slot is covered twice.
 *
 * Split from the original `table-row-column-alignment` rule. This is the one check the sibling
 * splits (`no-table-span-overflow`, `no-empty-table-track`, `consistent-table-row-length`) all
 * skip a table for: once two cells claim the same slot, every column and width derived from the
 * grid model is speculative, so reporting them would bury the one error the author has to fix
 * first. A table with a cell whose span the markup does not tell (`hasUnknownSpan`) is not judged.
 */
export default createRule<boolean>({
	meta,
	verify({ document, report, t }) {
		const tables = document.deepQuerySelectorAll('table');

		for (const table of tables) {
			if (table.rule.disabled) {
				continue;
			}

			const overlappedRows = checkGrids(table, grid =>
				// The grid reads every span as it is written, and the cells of every branch when there are too many ways
				grid.getAnchors().some(anchor => hasUnknownSpan(anchor.cell)) ||
				grid.getRows().some(row => {
					const { written, max } = readCells(row);
					return written > max;
				})
					? []
					: grid
							.getRows()
							.filter(row => row.slots.includes('x'))
							.map(({ element }) => ({ of: element, violation: element })),
			);

			if (overlappedRows.length > 0) {
				report({
					scope: table,
					message: t(
						//
						'{0} are causing {1}',
						t(['rowspan', 'colspan'].map(noTranslate), true),
						'cell overlap',
					),
				});
			}
		}
	},
});
