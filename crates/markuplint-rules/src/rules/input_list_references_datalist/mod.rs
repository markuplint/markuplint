//! `input-list-references-datalist` rule: the `list` attribute of an `<input>` element
//! must reference a `<datalist>` element.
//!
//! Per HTML LS: "If present, its value must be the ID of a datalist element in the same
//! tree." Whether the ID exists at all is `no-refer-to-non-existent-id`'s concern; this
//! rule only checks the element type once the ID resolves. The value constraint holds
//! whatever the `type` (the attribute merely has no effect on some types).
//!
//! A reference to a host whose shadow root has a reference target is judged by the element it is forwarded to
//! ([`resolve_forwarded_reference`]).
//!
//! <https://html.spec.whatwg.org/multipage/input.html#the-list-attribute>

use markuplint_core::i18n::Primitive as Kw;
use markuplint_dom::arena::DomArena;
use markuplint_dom::helpers::get_attr_node_from_el;
use markuplint_types::spec::types::MLMLSpec;

use crate::helpers::{is_attr_unknown, is_pretender_attrs_unknown};
use crate::reference_target::resolve_forwarded_reference;
use crate::rule::{Rule, RuleConfigSet};
use crate::tree_scope::{Trees, is_expression};
use crate::violation::Violation;

#[cfg(test)]
mod tests;

pub struct InputListReferencesDatalist;

impl Rule for InputListReferencesDatalist {
    fn id(&self) -> &'static str {
        "input-list-references-datalist"
    }

    fn verify(&self, arena: &DomArena, spec: &MLMLSpec, config: &RuleConfigSet) -> Vec<Violation> {
        let trees = Trees::new(arena, spec);
        let tr = config.translator();
        let mut violations = Vec::new();

        for (node_id, el) in arena.elements() {
            let rule_config = config.get(node_id);
            if rule_config.disabled {
                continue;
            }
            if el.base.node_name != "input" {
                continue;
            }
            if is_pretender_attrs_unknown(el) {
                continue;
            }
            let Some(list_attr) = get_attr_node_from_el(el, "list") else {
                continue;
            };
            if is_attr_unknown(el, list_attr) {
                continue;
            }

            // An unresolved ID is left to `no-refer-to-non-existent-id`.
            let Some(target) = trees
                .element_by_id_in_tree(
                    node_id,
                    markuplint_dom::helpers::attr_value(list_attr),
                    is_expression(list_attr),
                )
                // A shadow root with a reference target forwards the reference to an element in it: that element is
                // the one whose kind matters, and where the markup does not tell it there is nothing to report
                .and_then(|id| resolve_forwarded_reference(arena, spec, id))
                .and_then(|id| arena.get(id))
                .and_then(|n| n.as_element())
            else {
                continue;
            };
            if target.base.node_name == "datalist" {
                continue;
            }

            violations.push(Violation {
                spec_conformance: None,
                rule_id: self.id().to_string(),
                name: None,
                severity: rule_config.severity,
                message: tr.finish(&tr.t(
                    "The \"{0*}\" attribute of the \"{1*}\" element must reference a \"{2*}\" element",
                    &[Kw::S("list"), Kw::S("input"), Kw::S("datalist")],
                )),
                line: list_attr.value.line,
                col: list_attr.value.col,
                raw: list_attr.value.raw.clone(),
                reason: rule_config.reason.clone(),
                fix: None,
            });
        }

        violations
    }
}
