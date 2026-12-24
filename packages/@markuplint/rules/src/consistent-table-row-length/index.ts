import type { Row } from '../table-row-column-alignment/row-group.js';

import { createRule } from '@markuplint/ml-core';

import { getReportScope } from '../helpers.js';
import { getReportedNode, getReportedAttr, selectContentOwners } from '../rendered-children.js';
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
 * (`hasUnknownSpan`) makes the width of every row it reaches unknown.
 *
 * A row whose width depends on the render (a condition or a loop may leave out or repeat a cell of it, or a component or
 * an expression renders cells that the markup does not tell) does not decide the base. It is reported when it is too wide
 * with the fewest columns that it may have, or too narrow with the most. So are the rows that such a cell may span. A row
 * is not compared with one of another branch of a condition.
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
				const baseColLength = row.isEmpty ? null : grid.getExpectedColLength(row);

				if (baseColLength === null) {
					continue;
				}

				const colLength = row.narrowest.slots.length;
				const violation =
					colLength > baseColLength
						? getExtraColumns(row, baseColLength)
						: row.mostSlots < baseColLength
							? { at: getReportedNode(row.element), missing: baseColLength - row.mostSlots }
							: null;
				const scope = violation && getReportScope(violation.at, table);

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
 * goes past the last column. It is the row when that is a cell that a render may leave out: the row is too wide in every
 * render, whichever cells it has.
 *
 * @param row - The row
 * @param baseColLength - The number of columns that it should have
 */
function getExtraColumns({ element, narrowest: { anchors, slots } }: Row, baseColLength: number) {
	const cells = anchors.map(({ cell }) => cell);
	const index = getIndexes(slots).slice(baseColLength)[0];
	const extra = slots.length - baseColLength;
	// Where no cell begins in the first extra column, it is in a spanned cell, so the `colspan` is the culprit
	const culprit =
		index == null
			? cells.findLast(cell => (parseNonNegativeInteger(cell.getAttribute('colspan')) ?? 1) > 1)
			: cells[index];

	if (!culprit) {
		return null;
	}
	if (culprit.isRenderedWith(element) !== 'always') {
		return { at: getReportedNode(element), extra };
	}
	const colspan = index == null ? culprit.getAttributeNode('colspan') : null;
	return colspan ? { at: getReportedAttr(colspan) } : { at: getReportedNode(culprit), extra };
}
