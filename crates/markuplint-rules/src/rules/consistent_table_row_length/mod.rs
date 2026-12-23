//! `consistent-table-row-length` rule: report a row whose width disagrees with the table's base
//! column count.
//!
//! Ports `packages/@markuplint/rules/src/consistent-table-row-length/`. Unlike the other splits of
//! `table-row-column-alignment`, this is not a table model error: HTML LS §4.9.12.1 Step 7 grows
//! xwidth to fit a wider row, and a narrower row is only a table model error where
//! `no-empty-table-track` already catches it (a column no cell ever anchors to). A ragged table is
//! nevertheless almost always a mistake, which is why this check exists and why it defaults to
//! `warning` rather than the `error` of its siblings. A table
//! [`crate::table_grid::Grid::has_overlapped`] is skipped, as `no-table-cell-overlap` reports it
//! and the row widths derived from its grid are no longer reliable.

use markuplint_core::i18n::Primitive as Kw;
use markuplint_dom::arena::DomArena;
use markuplint_types::spec::types::MLMLSpec;

use crate::rule::{Rule, RuleConfigSet};
use crate::table_grid::{self, Row};
use crate::violation::{Severity, Violation};

#[cfg(test)]
mod tests;

pub struct ConsistentTableRowLength;

impl Rule for ConsistentTableRowLength {
    fn id(&self) -> &'static str {
        "consistent-table-row-length"
    }

    fn default_severity(&self) -> Severity {
        Severity::Warning
    }

    fn verify(&self, arena: &DomArena, _spec: &MLMLSpec, config: &RuleConfigSet) -> Vec<Violation> {
        let mut violations = Vec::new();

        for (_, grid) in table_grid::tables(arena, config) {
            if grid.has_overlapped() {
                continue;
            }
            // A cell whose `colspan` or `rowspan` the markup does not tell makes the width of every row it reaches
            // unknown
            if table_grid::has_unknown_span_anchor(arena, &grid) {
                continue;
            }
            let base_col_length = grid.base_col_length();
            for row in grid.rows() {
                if row.anchor_count == 0 {
                    continue;
                }
                violations.extend(self.check_row(arena, config, row, base_col_length));
            }
        }

        violations
    }
}

impl ConsistentTableRowLength {
    fn check_row(
        &self,
        arena: &DomArena,
        config: &RuleConfigSet,
        row: &Row,
        base_col_length: usize,
    ) -> Option<Violation> {
        let tr = config.translator();
        let col_length = row.slots.len();
        let row_el = table_grid::element(arena, row.element)?;

        if col_length < base_col_length {
            let diff = base_col_length - col_length;
            return Some(table_grid::element_violation(
                self.id(),
                config,
                row.element,
                row_el,
                tr.finish(&tr.t(
                    "{0} missing {1} in {2}",
                    &[
                        Kw::S(&tr.t(&diff.to_string(), &[])),
                        Kw::S(&tr.t(columns(diff), &[])),
                        Kw::S(&tr.t("a {0}", &[Kw::S(&tr.t("row", &[]))])),
                    ],
                )),
            ));
        }
        if col_length == base_col_length {
            return None;
        }

        let cells = table_grid::find_children(arena, row.element, &["th", "td"]);
        let unexpected = table_grid::slot_cell_indexes(&row.slots)
            .get(base_col_length)
            .copied()
            .flatten()
            .and_then(|index| cells.get(index).copied());

        let Some(unexpected) = unexpected else {
            // The overshoot starts inside a spanned cell, so the `colspan` is the culprit.
            let (span_start, colspan) = cells.iter().rev().find_map(|&cell| {
                let colspan =
                    markuplint_dom::helpers::get_attr_node_from_el(table_grid::element(arena, cell)?, "colspan")?;
                crate::helpers::parse_non_negative_integer(Some(markuplint_dom::helpers::attr_value(colspan)))
                    .is_some_and(|n| n > 1)
                    .then_some((cell, colspan))
            })?;
            return Some(table_grid::attr_violation(
                self.id(),
                config,
                span_start,
                colspan,
                tr.finish(&tr.t("Exceeds the number of available {0}", &[Kw::S("columns")])),
            ));
        };

        let diff = col_length - base_col_length;
        Some(table_grid::element_violation(
            self.id(),
            config,
            unexpected,
            table_grid::element(arena, unexpected)?,
            tr.finish(&tr.t(
                "{0} extra {1} in {2}",
                &[
                    Kw::S(&tr.t(&diff.to_string(), &[])),
                    Kw::S(&tr.t(columns(diff), &[])),
                    Kw::S(&tr.t("a {0}", &[Kw::S(&tr.t("row", &[]))])),
                ],
            )),
        ))
    }
}

fn columns(count: usize) -> &'static str {
    if count == 1 { "column" } else { "columns" }
}
