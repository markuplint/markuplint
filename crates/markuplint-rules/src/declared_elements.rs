//! The elements that a pretender declares: the Rust counterpart of `helper/declared-elements.ts` of `ml-core`.
//!
//! The elements that a pretender declares (the slot wrappers and the static entries of `contents`) are rendered by
//! the component, so they are elements of the tree the component is in. They are virtual: the pretending pass makes
//! them, and they are in no child list, so a walk of the arena does not meet them. What looks the tree up by an
//! element reads them here (the ids of a tree, which `Trees::element_by_id` and `element_by_id_of` of
//! [`crate::tree_scope`] read), in the order the component renders them: right after the pretended element, and for
//! what comes after the children given at the usage site (`declared_after`), after the last descendant of the
//! pretended element.
//!
//! The parent of a virtual element is the pretended element, or the virtual slot wrapper that it is in, whose parent
//! is the pretended element; so the parents of it lead to the pretended element, and its tree is the tree of the
//! pretended element.

use markuplint_dom::arena::{DomArena, NodeId};
use markuplint_dom::node::DomNode;
use markuplint_dom::pretender::PretenderContext;
use markuplint_types::spec::types::MLMLSpec;

use crate::slot_assignment::shadow_root_template;

/// TS `getPretenderDeclaredElements`: the elements a pretender declares, split at the children given at the usage
/// site (`before`, `after`). `None` when `id` is not a pretender that declares any, or has a declarative shadow root
/// attached: that is rendered in their place.
#[must_use]
pub fn pretender_declared_elements<'a>(
    arena: &'a DomArena,
    spec: &MLMLSpec,
    id: NodeId,
) -> Option<(&'a [NodeId], &'a [NodeId])> {
    let el = arena.get(id)?.as_element()?;
    let content = el.pretended()?.slot_content.as_ref()?;
    if content.declared_before.is_empty() && content.declared_after.is_empty() {
        return None;
    }
    if shadow_root_template(arena, spec, id).is_some() {
        return None;
    }
    Some((&content.declared_before, &content.declared_after))
}

/// TS `isPretenderDeclaredElement`: the element is one that a pretender declares (a slot wrapper or an entry of
/// `contents`), which is in no child list, and the element it stands for (the pretended element, where a report on
/// it goes). What it holds is not declared, so its children and its text are not known.
#[must_use]
pub fn declared_origin(arena: &DomArena, id: NodeId) -> Option<NodeId> {
    match arena.get(id)?.as_element()?.pretender_context {
        Some(PretenderContext::Origin { origin }) => Some(origin),
        _ => None,
    }
}

/// TS `withPretenderDeclaredElements`: `elements` (in the order of the markup) with the elements that the pretenders
/// among them declare put in, in the order of the tree.
#[must_use]
pub fn with_pretender_declared_elements(
    arena: &DomArena,
    spec: &MLMLSpec,
    elements: impl IntoIterator<Item = NodeId>,
) -> Vec<NodeId> {
    let mut result = Vec::new();
    // The pretenders whose children are being walked, innermost last, with what comes after them
    let mut open: Vec<(NodeId, &[NodeId])> = Vec::new();

    for el in elements {
        while let Some(&(host, after)) = open.last() {
            if is_descendant_of(arena, el, host) {
                break;
            }
            result.extend_from_slice(after);
            open.pop();
        }
        result.push(el);
        if let Some((before, after)) = pretender_declared_elements(arena, spec, el) {
            result.extend_from_slice(before);
            if !after.is_empty() {
                open.push((el, after));
            }
        }
    }
    while let Some((_, after)) = open.pop() {
        result.extend_from_slice(after);
    }

    result
}

/// Whether `host` is an ancestor of `el`. It follows the parents of the arena, through what an HTML `template`
/// element holds as well.
fn is_descendant_of(arena: &DomArena, el: NodeId, host: NodeId) -> bool {
    let mut ancestor = arena.get(el).and_then(DomNode::parent_id);
    while let Some(id) = ancestor {
        if id == host {
            return true;
        }
        ancestor = arena.get(id).and_then(DomNode::parent_id);
    }
    false
}
