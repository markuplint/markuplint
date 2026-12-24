import { createRule } from '@markuplint/ml-core';

import { getReportScope, isAttrUnknown } from '../helpers.js';
import { getReportedNode, getReportedAttr, selectContentOwners } from '../rendered-children.js';
import { getGrid } from '../table-row-column-alignment/grid.js';
import { hasUnknownSpan } from '../table-row-column-alignment/unknown-span.js';

import meta from './meta.js';

/**
 * HTML LS [§4.9.12.1 *Forming a table*](https://html.spec.whatwg.org/multipage/tables.html#forming-a-table)
 * Step 20:
 *
 * > If there exists a row or column in the table containing only slots that do not have a cell anchored to them, then
 * > this is a table model error.
 *
 * Covers both a `<tr>` with no cell anchored in it and a
 * column that no cell (nor a `<col>` / `<colgroup>` it belongs to) ever anchors a cell to.
 *
 * Split from the original `table-row-column-alignment` rule. Skips a table that
 * `no-table-cell-overlap` already reports on — once two cells claim the same slot, anchors
 * derived from the grid model are no longer reliable.
 *
 * Which columns the cells begin in is not known when the markup does not tell a `colspan` or a `rowspan` of a cell
 * (`hasUnknownSpan`), or a `span` of the column markup that is written: the columns of such a table are not judged.
 * A `span` that is not written is not asked, as a wider column group adds columns that no cell begins in and takes
 * none away. A row with no cell anchored in it stays one whatever the spans are, so the rows are judged.
 *
 * What a component or an expression renders and the markup does not tell may be a cell: neither the row that has it nor
 * the columns from its place on are judged. The cells of a condition are read in each of its branches, and a column is
 * reported when no render that has the element that it is reported on has a cell that begins in it.
 */
export default createRule<boolean>({
	meta,
	verify({ document, report, t }) {
		for (const table of selectContentOwners(document, 'table')) {
			const grid = getGrid(table);

			if (grid.hasOverlapped()) {
				continue;
			}

			const columnsAreKnown =
				!grid.getCells().some(cell => hasUnknownSpan(cell)) &&
				!grid.columnMarkup.some(range => {
					const span = range.source.getAttributeNode('span');
					return !!span && isAttrUnknown(span);
				});

			for (const range of columnsAreKnown ? grid.getColumnsWithoutAnchor() : []) {
				const count = range.right - range.left;
				const colspan = range.source.getAttributeNode('colspan');
				const scope = getReportScope(colspan ? getReportedAttr(colspan) : getReportedNode(range.source), table);
				if (!scope) {
					continue;
				}
				report({
					...scope,
					message:
						count === 1
							? t('{0} {1} has no cells beginning in it', t('1'), t('column'))
							: t('{0} {1} have no cells beginning in them', t(`${count}`), t('columns')),
				});
			}

			for (const row of grid.getRows()) {
				const scope = row.isEmpty ? getReportScope(getReportedNode(row.element), table) : null;
				if (scope) {
					report({
						...scope,
						message: t('{0} {1} has no cells beginning in it', t('1'), t('row')),
					});
				}
			}
		}
	},
});
