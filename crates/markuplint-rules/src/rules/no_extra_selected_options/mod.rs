//! `no-extra-selected-options` rule: a `<select>` without `multiple` has at most one selected
//! option.
//!
//! Ports `packages/@markuplint/rules/src/no-extra-selected-options/`. HTML LS § the select
//! element: without `multiple`, at most one option in the select's list of options may have
//! `selected`. The list of options is the select's `<option>` children and the `<option>`
//! children of its `<optgroup>` children (TS `:scope > option[selected], :scope > optgroup >
//! option[selected]`), in document order. Every selected option after the first is reported.

use markuplint_core::i18n::Primitive as Kw;
use markuplint_dom::arena::{DomArena, NodeId};
use markuplint_dom::helpers::get_attr_value_from_el;
use markuplint_dom::node::DomNode;
use markuplint_selector::parser;
use markuplint_types::spec::types::MLMLSpec;

use crate::aria_check::element_local_name;
use crate::matching::query_selector_all;
use crate::rule::{Rule, RuleConfigSet};
use crate::slot_content::declared_content;
use crate::violation::Violation;

#[cfg(test)]
mod tests;

pub struct NoExtraSelectedOptions;

impl Rule for NoExtraSelectedOptions {
    fn id(&self) -> &'static str {
        "no-extra-selected-options"
    }

    fn verify(&self, arena: &DomArena, spec: &MLMLSpec, config: &RuleConfigSet) -> Vec<Violation> {
        let mut violations = Vec::new();
        let tr = config.translator();
        let parse = |selector| parser::parse(selector).expect("a valid built-in selector");
        let options_of_select = parse(":scope > option[selected], :scope > optgroup > option[selected]");
        let options_of_group = parse(":scope > option[selected]");

        for (node_id, el) in arena.elements() {
            let rule_config = config.get(node_id);
            if rule_config.disabled || element_local_name(el) != "select" {
                continue;
            }
            if crate::helpers::is_pretender_attrs_unknown(el) {
                continue;
            }
            if get_attr_value_from_el(el, "multiple").is_some()
                || crate::helpers::attribute_may_be_set_by_code(el, "multiple")
            {
                continue;
            }

            // What the pretender declares that the component renders around the children (`contents`) is content too
            let selected: Vec<NodeId> = match declared_content(arena, spec, node_id) {
                Some(declared) => declared
                    .into_iter()
                    .flat_map(|id| match arena.get(id).and_then(DomNode::as_element) {
                        Some(el) if element_local_name(el) == "option" => {
                            get_attr_value_from_el(el, "selected").map(|_| id).into_iter().collect()
                        }
                        Some(el) if element_local_name(el) == "optgroup" => {
                            query_selector_all(id, &options_of_group, arena, spec)
                        }
                        _ => Vec::new(),
                    })
                    .collect(),
                None => query_selector_all(node_id, &options_of_select, arena, spec),
            };

            for opt in selected.iter().skip(1).filter_map(|&id| arena.get(id)?.as_element()) {
                violations.push(Violation {
                    spec_conformance: None,
                    rule_id: self.id().to_owned(),
                    name: None,
                    severity: rule_config.severity,
                    message: tr.finish(&tr.t(
                        "The \"{0*}\" element cannot have more than one selected \"{1*}\" descendant unless the \"{2*}\" attribute is specified",
                        &[Kw::S("select"), Kw::S("option"), Kw::S("multiple")],
                    )),
                    line: opt.base.line,
                    col: opt.base.col,
                    raw: opt.base.raw.clone(),
                    reason: rule_config.reason.clone(),
                    fix: None,
                });
            }
        }

        violations
    }
}
