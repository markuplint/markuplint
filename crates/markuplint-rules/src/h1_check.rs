//! The candidates of a top heading, shared by the two rules `required-h1` was split into: `require-h1` and
//! `no-duplicate-h1`.
//!
//! Both TS rules run the same preamble before their one check: an empty document (`document.nodeList.length === 0`)
//! is never reported, a fragment is skipped unless the `in-document-fragment` option is set, and every element that
//! `h1, h2, h3, h4, h5, h6, [role]` selects is a candidate, in document order, with the tree it is in
//! ([`Trees::root_of`]): the content of a `template` element and a declarative shadow root are trees of their own,
//! where it is not known from the markup where they are inserted. Whether a candidate is a top heading is
//! [`HeadingLevels::is_top_heading`](crate::heading_level::HeadingLevels::is_top_heading).

use markuplint_dom::arena::{DomArena, NodeId};
use markuplint_dom::helpers::has_attr;
use markuplint_dom::node::DomNode;

use crate::rule::RuleConfig;
use crate::tree_scope::{TreeRoot, Trees};

/// The candidates in document order with their tree, and whether the document is read as a part of a page, or
/// `None` when the rule does not apply to this document (it is empty, or it is a fragment and `in-document-fragment`
/// is off).
pub(crate) fn collect_candidates(
    arena: &DomArena,
    trees: &Trees<'_>,
    config: &RuleConfig,
) -> Option<(Vec<(TreeRoot, NodeId)>, bool)> {
    let Some(DomNode::Document(doc)) = arena.document() else {
        return None;
    };
    if doc.children.is_empty() {
        return None;
    }
    let in_document_fragment = config
        .options
        .get("in-document-fragment")
        .and_then(serde_json::Value::as_bool)
        .unwrap_or(false);
    if doc.is_fragment && !in_document_fragment {
        return None;
    }
    let candidates = arena
        .descendants(0)
        .filter_map(|node| node.as_element().map(|el| (node.id(), el)))
        .filter(|&(id, el)| {
            matches!(
                el.base.node_name.to_ascii_lowercase().as_str(),
                "h1" | "h2" | "h3" | "h4" | "h5" | "h6"
            ) || has_attr(arena, id, "role")
        })
        .map(|(id, _)| (trees.root_of(id), id))
        .collect();
    Some((candidates, doc.is_fragment))
}
