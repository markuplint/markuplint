use std::cell::RefCell;
use std::collections::HashMap;
use std::sync::Arc;

use markuplint_core::pretender::PretenderAriaName;
use markuplint_dom::arena::{DomArena, NodeId};
use markuplint_dom::helpers as dom;
use markuplint_types::spec::aria::ARIAVersion;
use markuplint_types::spec::types::MLMLSpec;

use super::helpers::{EMBEDDED_CONTROL_ROLES, is_native_embedded_control};
use super::{AccnameResolver, AccnameVisit};
use crate::aria::reference_forwarding::reference_forwarding_hosts;
use crate::conditional_block::{expand_conditional_blocks, may_be_absent_with};
use crate::helpers::is_html_template_element;
use crate::slot_assignment::{get_assigned_nodes, shadow_root_template, tree_parent_element};
use crate::tree_scope::{TreeRoot, decode_or_keep, dom_value, element_by_id_of, root_of};

/// The key of an answer of [`DomArena::memoize`] that is about the whole arena and not one node.
const WHOLE_ARENA: NodeId = 0;

/// The `label` elements of the arena for each value of their `for`, as the DOM has it, in the
/// order of [`DomArena::elements`], whatever tree they are in. The name of every labelable element
/// looks its labels up, so a scan of the arena per lookup makes a rule quadratic in the size of the
/// document; this is computed once per arena.
fn labels_by_for(arena: &DomArena) -> Arc<HashMap<String, Vec<NodeId>>> {
    arena.memoize("labels-by-for", WHOLE_ARENA, || {
        let mut labels: HashMap<String, Vec<NodeId>> = HashMap::new();
        for (node_id, el) in arena.elements() {
            if !el.base.node_name.eq_ignore_ascii_case("label") {
                continue;
            }
            if let Some(value) = dom::get_attr_node_from_el(el, "for").and_then(dom_value) {
                labels.entry(value).or_default().push(node_id);
            }
        }
        labels
    })
}

/// The name TS `@markuplint/ml-core` gives a pretended element whose pretender
/// says it has a name (`aria: { name: true }`) without saying which.
pub const PRETENDER_NAME_SENTINEL: &str = "some-name(Pretender Options)";

/// An id is resolved in the tree of the element whose name is computed (TS `createMLCoreResolver`):
/// not in the content of a `template` outside of it, and an element that is in no tree (a `template`
/// that a declarative shadow root is attached to) resolves nothing. The ids the algorithm hands over
/// are the ones written in the markup, so the character references are resolved on both sides, as
/// the DOM has them.
pub struct SpecAccnameResolver<'a> {
    spec: &'a MLMLSpec,
    arena: &'a DomArena,
    version: ARIAVersion,
    root: TreeRoot,
    visits: RefCell<HashMap<NodeId, Vec<AccnameVisit>>>,
    /// Whether the branches of the conditional blocks are read as one (TS `everyBranch`).
    every_branch: bool,
}

impl<'a> SpecAccnameResolver<'a> {
    /// `node_id` is the element whose name is computed, in whose tree the ids are resolved.
    pub fn new(spec: &'a MLMLSpec, arena: &'a DomArena, version: ARIAVersion, node_id: NodeId) -> Self {
        Self {
            spec,
            arena,
            version,
            root: root_of(arena, spec, node_id),
            visits: RefCell::new(HashMap::new()),
            every_branch: false,
        }
    }

    /// Reads the branches of the conditional blocks as one: every branch is rendered at once, and a
    /// lookup of a name that takes one child reads each that a branch may leave out (TS `everyBranch`).
    /// Which branch is rendered is not known from the markup, so a caller that must not report on what it
    /// cannot know reads them all.
    #[must_use]
    pub fn every_branch(mut self) -> Self {
        self.every_branch = true;
        self
    }

    /// What [`AccnameResolver::on_visit`] was told, by element (TS `getAccnameVisits`).
    pub fn into_visits(self) -> HashMap<NodeId, Vec<AccnameVisit>> {
        self.visits.into_inner()
    }
}

/// TS `getRenderedChildNodes`: the children the accessible name computation renders for the element,
/// or `None` for the children as written. See [`SpecAccnameResolver::get_child_nodes`].
pub fn rendered_child_nodes(spec: &MLMLSpec, arena: &DomArena, node_id: NodeId) -> Option<Vec<NodeId>> {
    if let Some(template) = shadow_root_template(arena, spec, node_id) {
        return Some(arena.child_nodes(template));
    }
    if let Some(assigned) = get_assigned_nodes(arena, spec, node_id)
        && !assigned.is_empty()
    {
        return Some(assigned);
    }
    if let Some(children) = arena.pretender_rendered_children(node_id) {
        return Some(children);
    }
    if arena
        .get(node_id)
        .and_then(|node| node.as_element())
        .is_some_and(|el| is_html_template_element(el, spec))
    {
        return Some(Vec::new());
    }
    None
}

impl AccnameResolver for SpecAccnameResolver<'_> {
    fn get_element_by_id(&self, id: &str) -> Option<NodeId> {
        element_by_id_of(self.arena, self.spec, self.root, &decode_or_keep(id))
    }

    fn get_labels_for_id(&self, id: &str) -> Vec<NodeId> {
        if matches!(self.root, TreeRoot::NoTree(_)) {
            return Vec::new();
        }
        let dom_id = decode_or_keep(id);
        let labels_in = |root: TreeRoot, for_id: &str| -> Vec<NodeId> {
            labels_by_for(self.arena).get(for_id).map_or_else(Vec::new, |labels| {
                labels
                    .iter()
                    .copied()
                    .filter(|&node_id| root_of(self.arena, self.spec, node_id) == root)
                    .collect()
            })
        };
        let mut labels = labels_in(self.root, &dom_id);
        // A reference to a host resolves to the element that the reference target of its shadow root names, so a
        // label of the host labels that element (a proposal, whatwg/html#10995)
        let element = element_by_id_of(self.arena, self.spec, self.root, &dom_id);
        for host in element.map_or_else(Vec::new, |el| reference_forwarding_hosts(self.arena, self.spec, el)) {
            let host_root = root_of(self.arena, self.spec, host);
            let host_id = self
                .arena
                .get(host)
                .and_then(|node| node.as_element())
                .and_then(|host_el| dom::get_attr_node_from_el(host_el, "id"))
                .and_then(dom_value);
            if let Some(host_id) = host_id.filter(|id| !id.is_empty())
                && !matches!(host_root, TreeRoot::NoTree(_))
            {
                labels.extend(labels_in(host_root, &host_id));
            }
        }
        labels
    }

    fn allows_name_from_content(&self, node_id: NodeId) -> bool {
        use crate::aria::computed_role;
        let cr = computed_role::get_computed_role(self.spec, self.arena, node_id, self.version, true);
        cr.role.as_ref().is_some_and(|r| {
            markuplint_types::spec::aria::get_role_spec(self.spec, &r.name, self.version)
                .is_some_and(|rs| rs.accessible_name_from_content == Some(true))
        })
    }

    fn is_hidden(&self, node_id: NodeId) -> bool {
        crate::aria::value::is_aria_true(dom::get_attr_value(self.arena, node_id, "aria-hidden"))
            || dom::has_attr(self.arena, node_id, "hidden")
    }

    fn is_embedded_control(&self, node_id: NodeId) -> bool {
        use crate::aria::computed_role;
        let cr = computed_role::get_computed_role(self.spec, self.arena, node_id, self.version, true);
        match cr.role {
            Some(role) => EMBEDDED_CONTROL_ROLES.contains(&role.name.as_str()),
            // TS `isNativeEmbeddedControl`: a native control that has no role
            None => self
                .arena
                .get(node_id)
                .and_then(|node| node.as_element())
                .is_some_and(is_native_embedded_control),
        }
    }

    /// TS `getPrecomputedName` of `@markuplint/ml-core`: the `aria.name` of the
    /// pretender. `{ fromAttr }` reads the attribute the user wrote on the
    /// component (case-insensitively), not one of the pretender's.
    fn get_precomputed_name(&self, node_id: NodeId) -> Option<String> {
        let pretended = self.arena.get(node_id)?.as_element()?.pretended()?;
        match pretended.aria.as_ref()?.name.as_ref()? {
            PretenderAriaName::Bool(_) => Some(PRETENDER_NAME_SENTINEL.to_owned()),
            PretenderAriaName::FromAttr { from_attr } => {
                let value = pretended.original.attributes.iter().find_map(|attr| match attr {
                    markuplint_core::mlast::MLASTAttr::HTMLAttr(a)
                        // Of two attributes of one name, the one that `getAttrValue` reads (TS `findDecidingAttr`)
                        if !markuplint_dom::helpers::is_absent(a)
                            && !markuplint_dom::helpers::is_not_deciding(a)
                            && a.node_name.eq_ignore_ascii_case(from_attr) =>
                    {
                        Some(markuplint_dom::helpers::attr_value(a))
                    }
                    _ => None,
                })?;
                (!value.is_empty()).then(|| value.to_owned())
            }
        }
    }

    fn is_exposed_as_presentational(&self, node_id: NodeId) -> bool {
        use crate::aria::computed_role;
        let computed = computed_role::get_computed_role(self.spec, self.arena, node_id, self.version, false);
        computed
            .role
            .is_some_and(|role| !role.is_implicit && matches!(role.name.as_str(), "presentation" | "none"))
    }

    fn on_visit(&self, node_id: NodeId, visit: AccnameVisit) {
        self.visits.borrow_mut().entry(node_id).or_default().push(visit);
    }

    /// TS `getTreeParentElement`: the parent element in the tree of the element, which ends at the
    /// top of the content of a `template`.
    fn get_tree_parent_element(&self, arena: &DomArena, node_id: NodeId) -> Option<NodeId> {
        tree_parent_element(arena, self.spec, node_id)
    }

    /// TS `getRenderedChildNodes` of `@markuplint/ml-core`: the children the computation renders
    /// for the element.
    ///
    /// An ordinary `template` element contributes none: its content is another tree and is not
    /// rendered where the element is written. A host renders the child nodes of its declarative
    /// shadow root, of either mode. A `template` whose shadow root is only maybe attached
    /// contributes none too, because that root is not there to read. A slot whose assignment is not
    /// known contributes its own children, so a rule that must not report on what it cannot know
    /// asks [`get_assigned_nodes`] itself.
    ///
    /// The shadow root comes first, for a pretended component too: it is attached to a pretended
    /// host only when the component renders the children written in it in itself, and then it is
    /// rendered in place of what the component renders. Otherwise a pretended component is
    /// unchanged: it renders no children when it never renders its children (`slots: null`), so text
    /// written inside `<Img>Save</Img>` does not become its name. `contents` may wrap the children
    /// given at the usage site.
    ///
    /// > The template contents of a template element are not children of the element itself.
    ///
    /// > If the current node has an attached shadow root, set the rendered child nodes to be the
    /// > child nodes of the shadow root.
    ///
    /// > Otherwise, if the current node is a slot with assigned nodes, set the rendered child nodes
    /// > to be the assigned nodes of the current node.
    ///
    /// > Otherwise, set the rendered child nodes to be the child nodes of the current node.
    ///
    /// @see <https://html.spec.whatwg.org/multipage/scripting.html#the-template-element>
    /// @see <https://w3c.github.io/accname/#comp_name_from_content>
    fn get_child_nodes(&self, node_id: NodeId) -> Option<Vec<NodeId>> {
        let rendered = rendered_child_nodes(self.spec, self.arena, node_id);
        if !self.every_branch {
            return rendered;
        }
        // TS `getRenderedChildNodes(el, { everyBranch })`: the nodes as written, expanded
        let nodes = rendered.unwrap_or_else(|| self.arena.child_nodes(node_id));
        Some(expand_conditional_blocks(self.arena, &nodes))
    }

    fn reads_every_branch(&self) -> bool {
        self.every_branch
    }

    fn may_be_absent_with(&self, absent: NodeId, rendered: NodeId) -> bool {
        may_be_absent_with(self.arena, absent, rendered)
    }
}
