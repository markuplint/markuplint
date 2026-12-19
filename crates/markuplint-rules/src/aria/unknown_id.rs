//! TS `labelledbyMayReferToUnknownId` of `ml-spec` (`algorithm/dom/has-unknown-id.ts`).

use markuplint_dom::arena::{DomArena, NodeId};
use markuplint_dom::helpers::{attr_value, get_attr_node_from_el};
use markuplint_dom::node::DomNode;
use markuplint_types::spec::types::MLMLSpec;

use crate::aria_check::is_ascii_whitespace;
use crate::helpers::referenced_text_may_be_unknown;
use crate::tree_scope::{
    TreeRoot, decode_or_keep, element_by_id_of, has_element_of_unknown_id, is_expression, is_unknown_value_attr,
    root_of,
};

/// TS `labelledbyMayReferToUnknownId`: whether the `aria-labelledby` of the element may refer to an element that
/// gives a name, as far as the markup tells: its value is not known until it is rendered (`aria-labelledby={id}`), a
/// token refers to no element of the tree while the tree may have an element whose `id` is not known
/// ([`has_element_of_unknown_id`]: `<p id={id}>`), or a token refers to an element whose text is not known
/// ([`referenced_text_may_be_unknown`]: an element that a pretender declares, which declares no content). Such a
/// reference is not known to give nothing, and markuplint does not decide what it cannot know.
///
/// `MLElement#mayHaveAccessibleName` ([`super::accname::may_have_accessible_name`]) and `:aria(has name)` read it.
/// An attribute that the framework does not output (`aria-labelledby={undefined}`) is not found, so it refers to
/// nothing. A value of nothing but white space has no token.
///
/// @see <https://w3c.github.io/accname/#comp_labelledby>
#[must_use]
pub fn labelledby_may_refer_to_unknown_id(arena: &DomArena, spec: &MLMLSpec, node_id: NodeId) -> bool {
    let Some(attr) = arena
        .get(node_id)
        .and_then(DomNode::as_element)
        .and_then(|el| get_attr_node_from_el(el, "aria-labelledby"))
    else {
        return false;
    };
    if is_unknown_value_attr(Some(attr)) {
        return true;
    }
    let root = root_of(arena, spec, node_id);
    if matches!(root, TreeRoot::NoTree(_)) {
        return false;
    }
    let resolved: Vec<Option<NodeId>> = attr_value(attr)
        .split(is_ascii_whitespace)
        .filter(|token| !token.is_empty())
        .map(|token| {
            let id = if is_expression(attr) {
                token.to_owned()
            } else {
                decode_or_keep(token)
            };
            element_by_id_of(arena, spec, root, &id)
        })
        .collect();
    if resolved
        .iter()
        .flatten()
        .any(|&target| referenced_text_may_be_unknown(arena, spec, target))
    {
        return true;
    }
    resolved.iter().any(Option::is_none) && has_element_of_unknown_id(arena, spec, node_id)
}
