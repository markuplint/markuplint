//! `no-empty-table-track` rule: report a table column or row that no cell is anchored to.
//!
//! Ports `packages/@markuplint/rules/src/no-empty-table-track/`. HTML LS
//! [§4.9.12.1 *Forming a table*](https://html.spec.whatwg.org/multipage/tables.html#forming-a-table)
//! Step 20: "if a column or a row does not have at least one cell anchored to it, that also
//! constitutes a table model error". That covers both a `<tr>` with no cell anchored in it and a
//! column that no cell (nor a `<col>` / `<colgroup>` it belongs to) ever anchors a cell to. A
//! table [`crate::table_grid::Grid::has_overlapped`] is skipped, as `no-table-cell-overlap`
//! reports it and the anchors derived from its grid are no longer reliable. The columns are not judged either when
//! the markup does not tell a span that places them ([`crate::table_grid::has_unknown_span`], a written `span` of the
//! column markup).

use markuplint_core::i18n::Primitive as Kw;
use markuplint_dom::arena::DomArena;
use markuplint_types::spec::types::MLMLSpec;

use crate::rule::{Rule, RuleConfigSet};
use crate::table_grid;
use crate::violation::Violation;

#[cfg(test)]
mod tests;

pub struct NoEmptyTableTrack;

impl Rule for NoEmptyTableTrack {
    fn id(&self) -> &'static str {
        "no-empty-table-track"
    }

    fn verify(&self, arena: &DomArena, _spec: &MLMLSpec, config: &RuleConfigSet) -> Vec<Violation> {
        let mut violations = Vec::new();
        let tr = config.translator();

        for (_, grid) in table_grid::tables(arena, config) {
            if grid.has_overlapped() {
                continue;
            }

            // Which columns the cells begin in is not known when the markup does not tell a `colspan` or a `rowspan`
            // of a cell, or a written `span` of the column markup. A `span` that is not written is not asked: a wider
            // column group adds columns that no cell begins in and takes none away.
            let columns_are_known = !table_grid::has_unknown_span_anchor(arena, &grid)
                && !grid.column_markup.iter().any(|range| {
                    table_grid::element(arena, range.source).is_some_and(|source| {
                        markuplint_dom::helpers::get_attr_node_from_el(source, "span")
                            .is_some_and(|span| crate::helpers::is_attr_unknown(source, span))
                    })
                });
            let columns = if columns_are_known {
                grid.columns_without_anchor()
            } else {
                Vec::new()
            };

            for range in columns {
                let Some(source) = table_grid::element(arena, range.source) else {
                    continue;
                };
                let count = range.right - range.left;
                let message = tr.finish(&if count == 1 {
                    tr.t(
                        "{0} {1} has no cells beginning in it",
                        &[Kw::S(&tr.t("1", &[])), Kw::S(&tr.t("column", &[]))],
                    )
                } else {
                    tr.t(
                        "{0} {1} have no cells beginning in them",
                        &[Kw::S(&tr.t(&count.to_string(), &[])), Kw::S(&tr.t("columns", &[]))],
                    )
                });
                violations.push(
                    match markuplint_dom::helpers::get_attr_node_from_el(source, "colspan") {
                        Some(colspan) => table_grid::attr_violation(self.id(), config, range.source, colspan, message),
                        None => table_grid::element_violation(self.id(), config, range.source, source, message),
                    },
                );
            }

            for row in grid.rows() {
                if row.anchor_count > 0 {
                    continue;
                }
                let Some(row_el) = table_grid::element(arena, row.element) else {
                    continue;
                };
                violations.push(table_grid::element_violation(
                    self.id(),
                    config,
                    row.element,
                    row_el,
                    tr.finish(&tr.t(
                        "{0} {1} has no cells beginning in it",
                        &[Kw::S(&tr.t("1", &[])), Kw::S(&tr.t("row", &[]))],
                    )),
                ));
            }
        }

        violations
    }
}
