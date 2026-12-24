import { createRule } from '@markuplint/ml-core';

import { getReportScope, isAttrUnknown } from '../helpers.js';
import { checkGrids } from '../table-row-column-alignment/check-grids.js';
import { hasUnknownColumnMarkup, mayHaveMoreRows, readCells } from '../table-row-column-alignment/unknown-cells.js';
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
 * Nor is it known when code may render a cell that the grid does not hold, in a row (`readCells`) or in a row of its own
 * (`mayHaveMoreRows`), as it may begin in the column; and which column a `col` establishes is not known when some of
 * them may not be rendered (`hasUnknownColumnMarkup`). A row is judged when nothing in it may render a cell.
 */
export default createRule<boolean>({
	meta,
	verify({ document, report, t }) {
		const tables = document.deepQuerySelectorAll('table');

		for (const table of tables) {
			const rowsMayBeUnread = mayHaveMoreRows(table);
			const columnMarkupIsUnknown = hasUnknownColumnMarkup(table);

			const violations = checkGrids(table, grid => {
				if (grid.hasOverlapped()) {
					return [];
				}

				const rows = grid.getRows().map(row => ({ element: row.element, cells: readCells(row) }));

				const columnsAreKnown =
					rows.every(({ cells }) => cells.max === cells.written) &&
					!rowsMayBeUnread &&
					!grid.getAnchors().some(anchor => hasUnknownSpan(anchor.cell)) &&
					!grid.columnMarkup.some(range => {
						const span = range.source.getAttributeNode('span');
						return !!span && isAttrUnknown(span);
					});

				const columns = columnsAreKnown
					? grid
							.getColumnsWithoutAnchor()
							.filter(range => !(columnMarkupIsUnknown && range.source.matches('col, colgroup')))
					: [];

				return [
					...columns.map(range => {
						const count = range.right - range.left;
						return {
							of: range.source,
							violation: {
								at: range.source.getAttributeNode('colspan') ?? range.source,
								message:
									count === 1
										? t('{0} {1} has no cells beginning in it', t('1'), t('column'))
										: t('{0} {1} have no cells beginning in them', t(`${count}`), t('columns')),
							},
						};
					}),
					...rows
						.filter(({ cells }) => cells.max === 0)
						.map(({ element }) => ({
							of: element,
							violation: {
								at: element,
								message: t('{0} {1} has no cells beginning in it', t('1'), t('row')),
							},
						})),
				];
			});

			for (const { at, message } of violations) {
				const scope = getReportScope(at, table);
				if (scope) {
					report({ ...scope, message });
				}
			}
		}
	},
});
