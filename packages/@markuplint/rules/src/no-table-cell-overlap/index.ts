import { createRule } from '@markuplint/ml-core';

import { getReportedNode, selectContentOwners } from '../rendered-children.js';
import { getGrid } from '../table-row-column-alignment/grid.js';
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
		for (const table of selectContentOwners(document, 'table')) {
			if (table.rule.disabled) {
				continue;
			}

			const grid = getGrid(table);

			// The grid reads every span as it is written
			if (grid.getCells().some(cell => hasUnknownSpan(cell))) {
				continue;
			}

			if (grid.hasOverlapped()) {
				report({
					scope: getReportedNode(table),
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
