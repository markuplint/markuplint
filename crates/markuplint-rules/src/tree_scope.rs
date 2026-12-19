//! The trees of a document: the Rust counterpart of `tree-scope.ts` of `ml-core` and of the
//! tree-aware `getRootNode()`, `findElementById()`, `querySelectorAll()` / `deepQuerySelectorAll()`
//! and `treeParentElement` of its DOM, which the TS rules read through `getElementByIdInTree`,
//! `querySelectorAllInTree` and `getDOMValue` of `packages/@markuplint/rules/src/helpers.ts`.
//!
//! The tree of a node is the document, the content of an HTML `template` element
//! ([`is_html_template_element`]), or a declarative shadow root (the content of a `template` element
//! whose shadow root is attached to its parent). An id is unique in its tree, and an id reference is
//! resolved in its tree.
//!
//! The arena keeps the content of a `template` element as the children of the element, as the TS
//! syntax tree does, so the boundary is made here and not by the shape of the arena: the parent
//! links (`parent_id`) go on to the `template` element, since the content model of a `template`
//! is validated against what the arena puts in it.
//!
//! @see <https://dom.spec.whatwg.org/#concept-tree>
//! @see <https://html.spec.whatwg.org/multipage/dom.html#the-id-attribute>
//! @see <https://html.spec.whatwg.org/multipage/scripting.html#the-template-element>

use std::collections::HashMap;

use markuplint_core::mlast::{MLASTAttr, MLASTHTMLAttr, SlotElement};
use markuplint_dom::arena::{DomArena, NodeId};
use markuplint_dom::helpers::{attr_value, get_attr_node_from_el, is_absent, is_named_by};
use markuplint_dom::node::DomNode;
use markuplint_dom::pretender::PretenderContext;
use markuplint_dom::tree::element_local_name;
use markuplint_types::spec::types::MLMLSpec;

use crate::declared_elements::{pretender_declared_elements, with_pretender_declared_elements};
use crate::decode::decode_entities;
use crate::helpers::{is_html_template_element, is_unresolved_component};
use crate::slot_assignment::shadow_root_template;

pub use markuplint_dom::tree::{
    ShadowRootAttachment, declarative_shadow_root_attachment, is_in_no_tree, is_transparent, shadow_host,
    templates_of_host,
};

/// The root of a tree (TS `getRootNode()`).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum TreeRoot {
    /// The document (or the fragment the file is parsed as).
    Document,
    /// The content of the HTML `template` element with this id: a `DocumentFragment`, or the
    /// declarative shadow root when one is attached to the parent of the element.
    Content(NodeId),
    /// A `template` element that is in no tree ([`Trees::is_in_no_tree`]): it is its own root.
    NoTree(NodeId),
}

/// The tree of every node of an arena, computed once per rule run.
pub struct Trees<'a> {
    arena: &'a DomArena,
    spec: &'a MLMLSpec,
    roots: HashMap<NodeId, TreeRoot>,
    /// The elements of each tree in the order of the markup (TS `querySelectorAll` of the root).
    elements: HashMap<TreeRoot, Vec<NodeId>>,
    /// The first element of each tree for each id, as the DOM has the id (TS `findElementById`).
    ids: HashMap<TreeRoot, HashMap<String, NodeId>>,
}

impl<'a> Trees<'a> {
    #[must_use]
    pub fn new(arena: &'a DomArena, spec: &'a MLMLSpec) -> Self {
        let mut trees = Self {
            arena,
            spec,
            roots: HashMap::new(),
            elements: HashMap::new(),
            ids: HashMap::new(),
        };
        if let Some(doc) = arena.document() {
            let children = doc.children().to_vec();
            trees.walk(&children, TreeRoot::Document);
        }
        trees
    }

    fn walk(&mut self, children: &[NodeId], root: TreeRoot) {
        for &child in children {
            let Some(node) = self.arena.get(child) else {
                continue;
            };
            let mut children_root = root;
            let mut declared_after: &[NodeId] = &[];
            if let DomNode::Element(el) = node {
                let own_root = if is_in_no_tree(self.arena, self.spec, child) {
                    TreeRoot::NoTree(child)
                } else {
                    root
                };
                self.roots.insert(child, own_root);
                if !matches!(own_root, TreeRoot::NoTree(_)) {
                    self.elements.entry(own_root).or_default().push(child);
                    self.add_id(child, own_root);
                    // What a pretender declares is rendered by the component in its tree, in the order it renders
                    // it (TS `MLParentNode#elementsInTreeOrder`): the ids of the tree have it, the elements that a
                    // query of the tree finds do not
                    if let Some((before, after)) = pretender_declared_elements(self.arena, self.spec, child) {
                        for &declared in before {
                            self.add_declared(declared, own_root);
                        }
                        declared_after = after;
                    }
                }
                if is_html_template_element(el, self.spec) {
                    children_root = TreeRoot::Content(child);
                }
            } else {
                self.roots.insert(child, root);
            }
            let grand_children = node.children().to_vec();
            self.walk(&grand_children, children_root);
            for &declared in declared_after {
                self.add_declared(declared, root);
            }
        }
    }

    /// An element that a pretender declares: it is in the tree `root` of the pretended element.
    fn add_declared(&mut self, declared: NodeId, root: TreeRoot) {
        self.roots.insert(declared, root);
        self.add_id(declared, root);
    }

    /// The id of the element, the first of the tree to have it.
    fn add_id(&mut self, element: NodeId, root: TreeRoot) {
        if let Some(id) = self
            .arena
            .get(element)
            .and_then(DomNode::as_element)
            .and_then(|el| get_attr_node_from_el(el, "id"))
            .and_then(dom_value)
            && !id.is_empty()
        {
            self.ids.entry(root).or_default().entry(id).or_insert(element);
        }
    }

    /// TS `getRootNode()`. A node that is not in the document (a virtual element) is taken as in
    /// the document.
    #[must_use]
    pub fn root_of(&self, id: NodeId) -> TreeRoot {
        self.roots.get(&id).copied().unwrap_or(TreeRoot::Document)
    }

    /// TS `MLElement#isInNoTree`: an HTML `template` element that a declarative shadow root is
    /// attached to, or may be. The parser inserts it into no tree, so it is found by no query of a
    /// tree, and what it refers to is not resolved.
    #[must_use]
    pub fn is_in_no_tree(&self, id: NodeId) -> bool {
        matches!(self.root_of(id), TreeRoot::NoTree(_))
    }

    /// The elements of the tree in the order of the markup (TS `root.querySelectorAll('*')`); none
    /// for [`TreeRoot::NoTree`].
    #[must_use]
    pub fn elements_of(&self, root: TreeRoot) -> &[NodeId] {
        self.elements.get(&root).map_or(&[], Vec::as_slice)
    }

    /// TS `findElementById` of the root: the first element of the tree whose id, as the DOM has it,
    /// is `id`.
    #[must_use]
    pub fn element_by_id(&self, root: TreeRoot, id: &str) -> Option<NodeId> {
        self.ids.get(&root)?.get(id).copied()
    }

    /// TS `getElementByIdInTree` (`packages/@markuplint/rules/src/helpers.ts`): the element that a
    /// reference written in an attribute of `el` resolves to, in the tree of `el`. The reference is
    /// compared with its character references resolved, unless it is written as code
    /// (`is_expression`). `None` when `el` is in no tree.
    #[must_use]
    pub fn element_by_id_in_tree(&self, el: NodeId, reference: &str, is_expression: bool) -> Option<NodeId> {
        let root = self.root_of(el);
        if let TreeRoot::NoTree(_) = root {
            return None;
        }
        if is_expression {
            self.element_by_id(root, reference)
        } else {
            self.element_by_id(root, &decode_or_keep(reference))
        }
    }

    /// TS `querySelectorAllInTree`: the elements of the tree of `el`; none when `el` is in no tree.
    #[must_use]
    pub fn elements_in_tree_of(&self, el: NodeId) -> &[NodeId] {
        self.elements_of(self.root_of(el))
    }

    /// TS `treeParentElement`: the parent element in the tree of the node. `None` at the top of
    /// the content of an HTML `template` element (whose arena parent is the `template` element), for
    /// a `template` element that is in no tree, and at the top of the document.
    #[must_use]
    pub fn tree_parent_element(&self, id: NodeId) -> Option<NodeId> {
        markuplint_dom::tree::tree_parent_element(self.arena, Some(self.spec), id)
    }

    /// The ancestors of the node in its tree, nearest first (what TS `closest()` walks, without the
    /// node itself).
    pub fn tree_ancestor_elements(&self, id: NodeId) -> impl Iterator<Item = NodeId> + '_ {
        std::iter::successors(self.tree_parent_element(id), move |&parent| {
            self.tree_parent_element(parent)
        })
    }

    /// TS `contains()` of an element asked about another node: whether `other` is an inclusive
    /// descendant of `ancestor` in the tree of `ancestor`.
    #[must_use]
    pub fn contains(&self, ancestor: NodeId, other: NodeId) -> bool {
        ancestor == other
            || (self.root_of(ancestor) == self.root_of(other)
                && self.tree_ancestor_elements(other).any(|id| id == ancestor))
    }

    /// TS `el.querySelectorAll('*')`: the descendant elements of `ancestor` in its tree, in the order
    /// of the markup. An HTML `template` element has none (what it holds is its content, a tree of
    /// its own), and a `template` element that is in no tree is not one of them.
    #[must_use]
    pub fn descendant_elements_in_tree(&self, ancestor: NodeId) -> Vec<NodeId> {
        let mut out = Vec::new();
        let Some(el) = self.arena.get(ancestor) else {
            return out;
        };
        if el
            .as_element()
            .is_some_and(|el| is_html_template_element(el, self.spec))
        {
            return out;
        }
        self.collect_descendants(el.children(), &mut out);
        out
    }

    fn collect_descendants(&self, children: &[NodeId], out: &mut Vec<NodeId>) {
        for &child in children {
            let Some(node) = self.arena.get(child) else {
                continue;
            };
            match node {
                DomNode::Element(el) => {
                    if !self.is_in_no_tree(child) {
                        out.push(child);
                    }
                    if !is_html_template_element(el, self.spec) {
                        self.collect_descendants(node.children(), out);
                    }
                }
                DomNode::PSBlock(_) => self.collect_descendants(node.children(), out),
                _ => {}
            }
        }
    }
}

/// TS `getRootNode()` of one node, found by walking up from it (TS `#findTreeRoot`), for a caller
/// that asks about a few nodes and does not build [`Trees`]. It agrees with [`Trees::root_of`].
#[must_use]
pub fn root_of(arena: &DomArena, spec: &MLMLSpec, node_id: NodeId) -> TreeRoot {
    if is_in_no_tree(arena, spec, node_id) {
        return TreeRoot::NoTree(node_id);
    }
    let mut current = arena.get(node_id).and_then(DomNode::parent_id);
    while let Some(id) = current {
        let Some(node) = arena.get(id) else {
            break;
        };
        if node.as_element().is_some_and(|el| is_html_template_element(el, spec)) {
            return TreeRoot::Content(id);
        }
        current = node.parent_id();
    }
    TreeRoot::Document
}

/// TS `findElementById` of the tree `root`, for a caller without [`Trees`]: the first element of the
/// tree whose id, as the DOM has it, is `id`. `None` for [`TreeRoot::NoTree`].
///
/// The accessible name of every element may resolve `aria-labelledby` through here, so a scan of
/// the arena per call makes a rule quadratic in the size of the document. The elements are indexed
/// by id once per arena ([`ids_of`]); only the few that share an id are walked up to their root.
#[must_use]
pub fn element_by_id_of(arena: &DomArena, spec: &MLMLSpec, root: TreeRoot, id: &str) -> Option<NodeId> {
    if matches!(root, TreeRoot::NoTree(_)) {
        return None;
    }
    ids_of(arena, spec)
        .get(id)?
        .iter()
        .copied()
        .find(|&node_id| root_of(arena, spec, node_id) == root)
}

/// The key of an answer of [`DomArena::memoize`] that is about the whole arena and not one node.
const WHOLE_ARENA: NodeId = 0;

/// The elements of the arena for each id, as the DOM has it, in the order of
/// [`DomArena::elements`] with the elements that a pretender declares put in where the component renders them
/// ([`with_pretender_declared_elements`]), whatever tree they are in. Computed once per arena.
fn ids_of(arena: &DomArena, spec: &MLMLSpec) -> std::sync::Arc<HashMap<String, Vec<NodeId>>> {
    arena.memoize("element-ids", WHOLE_ARENA, || {
        let mut ids: HashMap<String, Vec<NodeId>> = HashMap::new();
        for node_id in with_pretender_declared_elements(arena, spec, arena.elements().map(|(id, _)| id)) {
            if let Some(id) = arena
                .get(node_id)
                .and_then(DomNode::as_element)
                .and_then(|el| get_attr_node_from_el(el, "id"))
                .and_then(dom_value)
            {
                ids.entry(id).or_default().push(node_id);
            }
        }
        ids
    })
}

/// TS `isUnknownValueAttr` (`ml-spec/src/algorithm/dom/has-unknown-id.ts`): the attribute is there and its
/// value is not known until it is rendered (`aria-labelledby={id}`). An attribute that the framework does not
/// output (`id={undefined}`) is not found by [`get_attr_node_from_el`], so it is not counted either.
#[must_use]
pub fn is_unknown_value_attr(attr: Option<&MLASTHTMLAttr>) -> bool {
    attr.is_some_and(|attr| attr.is_dynamic_value == Some(true))
}

/// TS `hasElementOfUnknownId` (`ml-spec/src/algorithm/dom/has-unknown-id.ts`), which answers from
/// `MLElement#treeMayHoldUnknownId`: whether the tree that the element is in (the document, the content of a
/// `template` element or a shadow root, each a tree of its own) may hold an element whose `id` the markup does not
/// tell. Such an element is not found by its id, and a reference to an id that no element has may be a reference to
/// it. A rule that reports a reference to nothing, or an algorithm that decides from the element that a reference
/// finds, takes such a tree to be undecidable instead. `no-refer-to-non-existent-id`, `is_valid_landmark_role`
/// (`aria/computed_role.rs`: a landmark that refers to it has a name) and `accname_may_come_from_unknown_content`
/// (`helpers.rs`) read it, and `is_role_unknown` rests on the same premise for a `role` that code gives: a change to
/// the criterion belongs to all of them. What counts is [`may_bring_unknown_id`].
///
/// That is a decision of markuplint, as it does not decide what it cannot know, and not text of a specification:
/// the specifications define an id and an id reference, and not an id that is not known yet. Nor do they say
/// anything of a source file: a file that is a part of a page (a component of a framework, a partial: TS
/// `MLDocument#isFragment`, the arena's [`DomArena::is_fragment`], which a parser gives, an HTML file without a
/// document type and an `html` element, or any file in `parserOptions.documentMode: 'fragment'`) is completed by
/// another file, which may hold the id, so its document is a tree that may hold it. A file that is the whole
/// document (`<!doctype html><html>`, or `documentMode: 'document'`) is decided by its markup.
///
/// `false` for an element that is in no tree ([`TreeRoot::NoTree`]). The answer is the same for every element of
/// the tree, so the trees that have such an element are found once per arena.
///
/// @see <https://html.spec.whatwg.org/multipage/dom.html#the-id-attribute>
#[must_use]
pub fn has_element_of_unknown_id(arena: &DomArena, spec: &MLMLSpec, node_id: NodeId) -> bool {
    let root = root_of(arena, spec, node_id);
    if matches!(root, TreeRoot::NoTree(_)) {
        return false;
    }
    // The document of a file that is a part of a page (TS `MLDocument#isFragment`)
    if root == TreeRoot::Document && arena.is_fragment() {
        return true;
    }
    roots_of_unknown_id(arena, spec).contains(&root)
}

/// The trees that may hold an element whose `id` the markup does not tell ([`has_element_of_unknown_id`]), computed
/// once per arena (TS `collectTrees` of `ml-core/src/ml-dom/helper/unknown-id.ts`).
fn roots_of_unknown_id(arena: &DomArena, spec: &MLMLSpec) -> std::sync::Arc<std::collections::HashSet<TreeRoot>> {
    arena.memoize("roots-of-unknown-id", WHOLE_ARENA, || {
        (0..arena.len())
            .filter(|&node_id| may_bring_unknown_id(arena, spec, node_id))
            .map(|node_id| root_of(arena, spec, node_id))
            .filter(|root| !matches!(root, TreeRoot::NoTree(_)))
            .collect()
    })
}

/// TS `mayBringUnknownId` (`ml-core/src/ml-dom/helper/unknown-id.ts`, whose module comment says why each counts):
/// whether the node may put an element whose `id` the markup does not tell into its tree:
///
/// - a block of a template language or an expression that has no behavior;
/// - an element whose `id` is a value that code gives, or a later `id` of the same element that is;
/// - a spread after the last `id` attribute, or one without an `id` attribute; a spread that overrides the
///   attributes wherever they are written (`x-bind="obj"` of Alpine.js) wherever it is;
/// - an attribute that replaces the children with markup that the template does not show (`v-html`);
/// - a component that no pretender resolved, unless the language says that it renders what it is given (Vue's
///   built-in components) and no pretender stands for it;
/// - a pretender whose content is not known, which has no declarative shadow root in its place;
/// - the `slot` of a framework;
/// - an element that a pretender declares that is one of the above (an `id` that is `{ dynamic: true }`, an
///   attribute taken over from the usage site that is a spread, a component name).
fn may_bring_unknown_id(arena: &DomArena, spec: &MLMLSpec, node_id: NodeId) -> bool {
    let el = match arena.get(node_id) {
        Some(DomNode::PSBlock(block)) => return block.block_behavior.is_none(),
        Some(DomNode::Element(el)) => el,
        _ => return false,
    };
    // What a pretender declares is in the tree as well, and what it brings is read as any other element, unless a
    // declarative shadow root is rendered in its place
    if let Some(origin) = crate::declared_elements::declared_origin(arena, node_id)
        && pretender_declared_elements(arena, spec, origin).is_none()
    {
        return false;
    }

    // The attributes follow a pretender, so the spread is the one of the element that the id would be on. An
    // element can write `id` twice (`id="a" :id="x"`): the later one wins in the languages that have a spread
    // attribute, so a dynamic one among them is not known, and a spread is overridden only by the last one
    let mut last_id_index = None;
    for (index, attr) in el.attributes.iter().enumerate() {
        if let MLASTAttr::HTMLAttr(html_attr) = attr
            && !is_absent(html_attr)
            && is_named_by(el, html_attr, "id")
        {
            if html_attr.is_dynamic_value == Some(true) {
                return true;
            }
            last_id_index = Some(index);
        }
    }
    if el.attributes.iter().enumerate().any(|(index, attr)| {
        attr.is_spread() && (last_id_index.is_none_or(|last| index > last) || attr.spread_overrides_written())
    }) {
        return true;
    }

    if el.attributes.iter().any(|attr| {
        matches!(attr, MLASTAttr::HTMLAttr(html_attr) if html_attr.is_inner_html == Some(true) && !is_absent(html_attr))
    }) {
        return true;
    }

    let pretended = match &el.pretender_context {
        Some(PretenderContext::Pretender(pretended)) => Some(pretended),
        _ => None,
    };

    // The name of an element that a pretender stands for is the pretender's, so only the name written is asked
    if is_unresolved_component(el) && (pretended.is_some() || !el.is_pass_through_component) {
        return true;
    }

    if pretended
        .and_then(|pretended| pretended.slot_content.as_ref())
        .is_some_and(|content| content.mutable)
        && shadow_root_template(arena, spec, node_id).is_none()
    {
        return true;
    }

    element_local_name(el) == "slot" && arena.settings().slot_element == SlotElement::Framework
}

/// TS `MLElement#attributeMayBeSetByCode` (the spread part): code may set or override the attribute `name`, so that
/// what the markup tells of it is not what the element has: a spread attribute after the last attribute of that name,
/// or one on an element without it (a spread that overrides the attributes wherever they are written,
/// `spreadOverridesWritten` of Alpine.js, counts wherever it is). The attributes follow a pretender, so the spread is
/// the one of the element that the attribute would be on.
///
/// Known limitation: TS also counts a component that its `as` attribute makes stand for an element
/// (`PretenderContextPretender#fromAsAttribute`), which the Rust pretender context does not record.
#[must_use]
pub fn attribute_may_be_set_by_code(el: &markuplint_dom::node::ElementData, name: &str) -> bool {
    if !el.attributes.iter().any(MLASTAttr::is_spread) {
        return false;
    }
    let mut last_index = None;
    for (index, attr) in el.attributes.iter().enumerate() {
        if let MLASTAttr::HTMLAttr(html_attr) = attr
            && !is_absent(html_attr)
            && is_named_by(el, html_attr, name)
        {
            last_index = Some(index);
        }
    }
    el.attributes.iter().enumerate().any(|(index, attr)| {
        attr.is_spread() && (last_index.is_none_or(|last| index > last) || attr.spread_overrides_written())
    })
}

/// TS `MLAttr#isExpressionValue`: the value is written as code, a string with no character reference
/// in it. A value that the framework has rendered ([`MLASTHTMLAttr::value_decoded`]) is the string that the DOM has
/// as well, whose character references are decoded already, so it is not decoded again either.
#[must_use]
pub fn is_expression(attr: &MLASTHTMLAttr) -> bool {
    attr.is_expression_value == Some(true) || attr.value_decoded == Some(true)
}

/// TS `getDOMValue` (`tree-scope.ts` of `ml-core`): the string that the DOM has for an attribute,
/// with the character references in the markup resolved (`a&#x62;` is `ab`). A value written as code
/// is a string already, with no character reference in it. `None` when the value is not known
/// until it is rendered (a dynamic value), or the attribute is a directive.
#[must_use]
pub fn dom_value(attr: &MLASTHTMLAttr) -> Option<String> {
    dom_value_of(attr, attr_value(attr))
}

/// [`dom_value`] of a part of the value as it is written (one token of a list).
#[must_use]
pub fn dom_value_of(attr: &MLASTHTMLAttr, written: &str) -> Option<String> {
    if attr.is_dynamic_value == Some(true) || attr.is_directive == Some(true) {
        return None;
    }
    if is_expression(attr) {
        return Some(written.to_owned());
    }
    Some(decode_or_keep(written))
}

/// TS `decodeEntities`, which keeps an unpaired surrogate that a Rust `String` cannot hold: such
/// a value is kept as written.
pub fn decode_or_keep(written: &str) -> String {
    decode_entities(written).unwrap_or_else(|| written.to_owned())
}

#[cfg(test)]
mod tests;
