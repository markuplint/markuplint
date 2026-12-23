//! `no-duplicate-id` rule: reports an `id` whose value another element of the same tree has.
//!
//! An id is unique in its tree, not in the file: the content of a `template` element and a
//! declarative shadow root are trees of their own, where an id may repeat one of another tree. The
//! ids are grouped by [`Trees::root_of`], and compared after the character references are resolved
//! (`a&#x62;` is `ab`), as the DOM has them.
//!
//! What a pretender declares (the slot wrappers and the static entries of `contents`) is rendered by the
//! component, so its ids count in the tree of the pretended element, in the order the component renders them
//! ([`with_pretender_declared_elements`]). They are not in the source, so a repeated one is reported on the
//! element that the component is written as.
//!
//! @see <https://html.spec.whatwg.org/multipage/dom.html#the-id-attribute>
//! @see <https://dom.spec.whatwg.org/#concept-tree>

use std::collections::HashSet;

use markuplint_core::i18n::Primitive as Kw;
use markuplint_dom::arena::DomArena;
use markuplint_dom::helpers::get_attr_node_from_el;
use markuplint_dom::node::DomNode;
use markuplint_types::spec::types::MLMLSpec;

use crate::declared_elements::{declared_origin, with_pretender_declared_elements};
use crate::rule::{Rule, RuleConfigSet};
use crate::tree_scope::{TreeRoot, Trees, dom_value};
use crate::violation::Violation;

#[cfg(test)]
mod tests;

pub struct NoDuplicateId;

impl Rule for NoDuplicateId {
    fn id(&self) -> &'static str {
        "no-duplicate-id"
    }

    fn verify(&self, arena: &DomArena, spec: &MLMLSpec, config: &RuleConfigSet) -> Vec<Violation> {
        let mut violations = Vec::new();
        let tr = config.translator();
        let message = tr.finish(&tr.t(
            "{0} is {1:c}",
            &[
                Kw::S(&tr.t(
                    "{0} of {1}",
                    &[
                        Kw::S(&tr.t("the {0}", &[Kw::S("value")])),
                        Kw::S(&tr.t("the \"{0*}\" {1}", &[Kw::S("id"), Kw::S("attribute")])),
                    ],
                )),
                Kw::S("duplicated"),
            ],
        ));
        let trees = Trees::new(arena, spec);
        let mut ids_of_tree: HashSet<(TreeRoot, String)> = HashSet::new();

        // TS `walkOn('Element')`, with what the pretenders among the elements declare put in where the component
        // renders it
        let walked = arena
            .elements()
            .map(|(id, _)| id)
            .filter(|&id| !config.get(id).disabled);
        for node_id in with_pretender_declared_elements(arena, spec, walked) {
            let Some(el) = arena.get(node_id).and_then(DomNode::as_element) else {
                continue;
            };
            // A declared element is not in the source: it is reported where the component is written
            let origin = declared_origin(arena, node_id);
            // The id that the element has: of two `id` attributes, the one that the language keeps; the other is
            // no id of any element
            let Some(id_attr) = get_attr_node_from_el(el, "id") else {
                continue;
            };
            // An id that the markup does not tell (`is_attr_unknown`) is neither judged nor compared with
            if crate::helpers::is_attr_unknown(el, id_attr) || id_attr.is_directive == Some(true) {
                continue;
            }
            let Some(value) = dom_value(id_attr) else {
                continue;
            };
            if !ids_of_tree.insert((trees.root_of(node_id), value.to_owned())) {
                let scope = origin.unwrap_or(node_id);
                let rule_config = config.get(scope);
                let (line, col, raw) = match origin.and_then(|origin| arena.get(origin)?.as_element()) {
                    Some(origin) => (origin.base.line, origin.base.col, origin.base.raw.clone()),
                    None => (id_attr.name.line, id_attr.name.col, id_attr.raw.clone()),
                };
                violations.push(Violation {
                    spec_conformance: None,
                    rule_id: self.id().to_string(),
                    name: None,
                    severity: rule_config.severity,
                    // TS message: The value of the "id" attribute is duplicated
                    message: message.clone(),
                    line,
                    col,
                    raw,
                    reason: rule_config.reason.clone(),
                    fix: None,
                });
            }
        }

        violations
    }
}
