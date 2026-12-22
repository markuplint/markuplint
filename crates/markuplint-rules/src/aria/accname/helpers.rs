#![allow(clippy::implicit_hasher)]

use std::collections::HashSet;

use markuplint_core::mlast::NamespaceURI;
use markuplint_dom::arena::{DomArena, NodeId};
use markuplint_dom::helpers as dom;
use markuplint_dom::node::DomNode;

use super::AccnameResolver;

/// TS `EMBEDDED_CONTROL_ROLES`: the roles of the controls whose value is used in name-from-content
/// computation (Step 2C).
pub const EMBEDDED_CONTROL_ROLES: [&str; 6] = ["textbox", "combobox", "listbox", "spinbutton", "slider", "searchbox"];

/// TS `isNativeEmbeddedControl`: whether the element is an embedded control by what it is, without a
/// role: a `textarea`, a `select`, or an `input` whose type is not a button, an image, a checkbox, a radio
/// or hidden.
pub fn is_native_embedded_control(el: &markuplint_dom::node::ElementData) -> bool {
    match crate::aria_check::element_local_name(el).as_str() {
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
    text.split(crate::aria_check::is_ascii_whitespace)
        .filter(|word| !word.is_empty())
        .collect::<Vec<_>>()
        .join(" ")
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

fn get_embedded_control_value(arena: &DomArena, node_id: NodeId, resolver: &dyn AccnameResolver) -> String {
    let Some(el) = arena.get(node_id).and_then(|n| n.as_element()) else {
        return String::new();
    };
    let tag = &el.base.node_name;

    let role_attr = dom::get_attr_value(arena, node_id, "role").and_then(|r| {
        r.to_ascii_lowercase()
            .split(crate::aria_check::is_ascii_whitespace)
            .find(|token| !token.is_empty())
            .map(String::from)
    });

    let effective_role = role_attr.as_deref().unwrap_or_else(|| match tag.as_str() {
        "input" => {
            let t = dom::get_attr_value(arena, node_id, "type").unwrap_or("text");
            match t {
                "range" | "number" => "spinbutton",
                _ => "textbox",
            }
        }
        "textarea" => "textbox",
        "select" => "listbox",
        _ => "",
    });

    match effective_role {
        "slider" | "spinbutton" => {
            if let Some(vt) = dom::get_attr_value(arena, node_id, "aria-valuetext")
                && crate::aria::value::has_text(Some(vt))
            {
                return vt.to_string();
            }
            if let Some(vn) = dom::get_attr_value(arena, node_id, "aria-valuenow")
                && crate::aria::value::has_text(Some(vn))
            {
                return vn.to_string();
            }
            dom::get_attr_value(arena, node_id, "value").map_or_default(String::from)
        }
        "textbox" | "combobox" | "searchbox" => dom::get_attr_value(arena, node_id, "value")
            .map_or_else(|| text_content(arena, node_id, resolver), String::from),
        "listbox" => {
            // Only native <select> uses selected-option logic;
            // ARIA listbox (div[role=listbox]) uses textContent.
            if tag == "select" {
                get_selected_option_text(arena, node_id, resolver)
            } else {
                text_content(arena, node_id, resolver)
            }
        }
        _ => String::new(),
    }
}

/// The child nodes the name computation traverses for `node_id`: what the
/// resolver says it renders (TS `AccnameResolver.getChildNodes`), or the
/// children as written when it says nothing.
pub fn child_nodes(arena: &DomArena, node_id: NodeId, resolver: &dyn AccnameResolver) -> Vec<NodeId> {
    resolver
        .get_child_nodes(node_id)
        .unwrap_or_else(|| arena.children_of(node_id).map_or_default(<[NodeId]>::to_vec))
}

/// `el.textContent` as written: the text of the descendants, comments excluded.
pub fn collect_text_content(arena: &DomArena, node_id: NodeId) -> String {
    text_content_of(arena, node_id, &|id| {
        arena.children_of(id).map_or_default(<[NodeId]>::to_vec)
    })
}

/// TS `getTextContent`: the text content as the resolver sees the element — the
/// text of the nodes it says the element renders, at any depth. Text written
/// inside a pretended component that never renders its children is not part of it.
pub fn text_content(arena: &DomArena, node_id: NodeId, resolver: &dyn AccnameResolver) -> String {
    text_content_of(arena, node_id, &|id| child_nodes(arena, id, resolver))
}

/// TS `textContent`: the text of the children written in the source, not of what a component renders.
pub fn text_content_as_written(arena: &DomArena, node_id: NodeId) -> String {
    text_content_of(arena, node_id, &|id| arena.children_of(id).unwrap_or_default().to_vec())
}

fn text_content_of(arena: &DomArena, node_id: NodeId, children: &dyn Fn(NodeId) -> Vec<NodeId>) -> String {
    let mut parts = Vec::new();
    for child_id in children(node_id) {
        let Some(child) = arena.get(child_id) else {
            continue;
        };
        match child {
            DomNode::Text(_) => parts.push(crate::decode::text_data(arena, child_id).into_owned()),
            DomNode::Element(_) => {
                let text = text_content_of(arena, child_id, children);
                if !text.is_empty() {
                    parts.push(text);
                }
            }
            _ => {}
        }
    }
    parts.join("")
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

fn collect_options(arena: &DomArena, node_id: NodeId, resolver: &dyn AccnameResolver) -> Vec<NodeId> {
    let mut options = Vec::new();
    for child_id in child_nodes(arena, node_id, resolver) {
        let Some(el) = arena.get(child_id).and_then(|n| n.as_element()) else {
            continue;
        };
        if el.base.node_name.eq_ignore_ascii_case("option") {
            options.push(child_id);
        } else if el.base.node_name.eq_ignore_ascii_case("optgroup") {
            options.extend(collect_options(arena, child_id, resolver));
        }
    }
    options
}

/// The first child element named `tag`, among the children as written.
pub fn find_child_by_local_name(arena: &DomArena, node_id: NodeId, tag: &str) -> Option<NodeId> {
    find_named(arena, arena.children_of(node_id)?, tag)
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
        if find_named(arena, &[child], tag).is_none() {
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

fn find_named(arena: &DomArena, children: &[NodeId], tag: &str) -> Option<NodeId> {
    children
        .iter()
        .find(|&&cid| {
            arena
                .get(cid)
                .and_then(|n| n.as_element())
                .is_some_and(|el| el.base.node_name.eq_ignore_ascii_case(tag))
        })
        .copied()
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
