//! `no-duplicate-autofocus` rule: one `autofocus` per autofocus scoping root.
//!
//! Ports `packages/@markuplint/rules/src/no-duplicate-autofocus/`. HTML LS § the autofocus
//! attribute scopes uniqueness to the nearest ancestor autofocus scoping root element: the element
//! itself if it is a `dialog` or has `popover`, else the nearest such ancestor, else the document
//! (TS `el.closest('dialog, [popover]')`). Two `autofocus` elements conflict only when they share
//! that root; every one after the first in document order is reported.
//!
//! A `popover` attribute that the markup does not tell (a spread may set it, a component whose `as` attribute names
//! the element may set it or take it for itself) leaves the scoping root not known ([`ScopingRoot::Unknown`]), and
//! an `autofocus` that the markup does not tell is not known to be there.

use std::collections::HashSet;

use markuplint_core::i18n::Primitive as Kw;
use markuplint_dom::arena::{DomArena, NodeId};
use markuplint_dom::helpers::{get_attr_node_from_el, get_attr_value_from_el};
use markuplint_selector::matcher::{self, MatchState};
use markuplint_selector::{ast::SelectorList, parser};
use markuplint_types::spec::types::MLMLSpec;

use crate::aria_check::element_local_name;
use crate::helpers::is_attr_unknown;
use crate::rule::{Rule, RuleConfigSet};
use crate::tree_scope::Trees;
use crate::violation::Violation;

#[cfg(test)]
mod tests;

pub struct NoDuplicateAutofocus;

impl Rule for NoDuplicateAutofocus {
    fn id(&self) -> &'static str {
        "no-duplicate-autofocus"
    }

    fn verify(&self, arena: &DomArena, spec: &MLMLSpec, config: &RuleConfigSet) -> Vec<Violation> {
        let mut violations = Vec::new();
        let tr = config.translator();
        let trees = Trees::new(arena, spec);
        let roots = parser::parse("dialog, [popover]").expect("a valid built-in selector");
        // `None` is the document.
        let mut seen_roots: HashSet<Option<NodeId>> = HashSet::new();

        for (node_id, el) in arena.elements() {
            // An element the rule is disabled on is not collected at all (TS `walkOn` skips it),
            // so it takes no scoping root either.
            let rule_config = config.get(node_id);
            // An autofocus that the markup does not tell is not known to be there
            if rule_config.disabled
                || get_attr_value_from_el(el, "autofocus").is_none()
                || get_attr_node_from_el(el, "autofocus").is_none_or(|autofocus| is_attr_unknown(el, autofocus))
            {
                continue;
            }
            let root = match scoping_root(arena, spec, &trees, &roots, node_id) {
                // Which autofocus it conflicts with is not known
                ScopingRoot::Unknown => continue,
                ScopingRoot::Document => None,
                ScopingRoot::Element(root) => Some(root),
            };
            if seen_roots.insert(root) {
                continue;
            }
            violations.push(Violation {
                spec_conformance: None,
                rule_id: self.id().to_owned(),
                name: None,
                severity: rule_config.severity,
                message: tr.finish(&tr.t(
                    "The \"{0*}\" attribute must be unique in the document",
                    &[Kw::S("autofocus")],
                )),
                line: el.base.line,
                col: el.base.col,
                raw: el.base.raw.clone(),
                reason: rule_config.reason.clone(),
                fix: None,
            });
        }

        violations
    }
}

/// What [`scoping_root`] finds.
enum ScopingRoot {
    /// No ancestor is one: the document.
    Document,
    /// The element that is one.
    Element(NodeId),
    /// The markup does not tell which element is one.
    Unknown,
}

/// TS `getAutofocusScopingRoot`: the walk of `el.closest('dialog, [popover]')`, the element itself, then its ancestors
/// in its tree, asking the selector what the markup tells ([`MatchState`]). A match that is a popover that the markup
/// does not tell ([`is_attr_unknown`]: a value known only when it is rendered, a prop that the component may take
/// for itself, one that a spread may override) may not be one.
fn scoping_root(
    arena: &DomArena,
    spec: &MLMLSpec,
    trees: &Trees<'_>,
    roots: &SelectorList,
    node_id: NodeId,
) -> ScopingRoot {
    let mut current = Some(node_id);
    while let Some(id) = current {
        let Some(el) = arena.get(id).and_then(markuplint_dom::node::DomNode::as_element) else {
            break;
        };
        match matcher::match_state(roots, arena, id, None, Some(spec), None) {
            MatchState::Unknown(_) => return ScopingRoot::Unknown,
            MatchState::Matched(_) => {
                let popover = get_attr_node_from_el(el, "popover");
                // A popover that the markup does not tell may make it a popover
                if element_local_name(el) != "dialog" && popover.is_some_and(|popover| is_attr_unknown(el, popover)) {
                    return ScopingRoot::Unknown;
                }
                return ScopingRoot::Element(id);
            }
            MatchState::Unmatched => {}
        }
        current = trees.tree_parent_element(id);
    }
    ScopingRoot::Document
}
