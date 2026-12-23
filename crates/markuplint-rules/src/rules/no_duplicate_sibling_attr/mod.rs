//! `no-duplicate-sibling-attr` rule: an attribute the spec makes unique among siblings appears
//! on one sibling only.
//!
//! Ports `packages/@markuplint/rules/src/no-duplicate-sibling-attr/`. Which attributes are unique
//! is read from the element spec's `contentModel.uniqueAttrs` (e.g. `track[default]`, HTML LS §
//! the track element: "There must not be more than one track element with the same parent node
//! with the default attribute specified"). An element is reported when an earlier element child of
//! the same parent element has the same local name and the attribute. An element whose parent is
//! not an element (the top of a fragment) is not checked.

use markuplint_core::i18n::Primitive as Kw;
use markuplint_dom::arena::{DomArena, NodeId};
use markuplint_dom::helpers::get_attr_value_from_el;
use markuplint_dom::node::DomNode;
use markuplint_types::spec::types::MLMLSpec;

use crate::aria_check::element_local_name;
use crate::rule::{Rule, RuleConfigSet};
use crate::violation::Violation;

#[cfg(test)]
mod tests;

pub struct NoDuplicateSiblingAttr;

impl Rule for NoDuplicateSiblingAttr {
    fn id(&self) -> &'static str {
        "no-duplicate-sibling-attr"
    }

    fn verify(&self, arena: &DomArena, spec: &MLMLSpec, config: &RuleConfigSet) -> Vec<Violation> {
        let mut violations = Vec::new();
        let tr = config.translator();

        for (node_id, el) in arena.elements() {
            let rule_config = config.get(node_id);
            if rule_config.disabled {
                continue;
            }
            let local_name = element_local_name(el);
            let unique_attrs = unique_attrs(spec, local_name);
            if unique_attrs.is_empty() {
                continue;
            }
            let Some(parent) = arena.parent_element(node_id) else {
                continue;
            };
            // An element in a conditional block is not among the child nodes: it is after those written before the block
            let preceding: Vec<NodeId> = arena
                .child_nodes(parent)
                .into_iter()
                .take_while(|&id| {
                    id != node_id
                        && arena
                            .get(id)
                            .and_then(DomNode::base)
                            .is_none_or(|base| base.offset < el.base.offset)
                })
                .collect();

            for attr_name in unique_attrs {
                if !has_known_attribute(el, attr_name) {
                    continue;
                }
                let has_preceding_duplicate = preceding.iter().any(|&id| {
                    arena.get(id).and_then(DomNode::as_element).is_some_and(|sibling| {
                        element_local_name(sibling) == local_name && has_known_attribute(sibling, attr_name)
                    })
                });
                if has_preceding_duplicate {
                    violations.push(Violation {
                        spec_conformance: None,
                        rule_id: self.id().to_owned(),
                        name: None,
                        severity: rule_config.severity,
                        message: tr.finish(&tr.t(
                            "The \"{0*}\" attribute must not appear on more than one \"{1*}\" element within the same parent",
                            &[Kw::S(attr_name), Kw::S(local_name)],
                        )),
                        line: el.base.line,
                        col: el.base.col,
                        raw: el.base.raw.clone(),
                        reason: rule_config.reason.clone(),
                        fix: None,
                    });
                }
            }
        }

        violations
    }
}

/// TS `document.specs.specs.find(s => s.name === el.localName)?.contentModel?.uniqueAttrs`: the
/// spec is looked up by the exact local name.
fn unique_attrs<'a>(spec: &'a MLMLSpec, local_name: &str) -> Vec<&'a str> {
    spec.specs
        .iter()
        .find(|s| s.name == local_name)
        .and_then(|s| s.content_model.get("uniqueAttrs"))
        .and_then(serde_json::Value::as_array)
        .map_or_default(|attrs| attrs.iter().filter_map(serde_json::Value::as_str).collect())
}

/// TS `hasKnownAttribute`: whether the element is known to have the attribute. One that the markup does not tell
/// (`is_attr_unknown`) may not be there, so it neither is reported nor makes another element a duplicate.
fn has_known_attribute(el: &markuplint_dom::node::ElementData, name: &str) -> bool {
    markuplint_dom::helpers::get_attr_node_from_el(el, name)
        .is_some_and(|attr| get_attr_value_from_el(el, name).is_some() && !crate::helpers::is_attr_unknown(el, attr))
}
