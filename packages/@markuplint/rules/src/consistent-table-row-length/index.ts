import { createRule } from '@markuplint/ml-core';

import { getReportScope, getReportScopeOfAttr, selectContentOwners } from '../rendered-children.js';
import { getGrid, getIndexes } from '../table-row-column-alignment/grid.js';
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
 * (`hasUnknownSpan`) makes the width of every row it reaches unknown. A row with a cell that a component or an
 * expression renders and the markup does not tell, or that a condition or a loop may leave out or repeat, may be wider than
 * the cells that it has in any case, and so may the rows that such a cell may span: only an extra column of such a row is
 * reported. A row is not compared with one of another branch of a condition.
 */
export default createRule<boolean>({
	meta,
	defaultSeverity: 'warning',
	verify({ document, report, t }) {
		for (const table of selectContentOwners(document, 'table')) {
			const grid = getGrid(table);

			if (grid.hasOverlapped()) {
				continue;
			}

			if (grid.getCells().some(cell => hasUnknownSpan(cell))) {
				continue;
			}

			for (const row of grid.getRows()) {
				const { cells } = row;
				if (cells.length === 0) {
					continue;
				}

				const baseColLength = grid.getExpectedColLength(row);
				const colLength = row.slots.length;

				if (
					baseColLength === null ||
					colLength === baseColLength ||
					(row.knownColumns !== Number.POSITIVE_INFINITY && colLength < baseColLength)
				) {
					continue;
				}

				const indexes = getIndexes(row.slots);

				if (colLength > baseColLength) {
					const index = indexes.slice(baseColLength)[0];
					const unexpected = typeof index === 'number' ? cells[index] : null;

					if (!unexpected) {
						// The overshoot starts inside a spanned cell, so the `colspan` is the culprit.
						const spanStart = cells.findLast(
							cell => (parseNonNegativeInteger(cell.getAttribute('colspan')) ?? 1) > 1,
						);
						const colSpan = spanStart?.getAttributeNode('colspan');
						if (!colSpan) {
							continue;
						}
						report({
							scope: getReportScopeOfAttr(colSpan),
							message: t('Exceeds the number of available {0}', 'columns'),
						});

						continue;
					}

					const diff = colLength - baseColLength;

					report({
						scope: getReportScope(unexpected),
						message: t(
							'{0} extra {1} in {2}',
							t(`${diff}`),
							t(diff === 1 ? 'column' : 'columns'),
							t('a {0}', t('row')),
						),
					});

					continue;
				}

				const diff = baseColLength - colLength;

				report({
					scope: getReportScope(row.element),
					message: t(
						'{0} missing {1} in {2}',
						t(`${diff}`),
						t(diff === 1 ? 'column' : 'columns'),
						t('a {0}', t('row')),
					),
				});
			}
		}
	},
});
