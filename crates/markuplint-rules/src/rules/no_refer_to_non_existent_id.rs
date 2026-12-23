//! `no-refer-to-non-existent-id` rule: report ID references that point to non-existent IDs.
//!
//! An id is resolved in the tree of the reference ([`Trees`]): the document, the content of a
//! `template` element and a declarative shadow root are trees of their own. The reference and the
//! id are compared with the character references in the markup resolved. What a pretender declares (the
//! slot wrappers and the static entries of `contents`) is rendered by the component, so its ids are the
//! ids of the tree the component is in. An id that is not known until it is rendered (a dynamic value)
//! suppresses the report in its tree only, and so does the document of a file that is a part of a page,
//! and a `template` that is in no tree refers to nothing. Whether the tree has such an id is [`has_element_of_unknown_id`],
//! which the landmark and the accessible name helpers read as well: a change to it belongs to all of them.
//!
//! @see <https://html.spec.whatwg.org/multipage/dom.html#the-id-attribute>

use std::collections::{HashMap, HashSet};

use markuplint_core::i18n::{Primitive as Kw, Translator};
use markuplint_core::mlast::MLASTAttr;
use markuplint_dom::arena::DomArena;
use markuplint_types::spec::aria::{self, ARIAVersion};
use markuplint_types::spec::types::{ARIAAttributeValue, MLMLSpec};

use markuplint_dom::helpers::{is_overridden, name_key};

use crate::aria_check::resolve_aria_version_option;
use crate::attr_name_key::{attr_specs_of, find_attr_spec};
use crate::declared_elements::with_pretender_declared_elements;
use crate::helpers::attr_may_be_consumed;
use crate::rule::{Rule, RuleConfigSet};
use crate::tree_scope::{TreeRoot, Trees, dom_value, has_element_of_unknown_id};
use crate::violation::Violation;

pub struct NoReferToNonExistentId;

impl Rule for NoReferToNonExistentId {
    fn id(&self) -> &'static str {
        "no-refer-to-non-existent-id"
    }

    fn verify(&self, arena: &DomArena, spec: &MLMLSpec, config: &RuleConfigSet) -> Vec<Violation> {
        let mut violations = Vec::new();
        let mut aria_id_attrs_of_version: HashMap<ARIAVersion, HashMap<String, DomIdType>> = HashMap::new();

        let tr = config.translator();
        let trees = Trees::new(arena, spec);
        let ids_of_tree = collect_ids(arena, spec, &trees);
        let no_ids = HashSet::new();

        for (node_id, el) in arena.elements() {
            let rule_config = config.get(node_id);
            if rule_config.disabled {
                continue;
            }
            // TS `getAttrSpecs`: the attributes the element takes, global ones merged. An element
            // the spec does not know (a custom element, a component) is not checked.
            let Some(attr_specs) = attr_specs_of(spec, el) else {
                continue;
            };

            let version = resolve_aria_version_option(&rule_config.options, config.common_settings());
            let aria_id_attrs = aria_id_attrs_of_version
                .entry(version)
                .or_insert_with(|| aria_id_attrs(spec, version));

            for attr in &el.attributes {
                let MLASTAttr::HTMLAttr(html_attr) = attr else {
                    continue;
                };

                if html_attr.is_dynamic_value == Some(true) || html_attr.is_directive == Some(true) {
                    continue;
                }
                // A prop that the component may take for itself, and an attribute that another of its name overrides
                // (`no-duplicate-attr` reports it), are not attributes that the element is known to have
                if attr_may_be_consumed(el, html_attr) || is_overridden(el, html_attr) {
                    continue;
                }

                let name = name_key(el, html_attr);
                let value = markuplint_dom::helpers::attr_value(html_attr);

                if name == "id" {
                    continue;
                }

                // An element in no tree (a `template` that a declarative shadow root is attached to)
                // refers to nothing, and an id that is not known until it is rendered may be what the
                // reference means
                let root = trees.root_of(node_id);
                if matches!(root, TreeRoot::NoTree(_)) || has_element_of_unknown_id(arena, spec, node_id) {
                    continue;
                }
                let id_set = ids_of_tree.get(&root).unwrap_or(&no_ids);

                // Spec attribute types that denote an ID reference:
                // - `type === "DOMID"` → single ID reference
                // - `type.token === "DOMID"` with a separator → ID reference list
                let id_ref_type = if let Some(&kind) = aria_id_attrs.get(&name) {
                    kind
                } else {
                    match find_attr_spec(&attr_specs, el, html_attr) {
                        // TS: DOMID and DOMID list do not become the array type
                        Some(attr_spec) if attr_spec.attr_type.is_array() => continue,
                        Some(attr_spec) => classify_domid_type(&attr_spec.attr_type),
                        None => DomIdType::None,
                    }
                };
                for id_ref in id_refs(value, id_ref_type) {
                    if !id_set.contains(id_ref) {
                        violations.push(Violation {
                            spec_conformance: None,
                            rule_id: self.id().to_string(),
                            name: None,
                            severity: rule_config.severity,
                            message: missing_id(tr, id_ref),
                            line: html_attr.value.line,
                            col: html_attr.value.col,
                            raw: html_attr.value.raw.clone(),
                            reason: rule_config.reason.clone(),
                            fix: None,
                        });
                    }
                }
            }
        }

        violations
    }
}

/// The ARIA properties of the ID reference type, and whether each is a list (TS `aria.value`). Built from the spec
/// rather than hardcoded so new ARIA versions are picked up.
fn aria_id_attrs(spec: &MLMLSpec, version: ARIAVersion) -> HashMap<String, DomIdType> {
    aria::get_aria_spec(spec, version)
        .props
        .iter()
        .filter_map(|p| match p.value {
            ARIAAttributeValue::IdReference => Some((p.name.clone(), DomIdType::Single)),
            ARIAAttributeValue::IdReferenceList => Some((p.name.clone(), DomIdType::List(Separator::Space))),
            _ => None,
        })
        .collect()
}

#[derive(Clone, Copy)]
enum DomIdType {
    None,
    /// Single DOMID, e.g. `for`, `popovertarget`.
    Single,
    /// DOMID list, e.g. `headers` (space-separated).
    List(Separator),
}

fn classify_domid_type(type_val: &serde_json::Value) -> DomIdType {
    if let serde_json::Value::Array(arr) = type_val {
        for t in arr {
            let result = classify_domid_type(t);
            if !matches!(result, DomIdType::None) {
                return result;
            }
        }
        return DomIdType::None;
    }
    if type_val.as_str() == Some("DOMID") {
        return DomIdType::Single;
    }
    if let serde_json::Value::Object(obj) = type_val
        && obj.get("token").and_then(serde_json::Value::as_str) == Some("DOMID")
    {
        // TS reads a list only where the type has a separator, which is a space or a comma
        return match obj.get("separator").and_then(serde_json::Value::as_str) {
            Some("space") => DomIdType::List(Separator::Space),
            Some(_) => DomIdType::List(Separator::Comma),
            None => DomIdType::None,
        };
    }
    DomIdType::None
}

/// The ids of each tree. As TS does, every element of the tree is read, whatever the node rules say about it.
fn collect_ids(arena: &DomArena, spec: &MLMLSpec, trees: &Trees<'_>) -> HashMap<TreeRoot, HashSet<String>> {
    let mut ids_of_tree: HashMap<TreeRoot, HashSet<String>> = HashMap::new();

    // What a pretender declares is rendered in the tree of the pretended element, and is in no child list
    for node_id in with_pretender_declared_elements(arena, spec, arena.queried_elements().map(|(id, _)| id)) {
        let Some(el) = arena.get(node_id).and_then(markuplint_dom::node::DomNode::as_element) else {
            continue;
        };
        // TS `getAttrNode('id')`: an attribute that the framework does not output is not one
        let Some(html_attr) = markuplint_dom::helpers::get_attr_node_from_el(el, "id") else {
            continue;
        };

        let root = trees.root_of(node_id);

        // TS `attr.valueType === 'code'`, which a value the framework resolves is not
        if html_attr.value_type.as_deref() == Some("code") && html_attr.potential_value.is_none() {
            continue;
        }
        if let Some(value) = dom_value(html_attr)
            && !value.is_empty()
        {
            ids_of_tree.entry(root).or_default().insert(value.to_owned());
        }
    }

    ids_of_tree
}

/// TS `t('Missing {0}', t('"{0*}" ID', id))`, through `finish`.
fn missing_id(tr: Translator<'static>, id: &str) -> String {
    tr.finish(&tr.t("Missing {0}", &[Kw::S(&tr.t("\"{0*}\" ID", &[Kw::S(id)]))]))
}

/// How the tokens of an ID reference list are separated (TS `spec.type.separator`).
#[derive(Clone, Copy)]
enum Separator {
    Space,
    Comma,
}

/// The ids that the value refers to. A list is split on ASCII white space only (TS `splitOnAsciiWhitespace`):
/// U+00A0 is a character of an id.
fn id_refs(value: &str, kind: DomIdType) -> Vec<&str> {
    match kind {
        DomIdType::None => Vec::new(),
        DomIdType::Single => vec![value],
        DomIdType::List(Separator::Space) => value.split_ascii_whitespace().collect(),
        DomIdType::List(Separator::Comma) => value
            .split(',')
            .map(|id| id.trim_matches(|c: char| c.is_ascii_whitespace()))
            .filter(|id| !id.is_empty())
            .collect(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// TS: `[no-refer-to-non-existent-id-002]` td[headers]. TS runs it with the JSX parser;
    /// the markup is the same for the HTML parser, as it is no component. A JSX file, as an HTML file without a
    /// document type and an `html` element, is a part of a page, which another file may complete with the id.
    #[test]
    fn no_refer_to_non_existent_id_002() {
        const _ID: &str = "no-refer-to-non-existent-id-002";
        let violations = crate::test_util::lint_brief(
            "no-refer-to-non-existent-id",
            "<table>\n  <tr>\n    <th id=\"a\"></th>\n    <th id=\"b\"></th>\n    <td headers=\"a c\"></td>\n  </tr>\n</table>",
            serde_json::json!({ "rules": { "no-refer-to-non-existent-id": true } }),
        );
        assert_eq!(violations, []);
    }

    fn run_auto(html: &str) -> Vec<crate::test_util::Brief> {
        crate::test_util::lint_brief(
            "no-refer-to-non-existent-id",
            html,
            serde_json::json!({ "rules": { "no-refer-to-non-existent-id": true } }),
        )
    }

    /// Lints `html` as the whole document (TS `parserOptions.documentMode: 'document'`).
    fn run_document(html: &str) -> Vec<crate::test_util::Brief> {
        crate::test_util::lint_arena_brief(
            "no-refer-to-non-existent-id",
            &crate::test_util::document_arena(html),
            serde_json::json!({ "rules": { "no-refer-to-non-existent-id": true } }),
        )
    }

    fn missing(line: u32, col: u32, id: &str, raw: &str) -> crate::test_util::Brief {
        crate::test_util::brief(
            crate::violation::Severity::Error,
            line,
            col,
            &format!("Missing \"{id}\" ID"),
            raw,
        )
    }

    /// TS: `[no-refer-to-non-existent-id-047]` an id that holds U+00A0 is one token of an ARIA ID reference list
    #[test]
    fn no_refer_to_non_existent_id_047() {
        const _ID: &str = "no-refer-to-non-existent-id-047";
        let html = "<span id=\"a\u{a0}b\"></span><div aria-describedby=\"a\u{a0}b\"></div>";
        assert_eq!(run_auto(html), []);
        // The same as the whole document
        assert_eq!(run_document(html), []);
    }

    /// TS: `[no-refer-to-non-existent-id-048]` an id that holds U+00A0 is one token of an ID reference list of HTML
    #[test]
    fn no_refer_to_non_existent_id_048() {
        const _ID: &str = "no-refer-to-non-existent-id-048";
        let html = "<table><tr><th id=\"a\u{a0}b\"></th><td headers=\"a\u{a0}b\"></td></tr></table>";
        assert_eq!(run_auto(html), []);
        assert_eq!(run_document(html), []);
    }

    /// TS: `[no-refer-to-non-existent-id-049]` a token that holds U+00A0 is reported as one id (in a whole document;
    /// a part of a page is not decided by its markup)
    #[test]
    fn no_refer_to_non_existent_id_049() {
        const _ID: &str = "no-refer-to-non-existent-id-049";
        let html = "<span id=\"a\"></span><div aria-describedby=\"a\u{a0}b\"></div>";
        assert_eq!(run_auto(html), []);
        assert_eq!(run_document(html), [missing(1, 44, "a\u{a0}b", "a\u{a0}b")]);
    }

    /// TS: `[no-refer-to-non-existent-id-050]` a character reference of white space separates two ids
    #[test]
    fn no_refer_to_non_existent_id_050() {
        const _ID: &str = "no-refer-to-non-existent-id-050";
        let html = r#"<span id="a"></span><span id="b"></span><div aria-labelledby="a&#32;b"></div>"#;
        assert_eq!(run_auto(html), []);
        assert_eq!(run_document(html), []);
    }

    /// TS: `[no-refer-to-non-existent-id-055]` a file that is a part of a page may be completed by a file that has
    /// the id
    #[test]
    fn no_refer_to_non_existent_id_055() {
        const _ID: &str = "no-refer-to-non-existent-id-055";
        assert_eq!(
            run_auto(
                r#"<!doctype html><html><head><title>t</title></head><body><label for="a"></label></body></html>"#
            ),
            [missing(1, 69, "a", "a")]
        );
        assert_eq!(run_auto(r#"<label for="a"></label>"#), []);
        assert_eq!(run_document(r#"<label for="a"></label>"#), [missing(1, 13, "a", "a")]);
    }

    /// TS: `[no-refer-to-non-existent-id-057]` the reference target of a template that attaches no shadow root is an
    /// ID of the document
    #[test]
    fn no_refer_to_non_existent_id_057() {
        const _ID: &str = "no-refer-to-non-existent-id-057";
        assert_eq!(
            run_document(
                r#"<div><template shadowrootreferencetarget="real-input"><input id="real-input"></template></div>"#
            ),
            [missing(1, 43, "real-input", "real-input")]
        );
    }

    /// TS reads the `id` of every element of the tree, whatever the node rules say about the element: an `id` that
    /// is not known suppresses the reports of its tree where a node rule disables this rule for that element.
    #[test]
    fn v6_an_id_that_is_not_known_suppresses_the_reports_where_a_node_rule_disables_the_rule_for_it() {
        let html = r#"<h2 id="h">Q</h2><p aria-labelledby="t">a</p>"#;
        let config = serde_json::json!({
            "rules": { "no-refer-to-non-existent-id": true },
            "nodeRules": [{ "selector": "h2", "rules": { "no-refer-to-non-existent-id": false } }]
        });

        // The reference is to nothing in a tree whose ids are all known: a whole document
        let arena = crate::test_util::document_arena(html);
        assert_eq!(
            crate::test_util::lint_arena_brief("no-refer-to-non-existent-id", &arena, config.clone()).len(),
            1
        );

        let mut arena = crate::test_util::document_arena(html);
        crate::test_util::make_id_dynamic(&mut arena, "h");
        assert_eq!(
            crate::test_util::lint_arena_brief("no-refer-to-non-existent-id", &arena, config),
            []
        );
    }

    use crate::rule::{RuleConfig, RuleConfigSet};
    use markuplint_core::mlast::{ElementType, MLASTHTMLAttr, MLASTToken, NamespaceURI};
    use markuplint_dom::arena::DomArenaBuilder;
    use markuplint_dom::node::{DocumentData, DomNode, ElementData, NodeBase};
    use markuplint_types::spec::load_spec;
    use markuplint_types::spec::types::MLMLSpec;

    fn spec() -> MLMLSpec {
        load_spec(include_str!("../../../../packages/@markuplint/html-spec/index.json")).unwrap()
    }

    fn empty_token() -> MLASTToken {
        MLASTToken {
            uuid: String::new(),
            raw: String::new(),
            offset: 0,
            line: 1,
            col: 1,
        }
    }

    fn make_multi_element_arena(elements: &[(&str, &[(&str, &str)])]) -> DomArena {
        let mut builder = DomArenaBuilder::new();
        let doc_id = builder.push(DomNode::Document(DocumentData {
            id: 0,
            raw: String::new(),
            // A whole document, whose ids the markup decides
            is_fragment: false,
            unknown_parse_error: None,
            children: vec![],
        }));

        let mut child_ids = Vec::new();
        for (i, (tag, attrs)) in elements.iter().enumerate() {
            let attributes: Vec<MLASTAttr> = attrs
                .iter()
                .map(|(name, value)| {
                    MLASTAttr::HTMLAttr(Box::new(MLASTHTMLAttr {
                        uuid: String::new(),
                        raw: format!("{name}=\"{value}\""),
                        offset: 0,
                        line: (i as u32) + 1,
                        col: 1,
                        node_name: name.to_string(),
                        spaces_before_name: empty_token(),
                        name: MLASTToken {
                            raw: name.to_string(),
                            line: (i as u32) + 1,
                            col: 1,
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
                            line: (i as u32) + 1,
                            col: 1,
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

            let el_id = builder.push(DomNode::Element(ElementData {
                pretender_context: None,
                base: NodeBase {
                    id: 0,
                    uuid: format!("el-{i}"),
                    raw: format!("<{tag}>"),
                    offset: 0,
                    line: (i as u32) + 1,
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
            if let Some(DomNode::Element(e)) = builder.get_mut(el_id) {
                e.base.id = el_id;
            }
            child_ids.push(el_id);
        }

        if let Some(DomNode::Document(d)) = builder.get_mut(doc_id) {
            d.children = child_ids;
        }
        builder.finish()
    }

    #[test]
    fn label_for_missing_id() {
        // <label for="foo"> with no element having id="foo"
        let arena = make_multi_element_arena(&[("label", &[("for", "foo")])]);
        let s = spec();
        let rule = NoReferToNonExistentId;
        let violations = rule.verify(&arena, &s, &RuleConfigSet::global_only(RuleConfig::default()));
        assert_eq!(violations.len(), 1);
        assert_eq!(violations[0].message, "Missing \"foo\" ID");
    }

    #[test]
    fn label_for_existing_id() {
        // <label for="foo"> with <input id="foo">
        let arena = make_multi_element_arena(&[("label", &[("for", "foo")]), ("input", &[("id", "foo")])]);
        let s = spec();
        let rule = NoReferToNonExistentId;
        let violations = rule.verify(&arena, &s, &RuleConfigSet::global_only(RuleConfig::default()));
        assert!(violations.is_empty());
    }

    #[test]
    fn aria_describedby_missing_id() {
        // <section aria-describedby="foo"> with no element having id="foo"
        let arena = make_multi_element_arena(&[("section", &[("aria-describedby", "foo")])]);
        let s = spec();
        let rule = NoReferToNonExistentId;
        let violations = rule.verify(&arena, &s, &RuleConfigSet::global_only(RuleConfig::default()));
        assert_eq!(violations.len(), 1);
        assert_eq!(violations[0].message, "Missing \"foo\" ID");
    }

    #[test]
    fn aria_labelledby_space_separated_partial_missing() {
        // <div aria-labelledby="a b"> with only id="a" existing
        let arena = make_multi_element_arena(&[("div", &[("aria-labelledby", "a b")]), ("span", &[("id", "a")])]);
        let s = spec();
        let rule = NoReferToNonExistentId;
        let violations = rule.verify(&arena, &s, &RuleConfigSet::global_only(RuleConfig::default()));
        assert_eq!(violations.len(), 1);
        assert_eq!(violations[0].message, "Missing \"b\" ID");
    }

    #[test]
    fn dynamic_id_skips_all_checks() {
        // One element has a dynamic id (is_dynamic_value: Some(true)),
        // another element references a nonexistent id via aria-labelledby.
        // When dynamic IDs exist, all checks should be skipped.
        let mut builder = DomArenaBuilder::new();
        let doc_id = builder.push(DomNode::Document(DocumentData {
            id: 0,
            raw: String::new(),
            // A whole document, whose ids the markup decides
            is_fragment: false,
            unknown_parse_error: None,
            children: vec![],
        }));

        // Element 1: <div id="dynamic-id"> with is_dynamic_value: Some(true)
        let dynamic_id_attr = MLASTAttr::HTMLAttr(Box::new(MLASTHTMLAttr {
            uuid: String::new(),
            raw: "id=\"dynamic-id\"".to_string(),
            offset: 0,
            line: 1,
            col: 1,
            node_name: "id".to_string(),
            spaces_before_name: empty_token(),
            name: MLASTToken {
                raw: "id".to_string(),
                line: 1,
                col: 1,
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
                raw: "dynamic-id".to_string(),
                line: 1,
                col: 1,
                ..empty_token()
            },
            end_quote: MLASTToken {
                raw: "\"".to_string(),
                ..empty_token()
            },
            is_dynamic_value: Some(true),
            is_expression_value: Some(true),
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
        }));

        let el1_id = builder.push(DomNode::Element(ElementData {
            pretender_context: None,
            base: NodeBase {
                id: 0,
                uuid: "el-0".to_string(),
                raw: "<div>".to_string(),
                offset: 0,
                line: 1,
                col: 1,
                node_name: "div".to_string(),
                parent: Some(doc_id),
                children: vec![],
                next_sibling: None,
                prev_sibling: None,
                depth: 1,
            },
            namespace: NamespaceURI::XHTML,
            element_type: ElementType::Html,
            is_fragment: false,
            attributes: vec![dynamic_id_attr],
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
        if let Some(DomNode::Element(e)) = builder.get_mut(el1_id) {
            e.base.id = el1_id;
        }

        // Element 2: <section aria-labelledby="nonexistent">
        let labelledby_attr = MLASTAttr::HTMLAttr(Box::new(MLASTHTMLAttr {
            uuid: String::new(),
            raw: "aria-labelledby=\"nonexistent\"".to_string(),
            offset: 0,
            line: 2,
            col: 1,
            node_name: "aria-labelledby".to_string(),
            spaces_before_name: empty_token(),
            name: MLASTToken {
                raw: "aria-labelledby".to_string(),
                line: 2,
                col: 1,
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
                raw: "nonexistent".to_string(),
                line: 2,
                col: 1,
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
        }));

        let el2_id = builder.push(DomNode::Element(ElementData {
            pretender_context: None,
            base: NodeBase {
                id: 0,
                uuid: "el-1".to_string(),
                raw: "<section>".to_string(),
                offset: 0,
                line: 2,
                col: 1,
                node_name: "section".to_string(),
                parent: Some(doc_id),
                children: vec![],
                next_sibling: None,
                prev_sibling: None,
                depth: 1,
            },
            namespace: NamespaceURI::XHTML,
            element_type: ElementType::Html,
            is_fragment: false,
            attributes: vec![labelledby_attr],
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
        if let Some(DomNode::Element(e)) = builder.get_mut(el2_id) {
            e.base.id = el2_id;
        }

        if let Some(DomNode::Document(d)) = builder.get_mut(doc_id) {
            d.children = vec![el1_id, el2_id];
        }

        let arena = builder.finish();
        let s = spec();
        let rule = NoReferToNonExistentId;
        let violations = rule.verify(&arena, &s, &RuleConfigSet::global_only(RuleConfig::default()));
        assert!(
            violations.is_empty(),
            "When dynamic IDs exist, all checks should be skipped, got: {violations:?}"
        );
    }

    /// A dangling fragment link is `no-broken-fragment-link`'s concern since the TS rule split;
    /// this rule no longer reads `href`, so the two do not report the same attribute twice.
    #[test]
    fn href_fragment_is_not_checked() {
        let arena = make_multi_element_arena(&[("a", &[("href", "#missing")])]);
        let s = spec();
        let rule = NoReferToNonExistentId;
        let violations = rule.verify(&arena, &s, &RuleConfigSet::global_only(RuleConfig::default()));
        assert!(violations.is_empty(), "got: {violations:?}");
    }

    #[test]
    fn all_ids_exist_no_violation() {
        // <label for="name"><input id="name"> → no violation (all referenced IDs exist)
        let arena = make_multi_element_arena(&[("label", &[("for", "name")]), ("input", &[("id", "name")])]);
        let s = spec();
        let rule = NoReferToNonExistentId;
        let violations = rule.verify(&arena, &s, &RuleConfigSet::global_only(RuleConfig::default()));
        assert!(
            violations.is_empty(),
            "Expected no violations when all referenced IDs exist, got: {violations:?}"
        );
    }

    #[test]
    fn aria_version_option_is_read() {
        // Verify ariaVersion option is read and used (all versions have the same
        // ID-referencing attrs in practice, but the dynamic lookup path is exercised).
        // aria-labelledby="missing" → violation regardless of version
        let arena = make_multi_element_arena(&[("div", &[("aria-labelledby", "missing")])]);
        let s = spec();
        let rule = NoReferToNonExistentId;

        // Default version
        let v_default = rule.verify(&arena, &s, &RuleConfigSet::global_only(RuleConfig::default()));
        assert_eq!(v_default.len(), 1, "Default should check aria-labelledby");

        // Explicit version 1.1
        let config_11 = RuleConfig {
            options: serde_json::json!({ "ariaVersion": "1.1" }),
            ..Default::default()
        };
        let v_11 = rule.verify(&arena, &s, &RuleConfigSet::global_only(config_11));
        assert_eq!(v_11.len(), 1, "ARIA 1.1 should also check aria-labelledby");

        // Explicit version 1.2
        let config_12 = RuleConfig {
            options: serde_json::json!({ "ariaVersion": "1.2" }),
            ..Default::default()
        };
        let v_12 = rule.verify(&arena, &s, &RuleConfigSet::global_only(config_12));
        assert_eq!(v_12.len(), 1, "ARIA 1.2 should also check aria-labelledby");
    }
}
