#![allow(clippy::implicit_hasher)]

use std::collections::HashSet;

use markuplint_core::mlast::NamespaceURI;
use markuplint_dom::arena::{DomArena, NodeId};
use markuplint_dom::helpers as dom;
use markuplint_dom::node::DomNode;
use markuplint_dom::tree::element_local_name;

use super::AccnameResolver;

/// TS `EMBEDDED_CONTROL_ROLES`: the roles of the controls whose value is used in name-from-content
/// computation (Step 2C).
pub const EMBEDDED_CONTROL_ROLES: [&str; 6] = ["textbox", "combobox", "listbox", "spinbutton", "slider", "searchbox"];

/// TS `isNativeEmbeddedControl`: whether the element is an embedded control by what it is, without a
/// role: a `textarea`, a `select`, or an `input` whose type is not a button, an image, a checkbox, a radio
/// or hidden.
pub fn is_native_embedded_control(el: &markuplint_dom::node::ElementData) -> bool {
    match crate::aria_check::element_local_name(el) {
        "textarea" | "select" => true,
        "input" => {
            let input_type =
                dom::get_attr_value_from_el(el, "type").map_or_else(|| "text".to_owned(), str::to_lowercase);
            !matches!(
                input_type.as_str(),
                "hidden" | "button" | "submit" | "reset" | "image" | "checkbox" | "radio"
            )
        }
        _ => false,
    }
}

/// TS `flattenText`: runs of ASCII white space become one space, and the ends are trimmed of it. Non-ASCII white
/// space (U+00A0) is text and stays.
pub fn flatten_text(text: &str) -> String {
    text.split_ascii_whitespace().collect::<Vec<_>>().join(" ")
}

/// Collect name from content (Steps 2F/2C).
pub fn resolve_name_from_content(
    arena: &DomArena,
    node_id: NodeId,
    resolver: &dyn AccnameResolver,
    visited: &HashSet<String>,
    in_labelledby_traversal: bool,
    computing: &mut HashSet<NodeId>,
) -> String {
    let mut parts = Vec::new();

    for child_id in child_nodes(arena, node_id, resolver) {
        let Some(child) = arena.get(child_id) else {
            continue;
        };

        match child {
            DomNode::Text(_) => {
                // The characters as the DOM has them (`MLText#data`): `&#32;` is a space
                let text = crate::decode::text_data(arena, child_id);
                if !text.is_empty() {
                    parts.push(text.into_owned());
                }
            }
            DomNode::Element(_) => {
                if is_svg_descriptive_element(arena, child_id) {
                    continue;
                }

                // Step 2C: Embedded control value
                if resolver.is_embedded_control(child_id) {
                    let value =
                        embedded_control_text(arena, child_id, resolver, visited, in_labelledby_traversal, computing);
                    if !value.is_empty() {
                        parts.push(value);
                    }
                    // Embedded controls are fully handled here — don't fall through
                    // to normal computation or transparent text collection.
                    continue;
                }

                let child_result = super::compute::compute_accessible_name_internal(
                    arena,
                    child_id,
                    resolver,
                    in_labelledby_traversal,
                    visited,
                    computing,
                );
                if child_result.name.is_empty() {
                    // Transparent traversal
                    let text = collect_transparent_text(
                        arena,
                        child_id,
                        resolver,
                        visited,
                        in_labelledby_traversal,
                        computing,
                    );
                    if !text.is_empty() {
                        parts.push(text);
                    }
                } else {
                    parts.push(child_result.name);
                }
            }
            _ => {}
        }
    }

    flatten_text(&parts.join(" "))
}

/// TS `collectTextContent` (an implementation-specific extension): when name from
/// content reaches an element with no name of its own, its descendants still
/// contribute — their text, the value of an embedded control, and the name each
/// descendant element computes (an `img` with `alt` inside a `span`). A hidden
/// element contributes nothing.
fn collect_transparent_text(
    arena: &DomArena,
    node_id: NodeId,
    resolver: &dyn AccnameResolver,
    visited: &HashSet<String>,
    in_labelledby_traversal: bool,
    computing: &mut HashSet<NodeId>,
) -> String {
    if resolver.is_hidden(node_id) {
        return String::new();
    }
    let mut parts = Vec::new();
    for child_id in child_nodes(arena, node_id, resolver) {
        match arena.get(child_id) {
            Some(DomNode::Text(_)) => parts.push(crate::decode::text_data(arena, child_id).into_owned()),
            Some(DomNode::Element(_)) => {
                if is_svg_descriptive_element(arena, child_id) {
                    continue;
                }
                if resolver.is_embedded_control(child_id) {
                    parts.push(embedded_control_text(
                        arena,
                        child_id,
                        resolver,
                        visited,
                        in_labelledby_traversal,
                        computing,
                    ));
                    continue;
                }
                let result = super::compute::compute_accessible_name_internal(
                    arena,
                    child_id,
                    resolver,
                    in_labelledby_traversal,
                    visited,
                    computing,
                );
                if result.name.is_empty() {
                    parts.push(collect_transparent_text(
                        arena,
                        child_id,
                        resolver,
                        visited,
                        in_labelledby_traversal,
                        computing,
                    ));
                } else {
                    parts.push(result.name);
                }
            }
            _ => {}
        }
    }
    parts.join(" ")
}

/// The text an embedded control reached by name-from-content recursion contributes, in the order of
/// `AccName` §4.3.2: nothing when it is hidden (Step 2A), the text of its `aria-labelledby` outside an
/// ongoing `aria-labelledby` traversal (Step 2B), otherwise its value (Step 2C), as its `aria-label` is
/// ignored (Step 2D).
///
/// > If traversal of the current node is due to Name From Content descendant node recursion and the
/// > current node is an embedded control, ignore aria-label and skip to rule Embedded Control.
///
/// @see <https://w3c.github.io/accname/#comp_label>
pub fn embedded_control_text(
    arena: &DomArena,
    node_id: NodeId,
    resolver: &dyn AccnameResolver,
    visited: &HashSet<String>,
    in_labelledby_traversal: bool,
    computing: &mut HashSet<NodeId>,
) -> String {
    let hidden = resolver.is_hidden(node_id);
    resolver.on_visit(
        node_id,
        super::AccnameVisit {
            hidden,
            embedded_control: true,
            in_labelledby_traversal,
        },
    );
    if hidden {
        return String::new();
    }
    if !in_labelledby_traversal
        && let Some(labelledby) =
            super::aria_steps::resolve_aria_labelledby(arena, node_id, resolver, visited, computing)
    {
        return labelledby.name;
    }
    get_embedded_control_value(arena, node_id, resolver)
}

/// TS `isSvgDescriptiveElement`: an SVG `title` or `desc`. They are never rendered, so their text is
/// not content of the parent: a `title` gives the name only through Step 2E of its parent, which an
/// element exposed as presentational skips.
///
/// @see <https://svgwg.org/svg2-draft/render.html#TermNeverRenderedElement>
pub fn is_svg_descriptive_element(arena: &DomArena, node_id: NodeId) -> bool {
    is_svg_element(arena, node_id)
        && arena
            .get(node_id)
            .and_then(|n| n.as_element())
            .is_some_and(|el| el.base.node_name == "title" || el.base.node_name == "desc")
}

/// TS `TEXT_LIKE_INPUT_TYPES`: the types of an `input` whose value is its text.
const TEXT_LIKE_INPUT_TYPES: &[&str] = &["text", "search", "tel", "url", "email", "password", "number"];

/// TS `getEmbeddedControlValue`: the value of a range (its `aria-valuetext`, `aria-valuenow` or `value`), of a text box
/// (its `value`) and of a `select` (the text of the options that are selected); the text of any other control, and of one
/// whose value is not written.
///
/// @see <https://w3c.github.io/accname/#comp_embedded_control>
fn get_embedded_control_value(arena: &DomArena, node_id: NodeId, resolver: &dyn AccnameResolver) -> String {
    let attr = |name: &str| dom::get_attr_value(arena, node_id, name);
    let role = attr("role").unwrap_or_default().to_ascii_lowercase();
    let role = role.split_ascii_whitespace().next().unwrap_or_default();
    let input_type = is_named(arena, node_id, "input").then(|| get_input_type(arena, node_id));
    let input_type = input_type.as_deref();

    if matches!(role, "slider" | "spinbutton") || input_type == Some("range") {
        return ["aria-valuetext", "aria-valuenow", "value"]
            .into_iter()
            .filter_map(attr)
            .find(|value| crate::aria::value::has_text(Some(value)))
            .map_or_else(|| text_content(arena, node_id, resolver), str::to_owned);
    }
    if matches!(role, "textbox" | "combobox" | "searchbox")
        || is_named(arena, node_id, "textarea")
        || input_type.is_some_and(|input_type| TEXT_LIKE_INPUT_TYPES.contains(&input_type))
    {
        return attr("value").map_or_else(|| text_content(arena, node_id, resolver), str::to_owned);
    }
    if is_named(arena, node_id, "select") {
        return get_selected_option_text(arena, node_id, resolver);
    }
    text_content(arena, node_id, resolver)
}

/// The child nodes the name computation traverses for `node_id`: what the
/// resolver says it renders (TS `AccnameResolver.getChildNodes`), or the
/// children as written when it says nothing.
pub fn child_nodes(arena: &DomArena, node_id: NodeId, resolver: &dyn AccnameResolver) -> Vec<NodeId> {
    resolver
        .get_child_nodes(node_id)
        .unwrap_or_else(|| arena.child_nodes(node_id))
}

/// TS `getTextContent`: the text content as the resolver sees the element — the
/// text of the nodes it says the element renders, at any depth. Text written
/// inside a pretended component that never renders its children is not part of it.
pub fn text_content(arena: &DomArena, node_id: NodeId, resolver: &dyn AccnameResolver) -> String {
    let mut text = String::new();
    for child in child_nodes(arena, node_id, resolver) {
        match arena.get(child) {
            Some(DomNode::Text(_)) => text.push_str(&crate::decode::text_data(arena, child)),
            Some(DomNode::Element(_)) => text.push_str(&text_content(arena, child, resolver)),
            _ => {}
        }
    }
    text
}

fn get_selected_option_text(arena: &DomArena, node_id: NodeId, resolver: &dyn AccnameResolver) -> String {
    let options = collect_options(arena, node_id, resolver);

    let selected: Vec<_> = options
        .iter()
        .filter(|&&opt_id| dom::has_attr(arena, opt_id, "selected"))
        .collect();
    if !selected.is_empty() {
        return selected
            .iter()
            .map(|&&id| crate::aria::value::trim_ascii_whitespace(&text_content(arena, id, resolver)).to_string())
            .collect::<Vec<_>>()
            .join(" ");
    }

    // No explicit selected: first non-disabled option (HTML spec default)
    for opt_id in &options {
        if !dom::has_attr(arena, *opt_id, "disabled") {
            return text_content(arena, *opt_id, resolver);
        }
    }

    String::new()
}

/// TS `collectOptions`: the `option` children, and those of the `optgroup` children.
fn collect_options(arena: &DomArena, node_id: NodeId, resolver: &dyn AccnameResolver) -> Vec<NodeId> {
    let is_option = |id: NodeId| is_named(arena, id, "option");
    let mut options = Vec::new();
    for child_id in child_nodes(arena, node_id, resolver) {
        if is_option(child_id) {
            options.push(child_id);
        } else if is_named(arena, child_id, "optgroup") {
            options.extend(
                child_nodes(arena, child_id, resolver)
                    .into_iter()
                    .filter(|&id| is_option(id)),
            );
        }
    }
    options
}

/// TS `findChildrenByLocalName`: the children that a lookup of a name (`legend`, `caption`, the SVG
/// `title`) reads: the first child with the name, and, when the resolver says which may be absent
/// ([`AccnameResolver::may_be_absent_with`]), each later one that every earlier one may be absent with, as
/// that one may be the first that is rendered. In the order they are written, empty when the element has
/// none.
pub fn find_rendered_children_by_local_name(
    arena: &DomArena,
    node_id: NodeId,
    tag: &str,
    resolver: &dyn AccnameResolver,
) -> Vec<NodeId> {
    let mut found = Vec::new();
    let mut matched: Vec<NodeId> = Vec::new();
    for child in child_nodes(arena, node_id, resolver) {
        if !is_named(arena, child, tag) {
            continue;
        }
        // Invariant: `matched` holds the children with the name before `child`. `all` of an empty list is
        // true, so the first one always is a candidate; with no hook the loop ends after it.
        if matched
            .iter()
            .all(|&earlier| resolver.reads_every_branch() && resolver.may_be_absent_with(earlier, child))
        {
            found.push(child);
        }
        matched.push(child);
        if !resolver.reads_every_branch() {
            break;
        }
    }
    found
}

fn is_named(arena: &DomArena, id: NodeId, local_name: &str) -> bool {
    arena
        .get(id)
        .and_then(DomNode::as_element)
        .is_some_and(|el| element_local_name(el) == local_name)
}

pub fn is_svg_element(arena: &DomArena, node_id: NodeId) -> bool {
    arena
        .get(node_id)
        .and_then(|n| n.as_element())
        .is_some_and(|el| el.namespace == NamespaceURI::SVG)
}

/// Defaults to `text` when the attribute is absent.
pub fn get_input_type(arena: &DomArena, node_id: NodeId) -> String {
    dom::get_attr_value(arena, node_id, "type").map_or_else(|| "text".to_string(), str::to_ascii_lowercase)
}
