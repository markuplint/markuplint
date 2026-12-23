//! `AccName` Step 2E: Element-specific name computation (HTML-AAM §4.1).

#![allow(clippy::too_many_arguments)]

use std::collections::HashSet;

use markuplint_dom::arena::{DomArena, NodeId};
use markuplint_dom::helpers as dom;

use super::helpers::{
    find_rendered_children_by_local_name, get_input_type, is_svg_element, resolve_name_from_content, text_content,
};
use super::label_steps::resolve_label_text;
use super::{AccnameResolver, AccnameResult, AccnameSource};

/// TS `TEXT_INPUT_TYPES`: the types of an `input` named by its label, its title and its placeholder.
const TEXT_INPUT_TYPES: &[&str] = &[
    "text",
    "password",
    "search",
    "tel",
    "url",
    "email",
    "number",
    "date",
    "month",
    "week",
    "time",
    "datetime-local",
    "color",
    "range",
    "file",
];

/// TS `DEFAULT_INSTALL_LABEL`: the name that the user agent gives the control of the `install` element, which
/// controls its text (`@see https://wicg.github.io/install-element/#lifecycle-and-rendering`).
const DEFAULT_INSTALL_LABEL: &str = "Install";

/// Step 2E: Get element-specific accessible name.
pub fn get_element_specific_name(
    arena: &DomArena,
    node_id: NodeId,
    resolver: &dyn AccnameResolver,
    visited: &HashSet<String>,
    in_labelledby_traversal: bool,
    computing: &mut HashSet<NodeId>,
) -> Option<AccnameResult> {
    let el = arena.get(node_id)?.as_element()?;
    let tag = el.base.node_name.as_str();

    if is_svg_element(arena, node_id) {
        return handle_svg_element(arena, node_id, resolver);
    }

    match tag {
        "input" => handle_input(arena, node_id, resolver, visited, in_labelledby_traversal, computing),
        "textarea" | "select" | "meter" | "progress" | "output" => {
            handle_labelable_with_title(arena, node_id, resolver, visited, in_labelledby_traversal, computing)
        }
        "button" => handle_button(arena, node_id, resolver, visited, in_labelledby_traversal, computing),
        // The `toolbar` element of the proposal that whatwg/html#12255 tracks is named as the `fieldset` is:
        //
        // > The first child legend, if present, will be used for calculating the accessible name of the toolbar.
        //
        // @see https://open-ui.org/components/toolbar.explainer/#naming
        "fieldset" | "toolbar" => {
            handle_fieldset(arena, node_id, resolver, visited, in_labelledby_traversal, computing)
        }
        "table" => handle_table(arena, node_id, resolver, visited, in_labelledby_traversal, computing),
        "img" => handle_img(arena, node_id),
        // Its fallback content is not its name: the user agent names the control it draws. The steps before 2E
        // (`aria-labelledby`, `aria-label`) still come first, as the element sends implementers to HTML-AAM.
        //
        // > Its accessible name comes from user-agent-controlled localized content, not from untrusted author
        // > fallback content.
        //
        // @see https://wicg.github.io/install-element/#accessibility
        "install" => Some(AccnameResult::new(DEFAULT_INSTALL_LABEL, AccnameSource::Default)),
        "area" => handle_area(arena, node_id),
        "figure" | "iframe" => handle_title_only(arena, node_id),
        "summary" => handle_summary(arena, node_id, resolver, visited, in_labelledby_traversal, computing),
        "a" => {
            if dom::has_attr(arena, node_id, "href") {
                handle_anchor(arena, node_id, resolver, visited, in_labelledby_traversal, computing)
            } else {
                None
            }
        }
        _ => None,
    }
}

fn handle_input(
    arena: &DomArena,
    node_id: NodeId,
    resolver: &dyn AccnameResolver,
    visited: &HashSet<String>,
    in_labelledby: bool,
    computing: &mut HashSet<NodeId>,
) -> Option<AccnameResult> {
    let input_type = get_input_type(arena, node_id);

    if input_type == "hidden" {
        return Some(AccnameResult::empty());
    }

    if TEXT_INPUT_TYPES.contains(&input_type.as_str()) {
        return handle_labelable_with_title(arena, node_id, resolver, visited, in_labelledby, computing);
    }

    match input_type.as_str() {
        "button" | "submit" | "reset" => {
            handle_input_button(arena, node_id, &input_type, resolver, visited, in_labelledby, computing)
        }
        "image" => handle_input_image(arena, node_id, resolver, visited, in_labelledby, computing),
        _ => {
            if let Some(r) = resolve_label_text(arena, node_id, resolver, visited, in_labelledby, computing) {
                return Some(r);
            }
            title_attr(arena, node_id)
        }
    }
}

fn handle_input_button(
    arena: &DomArena,
    node_id: NodeId,
    input_type: &str,
    resolver: &dyn AccnameResolver,
    visited: &HashSet<String>,
    in_labelledby: bool,
    computing: &mut HashSet<NodeId>,
) -> Option<AccnameResult> {
    if let Some(r) = resolve_label_text(arena, node_id, resolver, visited, in_labelledby, computing) {
        return Some(r);
    }
    if let Some(v) = dom::get_attr_value(arena, node_id, "value")
        && crate::aria::value::has_text(Some(v))
    {
        return Some(AccnameResult::new(v, AccnameSource::Value));
    }
    if let Some(r) = title_attr(arena, node_id) {
        return Some(r);
    }
    let default = match input_type {
        "submit" => "Submit",
        "reset" => "Reset",
        _ => "",
    };
    if default.is_empty() {
        None
    } else {
        Some(AccnameResult::new(default, AccnameSource::Default))
    }
}

#[allow(clippy::unnecessary_wraps)]
fn handle_input_image(
    arena: &DomArena,
    node_id: NodeId,
    resolver: &dyn AccnameResolver,
    visited: &HashSet<String>,
    in_labelledby: bool,
    computing: &mut HashSet<NodeId>,
) -> Option<AccnameResult> {
    if let Some(r) = resolve_label_text(arena, node_id, resolver, visited, in_labelledby, computing) {
        return Some(r);
    }
    if let Some(alt) = dom::get_attr_value(arena, node_id, "alt")
        && crate::aria::value::has_text(Some(alt))
    {
        return Some(AccnameResult::new(alt, AccnameSource::Alt));
    }
    if let Some(r) = title_attr(arena, node_id) {
        return Some(r);
    }
    Some(AccnameResult::new("Submit Query", AccnameSource::Default))
}

fn handle_labelable_with_title(
    arena: &DomArena,
    node_id: NodeId,
    resolver: &dyn AccnameResolver,
    visited: &HashSet<String>,
    in_labelledby: bool,
    computing: &mut HashSet<NodeId>,
) -> Option<AccnameResult> {
    if let Some(r) = resolve_label_text(arena, node_id, resolver, visited, in_labelledby, computing) {
        return Some(r);
    }
    if let Some(r) = title_attr(arena, node_id) {
        return Some(r);
    }
    placeholder_attr(arena, node_id)
}

fn handle_button(
    arena: &DomArena,
    node_id: NodeId,
    resolver: &dyn AccnameResolver,
    visited: &HashSet<String>,
    in_labelledby: bool,
    computing: &mut HashSet<NodeId>,
) -> Option<AccnameResult> {
    if let Some(r) = resolve_label_text(arena, node_id, resolver, visited, in_labelledby, computing) {
        return Some(r);
    }
    let content = resolve_name_from_content(arena, node_id, resolver, visited, in_labelledby, computing);
    if !content.is_empty() {
        return Some(AccnameResult::new(content, AccnameSource::Content));
    }
    title_attr(arena, node_id)
}

fn handle_fieldset(
    arena: &DomArena,
    node_id: NodeId,
    resolver: &dyn AccnameResolver,
    visited: &HashSet<String>,
    in_labelledby: bool,
    computing: &mut HashSet<NodeId>,
) -> Option<AccnameResult> {
    for legend_id in find_rendered_children_by_local_name(arena, node_id, "legend", resolver) {
        let content = resolve_name_from_content(arena, legend_id, resolver, visited, in_labelledby, computing);
        if !content.is_empty() {
            return Some(AccnameResult::new(content, AccnameSource::Legend));
        }
    }
    title_attr(arena, node_id)
}

fn handle_table(
    arena: &DomArena,
    node_id: NodeId,
    resolver: &dyn AccnameResolver,
    visited: &HashSet<String>,
    in_labelledby: bool,
    computing: &mut HashSet<NodeId>,
) -> Option<AccnameResult> {
    for caption_id in find_rendered_children_by_local_name(arena, node_id, "caption", resolver) {
        let content = resolve_name_from_content(arena, caption_id, resolver, visited, in_labelledby, computing);
        if !content.is_empty() {
            return Some(AccnameResult::new(content, AccnameSource::Caption));
        }
    }
    title_attr(arena, node_id)
}

fn handle_img(arena: &DomArena, node_id: NodeId) -> Option<AccnameResult> {
    if dom::has_attr(arena, node_id, "alt") {
        // A blank `alt` is an empty name that ends the step, with no source
        let alt = dom::get_attr_value(arena, node_id, "alt").unwrap_or("");
        let name = super::helpers::flatten_text(alt);
        let source = (!name.is_empty()).then_some(AccnameSource::Alt);
        return Some(AccnameResult { name, source });
    }
    title_attr(arena, node_id)
}

fn handle_area(arena: &DomArena, node_id: NodeId) -> Option<AccnameResult> {
    if let Some(alt) = dom::get_attr_value(arena, node_id, "alt")
        && crate::aria::value::has_text(Some(alt))
    {
        return Some(AccnameResult::new(alt, AccnameSource::Alt));
    }
    title_attr(arena, node_id)
}

fn handle_summary(
    arena: &DomArena,
    node_id: NodeId,
    resolver: &dyn AccnameResolver,
    visited: &HashSet<String>,
    in_labelledby: bool,
    computing: &mut HashSet<NodeId>,
) -> Option<AccnameResult> {
    let content = resolve_name_from_content(arena, node_id, resolver, visited, in_labelledby, computing);
    if !content.is_empty() {
        return Some(AccnameResult::new(content, AccnameSource::Content));
    }
    title_attr(arena, node_id)
}

fn handle_anchor(
    arena: &DomArena,
    node_id: NodeId,
    resolver: &dyn AccnameResolver,
    visited: &HashSet<String>,
    in_labelledby: bool,
    computing: &mut HashSet<NodeId>,
) -> Option<AccnameResult> {
    let content = resolve_name_from_content(arena, node_id, resolver, visited, in_labelledby, computing);
    if !content.is_empty() {
        return Some(AccnameResult::new(content, AccnameSource::Content));
    }
    title_attr(arena, node_id)
}

fn handle_svg_element(arena: &DomArena, node_id: NodeId, resolver: &dyn AccnameResolver) -> Option<AccnameResult> {
    for title_id in find_rendered_children_by_local_name(arena, node_id, "title", resolver) {
        let text = text_content(arena, title_id, resolver);
        if crate::aria::value::has_text(Some(&text)) {
            return Some(AccnameResult::new(text, AccnameSource::SvgTitle));
        }
    }
    None
}

fn handle_title_only(arena: &DomArena, node_id: NodeId) -> Option<AccnameResult> {
    title_attr(arena, node_id)
}

fn title_attr(arena: &DomArena, node_id: NodeId) -> Option<AccnameResult> {
    let title = dom::get_attr_value(arena, node_id, "title")?;
    if !crate::aria::value::has_text(Some(title)) {
        return None;
    }
    Some(AccnameResult::new(title, AccnameSource::Title))
}

fn placeholder_attr(arena: &DomArena, node_id: NodeId) -> Option<AccnameResult> {
    let placeholder = dom::get_attr_value(arena, node_id, "placeholder")?;
    if !crate::aria::value::has_text(Some(placeholder)) {
        return None;
    }
    Some(AccnameResult::new(placeholder, AccnameSource::Placeholder))
}
