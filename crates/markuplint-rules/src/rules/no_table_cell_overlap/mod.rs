//! `no-table-cell-overlap` rule: report a `<table>` in which two cells cover the same slot.
//!
//! Ports `packages/@markuplint/rules/src/no-table-cell-overlap/`. HTML LS
//! [§4.9.12.1 *Forming a table*](https://html.spec.whatwg.org/multipage/tables.html#forming-a-table)
//! Step 14 makes a slot covered twice a table model error. This is the one check the sibling
//! splits of `table-row-column-alignment` (`no-table-span-overflow`, `no-empty-table-track`,
//! `consistent-table-row-length`) all skip a table for; see [`crate::table_grid`]. A table with a cell whose span
//! the markup does not tell ([`crate::table_grid::has_unknown_span`]) is not judged.

use markuplint_core::i18n::Primitive as Kw;
use markuplint_dom::arena::DomArena;
use markuplint_types::spec::types::MLMLSpec;

use crate::rule::{Rule, RuleConfigSet};
use crate::table_grid;
use crate::violation::Violation;

#[cfg(test)]
mod tests;

pub struct NoTableCellOverlap;

impl Rule for NoTableCellOverlap {
    fn id(&self) -> &'static str {
        "no-table-cell-overlap"
    }

    fn verify(&self, arena: &DomArena, _spec: &MLMLSpec, config: &RuleConfigSet) -> Vec<Violation> {
        let tr = config.translator();
        let message = tr.finish(&tr.t(
            "{0} are causing {1}",
            &[
                Kw::S(&tr.t_list(&crate::create_message::no_translate_all(&["rowspan", "colspan"]), true)),
                Kw::S("cell overlap"),
            ],
        ));
        table_grid::tables(arena, config)
            // The grid reads every span as it is written
            .filter(|(_, grid)| !table_grid::has_unknown_span_anchor(arena, grid))
            .filter(|(_, grid)| grid.has_overlapped())
            .filter_map(|(table, _)| {
                let el = table_grid::element(arena, table)?;
                Some(table_grid::element_violation(
                    self.id(),
                    config,
                    table,
                    el,
                    message.clone(),
                ))
            })
            .collect()
    }
}
