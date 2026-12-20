//! `no-duplicate-visible-main` rule: at most one `<main>` without `hidden` in a document.
//!
//! Ports `packages/@markuplint/rules/src/no-duplicate-visible-main/`. HTML LS §4.4.14: "A
//! document must not have more than one main element that does not have the hidden
//! attribute specified." Every visible `main` after the first, in document order, is
//! reported. Elements are matched by local name, whatever their namespace, as TS does. One whose `hidden` attribute
//! the markup does not tell (a spread or a component whose `as` attribute names the element may set it, or a written
//! one that is not known) may or may not be visible, so it is neither reported nor counted.
//!
//! <https://html.spec.whatwg.org/multipage/grouping-content.html#the-main-element>

use markuplint_core::i18n::Primitive as Kw;
use markuplint_dom::arena::DomArena;
use markuplint_dom::helpers::{get_attr_node_from_el, has_attr};
use markuplint_types::spec::types::MLMLSpec;

use crate::rule::{Rule, RuleConfigSet};
use crate::violation::Violation;

#[cfg(test)]
mod tests;

pub struct NoDuplicateVisibleMain;

impl Rule for NoDuplicateVisibleMain {
    fn id(&self) -> &'static str {
        "no-duplicate-visible-main"
    }

    fn verify(&self, arena: &DomArena, _spec: &MLMLSpec, config: &RuleConfigSet) -> Vec<Violation> {
        let tr = config.translator();
        arena
            .elements()
            .filter(|(node_id, el)| {
                if el.base.node_name != "main" {
                    return false;
                }
                // A `hidden` that the markup does not tell (a written one that is not known, or one that is not
                // written and that code may set) leaves the visibility not known: neither reported nor counted
                let hidden = get_attr_node_from_el(el, "hidden").filter(|_| has_attr(arena, *node_id, "hidden"));
                let unknown = hidden.map_or_else(
                    || crate::helpers::attribute_may_be_set_by_code(el, "hidden"),
                    |hidden| crate::helpers::is_attr_unknown(el, hidden),
                );
                !unknown && hidden.is_none()
            })
            .skip(1)
            .filter_map(|(node_id, el)| {
                let rule_config = config.get(node_id);
                if rule_config.disabled {
                    return None;
                }
                Some(Violation {
                    spec_conformance: None,
                    rule_id: self.id().to_string(),
                    name: None,
                    severity: rule_config.severity,
                    message: tr.finish(&tr.t(
                        "There must not be more than one visible \"{0*}\" element in a document",
                        &[Kw::S("main")],
                    )),
                    line: el.base.line,
                    col: el.base.col,
                    raw: el.base.raw.clone(),
                    reason: rule_config.reason.clone(),
                    fix: None,
                })
            })
            .collect()
    }
}
