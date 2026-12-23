//! Ports `packages/@markuplint/ml-spec/src/algorithm/html/may-be-focusable.ts`.
//!
//! This is a static heuristic — it does NOT account for runtime state such as
//! `disabled`, `inert`, or CSS `display:none`. Those are checked separately by
//! the caller (e.g., `getComputedRole`).

use markuplint_core::mlast::{MLASTAttr, NamespaceURI};
use markuplint_dom::arena::{DomArena, NodeId};
use markuplint_dom::helpers;
use markuplint_types::spec::lookup;
use markuplint_types::spec::types::MLMLSpec;

use crate::matching::MatchState;

/// TS `mayBeFocusable`: the element is interactive content (a selector of `#interactive` that it matches, as
/// `el.matches` reads one: a selector that the markup does not decide is not matched), has `tabindex`, or is an
/// editing host:
///
/// > The contenteditable content attribute is an enumerated attribute whose keywords are the empty string, true,
/// > false, and plaintext-only.
///
/// The True and the Plaintext-Only state make an editing host (the empty value is the True state); an invalid
/// value is the Inherit state, which makes none. A `contenteditable` whose value code gives may be one.
///
/// @see <https://html.spec.whatwg.org/multipage/interaction.html#attr-contenteditable>
#[must_use]
pub fn may_be_focusable(spec: &MLMLSpec, arena: &DomArena, node_id: NodeId) -> bool {
    if arena.get(node_id).and_then(|node| node.as_element()).is_none() {
        return false;
    }

    if let Some(interactive) = lookup::get_content_model_tags(spec, "#interactive")
        && interactive
            .iter()
            .any(|selector| super::conditions::condition_state(spec, arena, node_id, selector) == MatchState::Matched)
    {
        return true;
    }

    if helpers::has_attr(arena, node_id, "tabindex") {
        return true;
    }

    let Some(contenteditable) = arena
        .get(node_id)
        .and_then(|node| node.as_element())
        .and_then(|el| helpers::get_attr_node_from_el(el, "contenteditable"))
    else {
        return false;
    };
    if contenteditable.is_dynamic_value == Some(true) {
        return true;
    }
    let keyword = helpers::attr_value(contenteditable).to_ascii_lowercase();
    matches!(keyword.as_str(), "" | "true" | "plaintext-only")
}

/// TS `MLElement#isContentEditable` (`isEditable`): the element's own `contenteditable`, or that of the closest
/// ancestor in its tree that says so, makes it editable. An element that is not in the HTML namespace has no
/// `isContentEditable`, which `HTMLElement` defines. What the markup does not tell makes it not known to be
/// editable: a component that no pretender resolved (its props are not attributes of the DOM), a spread that may
/// set `contenteditable` (after it, or where the element has none), a value that code gives.
///
/// @see <https://html.spec.whatwg.org/multipage/interaction.html#dom-iscontenteditable>
#[must_use]
pub fn is_content_editable(spec: &MLMLSpec, arena: &DomArena, node_id: NodeId) -> bool {
    let Some(el) = arena.get(node_id).and_then(|node| node.as_element()) else {
        return false;
    };
    if el.namespace != NamespaceURI::XHTML {
        return false;
    }
    let mut current = Some(node_id);
    while let Some(id) = current {
        let Some(el) = arena.get(id).and_then(|node| node.as_element()) else {
            return false;
        };
        if crate::helpers::is_unresolved_component(el) {
            return false;
        }
        let attr = if el.namespace == NamespaceURI::XHTML {
            helpers::get_attr_node_from_el(el, "contenteditable")
        } else {
            None
        };
        let index = attr.and_then(|attr| {
            el.attributes
                .iter()
                .position(|a| matches!(a, MLASTAttr::HTMLAttr(html) if std::ptr::eq(std::ptr::from_ref(&**html), attr)))
        });
        if el
            .attributes
            .iter()
            .enumerate()
            .any(|(i, a)| a.is_spread() && (index.is_none_or(|index| i > index) || a.spread_overrides_written()))
        {
            return false;
        }
        if let Some(attr) = attr {
            if attr.is_dynamic_value == Some(true) {
                return false;
            }
            // An enumerated attribute: the keyword ASCII case-insensitively
            let keyword = helpers::attr_value(attr).to_ascii_lowercase();
            match keyword.as_str() {
                "" | "true" | "plaintext-only" => return true,
                "false" => return false,
                _ => {}
            }
        }
        // The content of a `template` is a tree of its own, which no editing host outside it reaches
        current = markuplint_dom::tree::tree_parent_element(arena, Some(spec), id);
    }
    false
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;
    use markuplint_types::spec::load_spec;

    fn spec() -> MLMLSpec {
        load_spec(include_str!("../../../../packages/@markuplint/html-spec/index.json")).unwrap()
    }

    pub(crate) fn make_arena(tag: &str, attrs: &[(&str, &str)]) -> (DomArena, NodeId) {
        use markuplint_core::mlast::{ElementType, MLASTAttr, MLASTHTMLAttr, MLASTToken, NamespaceURI};
        use markuplint_dom::arena::DomArenaBuilder;
        use markuplint_dom::node::{DocumentData, DomNode, ElementData, NodeBase};

        let empty_token = || MLASTToken {
            uuid: String::new(),
            raw: String::new(),
            offset: 0,
            line: 1,
            col: 1,
        };

        let attributes: Vec<MLASTAttr> = attrs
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
            .collect();

        let mut builder = DomArenaBuilder::new();
        let doc_id = builder.push(DomNode::Document(DocumentData {
            id: 0,
            raw: String::new(),
            is_fragment: true,
            unknown_parse_error: None,
            children: vec![],
        }));
        let el_id = builder.push(DomNode::Element(ElementData {
            pretender_context: None,
            base: NodeBase {
                id: 1,
                uuid: "el-1".to_string(),
                raw: format!("<{tag}>"),
                offset: 0,
                line: 1,
                col: 1,
                node_name: tag.to_string(),
                parent: Some(doc_id),
                children: vec![],
                next_sibling: None,
                prev_sibling: None,
                depth: 1,
            },
            namespace: NamespaceURI::XHTML,
            element_type: ElementType::Html,
            is_fragment: false,
            attributes,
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
            doc.children.push(el_id);
        }
        (builder.finish(), el_id)
    }

    #[test]
    fn button_is_focusable() {
        let s = spec();
        let (arena, id) = make_arena("button", &[]);
        assert!(may_be_focusable(&s, &arena, id));
    }

    #[test]
    fn input_is_focusable() {
        let s = spec();
        let (arena, id) = make_arena("input", &[]);
        assert!(may_be_focusable(&s, &arena, id));
    }

    #[test]
    fn a_with_href_is_focusable() {
        let s = spec();
        let (arena, id) = make_arena("a", &[("href", "https://example.com")]);
        assert!(may_be_focusable(&s, &arena, id));
    }

    #[test]
    fn a_without_href_not_focusable() {
        let s = spec();
        let (arena, id) = make_arena("a", &[]);
        assert!(!may_be_focusable(&s, &arena, id));
    }

    #[test]
    fn div_not_focusable() {
        let s = spec();
        let (arena, id) = make_arena("div", &[]);
        assert!(!may_be_focusable(&s, &arena, id));
    }

    #[test]
    fn div_with_tabindex_is_focusable() {
        let s = spec();
        let (arena, id) = make_arena("div", &[("tabindex", "0")]);
        assert!(may_be_focusable(&s, &arena, id));
    }

    #[test]
    fn div_with_negative_tabindex_is_focusable() {
        let s = spec();
        let (arena, id) = make_arena("div", &[("tabindex", "-1")]);
        assert!(may_be_focusable(&s, &arena, id));
    }

    #[test]
    fn contenteditable_is_focusable() {
        let s = spec();
        let (arena, id) = make_arena("div", &[("contenteditable", "true")]);
        assert!(may_be_focusable(&s, &arena, id));
    }

    #[test]
    fn contenteditable_false_not_focusable() {
        let s = spec();
        let (arena, id) = make_arena("div", &[("contenteditable", "false")]);
        assert!(!may_be_focusable(&s, &arena, id));
    }

    #[test]
    fn select_is_focusable() {
        let s = spec();
        let (arena, id) = make_arena("select", &[]);
        assert!(may_be_focusable(&s, &arena, id));
    }

    #[test]
    fn textarea_is_focusable() {
        let s = spec();
        let (arena, id) = make_arena("textarea", &[]);
        assert!(may_be_focusable(&s, &arena, id));
    }

    #[test]
    fn contenteditable_empty_is_focusable() {
        // contenteditable="" is equivalent to contenteditable="true"
        let s = spec();
        let (arena, id) = make_arena("div", &[("contenteditable", "")]);
        assert!(may_be_focusable(&s, &arena, id));
    }
}
