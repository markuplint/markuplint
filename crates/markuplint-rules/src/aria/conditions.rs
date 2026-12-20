//! Whether an element matches a condition of its ARIA spec, does not, or the markup does not decide it
//! (TS `getMatchState` of `@markuplint/ml-spec` over `MLElement#matchState`), and the conditions that the
//! markup does not decide (`getUnknownARIAConditions`, `hasUnknownARIACondition`).
//!
//! TS asks its selector engine, which answers `unknown` for an attribute selector that the markup does not
//! decide (`attrMatch` of `@markuplint/selector`):
//!
//! - A condition on the presence of an attribute holds for a value that is known only when it is rendered
//!   (`type={t}`), as the attribute is there.
//! - A condition on the value of such an attribute is unknown, and so is one that holds or fails for the
//!   attribute that the markup tells when code may set or override the attribute (a spread attribute after
//!   it, or one that the element has none of the name before: `SelectorElement#attributeMayBeSetByCode`).
//!
//! The Rust selector engine answers yes or no, so the undecided attributes of the element are given each of
//! the values that the selector compares them with, one that it compares with none, and, for one that code
//! may set and the markup does not write, no attribute at all; the condition is decided when every such
//! element gives the same answer, and unknown otherwise. That reads the attributes of the element itself,
//! as the conditions of the spec data compare only those (`[type='checkbox' i]`, `:not([href])`,
//! `[multiple], [size]:not([size='1'])`); an attribute of an ancestor in a condition
//! (`table:is(:not([role]), [role=table]) > tr > td`) is read as the markup has it.

use std::collections::HashMap;
use std::sync::Arc;

use markuplint_core::mlast::{MLASTAttr, MLASTHTMLAttr, MLASTToken};
use markuplint_dom::arena::{DomArena, NodeId};
use markuplint_dom::node::ElementData;
use markuplint_types::spec::types::MLMLSpec;

/// What a selector says of an element (TS `MatchState`).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum MatchState {
    Matched,
    Unmatched,
    /// The markup does not decide it: a condition on a value known only when it is rendered, or on an
    /// attribute that a spread attribute may set.
    Unknown,
}

/// The most elements of different attributes that a condition is matched against; past it the condition is
/// unknown.
const MAX_WORLDS: usize = 256;

/// The answer of each condition of the ARIA spec of the element, of every edition, that compares an
/// attribute that the markup does not decide, by its selector ([`MatchState::Unknown`] where the answer
/// depends on it). A condition that is not in it is decided by the markup, and is matched as the markup has
/// it. Kept per element ([`DomArena::memoize`]).
fn undecided_condition_states(spec: &MLMLSpec, arena: &DomArena, node_id: NodeId) -> Arc<HashMap<String, MatchState>> {
    thread_local! {
        static COMPUTING: std::cell::RefCell<std::collections::HashSet<NodeId>> =
            std::cell::RefCell::new(std::collections::HashSet::new());
    }
    // A condition that asks the accessible name (`:aria(has name)`) computes the role of the element, which asks
    // the conditions again: inside, an undecided condition is read as not met, as TS reads `unknown`
    if COMPUTING.with(|computing| computing.borrow().contains(&node_id)) {
        return Arc::new(HashMap::new());
    }
    arena.memoize("aria-undecided-condition-states", node_id, || {
        COMPUTING.with(|computing| computing.borrow_mut().insert(node_id));
        let states = compute_condition_states(spec, arena, node_id);
        COMPUTING.with(|computing| computing.borrow_mut().remove(&node_id));
        states
    })
}

/// The state of a condition of the element's ARIA spec that the markup may not decide: `None` when it decides
/// it, so that the caller matches it as the markup has it.
pub(crate) fn undecided_condition_state(
    spec: &MLMLSpec,
    arena: &DomArena,
    node_id: NodeId,
    selector: &str,
) -> Option<MatchState> {
    let el = arena.get(node_id).and_then(|node| node.as_element())?;
    if !compared_attributes(selector)
        .iter()
        .any(|(name, values)| undecided_attribute(el, name, values).is_some())
    {
        return None;
    }
    Some(
        undecided_condition_states(spec, arena, node_id)
            .get(selector)
            .copied()
            .unwrap_or(MatchState::Unmatched),
    )
}

/// TS `getMatchState` of a condition of the element's ARIA spec: [`undecided_condition_state`], else matched as
/// the markup has it.
pub(crate) fn condition_state(spec: &MLMLSpec, arena: &DomArena, node_id: NodeId, selector: &str) -> MatchState {
    undecided_condition_state(spec, arena, node_id, selector)
        .unwrap_or_else(|| match_plain(spec, arena, node_id, selector))
}

/// TS `getUnknownARIAConditions`: the conditions of the ARIA spec of the element, of every edition, that give
/// a role (`implicitRole` or `permittedRoles`) and that the markup does not decide. Which version a rule
/// judges by does not change which attribute decides the role; a condition that gives properties alone
/// (`button[commandfor]` with a popover command) leaves the role as it is.
pub(crate) fn unknown_role_conditions(spec: &MLMLSpec, arena: &DomArena, node_id: NodeId) -> Vec<String> {
    let mut unknown = Vec::new();
    for (selector, gives_role) in condition_selectors(spec, arena, node_id) {
        if gives_role
            && (undecided_condition_state(spec, arena, node_id, &selector) == Some(MatchState::Unknown)
                || names_consumed_attr(arena, node_id, &selector))
            && !unknown.contains(&selector)
        {
            unknown.push(selector);
        }
    }
    unknown
}

/// TS `namesConsumedAttr` of `get-aria.ts`: the selector of a condition names an attribute that the element has as a
/// prop that the component may take for itself ([`crate::helpers::attr_may_be_consumed`], `MLAttr#mayBeConsumed`). A
/// selector reads such a prop as it is written, so that `Button[variant="primary"]` of a configuration is decided by the
/// prop; the element that is rendered may not have it, so the role that a condition on it gives is not known.
fn names_consumed_attr(arena: &DomArena, node_id: NodeId, selector: &str) -> bool {
    let Some(el) = arena.get(node_id).and_then(|node| node.as_element()) else {
        return false;
    };
    compared_attributes(selector).iter().any(|(name, _)| {
        markuplint_dom::helpers::get_html_attr_from_el(el, name)
            .is_some_and(|attr| crate::helpers::attr_may_be_consumed(el, attr))
    })
}

/// TS `hasUnknownARIACondition`: whether the role of the element depends on a condition that the markup does
/// not decide, so that a rule that judges the role must not report on it.
pub(crate) fn has_unknown_aria_condition(spec: &MLMLSpec, arena: &DomArena, node_id: NodeId) -> bool {
    !unknown_role_conditions(spec, arena, node_id).is_empty()
}

/// The selectors of the conditions of the ARIA spec of the element, of the base and of each edition, with
/// whether each gives a role.
fn condition_selectors(spec: &MLMLSpec, arena: &DomArena, node_id: NodeId) -> Vec<(String, bool)> {
    let Some(el) = arena.get(node_id).and_then(|node| node.as_element()) else {
        return Vec::new();
    };
    let name = crate::aria_check::element_local_name(el);
    let Some(el_spec) = markuplint_types::spec::lookup::get_spec_by_tag_name(
        spec,
        &name,
        Some(crate::aria_check::namespace_uri(&el.namespace)),
    ) else {
        return Vec::new();
    };
    let aria = &el_spec.aria;
    let mut selectors = Vec::new();
    let mut push = |conditions: Option<&markuplint_types::spec::types::ARIAConditions>| {
        for (selector, condition) in conditions.into_iter().flatten() {
            let gives_role = condition.get("implicitRole").is_some() || condition.get("permittedRoles").is_some();
            selectors.push((selector.clone(), gives_role));
        }
    };
    push(aria.conditions.as_ref());
    for block in [&aria.v1_1, &aria.v1_2, &aria.v1_3].into_iter().flatten() {
        if let Some(markuplint_types::spec::types::ARIAConditionsOrFalse::Conditions(conditions)) = &block.conditions {
            push(Some(conditions));
        }
    }
    selectors
}

fn match_plain(spec: &MLMLSpec, arena: &DomArena, node_id: NodeId, selector: &str) -> MatchState {
    let Some(parsed) = crate::diagnostic::parse_selector("spec ARIA condition", selector) else {
        return MatchState::Unmatched;
    };
    let resolver = crate::aria_resolver_impl::SpecAriaResolver { spec };
    if markuplint_selector::matcher::matches(&parsed, arena, node_id, None, Some(spec), Some(&resolver)) {
        MatchState::Matched
    } else {
        MatchState::Unmatched
    }
}

fn compute_condition_states(spec: &MLMLSpec, arena: &DomArena, node_id: NodeId) -> HashMap<String, MatchState> {
    let mut states = HashMap::new();
    let Some(el) = arena.get(node_id).and_then(|node| node.as_element()) else {
        return states;
    };
    let mut world_arena: Option<DomArena> = None;
    for (selector, _) in condition_selectors(spec, arena, node_id) {
        if states.contains_key(&selector) {
            continue;
        }
        let compared = compared_attributes(&selector);
        let undecided: Vec<Undecided> = compared
            .iter()
            .filter_map(|(name, values)| undecided_attribute(el, name, values))
            .collect();
        if undecided.is_empty() {
            continue;
        }
        let arena = world_arena.get_or_insert_with(|| arena.clone());
        let state = match_in_worlds(spec, arena, node_id, &selector, &undecided);
        states.insert(selector, state);
    }
    states
}

/// TS `MLElement#matchState` of any selector on the element: matched, unmatched, or unknown when an attribute it
/// compares is not decided by the markup (a value that code gives, an attribute that a spread may set) and the
/// values it may have do not agree. Not memoized; a caller that asks for many selectors on many elements wants the
/// ARIA conditions' [`condition_state`] instead.
pub(crate) fn match_state(spec: &MLMLSpec, arena: &DomArena, node_id: NodeId, selector: &str) -> MatchState {
    let Some(el) = arena.get(node_id).and_then(|node| node.as_element()) else {
        return MatchState::Unmatched;
    };
    let undecided: Vec<Undecided> = compared_attributes(selector)
        .iter()
        .filter_map(|(name, values)| undecided_attribute(el, name, values))
        .collect();
    if undecided.is_empty() {
        return match_plain(spec, arena, node_id, selector);
    }
    let mut world_arena = arena.clone();
    match_in_worlds(spec, &mut world_arena, node_id, selector, &undecided)
}

/// TS `MLElement#mayMatch`: [`match_state`] is matched or unknown.
pub(crate) fn may_match(spec: &MLMLSpec, arena: &DomArena, node_id: NodeId, selector: &str) -> bool {
    match_state(spec, arena, node_id, selector) != MatchState::Unmatched
}

/// An attribute of the element that the markup does not decide, with what it is tried as.
struct Undecided {
    name: String,
    /// `None`: the element does not have the attribute.
    candidates: Vec<Option<String>>,
}

/// The attribute names that a selector compares, with the values it compares each with (none for a
/// condition on presence alone). A namespace prefix (`[xlink|href]`) is left out of the name.
fn compared_attributes(selector: &str) -> Vec<(String, Vec<String>)> {
    let mut compared: Vec<(String, Vec<String>)> = Vec::new();
    let mut rest = selector;
    while let Some(open) = rest.find('[') {
        let Some(close) = rest[open..].find(']') else {
            break;
        };
        let inner = &rest[open + 1..open + close];
        rest = &rest[open + close + 1..];
        let name_end = inner.find(['=', '~', '|', '^', '$', '*']).unwrap_or(inner.len());
        let (mut name, mut after) = (inner[..name_end].trim(), &inner[name_end..]);
        // `ns|name`: a `|` not followed by `=` separates a namespace
        if after.starts_with('|') && !after.starts_with("|=") {
            let local = &after[1..];
            let local_end = local.find(['=', '~', '|', '^', '$', '*']).unwrap_or(local.len());
            name = local[..local_end].trim();
            after = &local[local_end..];
        }
        let value = after.find('=').map(|eq| {
            let value = after[eq + 1..].trim();
            let value = value
                .strip_suffix(" i")
                .or_else(|| value.strip_suffix(" s"))
                .unwrap_or(value)
                .trim();
            value.trim_matches(['\'', '"']).to_owned()
        });
        let name = name.to_ascii_lowercase();
        if !compared.iter().any(|(n, _)| *n == name) {
            compared.push((name.clone(), Vec::new()));
        }
        let Some(entry) = compared.iter_mut().find(|(n, _)| *n == name) else {
            continue;
        };
        if let Some(value) = value
            && !entry.1.contains(&value)
        {
            entry.1.push(value);
        }
    }
    compared
}

fn undecided_attribute(el: &ElementData, name: &str, values: &[String]) -> Option<Undecided> {
    let written = markuplint_dom::helpers::get_html_attr_from_el(el, name);
    let may_be_set = attribute_may_be_set_by_code(el, name);
    let dynamic = written.is_some_and(|attr| attr.is_dynamic_value == Some(true));
    if !may_be_set && !dynamic {
        return None;
    }
    if written.is_some() && values.is_empty() {
        // The attribute is there, whatever its value is
        return None;
    }
    let mut candidates: Vec<Option<String>> = values.iter().cloned().map(Some).collect();
    // A value that the selector compares with none
    candidates.push(Some("\u{FFFF}".to_owned()));
    if written.is_none() {
        candidates.push(None);
    }
    Some(Undecided {
        name: name.to_owned(),
        candidates,
    })
}

/// TS `MLElement#attributeMayBeSetByCode`: a spread attribute after the attribute, or when the element has
/// none of the name (a spread of a language where the object overrides the attributes wherever they are
/// written, `spreadOverridesWritten` of Alpine.js, counts wherever it is).
pub(crate) fn attribute_may_be_set_by_code(el: &ElementData, name: &str) -> bool {
    if !el.attributes.iter().any(MLASTAttr::is_spread) {
        return false;
    }
    let last = el.attributes.iter().rposition(|attr| match attr {
        MLASTAttr::HTMLAttr(html_attr) => {
            !markuplint_dom::helpers::is_absent(html_attr) && markuplint_dom::helpers::is_named_by(el, html_attr, name)
        }
        MLASTAttr::Spread(_) => false,
    });
    el.attributes.iter().enumerate().any(|(index, attr)| {
        attr.is_spread() && (last.is_none_or(|last| index > last) || attr.spread_overrides_written())
    })
}

fn match_in_worlds(
    spec: &MLMLSpec,
    arena: &mut DomArena,
    node_id: NodeId,
    selector: &str,
    undecided: &[Undecided],
) -> MatchState {
    let worlds = undecided
        .iter()
        .try_fold(1usize, |count, attr| count.checked_mul(attr.candidates.len()))
        .unwrap_or(usize::MAX);
    if worlds > MAX_WORLDS {
        return MatchState::Unknown;
    }
    let Some(original) = arena
        .get(node_id)
        .and_then(|node| node.as_element())
        .map(|el| el.attributes.clone())
    else {
        return MatchState::Unmatched;
    };
    let mut seen_match = false;
    let mut seen_unmatch = false;
    for world in 0..worlds {
        let mut attributes = original.clone();
        let mut index = world;
        for attr in undecided {
            let candidate = &attr.candidates[index % attr.candidates.len()];
            index /= attr.candidates.len();
            let Some(el) = arena.get(node_id).and_then(|node| node.as_element()) else {
                continue;
            };
            let template = attributes.iter().find_map(|existing| match existing {
                MLASTAttr::HTMLAttr(html_attr) if markuplint_dom::helpers::is_named_by(el, html_attr, &attr.name) => {
                    Some((**html_attr).clone())
                }
                _ => None,
            });
            attributes.retain(|existing| match existing {
                MLASTAttr::HTMLAttr(html_attr) => !markuplint_dom::helpers::is_named_by(el, html_attr, &attr.name),
                MLASTAttr::Spread(_) => true,
            });
            if let Some(value) = candidate {
                attributes.push(MLASTAttr::HTMLAttr(Box::new(world_attr(template, &attr.name, value))));
            }
        }
        if let Some(el) = arena.element_mut(node_id) {
            // The spread attributes set what each world gives, so none is left to set anything else
            el.attributes = attributes.into_iter().filter(|attr| !attr.is_spread()).collect();
        }
        match match_plain(spec, arena, node_id, selector) {
            MatchState::Matched => seen_match = true,
            _ => seen_unmatch = true,
        }
        if seen_match && seen_unmatch {
            break;
        }
    }
    if let Some(el) = arena.element_mut(node_id) {
        el.attributes = original;
    }
    match (seen_match, seen_unmatch) {
        (true, true) => MatchState::Unknown,
        (true, false) => MatchState::Matched,
        _ => MatchState::Unmatched,
    }
}

/// The attribute `name` with `value` as the markup would write it.
fn world_attr(template: Option<MLASTHTMLAttr>, name: &str, value: &str) -> MLASTHTMLAttr {
    let token = |raw: &str| MLASTToken {
        uuid: String::new(),
        raw: raw.to_owned(),
        offset: 0,
        line: 1,
        col: 1,
    };
    let mut attr = template.unwrap_or_else(|| MLASTHTMLAttr {
        uuid: String::new(),
        raw: String::new(),
        offset: 0,
        line: 1,
        col: 1,
        node_name: name.to_owned(),
        spaces_before_name: token(""),
        name: token(name),
        spaces_before_equal: token(""),
        equal: token(""),
        spaces_after_equal: token(""),
        start_quote: token(""),
        value: token(""),
        end_quote: token(""),
        is_dynamic_value: None,
        is_expression_value: None,
        is_absent: None,
        not_deciding: None,
        value_decoded: None,
        is_spread: None,
        spread_overrides_written: None,
        is_inner_html: None,
        literal_expression: None,
        is_directive: None,
        potential_name: None,
        potential_value: None,
        value_type: None,
        candidate: None,
        is_duplicatable: false,
        name_fold: None,
        directive_key: None,
    });
    attr.value = token(value);
    attr.potential_value = Some(value.to_owned());
    attr.is_dynamic_value = None;
    attr.is_expression_value = None;
    attr.is_absent = None;
    attr.not_deciding = None;
    attr
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn v6_compared_attributes_of_the_conditions() {
        assert_eq!(
            compared_attributes("[type='checkbox' i][aria-pressed]"),
            vec![
                ("type".to_owned(), vec!["checkbox".to_owned()]),
                ("aria-pressed".to_owned(), vec![])
            ]
        );
        assert_eq!(
            compared_attributes("[href], [xlink|href]"),
            vec![("href".to_owned(), vec![])]
        );
        assert_eq!(
            compared_attributes("[multiple], [size]:not([size='1'])"),
            vec![
                ("multiple".to_owned(), vec![]),
                ("size".to_owned(), vec!["1".to_owned()])
            ]
        );
        assert_eq!(
            compared_attributes("table:is([role=grid], [role=treegrid]) > tr > th"),
            vec![("role".to_owned(), vec!["grid".to_owned(), "treegrid".to_owned()])]
        );
    }
}
