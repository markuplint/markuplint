//! Ports `packages/@markuplint/ml-spec/src/algorithm/aria/is-exposed.ts`.
//! Inclusion in the accessibility tree per WAI-ARIA 1.2 §6.4.

use markuplint_dom::arena::{DomArena, NodeId};
use markuplint_dom::helpers;
use markuplint_types::spec::aria::{self, ARIAVersion};
use markuplint_types::spec::types::MLMLSpec;

use crate::aria::conditions::condition_state;
use crate::matching::{AskedOf, MatchState, spec_match_state};
use crate::slot_assignment::{composed_ancestors_inclusive, composed_parent_element, is_not_rendered};

pub fn is_exposed(spec: &MLMLSpec, arena: &DomArena, node_id: NodeId, version: ARIAVersion) -> bool {
    if is_excluding(spec, arena, node_id, version) {
        return false;
    }

    let Some(node) = arena.get(node_id) else {
        return true;
    };
    let Some(el) = node.as_element() else {
        return true;
    };

    // Unknown, deprecated, or obsolete elements → exposed (conservative)
    let Some(el_spec) = crate::aria_check::spec_of(spec, el) else {
        return true;
    };
    if el_spec.deprecated == Some(true) || el_spec.obsolete.is_some() {
        return true;
    }

    // TS asks `isIncluding()` of an element that is exposed so far, which changes nothing: the element that no criterion of
    // it includes is exposed as well.
    *arena.memoize("is-exposed-element", node_id, || {
        is_exposed_element(spec, arena, node_id)
    })
}

/// WAI-ARIA exclusion rules (§6.4.1).
fn is_excluding(spec: &MLMLSpec, arena: &DomArena, node_id: NodeId, version: ARIAVersion) -> bool {
    // The ancestors are those of the accessibility tree (`getComposedParentElement`): the flat
    // tree, where the content of a shadow root is in its host and the content of an ordinary
    // `template` is in no place.
    //
    // 1. Elements with display:none, visibility:hidden, or hidden attribute (including ancestors),
    //    and an element that no slot of the shadow root of its host takes (not rendered)
    if composed_ancestors_inclusive(arena, spec, node_id).any(|cid| {
        is_not_rendered(arena, spec, cid)
            || has_display_none_or_visibility_hidden(arena, cid)
            || helpers::has_attr(arena, cid, "hidden")
    }) {
        return true;
    }

    // 2. Elements with presentation/none as first role
    if let Some(role_attr) = helpers::get_attr_value(arena, node_id, "role") {
        let first_role = role_attr.split_ascii_whitespace().next().unwrap_or("");
        if is_presentational(first_role) {
            return true;
        }
    }

    // 3. Elements with aria-hidden="true" (including ancestors)
    if composed_ancestors_inclusive(arena, spec, node_id)
        .any(|cid| super::value::is_aria_true(helpers::get_attr_value(arena, cid, "aria-hidden")))
    {
        return true;
    }

    // 4. Descendants of elements with childrenPresentational: true
    //    Use getComputedRole for the parent (which checks permitted roles),
    //    matching TS behavior where non-permitted explicit roles fall back
    //    to implicit role (e.g., <label role="button"> falls back to no
    //    childrenPresentational implicit role).
    {
        use crate::aria::computed_role::get_computed_role;
        let mut current = composed_parent_element(arena, spec, node_id);
        while let Some(pid) = current {
            let parent_computed = get_computed_role(spec, arena, pid, version, false);
            if let Some(ref role) = parent_computed.role
                && let Some(role_spec) = aria::get_role_spec(spec, &role.name, version)
                && role_spec.children_presentational == Some(true)
            {
                return true;
            }
            current = composed_parent_element(arena, spec, pid);
        }
    }

    false
}

/// TS `isExposedElement`: what HTML and SVG say of the element.
fn is_exposed_element(spec: &MLMLSpec, arena: &DomArena, node_id: NodeId) -> bool {
    let state_in = |category: &str| {
        let entries = spec.def.content_models.get(category).into_iter().flatten();
        let origin = format!("spec content model {category}");
        entries
            .map(|entry| spec_match_state(&origin, entry, arena, (node_id, AskedOf::Element), spec))
            .collect::<Vec<_>>()
    };
    if state_in("#SVGRenderable").contains(&MatchState::Matched) {
        return true;
    }
    // What the markup does not decide (`type={t}`) is not taken as exposed: the rules that read it report an element that is
    // exposed
    state_in("#metadata")
        .iter()
        .all(|&state| state == MatchState::Unmatched)
        && condition_state(spec, arena, node_id, "input[type=hidden i]") == MatchState::Unmatched
}

fn is_presentational(role: &str) -> bool {
    role.eq_ignore_ascii_case("presentation") || role.eq_ignore_ascii_case("none")
}

/// TS `hasDisplayNoneOrVisibilityHiddenStyle` (`/display\s*:\s*none|visibility\s*:\s*hidden/i`): whether
/// the `style` attribute of an element sets `display: none` or `visibility: hidden`, the two
/// declarations of the markup that hide an element from all users.
///
/// Known limitation, as in TS: it matches the text of the attribute, so a shorthand property,
/// `!important` and a value inside a comment or a string are not read as a CSS declaration parser
/// would read them.
///
/// @see <https://w3c.github.io/aria/#tree_exclusion>
pub(crate) fn has_display_none_or_visibility_hidden(arena: &DomArena, node_id: NodeId) -> bool {
    let Some(style) = helpers::get_attr_value(arena, node_id, "style") else {
        return false;
    };
    let lower = style.to_ascii_lowercase();
    style_declares(&lower, "display", "none") || style_declares(&lower, "visibility", "hidden")
}

/// `/<property>\s*:\s*<value>/` over the lower-cased text of a `style` attribute.
fn style_declares(style: &str, property: &str, value: &str) -> bool {
    let mut from = 0;
    while let Some(found) = style[from..].find(property) {
        let after = from + found + property.len();
        if let Some(rest) = style[after..].trim_start().strip_prefix(':')
            && rest.trim_start().starts_with(value)
        {
            return true;
        }
        from += found + 1;
    }
    false
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;
    use crate::aria::may_be_focusable::tests::make_arena;
    use markuplint_core::mlast::{ElementType, MLASTAttr, MLASTHTMLAttr, MLASTToken, NamespaceURI};
    use markuplint_dom::arena::DomArenaBuilder;
    use markuplint_dom::node::{DocumentData, DomNode, ElementData, NodeBase};
    use markuplint_types::spec::load_spec;

    fn spec() -> MLMLSpec {
        load_spec(include_str!("../../../../packages/@markuplint/html-spec/index.json")).unwrap()
    }

    /// An element of SVG is not the HTML element of the same name, which is not in the accessibility tree.
    #[test]
    fn v6_an_unknown_svg_element_with_an_html_name_is_exposed() {
        for (html, expected) in [("<svg><link/></svg>", true), ("<div><link></div>", false)] {
            let arena = crate::test_util::html_arena(html);
            let (id, _) = arena.elements().find(|(_, el)| el.base.node_name == "link").unwrap();
            assert_eq!(is_exposed(&spec(), &arena, id, ARIAVersion::V1_2), expected, "{html}");
        }
    }

    /// Build a simple parent > child arena for testing ancestor checks.
    pub(crate) fn make_nested(
        parent_tag: &str,
        parent_attrs: &[(&str, &str)],
        child_tag: &str,
        child_attrs: &[(&str, &str)],
    ) -> (DomArena, NodeId) {
        let empty_token = || MLASTToken {
            uuid: String::new(),
            raw: String::new(),
            offset: 0,
            line: 1,
            col: 1,
        };

        let make_attrs = |attrs: &[(&str, &str)]| -> Vec<MLASTAttr> {
            attrs
                .iter()
                .map(|(name, value)| {
                    MLASTAttr::HTMLAttr(Box::new(MLASTHTMLAttr {
                        uuid: String::new(),
                        raw: format!("{name}=\"{value}\""),
                        offset: 0,
                        line: 1,
                        col: 1,
                        node_name: name.to_string(),
                        spaces_before_name: empty_token(),
                        name: MLASTToken {
                            raw: name.to_string(),
                            ..empty_token()
                        },
                        spaces_before_equal: empty_token(),
                        equal: MLASTToken {
                            raw: "=".to_string(),
                            ..empty_token()
                        },
                        spaces_after_equal: empty_token(),
                        start_quote: MLASTToken {
                            raw: "\"".to_string(),
                            ..empty_token()
                        },
                        value: MLASTToken {
                            raw: value.to_string(),
                            ..empty_token()
                        },
                        end_quote: MLASTToken {
                            raw: "\"".to_string(),
                            ..empty_token()
                        },
                        is_dynamic_value: None,
                        is_expression_value: None,
                        is_absent: None,
                        is_set_through_dom_api: false,
                        keeps_last: false,
                        value_decoded: None,
                        is_spread: None,
                        spread_overrides_written: None,
                        is_inner_html: None,
                        literal_expression: None,
                        is_component_name: None,
                        decoded_value: None,
                        value_decoding: markuplint_core::attr_value::AttrValueDecoding::default(),
                        is_unescaped_value: None,
                        is_directive: None,
                        potential_name: None,
                        potential_value: None,
                        value_type: None,
                        candidate: None,
                        is_duplicatable: false,
                        name_fold: None,
                        directive_key: None,
                    }))
                })
                .collect()
        };

        let mut builder = DomArenaBuilder::new();
        let doc_id = builder.push(DomNode::Document(DocumentData {
            id: 0,
            raw: String::new(),
            is_fragment: true,
            unknown_parse_error: None,
            children: vec![],
        }));
        let parent_id = builder.push(DomNode::Element(ElementData {
            pretender_context: None,
            base: NodeBase {
                id: 1,
                uuid: "parent".to_string(),
                raw: format!("<{parent_tag}>"),
                offset: 0,
                line: 1,
                col: 1,
                node_name: parent_tag.to_string(),
                parent: Some(doc_id),
                children: vec![],
                next_sibling: None,
                prev_sibling: None,
                depth: 1,
            },
            namespace: NamespaceURI::XHTML,
            element_type: ElementType::Html,
            is_fragment: false,
            attributes: make_attrs(parent_attrs),
            has_spread_attr: false,
            block_behavior: None,
            rendered_away: None,
            rendered_raw_text: None,
            slot_target: None,
            is_pass_through_component: false,
            is_native_tag: None,
            written_name: None,
            pair_node_id: None,
            tag_open_char: "<".to_string(),
            tag_close_char: ">".to_string(),
            is_ghost: false,
            close_tag: None,
        }));
        let child_id = builder.push(DomNode::Element(ElementData {
            pretender_context: None,
            base: NodeBase {
                id: 2,
                uuid: "child".to_string(),
                raw: format!("<{child_tag}>"),
                offset: 0,
                line: 1,
                col: 1,
                node_name: child_tag.to_string(),
                parent: Some(parent_id),
                children: vec![],
                next_sibling: None,
                prev_sibling: None,
                depth: 2,
            },
            namespace: NamespaceURI::XHTML,
            element_type: ElementType::Html,
            is_fragment: false,
            attributes: make_attrs(child_attrs),
            has_spread_attr: false,
            block_behavior: None,
            rendered_away: None,
            rendered_raw_text: None,
            slot_target: None,
            is_pass_through_component: false,
            is_native_tag: None,
            written_name: None,
            pair_node_id: None,
            tag_open_char: "<".to_string(),
            tag_close_char: ">".to_string(),
            is_ghost: false,
            close_tag: None,
        }));
        if let Some(DomNode::Document(doc)) = builder.get_mut(doc_id) {
            doc.children.push(parent_id);
        }
        if let Some(DomNode::Element(p)) = builder.get_mut(parent_id) {
            p.base.children.push(child_id);
        }
        (builder.finish(), child_id)
    }

    #[test]
    fn basic_div_exposed() {
        let s = spec();
        let (arena, id) = make_arena("div", &[]);
        assert!(is_exposed(&s, &arena, id, ARIAVersion::V1_2));
    }

    #[test]
    fn aria_hidden_true_excluded() {
        let s = spec();
        let (arena, id) = make_arena("div", &[("aria-hidden", "true")]);
        assert!(!is_exposed(&s, &arena, id, ARIAVersion::V1_2));
    }

    #[test]
    fn role_presentation_excluded() {
        let s = spec();
        let (arena, id) = make_arena("div", &[("role", "presentation")]);
        assert!(!is_exposed(&s, &arena, id, ARIAVersion::V1_2));
    }

    #[test]
    fn role_presentation_child_exposed() {
        let s = spec();
        let (arena, child) = make_nested("div", &[("role", "presentation")], "span", &[]);
        assert!(is_exposed(&s, &arena, child, ARIAVersion::V1_2));
    }

    #[test]
    fn aria_hidden_ancestor_excludes_child() {
        let s = spec();
        let (arena, child) = make_nested("div", &[("aria-hidden", "true")], "span", &[]);
        assert!(!is_exposed(&s, &arena, child, ARIAVersion::V1_2));
    }

    #[test]
    fn display_none_ancestor_excludes_child() {
        let s = spec();
        let (arena, child) = make_nested("div", &[("style", "display: none;")], "span", &[]);
        assert!(!is_exposed(&s, &arena, child, ARIAVersion::V1_2));
    }

    #[test]
    fn hidden_attr_ancestor_excludes_child() {
        let s = spec();
        let (arena, child) = make_nested("div", &[("hidden", "")], "span", &[]);
        assert!(!is_exposed(&s, &arena, child, ARIAVersion::V1_2));
    }

    #[test]
    fn hidden_until_found_excludes_child() {
        let s = spec();
        let (arena, child) = make_nested("div", &[("hidden", "until-found")], "span", &[]);
        assert!(!is_exposed(&s, &arena, child, ARIAVersion::V1_2));
    }

    #[test]
    fn children_presentational_button() {
        let s = spec();
        let (arena, child) = make_nested("button", &[], "span", &[]);
        assert!(!is_exposed(&s, &arena, child, ARIAVersion::V1_2));
    }

    #[test]
    fn hidden_button_child_excluded() {
        let s = spec();
        let (arena, _child) = make_nested("button", &[("hidden", "")], "span", &[]);
        let parent_id = 1; // button
        assert!(!is_exposed(&s, &arena, parent_id, ARIAVersion::V1_2));
    }

    #[test]
    fn input_text_exposed() {
        let s = spec();
        let (arena, id) = make_arena("input", &[("type", "text")]);
        assert!(is_exposed(&s, &arena, id, ARIAVersion::V1_2));
    }

    #[test]
    fn input_hidden_not_exposed() {
        let s = spec();
        let (arena, id) = make_arena("input", &[("type", "hidden")]);
        assert!(!is_exposed(&s, &arena, id, ARIAVersion::V1_2));
    }

    #[test]
    fn meta_not_exposed() {
        let s = spec();
        let (arena, id) = make_arena("meta", &[]);
        assert!(!is_exposed(&s, &arena, id, ARIAVersion::V1_2));
    }

    #[test]
    fn style_not_exposed() {
        let s = spec();
        let (arena, id) = make_arena("style", &[]);
        assert!(!is_exposed(&s, &arena, id, ARIAVersion::V1_2));
    }

    #[test]
    fn script_not_exposed() {
        let s = spec();
        let (arena, id) = make_arena("script", &[]);
        assert!(!is_exposed(&s, &arena, id, ARIAVersion::V1_2));
    }

    #[test]
    fn recent_elements_exposed() {
        let s = spec();
        for tag in &[
            "canvas", "dialog", "details", "summary", "meter", "progress", "picture", "ruby", "time",
        ] {
            let (arena, id) = make_arena(tag, &[]);
            assert!(is_exposed(&s, &arena, id, ARIAVersion::V1_2), "{tag} should be exposed");
        }
    }

    #[test]
    fn unknown_elements_exposed() {
        let s = spec();
        for tag in &["unknown", "font", "x-component"] {
            let (arena, id) = make_arena(tag, &[]);
            assert!(is_exposed(&s, &arena, id, ARIAVersion::V1_2), "{tag} should be exposed");
        }
    }

    // --- Edge case tests (from QA review) ---

    #[test]
    fn aria_hidden_false_does_not_override_parent_true() {
        // WAI-ARIA: aria-hidden="true" on parent overrides aria-hidden="false" on descendant
        let s = spec();
        let (arena, child) = make_nested("div", &[("aria-hidden", "true")], "span", &[("aria-hidden", "false")]);
        assert!(!is_exposed(&s, &arena, child, ARIAVersion::V1_2));
    }

    #[test]
    fn multiple_roles_uses_first() {
        let s = spec();
        let (arena, id) = make_arena("div", &[("role", "presentation link")]);
        // First role is "presentation" → excluded
        assert!(!is_exposed(&s, &arena, id, ARIAVersion::V1_2));
    }

    #[test]
    fn empty_role_is_exposed() {
        let s = spec();
        let (arena, id) = make_arena("div", &[("role", "")]);
        assert!(is_exposed(&s, &arena, id, ARIAVersion::V1_2));
    }

    #[test]
    fn display_none_on_self() {
        let s = spec();
        let (arena, id) = make_arena("div", &[("style", "display: none;")]);
        assert!(!is_exposed(&s, &arena, id, ARIAVersion::V1_2));
    }

    #[test]
    fn visibility_hidden_on_self() {
        let s = spec();
        let (arena, id) = make_arena("div", &[("style", "visibility: hidden;")]);
        assert!(!is_exposed(&s, &arena, id, ARIAVersion::V1_2));
    }

    #[test]
    fn invalid_node_id_returns_true() {
        let s = spec();
        let (arena, _) = make_arena("div", &[]);
        // NodeId 999 does not exist
        assert!(is_exposed(&s, &arena, 999, ARIAVersion::V1_2));
    }
}
