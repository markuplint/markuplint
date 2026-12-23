//! `no-skipped-heading-level` rule: reports a heading that skips a level from the heading lead before it.
//!
//! HTML LS: "Each heading following another heading lead in the outline must have a computed heading level that is
//! less than, equal to, or 1 greater than lead's computed heading level." The level compared is the HTML computed
//! heading level (the rank plus `headingoffset` / `headingreset`), not the tag-name rank alone and not `aria-level`.
//! An offset that the markup does not tell gives a heading more than one level: it is reported only when the skip
//! holds for every level the two may have together ([`HeadingLevels::possible_level_pairs`]).
//!
//! <https://html.spec.whatwg.org/multipage/sections.html#headings-and-outlines-2>

use std::collections::HashMap;

use markuplint_dom::arena::{DomArena, NodeId};
use markuplint_types::spec::types::MLMLSpec;

use crate::create_message::Kw;
use crate::heading_level::{HeadingLevels, heading_rank};
use crate::rule::{Rule, RuleConfigSet};
use crate::tree_scope::{TreeRoot, Trees};
use crate::violation::Violation;

#[cfg(test)]
mod tests;

pub struct NoSkippedHeadingLevel;

impl Rule for NoSkippedHeadingLevel {
    fn id(&self) -> &'static str {
        "no-skipped-heading-level"
    }

    fn verify(&self, arena: &DomArena, spec: &MLMLSpec, config: &RuleConfigSet) -> Vec<Violation> {
        let tr = config.translator();
        let mut violations = Vec::new();

        // The content of a `template` element and a declarative shadow root are trees of their own,
        // and where they are inserted is not known from the markup: the headings of each tree are
        // the sequence that the heading lead is judged in, as the headings of the document are.
        let trees = Trees::new(arena, spec);
        let levels = HeadingLevels::new(arena, spec);
        let mut lead_of_tree: HashMap<TreeRoot, NodeId> = HashMap::new();

        for (node_id, el) in arena.queried_elements() {
            if heading_rank(el).is_none() {
                continue;
            }
            let Some(lead) = lead_of_tree.insert(trees.root_of(node_id), node_id) else {
                continue;
            };
            let Some(pairs) = levels.possible_level_pairs(lead, node_id) else {
                continue;
            };
            // A skip that holds for every level the two may have together
            if pairs.iter().all(|&(lead_level, level)| lead_level + 1 < level) {
                let rule_config = config.get(node_id);
                violations.push(Violation {
                    spec_conformance: None,
                    rule_id: self.id().to_string(),
                    name: None,
                    severity: rule_config.severity,
                    message: tr.finish(&tr.t("{0} must not be skipped", &[Kw::S(&tr.t("Heading levels", &[]))])),
                    line: el.base.line,
                    col: el.base.col,
                    raw: el.base.raw.clone(),
                    reason: rule_config.reason.clone(),
                    fix: None,
                });
            }
        }

        violations
    }
}
