use std::collections::HashMap;

use markuplint_core::mlast::{DocumentSettings, ElementType, MLASTAttr, NamespaceURI, SlotTarget};
use markuplint_dom::arena::{DomArena, NodeId};
use markuplint_dom::helpers::{get_attr_node_from_el, get_attr_value, get_attr_value_from_el, has_attr};
use markuplint_dom::node::{DomNode, ElementData};
use markuplint_types::check::js_regex::read_literal;
use markuplint_types::spec::aria::ARIAVersion;
use markuplint_types::spec::types::MLMLSpec;

use crate::aria::accname::resolver::rendered_child_nodes;
use crate::aria::computed_role::{get_computed_role, is_transparent_for_ownership, split_context_chain};
use crate::aria::owns::get_owning_parent_element;
use crate::aria_check::element_local_name;
use crate::conditional_block::expand_conditional_blocks;
use crate::slot_assignment::{get_assigned_nodes, shadow_root_template};
use crate::slot_content::slot_content;
use crate::tree_scope::{
    ShadowRootAttachment, TreeRoot, declarative_shadow_root_attachment, dom_value, element_by_id_of,
    has_element_of_unknown_id, root_of,
};

/// TS `match()` of `@markuplint/rules/src/helpers.ts`: a pattern in the form of a regular expression literal
/// (`/^[a-z]+$/i`, [`read_literal`]) is that regular expression, and any other is the text itself.
///
/// A literal that `RegExp` rejects fails the file with the configuration that holds it (TS `InvalidRegexLiteralError`).
pub fn pattern_match(needle: &str, pattern: &str) -> bool {
    match read_literal(pattern, false) {
        Some(Some(regex)) => regex.is_match(needle),
        Some(None) => {
            crate::diagnostic::report_option_literal("pattern", pattern);
            false
        }
        None => needle == pattern,
    }
}

/// TS `isPretenderAttrsUnknown` (`packages/@markuplint/rules/src/helpers.ts`): the element stands for an element that a
/// pretender of the configuration gives, and the pretender does not say that the component passes on the attributes
/// written at the usage site ([`Pretended::inherit_attrs`](markuplint_dom::pretender::Pretended::inherit_attrs)). Such an
/// element has only what the pretender gives (`attrs`), and a configuration that leaves `inheritAttrs` out does not say
/// that the component passes nothing on: a rule would read an attribute that the component may pass on as absent, so a
/// rule that reads the attributes does not judge it. Whether the element is named by the pretender or by an attribute
/// written at the usage site (an `as` attribute) does not change what is known of its attributes.
///
/// A component that its `as` attribute names with no pretender given for it is not one: its props are the attributes of
/// the element, and what of them is not known is told by [`attr_may_be_consumed`] and
/// [`attribute_may_be_set_by_code`].
#[must_use]
pub fn is_pretender_attrs_unknown(el: &ElementData) -> bool {
    el.pretended().is_some_and(|pretended| !pretended.inherit_attrs)
}

/// TS `isAttrUnknown`: the markup does not tell what the element has for an attribute that is written: its value is
/// known only when it is rendered (`is_dynamic_value`), the component that a bare `as` attribute makes stand for the
/// element may take it for itself ([`attr_may_be_consumed`]), or a spread attribute after it may override it
/// ([`attribute_may_be_set_by_code`]). A rule that judges the value or the presence of the attribute does not judge such
/// an attribute. An attribute that is not written is asked of its element: [`attribute_may_be_set_by_code`].
#[must_use]
pub fn is_attr_unknown(el: &ElementData, attr: &markuplint_core::mlast::MLASTHTMLAttr) -> bool {
    attr.is_dynamic_value == Some(true)
        || attr_may_be_consumed(el, attr)
        || attribute_may_be_set_by_code(el, markuplint_dom::helpers::attr_name(attr))
}

/// TS `el.hasMutableAttributes()`: an attribute is a spread or has a value that is not known, so
/// what the element renders may differ from what is written. An attribute that is known not to be
/// output (`is_absent`) does not change. It is true as well for a component that its `as` attribute
/// makes stand for an element, which may set attributes of its own
/// ([`Pretended::from_as_attribute`](markuplint_dom::pretender::Pretended::from_as_attribute)).
pub fn has_mutable_attributes(el: &ElementData) -> bool {
    is_made_of_as_attribute(el)
        || el.attributes.iter().any(|attr| match attr {
            MLASTAttr::Spread(_) => true,
            MLASTAttr::HTMLAttr(attr) => attr.is_dynamic_value == Some(true) && attr.is_absent != Some(true),
        })
}

/// TS `#isMadeOfAsAttribute` of `MLElement`: the element is a component that its `as` attribute
/// makes stand for an element.
#[must_use]
pub fn is_made_of_as_attribute(el: &ElementData) -> bool {
    el.pretended().is_some_and(|pretended| pretended.from_as_attribute)
}

/// TS `MLAttr#mayBeConsumed`: the component that this attribute is a prop of may take it for
/// itself and not pass it on to the element: it is an attribute of the element that a component
/// stands for by its `as` attribute, where it is taken from the props that are written on the
/// component. What the component renders of them is not known (Chakra UI consumes its style props,
/// such as `align`, and styled-components passes on a prop that is not transient or filtered by
/// `shouldForwardProp`), so a rule that judges the name or the value of an attribute against the
/// element does not judge it.
///
/// > By default, the chakra factory only filters chakra related style props from getting to the DOM.
///
/// @see <https://chakra-ui.com/docs/styling/chakra-factory>
///
/// It is not whether the attribute is output, and the element's role, its content model and a
/// selector read the attribute as it is written. An attribute that a pretender of a configuration
/// makes is not asked.
#[must_use]
pub fn attr_may_be_consumed(el: &ElementData, attr: &markuplint_core::mlast::MLASTHTMLAttr) -> bool {
    is_made_of_as_attribute(el) && !crate::pretending::is_pretended_html_attr(attr)
}

/// TS `MLElement#attributeMayBeSetByCode`: code may set or override the attribute `name`
/// ([`markuplint_dom::helpers::attribute_may_be_set_by_code`], which the selector engine reads too), for the
/// effective attributes of the element and whether its `as` attribute makes it stand for an element.
#[must_use]
pub fn attribute_may_be_set_by_code(el: &ElementData, name: &str) -> bool {
    markuplint_dom::helpers::attribute_may_be_set_by_code(el, &el.attributes, is_made_of_as_attribute(el), name)
}

/// TS `isRoleUnknown` (`packages/@markuplint/rules/src/helpers.ts`): the role of the element is not known until it is rendered. Its `role` attribute has a
/// value that code gives (`role={props.role}`), a spread attribute (`{...props}`, `v-bind="obj"`, [`MLASTAttr::is_spread`])
/// comes after its `role` attribute, or it has no `role` attribute but a spread attribute: the spread may carry or
/// override one. With no `role` attribute, the implicit role may depend on a condition of the ARIA spec that the
/// markup does not decide (`input` with `type={t}`: [`crate::aria::conditions::has_unknown_aria_condition`]).
///
/// The computed role takes the code of such a value for a role that does not exist and falls back to the implicit
/// role, so a rule that judges what the role supports, deprecates or allows would judge the element by a role that it
/// may not have. That the role is not known is a decision of markuplint, as it does not decide what it cannot know,
/// and not text of a specification. The same premise is at [`crate::tree_scope::has_element_of_unknown_id`]: a
/// change to the criterion belongs to both.
///
/// An element that has a `role` attribute written in the markup is judged by it when no spread attribute comes
/// after it: an attribute that a spread brings overrides the one written before it (the later one wins for every
/// language that has a spread attribute, the order is assumed and is not checked for each language), so
/// `<div role="button" {...props}>` may have another role, while in `<div {...props} role="button">` the written
/// role is what the element has. A `role` that the framework does not output (`role={undefined}`,
/// `MLAttr#isAbsent`) is not found by [`get_attr_node_from_el`], so the element has no role attribute and is
/// judged by its implicit role. Of two `role` attributes, the one that decides the role is read: the first in the
/// HTML syntax and in Vue, the last in JSX and MDX ([`markuplint_dom::helpers::find_deciding_attr`]).
///
/// The spread is read from the effective attributes of the element, as the role is, so that both follow a
/// pretender (`has_spread_attr` of [`ElementData`] reads the attributes that are written on the element itself
/// and does not, which is why it is not used here). The same function says that the element that a component's bare
/// `as` attribute names may have a role that is not written, and a written role of it is a prop that the component may
/// take for itself ([`attr_may_be_consumed`]): neither is known.
#[must_use]
pub fn is_role_unknown(spec: &MLMLSpec, arena: &DomArena, node_id: NodeId) -> bool {
    let Some(el) = arena.get(node_id).and_then(|node| node.as_element()) else {
        return false;
    };
    // The one that decides the role, of two `role` attributes. The spread that may
    // override a written role, or set one that is not written, is read by [`attribute_may_be_set_by_code`]; a role that
    // the component may take for itself is not known either ([`is_attr_unknown`])
    let role = markuplint_dom::helpers::get_html_attr_from_el(el, "role");
    if role.map_or_else(
        || attribute_may_be_set_by_code(el, "role"),
        |attr| is_attr_unknown(el, attr),
    ) {
        return true;
    }
    // The implicit role of an element is decided by conditions on its attributes (`input[type=checkbox]`)
    role.is_none() && crate::aria::conditions::has_unknown_aria_condition(spec, arena, node_id)
}

/// TS `mayMatchContextRole` (`packages/@markuplint/rules/src/helpers.ts`): whether the ancestors of the element may satisfy a "Required Accessibility Parent
/// Role" when the role of an ancestor is not known ([`is_role_unknown`]): that ancestor may be an element that only
/// passes the context through (`presentation`, `none`, and `generic` in ARIA 1.3), or the role that the condition
/// asks for next, and both are tried. An ancestor whose role the markup tells is compared as `matches_context_role`
/// of the computed role compares it, and a condition is a chain (`"menu > group"`), so an unknown ancestor above a
/// `group` may still be the `menu`.
///
/// It mirrors `matches_context_role` (the chain and the owner that `aria-owns` resolves, else the parent of the
/// accessibility tree), which cannot take an element that is not known: a change to one belongs to the other. With
/// no ancestor of an unknown role it returns what `matches_context_role` returns.
///
/// `conditions` are the required parent roles, each a chain separated by ` > ` (`requiredContextRole`).
#[must_use]
pub fn may_match_context_role(
    arena: &DomArena,
    spec: &MLMLSpec,
    node_id: NodeId,
    conditions: &[String],
    version: ARIAVersion,
) -> bool {
    let parent = get_owning_parent_element(arena, spec, node_id, version);
    conditions.iter().any(|condition| {
        let mut chain = split_context_chain(condition);
        chain.reverse();
        may_match_chain(arena, spec, &chain, parent, version)
    })
}

fn may_match_chain(
    arena: &DomArena,
    spec: &MLMLSpec,
    chain: &[&str],
    parent: Option<NodeId>,
    version: ARIAVersion,
) -> bool {
    // An unknown ancestor branches in two (it passes the context through, or it is the next role of the chain), and
    // branches that meet at the same element with the same entries left give the same answer: each pair is answered
    // once, so a run of unknown ancestors costs the length of the run times the chain.
    let mut branched: HashMap<(NodeId, usize), bool> = HashMap::new();
    walk_context_chain(arena, spec, chain, 0, parent, version, &mut branched)
}

fn walk_context_chain(
    arena: &DomArena,
    spec: &MLMLSpec,
    chain: &[&str],
    next: usize,
    from: Option<NodeId>,
    version: ARIAVersion,
    branched: &mut HashMap<(NodeId, usize), bool>,
) -> bool {
    let mut index = next;
    let mut current = from;
    while index < chain.len() {
        let Some(id) = current else {
            return false;
        };
        let above = get_owning_parent_element(arena, spec, id, version);
        if is_role_unknown(spec, arena, id) {
            if let Some(&known) = branched.get(&(id, index)) {
                return known;
            }
            let answer = walk_context_chain(arena, spec, chain, index, above, version, branched)
                || walk_context_chain(arena, spec, chain, index + 1, above, version, branched);
            branched.insert((id, index), answer);
            return answer;
        }
        // `matches_context_role` computes the role of an ancestor as a single node, in every version
        let role = get_computed_role(spec, arena, id, version, true).role;
        let role_name = role.as_ref().map(|role| role.name.as_str());
        if !role_name.is_some_and(|name| is_transparent_for_ownership(name, version)) {
            if Some(chain[index]) != role_name {
                return false;
            }
            index += 1;
        }
        current = above;
    }
    true
}

/// TS `el.hasMutableChildren(attr)`: below the element there is a preprocessor block without a
/// behavior (its branches cannot be enumerated), a `<slot>`, or — with `attr` — an element with a
/// mutable attribute or a component whose output is not known. The branches of a block that has a
/// behavior are read as if they were written outside of it.
pub fn has_mutable_children(arena: &DomArena, node_id: NodeId, attr: bool) -> bool {
    has_mutable_children_with(arena, node_id, attr, &|_| true)
}

/// [`has_mutable_children`] that asks `is_mutable_slot` which `slot` among the descendants may render
/// what is not known (TS `hasMutableChildren(attr, isMutableSlot)`). Every `slot` is mutable by default,
/// as a `slot` that is not in a declarative shadow root renders what is given to it; a rule that reads
/// what a slot of a shadow root renders by [`get_assigned_nodes`] says which slots are.
pub fn has_mutable_children_with(
    arena: &DomArena,
    node_id: NodeId,
    attr: bool,
    is_mutable_slot: &dyn Fn(NodeId) -> bool,
) -> bool {
    arena
        .pure_children_of(node_id)
        .into_iter()
        .any(|child_id| match arena.get(child_id) {
            // A block that carries a behavior is not mutable itself, but what is written in its branches is as
            // unknown as what is written outside of it (TS `hasMutableNodes`)
            Some(DomNode::PSBlock(block)) => {
                block.block_behavior.is_none() || has_mutable_children_with(arena, child_id, attr, is_mutable_slot)
            }
            Some(DomNode::Element(el)) => {
                (attr && (has_mutable_attributes(el) || is_unresolved_component(el)))
                    || has_mutable_children_with(arena, child_id, attr, is_mutable_slot)
                    || (element_local_name(el) == "slot" && is_mutable_slot(child_id))
            }
            _ => false,
        })
}

/// TS `isSlotOfUnknownAssignment`: whether a `slot` renders what the markup does not tell: the nodes
/// assigned to it, or its children, are not known ([`get_assigned_nodes`] is `None`). A slot whose
/// assignment is known renders them, which the rule reads itself.
pub fn is_slot_of_unknown_assignment(arena: &DomArena, spec: &MLMLSpec, slot: NodeId) -> bool {
    get_assigned_nodes(arena, spec, slot).is_none()
}

/// TS `MLElement#isUnresolvedComponent()`: a component whose output is not known, one that no
/// pretender resolved to an element (or that a pretender resolved to another component).
pub fn is_unresolved_component(el: &ElementData) -> bool {
    el.element_type == markuplint_core::mlast::ElementType::Authored
}

/// TS `MLElement##computeRendersWhatIsNotKnown`: whether the element renders what the markup does not show: a component
/// that no pretender resolved, unless the language says that it renders what it is given (Vue's built-in components),
/// and a custom element name that the language resolves to a component unless the project says that it is a custom
/// element (Vue). The name of an element that a pretender stands for is the pretender's, so only the name written is
/// asked of the language.
#[must_use]
pub fn renders_what_is_not_known(el: &ElementData, settings: &DocumentSettings) -> bool {
    let pretends = el.pretended().is_some();
    match el.element_type {
        ElementType::Html => false,
        ElementType::Authored => pretends || !el.is_pass_through_component,
        ElementType::WebComponent => {
            !pretends
                && settings.component_name_variants
                && el.namespace == NamespaceURI::XHTML
                && !el.is_pass_through_component
        }
    }
}

/// TS `MLElement#mayHaveUnknownAttribute`: code may set or override the attribute, so what the markup tells of it is not
/// what the element has ([`attribute_may_be_set_by_code`]), or the element is one that a component renders by its `as`
/// attribute, or one that renders what the markup does not show ([`renders_what_is_not_known`]).
#[must_use]
pub fn may_have_unknown_attribute(el: &ElementData, name: &str, settings: &DocumentSettings) -> bool {
    is_made_of_as_attribute(el) || attribute_may_be_set_by_code(el, name) || renders_what_is_not_known(el, settings)
}

/// TS `mayRenderUnknownChildren`: a child node that may stand for children that are not known —
/// a preprocessor block without a behavior (`{value}`, an `include`), a `slot`, a `<template v-slot>`
/// for a slot other than the default one, or, with `components`, a component whose output is not known.
pub fn may_render_unknown_children(arena: &DomArena, node_id: NodeId, components: bool) -> bool {
    match arena.get(node_id) {
        Some(DomNode::PSBlock(block)) => block.block_behavior.is_none(),
        Some(DomNode::Element(el)) => {
            element_local_name(el) == "slot"
                || is_slot_template_of_other_slot(el)
                || (components && is_unresolved_component(el))
        }
        _ => false,
    }
}

/// TS `isSlotTemplateOfOtherSlot`: whether the element is a `<template v-slot>` for a slot other than the
/// default one, or for one whose name is written as code. The component renders it where it places that slot,
/// which is not known from the markup.
fn is_slot_template_of_other_slot(el: &ElementData) -> bool {
    is_rendered_away(el)
        && el
            .slot_target
            .as_ref()
            .is_some_and(|target| *target != SlotTarget::Default)
}

/// TS `accnameMayBeMutable()`: the element, or the label it owns, has an attribute or a child
/// that may change what the accessible name is at runtime, so a static scan cannot judge it.
pub fn accname_may_be_mutable(arena: &DomArena, spec: &MLMLSpec, node_id: NodeId) -> bool {
    let is_mutable = |id: NodeId| {
        arena
            .get(id)
            .and_then(DomNode::as_element)
            .is_some_and(has_mutable_attributes)
            || has_mutable_children_with(arena, id, true, &|slot| {
                is_slot_of_unknown_assignment(arena, spec, slot)
            })
    };
    is_mutable(node_id) || get_owned_label(arena, spec, node_id).is_some_and(is_mutable)
}

/// TS `accnameMayComeFromUnknownContent()`: whether the accessible name of `node_id` may be
/// rendered by content the pretender does not know — an unknown entry (`{ dynamic: true }`) in
/// the `contents` of the element, of a pretended descendant among the children the name
/// computation traverses, of an element `aria-labelledby` refers to, or of the owned label.
///
/// TS `accnameMayComeFromUnknownContent` (`packages/@markuplint/rules/src/helpers.ts`).
///
/// A token of `aria-labelledby` that refers to no element may refer to one whose `id` is not known until it is
/// rendered (`<h2 id={x}>`, [`has_element_of_unknown_id`]); `no-refer-to-non-existent-id` reports no reference in such
/// a tree for the same reason. An element whose attribute the framework does not output (`id={undefined}`) has no id
/// to be referred to.
///
/// A component with an unknown entry and a static name (`aria-label`, static text) is still
/// decidable, so call this only once the static name has been computed and found empty.
pub fn accname_may_come_from_unknown_content(arena: &DomArena, spec: &MLMLSpec, node_id: NodeId) -> bool {
    if has_unknown_content(arena, spec, node_id) {
        return true;
    }

    // The ids are resolved in the tree of the element
    if let Some(labelledby) = arena
        .get(node_id)
        .and_then(DomNode::as_element)
        .and_then(|el| get_attr_node_from_el(el, "aria-labelledby"))
    {
        let root = root_of(arena, spec, node_id);
        let value = markuplint_dom::helpers::attr_value(labelledby);
        // JS `value.split(/\s+/).filter(Boolean)`: a value of nothing but white space has no token, so it refers to
        // no element and is not a reference that an element whose id is not known may satisfy
        let referenced: Vec<Option<NodeId>> = value
            .split_whitespace()
            .map(|id| element_by_id_of(arena, spec, root, id))
            .collect();
        if referenced
            .iter()
            .flatten()
            .any(|&target| has_unknown_content(arena, spec, target))
        {
            return true;
        }
        // A token that refers to no element may refer to one whose `id` is not known until it is rendered
        // (`<h2 id={x}>`): such an element is not found by its id, and what it renders is not known either
        if referenced.iter().any(Option::is_none) && has_element_of_unknown_id(arena, spec, node_id) {
            return true;
        }
    }

    get_owned_label(arena, spec, node_id).is_some_and(|label| has_unknown_content(arena, spec, label))
}

/// TS `referencedTextMayBeUnknown`: whether the text that an element gives as the target of a reference
/// (`aria-labelledby`) is not known from the markup: it is one that a pretender declares, or it has content that the
/// markup does not tell.
///
/// An element that a pretender declares (`isPretenderDeclaredElement`, [`crate::declared_elements::declared_origin`]) counts too: it declares
/// no content (a heading declared as `h2` renders its text).
///
/// @see <https://w3c.github.io/accname/#comp_labelledby>
pub fn referenced_text_may_be_unknown(arena: &DomArena, spec: &MLMLSpec, node_id: NodeId) -> bool {
    crate::declared_elements::declared_origin(arena, node_id).is_some() || has_unknown_content(arena, spec, node_id)
}

/// TS `hasUnknownContent()`: walks the same children the accname resolver does
/// ([`rendered_child_nodes`]) — for a pretended element, the children the component renders, so
/// that a nested component contributes its own `contents`; the child nodes of a declarative shadow
/// root; otherwise the children as written. A hidden child is skipped because the name computation
/// never reads it.
///
/// A `template` whose shadow root is only maybe attached returns `true` before that walk. Its
/// content is omitted from the computed name, so an ancestor whose computed name is empty is not
/// reported: the rule calls this only after the computed name is empty.
///
/// Unknown `contents` of a pretended component count only when no declarative shadow root is
/// attached to it: the shadow root is rendered in their place.
fn has_unknown_content(arena: &DomArena, spec: &MLMLSpec, node_id: NodeId) -> bool {
    let el = arena.get(node_id).and_then(DomNode::as_element);
    let pretended = el.is_some_and(|el| el.pretended().is_some());
    if pretended
        && slot_content(arena, node_id).is_some_and(|content| content.mutable)
        && shadow_root_template(arena, spec, node_id).is_none()
    {
        return true;
    }
    if !pretended
        && el.is_some_and(|el| is_html_template_element(el, spec))
        && declarative_shadow_root_attachment(arena, spec, node_id) == ShadowRootAttachment::Unknown
    {
        return true;
    }
    // The branches of the conditional blocks are read as one (`everyBranch`): which branch is rendered is not
    // known, so an element in any of them may be the one whose content is unknown
    let nodes = rendered_child_nodes(spec, arena, node_id).unwrap_or_else(|| arena.child_nodes(node_id));
    let children = expand_conditional_blocks(arena, &nodes);
    children.into_iter().any(|child| {
        arena.get(child).and_then(DomNode::as_element).is_some()
            && !crate::aria::value::is_aria_true(get_attr_value(arena, child, "aria-hidden"))
            && !has_attr(arena, child, "hidden")
            && has_unknown_content(arena, spec, child)
    })
}

/// TS `labelable`: the selectors of the elements a `label` can be associated with.
pub(crate) fn is_labelable(el: &ElementData) -> bool {
    match el.base.node_name.as_str() {
        "button" | "meter" | "output" | "progress" | "select" | "textarea" => true,
        "input" => !get_attr_value_from_el(el, "type").is_some_and(|t| t.eq_ignore_ascii_case("hidden")),
        _ => false,
    }
}

/// TS `getOwnedLabel()`: the `label` around a labelable element, else the first one whose `for`
/// names its `id`. Both are looked for in the tree of the element, and the two values are compared
/// as the DOM has them.
pub fn get_owned_label(arena: &DomArena, spec: &MLMLSpec, node_id: NodeId) -> Option<NodeId> {
    let el = arena.get(node_id)?.as_element()?;
    if !is_labelable(el) {
        return None;
    }
    let root = root_of(arena, spec, node_id);
    if matches!(root, TreeRoot::NoTree(_)) {
        return None;
    }
    // TS `el.closest('label')`: the ancestors in the tree of the element
    for ancestor in arena.ancestors(node_id) {
        if let DomNode::Element(a) = ancestor {
            if is_html_template_element(a, spec) {
                break;
            }
            if a.base.node_name == "label" {
                return Some(a.base.id);
            }
        }
    }
    let label_for = |id: &str, root: TreeRoot| {
        arena
            .elements()
            .find(|&(label_id, label)| {
                label.base.node_name == "label"
                    && get_attr_node_from_el(label, "for")
                        .and_then(dom_value)
                        .is_some_and(|value| value == id)
                    && root_of(arena, spec, label_id) == root
            })
            .map(|(label_id, _)| label_id)
    };
    if let Some(id) = get_attr_node_from_el(el, "id").and_then(dom_value)
        && !id.is_empty()
        && let Some(label) = label_for(id, root)
    {
        return Some(label);
    }
    // A label of a host whose shadow root forwards its references to the element labels it too (whatwg/html#10995)
    for host in crate::aria::reference_forwarding::reference_forwarding_hosts(arena, spec, node_id) {
        let host_root = root_of(arena, spec, host);
        let Some(host_id) = arena
            .get(host)
            .and_then(DomNode::as_element)
            .and_then(|host_el| get_attr_node_from_el(host_el, "id"))
            .and_then(dom_value)
            .filter(|id| !id.is_empty())
        else {
            continue;
        };
        if let Some(label) = label_for(host_id, host_root)
            && element_by_id_of(arena, spec, host_root, host_id) == Some(host)
        {
            return Some(label);
        }
    }
    None
}

/// The `parseFloatAttr()` of the TS `meter-value-bounds` / `progress-value-bounds` rules: the
/// number that a browser reads from the attribute value by the rules for parsing floating-point
/// number values (TS `parseFloatingPointNumberValue`), or `None` when it is absent or has none.
/// ASCII white space before it is skipped, and what follows the number is ignored (`" 2 "` and
/// `"2px"` are 2). U+00A0 is not ASCII white space, so `"\u{a0}2"` has no number.
///
/// @see <https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#rules-for-parsing-floating-point-number-values>
pub fn finite_number_attr(raw: Option<&str>) -> Option<f64> {
    let s = raw?.trim_start_matches(['\t', '\n', '\x0c', '\r', ' ']);
    let b = s.as_bytes();
    let digits_from = |mut i: usize| {
        while i < b.len() && b[i].is_ascii_digit() {
            i += 1;
        }
        i
    };
    // `[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:E[+-]?\d+)?`, case-insensitively
    let mut end = usize::from(matches!(b.first(), Some(b'+' | b'-')));
    let int_end = digits_from(end);
    let has_int = int_end > end;
    end = int_end;
    if b.get(end) == Some(&b'.') && b.get(end + 1).is_some_and(u8::is_ascii_digit) {
        end = digits_from(end + 1);
    } else if !has_int {
        return None;
    }
    if matches!(b.get(end), Some(b'e' | b'E')) {
        let sign = end + 1 + usize::from(matches!(b.get(end + 1), Some(b'+' | b'-')));
        let exp_end = digits_from(sign);
        if exp_end > sign {
            end = exp_end;
        }
    }
    s[..end].parse::<f64>().ok().filter(|n| n.is_finite())
}

/// TS `document.specs.specs.find(s => s.name === el.localName)?.contentModel?.[key]`: a field of
/// the content model of the spec named exactly `local_name`.
pub fn content_model_field<'a>(
    spec: &'a markuplint_types::spec::types::MLMLSpec,
    local_name: &str,
    key: &str,
) -> Option<&'a serde_json::Value> {
    spec.specs
        .iter()
        .find(|s| s.name == local_name)
        .and_then(|s| s.content_model.get(key))
}

/// TS `isRenderedAway`: see [`markuplint_dom::tree::is_rendered_away`], which lives beside the
/// boundary of a tree it shares its element checks with.
pub use markuplint_dom::tree::is_rendered_away;

/// TS `MLElement#isHTMLTemplateElement`: see [`markuplint_dom::tree::is_html_template_element`], which
/// the selector engine reads the boundary of a tree through. The spec is always at hand here.
#[must_use]
pub fn is_html_template_element(el: &ElementData, spec: &markuplint_types::spec::types::MLMLSpec) -> bool {
    markuplint_dom::tree::is_html_template_element(el, Some(spec))
}

/// TS `el.parentElement`, followed up while it is an element: the ancestors of `node_id`,
/// nearest first.
pub fn ancestor_elements(arena: &DomArena, node_id: NodeId) -> impl Iterator<Item = NodeId> + '_ {
    std::iter::successors(arena.get(node_id).and_then(DomNode::parent_id), move |&id| {
        arena.get(id).and_then(DomNode::parent_id)
    })
    .take_while(move |&id| arena.get(id).and_then(DomNode::as_element).is_some())
}

/// TS `parseNonNegativeInteger`: the rules for parsing non-negative integers, leading ASCII
/// whitespace skipped, a sign allowed, and what follows the digits ignored. `-0` is 0.
///
/// <https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#rules-for-parsing-non-negative-integers>
pub(crate) fn parse_non_negative_integer(text: Option<&str>) -> Option<u64> {
    let rest = text?.trim_start_matches(['\t', '\n', '\x0C', '\r', ' ']);
    let (negative, rest) = match rest.as_bytes().first() {
        Some(b'-') => (true, &rest[1..]),
        Some(b'+') => (false, &rest[1..]),
        _ => (false, rest),
    };
    let digits: &str = &rest[..rest.bytes().take_while(u8::is_ascii_digit).count()];
    if digits.is_empty() {
        return None;
    }
    // JS `Number()` of a long run of digits is a large float, never 1
    let value = digits.parse::<u64>().unwrap_or(u64::MAX);
    if negative && value != 0 {
        return None;
    }
    Some(value)
}

/// TS `document.nodeList[0].raw.slice(0, 1)`: the first character of the first node, the `raw` of what is reported of
/// the document as a whole. The HTML parser of TS covers the source from offset 0, but the WHATWG tree builder of Rust
/// drops white space before `<html>`: when only white space is before the first node, it is the first character of the
/// source. A parser of another language (JSX) has code before its first node, which is not a node.
///
/// Known limitation: a JSX file whose markup begins after white space alone reports that white
/// space, where TS reports `<`.
#[must_use]
pub fn first_character(arena: &DomArena) -> String {
    let Some(DomNode::Document(doc)) = arena.document() else {
        return String::new();
    };
    let first = doc
        .children
        .first()
        .and_then(|&id| arena.get(id))
        .and_then(DomNode::base);
    match first {
        Some(base)
            if base.offset == 0
                || !doc
                    .raw
                    .get(..base.offset)
                    .is_some_and(|before| before.chars().all(crate::js::is_js_whitespace)) =>
        {
            base.raw.chars().next().map_or_default(String::from)
        }
        _ => doc.raw.chars().next().map_or_default(String::from),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn finite_number_attr_matches_parse_float_attr() {
        assert_eq!(finite_number_attr(None), None);
        assert_eq!(finite_number_attr(Some("  ")), None);
        assert_eq!(finite_number_attr(Some("Infinity")), None);
        assert_eq!(finite_number_attr(Some("abc")), None);
        assert_eq!(finite_number_attr(Some(" 2 ")), Some(2.0));
        assert_eq!(finite_number_attr(Some("\t2px")), Some(2.0));
        assert_eq!(finite_number_attr(Some("-.5e1x")), Some(-5.0));
        assert_eq!(finite_number_attr(Some("5.")), Some(5.0));
        assert_eq!(finite_number_attr(Some("1e")), Some(1.0));
        assert_eq!(finite_number_attr(Some("\u{a0}2")), None);
        assert_eq!(finite_number_attr(Some(".")), None);
        assert_eq!(finite_number_attr(Some("1e999")), None);
    }

    #[test]
    fn regex_pattern_matches() {
        assert!(pattern_match("foo", "/^[a-z]+$/"));
        assert!(!pattern_match("Foo", "/^[a-z]+$/"));
    }

    #[test]
    fn regex_pattern_with_flags() {
        assert!(pattern_match("FOO", "/^[a-z]+$/i"));
    }

    #[test]
    fn exact_match_without_slashes() {
        assert!(pattern_match("foo", "foo"));
        assert!(!pattern_match("foo", "bar"));
    }

    #[test]
    fn slash_only_pattern() {
        assert!(!pattern_match("foo", "/"));
    }

    #[test]
    fn negative_lookahead() {
        // /^(?!c-).+$/ matches strings NOT starting with "c-"
        assert!(pattern_match("hoge", "/^(?!c-).+$/"));
        assert!(!pattern_match("c-root", "/^(?!c-).+$/"));
    }

    #[test]
    fn positive_lookahead() {
        assert!(pattern_match("foobar", "/foo(?=bar)/"));
        assert!(!pattern_match("foobaz", "/foo(?=bar)/"));
    }
}

/// Tests of the helpers that read what is not known until it is rendered: [`is_role_unknown`] and
/// [`may_match_context_role`]. They port the unit tests of `helpers.spec.ts` (`isRoleUnknown`, `mayMatchContextRole`),
/// which have no ID, as the DOM of TS is built there by a framework parser and here by the MLAST that the parser sends.
#[cfg(test)]
mod unknown_tests {
    use markuplint_dom::arena::DomArena;
    use markuplint_types::spec::aria::ARIAVersion;

    use super::*;

    /// One attribute of the element of [`div_of`].
    enum Attr {
        /// `name="value"` with what the TS engine worked out about it (`isDynamicValue`, `isSpread`, `isAbsent`).
        Html(&'static str, &'static str, serde_json::Value),
        /// A spread of the syntax tree (`{...props}`).
        Spread,
    }

    /// The `div` that a framework parser sends, with `attrs` in this order.
    fn div_of(attrs: &[Attr]) -> DomArena {
        let html_attrs: Vec<(&str, &str, serde_json::Value)> = attrs
            .iter()
            .filter_map(|attr| match attr {
                Attr::Html(name, value, resolved) => Some((*name, *value, resolved.clone())),
                Attr::Spread => None,
            })
            .collect();
        let mut mlast: serde_json::Value = serde_json::from_str(&crate::test_util::mlast_element(
            "div",
            &html_attrs,
            &serde_json::json!({}),
        ))
        .unwrap();
        let mut written = mlast["nodeList"][0]["attributes"]
            .as_array()
            .unwrap()
            .clone()
            .into_iter();
        let ordered: Vec<serde_json::Value> = attrs
            .iter()
            .map(|attr| match attr {
                Attr::Html(..) => written.next().unwrap(),
                Attr::Spread => serde_json::json!({
                    "type": "spread", "uuid": "spread", "raw": "{...props}", "offset": 5, "line": 1, "col": 6,
                    "nodeName": "#spread"
                }),
            })
            .collect();
        mlast["nodeList"][0]["attributes"] = ordered.into();
        markuplint_dom::builder::build_from_json(&mlast.to_string()).unwrap()
    }

    fn role_unknown(attrs: &[Attr]) -> bool {
        let arena = div_of(attrs);
        let (id, _) = arena.elements().next().unwrap();
        is_role_unknown(&crate::test_util::spec(), &arena, id)
    }

    fn none() -> serde_json::Value {
        serde_json::json!({})
    }

    fn absent() -> serde_json::Value {
        serde_json::json!({ "isDynamicValue": true, "isAbsent": true })
    }

    /// The state of `:role(button)` on the first element of the arena.
    fn role_state(arena: &DomArena) -> markuplint_selector::matcher::MatchState {
        let spec = crate::test_util::spec();
        let resolver = crate::aria_resolver_impl::SpecAriaResolver { spec: &spec };
        let (id, _) = arena.elements().next().unwrap();
        let selector = markuplint_selector::parser::parse(":role(button)").unwrap();
        markuplint_selector::matcher::match_state(&selector, arena, id, None, Some(&spec), Some(&resolver))
    }

    /// TS `ariaRolePseudoClass`: `:role()` is not decided for a role that code gives or may set, nor for an implicit
    /// role that depends on an attribute that the markup does not decide; it is for a role that the markup tells.
    #[test]
    fn v6_role_pseudo_class_unknown() {
        use markuplint_selector::matcher::MatchState;
        let code = serde_json::json!({ "isDynamicValue": true });
        assert_eq!(
            role_state(&div_of(&[Attr::Html("role", "props.role", code.clone())])),
            MatchState::Unknown([0, 1, 0])
        );
        assert_eq!(role_state(&div_of(&[Attr::Spread])), MatchState::Unknown([0, 1, 0]));
        assert_eq!(
            role_state(&div_of(&[Attr::Html("role", "button", none()), Attr::Spread])),
            MatchState::Unknown([0, 1, 0])
        );
        assert_eq!(
            role_state(&div_of(&[Attr::Spread, Attr::Html("role", "button", none())])),
            MatchState::Matched([0, 1, 0])
        );
        assert_eq!(role_state(&div_of(&[])), MatchState::Unmatched);
        let input = |value: &str, resolved: serde_json::Value| {
            markuplint_dom::builder::build_from_json(&crate::test_util::mlast_element(
                "input",
                &[("type", value, resolved)],
                &serde_json::json!({}),
            ))
            .unwrap()
        };
        assert_eq!(role_state(&input("t", code)), MatchState::Unknown([0, 1, 0]));
        assert_eq!(role_state(&input("button", none())), MatchState::Matched([0, 1, 0]));
        assert_eq!(role_state(&input("text", none())), MatchState::Unmatched);
    }

    /// TS `isRoleUnknown` is true for a role that code gives, and for a spread attribute without a role.
    #[test]
    fn is_role_unknown_for_code_and_for_a_spread_without_a_role() {
        let code = serde_json::json!({ "isDynamicValue": true });
        assert!(role_unknown(&[Attr::Html("role", "props.role", code)]));
        assert!(role_unknown(&[Attr::Spread]));
    }

    /// TS `isRoleUnknown` is false for a role that the markup tells, and for a role that the framework does not
    /// output.
    #[test]
    fn is_not_role_unknown_for_a_role_the_markup_tells() {
        assert!(!role_unknown(&[]));
        assert!(!role_unknown(&[Attr::Html("role", "button", none())]));
        assert!(!role_unknown(&[Attr::Spread, Attr::Html("role", "button", none())]));
        assert!(!role_unknown(&[Attr::Html("role", "undefined", absent())]));
    }

    /// TS `isRoleUnknown` is true for a spread attribute after the role attribute, and false before it.
    #[test]
    fn is_role_unknown_for_a_spread_after_the_role_only() {
        assert!(role_unknown(&[Attr::Html("role", "button", none()), Attr::Spread]));
        assert!(!role_unknown(&[Attr::Spread, Attr::Html("role", "button", none())]));
    }

    /// TS `isRoleUnknown` scans the whole attribute list where the role is not output: that attribute does not stand
    /// for the `role` attribute.
    #[test]
    fn is_role_unknown_scans_the_whole_list_where_the_role_is_not_output() {
        assert!(role_unknown(&[Attr::Html("role", "undefined", absent()), Attr::Spread]));
        assert!(role_unknown(&[Attr::Spread, Attr::Html("role", "undefined", absent())]));
    }

    /// TS `isRoleUnknown` reads a binding and an object that Vue binds: a directive that the spec says is a spread
    /// (`v-bind="obj"`, `isSpread`) is one.
    #[test]
    fn is_role_unknown_reads_a_directive_that_is_a_spread() {
        let spread = || serde_json::json!({ "isDirective": true, "isSpread": true, "isDynamicValue": true });
        let bound = serde_json::json!({ "isDirective": true, "potentialName": "role", "isDynamicValue": true });
        assert!(role_unknown(&[Attr::Html(":role", "r", bound)]));
        assert!(role_unknown(&[Attr::Html("v-bind", "props", spread())]));
        assert!(role_unknown(&[
            Attr::Html("role", "button", none()),
            Attr::Html("v-bind", "props", spread())
        ]));
        assert!(!role_unknown(&[
            Attr::Html("v-bind", "props", spread()),
            Attr::Html("role", "button", none())
        ]));
        let id = serde_json::json!({ "isDirective": true, "potentialName": "id", "isDynamicValue": true });
        assert!(!role_unknown(&[
            Attr::Html("role", "button", none()),
            Attr::Html(":id", "a", id)
        ]));
    }

    /// The element has a spread attribute as TS `MLElement#hasSpreadAttr` has it: a directive that the spec says is
    /// one is among them.
    #[test]
    fn v6_has_spread_attr_reads_a_directive_that_is_a_spread() {
        let arena = div_of(&[Attr::Html(
            "v-bind",
            "props",
            serde_json::json!({ "isDirective": true, "isSpread": true }),
        )]);
        assert!(arena.elements().next().unwrap().1.has_spread_attr);
        let arena = div_of(&[Attr::Html("role", "button", none())]);
        assert!(!arena.elements().next().unwrap().1.has_spread_attr);
    }

    fn element_with_role(arena: &DomArena, role: &str) -> markuplint_dom::arena::NodeId {
        crate::test_util::element_with_attr(arena, "role", role)
    }

    /// TS `mayMatchContextRole` agrees with `getComputedRole` where no ancestor has a role that is not known.
    #[test]
    fn may_match_context_role_agrees_with_the_computed_role_where_no_role_is_unknown() {
        let sources = [
            r#"<div><div role="listitem"></div></div>"#,
            r#"<div role="list"><div role="listitem"></div></div>"#,
            r#"<div role="list"><div role="presentation"><div role="listitem"></div></div></div>"#,
            r#"<div role="list"><div><div role="listitem"></div></div></div>"#,
            r#"<div role="group"><div role="menuitem"></div></div>"#,
            r#"<div role="menu"><div role="group"><div role="menuitem"></div></div></div>"#,
            r#"<div role="menubar"><div role="menuitem"></div></div>"#,
            r#"<div role="list"><div role="group"><div role="menuitem"></div></div></div>"#,
            r#"<div role="listbox"><div role="group"><div role="option"></div></div></div>"#,
            r#"<div role="tree"><div role="treeitem"></div></div>"#,
        ];
        let spec = crate::test_util::spec();
        for version in [ARIAVersion::V1_1, ARIAVersion::V1_2, ARIAVersion::V1_3] {
            let roles = &markuplint_types::spec::aria::get_aria_spec(&spec, version).roles;
            let mut answers = std::collections::HashSet::new();
            for source in sources {
                let arena = crate::test_util::html_arena(source);
                for (id, el) in arena.elements() {
                    let Some(role) = get_attr_value_from_el(el, "role") else {
                        continue;
                    };
                    let required = roles
                        .iter()
                        .find(|r| r.name == role)
                        .map_or(&[][..], |r| r.required_accessibility_parent_role.as_slice());
                    if required.is_empty() {
                        continue;
                    }
                    let accepted = get_computed_role(&spec, &arena, id, version, false).role.is_some();
                    assert_eq!(
                        may_match_context_role(&arena, &spec, id, required, version),
                        accepted,
                        "{source} at ARIA {version:?}"
                    );
                    answers.insert(accepted);
                }
            }
            // The trees give both answers, so that all-true or all-false cannot pass
            assert_eq!(answers.len(), 2, "ARIA {version:?}");
        }
    }

    /// TS `[require-parent-role-017]`: an unknown ancestor above a `group` may be the `menu` of the chain
    /// `menu > group`, and it is one only where its role is not known.
    #[test]
    fn v6_may_match_context_role_walks_a_chain_past_an_unknown_ancestor() {
        let spec = crate::test_util::spec();
        let conditions = vec!["menu > group".to_owned()];
        let mut arena = crate::test_util::html_arena(
            r#"<div role="button"><div id="u"><div role="group"><div role="menuitem"></div></div></div></div>"#,
        );
        let item = element_with_role(&arena, "menuitem");
        assert!(!may_match_context_role(
            &arena,
            &spec,
            item,
            &conditions,
            ARIAVersion::V1_3
        ));
        let unknown = crate::test_util::element_with_attr(&arena, "id", "u");
        let last = arena.element_mut(unknown).unwrap().attributes.len();
        crate::test_util::insert_spread_attr(&mut arena, unknown, last);
        // The `group` has no `menu` above it, but the element above the `group` may be one
        assert!(may_match_context_role(
            &arena,
            &spec,
            item,
            &conditions,
            ARIAVersion::V1_3
        ));
        // Where the unknown element and the `button` above it are both in the way, the `menu` is missing
        let arena = crate::test_util::html_arena(
            r#"<div role="button"><div role="group"><div role="menuitem"></div></div></div>"#,
        );
        let item = element_with_role(&arena, "menuitem");
        assert!(!may_match_context_role(
            &arena,
            &spec,
            item,
            &conditions,
            ARIAVersion::V1_3
        ));
    }
}

/// TS `selectorAttrNames` (`@markuplint/ml-spec`): the local names of the attributes that the attribute selectors of a
/// selector read, in the order they are written: `input[type='checkbox' i]` reads `type`, `a:not([href])` reads `href`,
/// and `[xlink|href]` and `[*|href]` read `href` (the namespace prefix is not a part of the name). TS reads them with
/// `/\[\s*(?:[^\s|\]=]*\|)?([^\s~|^$*=\]]+)/g`; the same match is made by hand here, as the other matchers of the
/// workspace are: after `[` and white space, a namespace prefix when `|` follows a run of characters that are not white
/// space, `|`, `]` or `=` and a name follows it (`[a|=b]` is the operator `|=`, not a prefix), then the name, a run of
/// characters that are not white space or one of `~|^$*=]`.
///
/// @see <https://drafts.csswg.org/selectors/#attribute-selectors>
#[must_use]
pub fn selector_attr_names(selector: &str) -> Vec<String> {
    let name_char = |c: char| !c.is_whitespace() && !"~|^$*=]".contains(c);
    let prefix_char = |c: char| !c.is_whitespace() && !"|]=".contains(c);
    let mut names = Vec::new();
    let mut rest = selector;
    while let Some(open) = rest.find('[') {
        let after = rest[open + 1..].trim_start();
        let prefix_len: usize = after.chars().take_while(|&c| prefix_char(c)).map(char::len_utf8).sum();
        let with_prefix = after[prefix_len..]
            .strip_prefix('|')
            .map(|tail| tail.chars().take_while(|&c| name_char(c)).collect::<String>())
            .filter(|name| !name.is_empty());
        let (name, consumed) = if let Some(name) = with_prefix {
            let consumed = prefix_len + 1 + name.len();
            (name, consumed)
        } else {
            let name: String = after.chars().take_while(|&c| name_char(c)).collect();
            let consumed = name.len();
            (name, consumed)
        };
        if name.is_empty() {
            rest = &rest[open + 1..];
            continue;
        }
        names.push(name);
        rest = &after[consumed..];
    }
    names
}

#[cfg(test)]
mod selector_attr_names_tests {
    use super::selector_attr_names;

    #[test]
    fn v6_selector_attr_names() {
        assert_eq!(selector_attr_names("input[type='checkbox' i]"), ["type"]);
        assert_eq!(selector_attr_names("a:not([href])"), ["href"]);
        assert_eq!(selector_attr_names("[xlink|href]"), ["href"]);
        assert_eq!(selector_attr_names("[*|href]"), ["href"]);
        assert_eq!(selector_attr_names("[lang|=en][ title ~= a ]"), ["lang", "title"]);
        assert_eq!(selector_attr_names("div"), Vec::<String>::new());
    }
}
