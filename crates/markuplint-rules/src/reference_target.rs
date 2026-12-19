//! The reference target of a declarative shadow root: the Rust counterpart of `resolveForwardedReference` of
//! `packages/@markuplint/rules/src/helpers.ts` and of `MLShadowRoot#referenceTarget` /
//! `MLShadowRoot#mayHaveReferenceTarget` of `ml-core`.
//!
//! When the `template` that declares the shadow root of an element has a `shadowrootreferencetarget`, a reference by
//! ID to the element is forwarded to the element of the shadow root that the value names, and on to that element's own
//! reference target if it has one. What the reference means is then the kind of that element, not the host's (the
//! `label` of `<label for>` labels the `input` in the shadow root). An empty `shadowrootreferencetarget` finds no
//! element (the proposal's reference target is then null), so the element is its own target there.
//!
//! The content attribute is a proposal that the HTML Standard does not have yet.
//!
//! @see <https://github.com/whatwg/html/pull/10995>
//! @see <https://github.com/whatwg/html/issues/10707>

use markuplint_dom::arena::{DomArena, NodeId};
use markuplint_dom::helpers::{get_attr_node_from_el, has_attr};
use markuplint_dom::node::DomNode;
use markuplint_types::spec::types::MLMLSpec;

use crate::slot_assignment::shadow_root_template;
use crate::tree_scope::{
    ShadowRootAttachment, TreeRoot, declarative_shadow_root_attachment, dom_value, element_by_id_of,
};

/// The longest chain of reference targets that is followed: a bound keeps a cycle of IDs from looping.
const MAX_DEPTH: usize = 32;

/// TS `resolveForwardedReference`: the element that a reference to `el` resolves to. `Some(el)` when its shadow root
/// has no reference target; the element it is forwarded to; or `None` when it is forwarded and the markup does not
/// tell where (a dynamic value, an ID that no element of the shadow root has, a `template` that may attach the shadow
/// root).
#[must_use]
pub fn resolve_forwarded_reference(arena: &DomArena, spec: &MLMLSpec, el: NodeId) -> Option<NodeId> {
    let mut current = el;
    for _ in 0..MAX_DEPTH {
        let Some(template) = shadow_root_template(arena, spec, current) else {
            // A `template` that asks for a reference target but whose shadow root is not known to attach (its
            // `shadowrootmode` is known only when it is rendered) may forward the reference
            let undecided = arena.children_of(current).unwrap_or_default().iter().any(|&child| {
                matches!(arena.get(child), Some(DomNode::Element(_)))
                    && has_attr(arena, child, "shadowrootreferencetarget")
                    && declarative_shadow_root_attachment(arena, spec, child) == ShadowRootAttachment::Unknown
            });
            return (!undecided).then_some(current);
        };
        let attr = arena
            .get(template)
            .and_then(DomNode::as_element)
            .and_then(|template| get_attr_node_from_el(template, "shadowrootreferencetarget"));
        // TS `MLShadowRoot#mayHaveReferenceTarget`: the attribute is there with a value that is not empty, or one
        // that is not known until it is rendered
        let Some(attr) = attr else {
            return Some(current);
        };
        let id = dom_value(attr);
        if id.as_deref() == Some("") {
            return Some(current);
        }
        current = element_by_id_of(arena, spec, TreeRoot::Content(template), &id?)?;
    }
    None
}
