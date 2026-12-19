//! TS `getReferenceForwardingHosts` of `ml-core` (`helper/tree-scope.ts`): the direction of the reference target of
//! a declarative shadow root that the accessible name reads, from the element to the hosts whose references reach it.

use markuplint_dom::arena::{DomArena, NodeId};
use markuplint_dom::helpers::get_attr_node_from_el;
use markuplint_dom::node::DomNode;
use markuplint_types::spec::types::MLMLSpec;

use crate::slot_assignment::shadow_root_template;
use crate::tree_scope::{TreeRoot, dom_value, root_of, shadow_host};

/// TS `getReferenceForwardingHosts`: the hosts whose references are forwarded to the element. When the element is
/// the one that the reference target of its shadow root names, a reference to the host (`<label for>` of the host)
/// is a reference to the element, and so on up when the host is itself the target of the shadow root it is in. The
/// nearest host is first.
///
/// An empty `shadowrootreferencetarget` finds no element and a dynamic one is not known, so neither forwards.
///
/// @see <https://github.com/whatwg/html/pull/10995>
#[must_use]
pub fn reference_forwarding_hosts(arena: &DomArena, spec: &MLMLSpec, node_id: NodeId) -> Vec<NodeId> {
    let mut hosts = Vec::new();
    let mut current = node_id;
    loop {
        let TreeRoot::Content(template) = root_of(arena, spec, current) else {
            return hosts;
        };
        // The content of a `template` is a shadow root only when it is attached to the host
        let Some(host) = shadow_host(arena, template) else {
            return hosts;
        };
        if shadow_root_template(arena, spec, host) != Some(template) {
            return hosts;
        }
        let id = arena
            .get(current)
            .and_then(DomNode::as_element)
            .and_then(|el| get_attr_node_from_el(el, "id"))
            .and_then(dom_value);
        let target = arena
            .get(template)
            .and_then(DomNode::as_element)
            .and_then(|el| get_attr_node_from_el(el, "shadowrootreferencetarget"))
            .and_then(dom_value);
        match (id, target) {
            (Some(id), Some(target)) if !id.is_empty() && id == target => {}
            _ => return hosts,
        }
        // The host is in a tree above the one of the shadow root, so the walk ends at a document
        hosts.push(host);
        current = host;
    }
}
