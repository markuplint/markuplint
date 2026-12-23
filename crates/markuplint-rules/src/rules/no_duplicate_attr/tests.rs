//! Tests for `no-duplicate-attr` rule.
//!
//! Test ID mapping (TS → Rust):
//!   no-duplicate-attr-001       → no_duplicate_attr_001
//!   no-duplicate-attr-002       → no_duplicate_attr_002
//!   no-duplicate-attr-003       → no_duplicate_attr_003
//!   no-duplicate-attr-004       → no_duplicate_attr_004
//!   no-duplicate-attr-005..010  — SKIP: framework parsers stay in TS (`v6_attr_duplication_008` checks the resolved names;
//!                                    `ml-engine.rust-framework.spec.ts` compares whole files)
//!   no-duplicate-attr-011      → no_duplicate_attr_011
//!   no-duplicate-attr-012      → no_duplicate_attr_012
//!   no-duplicate-attr-013      → no_duplicate_attr_013
//!   no-duplicate-attr-014      — SKIP: Pug parser not available in Rust
//!   no-duplicate-attr-015      — SKIP: Vue parser not available in Rust
//!   v6_attr_duplication_001       — Rust-only: no duplicate attrs (valid)
//!   v6_attr_duplication_002       — Rust-only: case-insensitive duplicate
//!   v6_attr_duplication_003       — Rust-only: triple duplicate
//!   v6_attr_duplication_004       — Rust-only: no attrs, no violation
//!   v6_attr_duplication_005       — Rust-only: severity from config
//!   v6_attr_duplication_006       — Rust-only: pretender attributes, and names compared as the DOM names them on a custom element
//!   v6_attr_duplication_007       — Rust-only: whitespace around the equal sign, non-ASCII text before the fix
//!   v6_attr_duplication_008       — Rust-only: names are the ones the parser resolved (`:href` is `href`), `isDuplicatable`
//!   v6_attr_duplication_009       — Rust-only: a directive is compared by what the framework keeps of its name (`directiveKey`; TS `[no-duplicate-attr-022]` to `[no-duplicate-attr-048]`)

use markuplint_core::mlast::{ElementType, MLASTAttr, MLASTHTMLAttr, MLASTToken, NamespaceURI};
use markuplint_dom::arena::{DomArena, DomArenaBuilder};
use markuplint_dom::node::{DocumentData, DomNode, ElementData, NodeBase};

use crate::lint::{LintConfig, lint};
use crate::violation::Severity;
use markuplint_dom::html_builder;
use markuplint_types::spec::load_spec;
use markuplint_types::spec::types::MLMLSpec;

fn html_arena(html: &str) -> DomArena {
    let as_doc = markuplint_html_parser::should_parse_as_document(html);
    let is_fragment = !as_doc;
    let parser_arena = if is_fragment {
        markuplint_html_parser::parse_fragment(html)
    } else {
        markuplint_html_parser::parse_document(html)
    };
    html_builder::build_from_html_arena(html, &parser_arena, is_fragment)
}

fn spec() -> MLMLSpec {
    load_spec(include_str!("../../../../../packages/@markuplint/html-spec/index.json")).unwrap()
}

fn fixed(html: &str) -> String {
    crate::test_util::fixed_code(html, &serde_json::json!({ "rules": { "no-duplicate-attr": true } }))
}

/// TS: `[no-duplicate-attr-011]` — remove duplicate attribute
#[test]
fn no_duplicate_attr_011() {
    const _ID: &str = "no-duplicate-attr-011";
    assert_eq!(fixed(r#"<div class="a" class="b"></div>"#), r#"<div class="a"></div>"#);
}

/// TS: `[no-duplicate-attr-012]` — remove duplicate boolean attribute
#[test]
fn no_duplicate_attr_012() {
    const _ID: &str = "no-duplicate-attr-012";
    assert_eq!(fixed("<input disabled disabled />"), "<input disabled />");
}

/// TS: `[no-duplicate-attr-013]` — remove third duplicate attribute
#[test]
fn no_duplicate_attr_013() {
    const _ID: &str = "no-duplicate-attr-013";
    assert_eq!(
        fixed(r#"<div data-attr="value" data-Attr='db' data-attR=tr></div>"#),
        r#"<div data-attr="value"></div>"#
    );
}

#[test]
fn v6_attr_duplication_007() {
    assert_eq!(
        fixed("<p>日本語😀</p><div class = 'a'\n\tclass = 'b'></div>"),
        "<p>日本語😀</p><div class = 'a'></div>"
    );
}

/// TS: `[no-duplicate-attr-001]`
/// Same HTML as TS template literal (with leading newline + tab indentation)
#[test]
fn no_duplicate_attr_001() {
    const _ID: &str = "no-duplicate-attr-001";
    // Exact TS template literal bytes: \n\t\t<div ...>\n\t\t\tlorem\n\t\t\t<p>ipsam</p>\n\t\t</div>\n\t\t
    let arena = html_arena(
        "\n\t\t<div data-attr=\"value\" data-Attr='db' data-attR=tr>\n\t\t\tlorem\n\t\t\t<p>ipsam</p>\n\t\t</div>\n\t\t",
    );
    let spec = spec();
    let config: LintConfig = serde_json::from_value(serde_json::json!({
        "rules": { "no-duplicate-attr": true }
    }))
    .unwrap();
    let result = lint(&arena, &spec, &config);
    assert_eq!(result.violations.len(), 2);
    assert_eq!(result.violations[0].severity, Severity::Error);
    assert_eq!(result.violations[0].message, "The attribute name is duplicated");
    assert_eq!(result.violations[0].line, 2);
    assert_eq!(result.violations[0].col, 26);
    assert_eq!(result.violations[0].raw, "data-Attr");
    assert_eq!(result.violations[1].severity, Severity::Error);
    assert_eq!(result.violations[1].message, "The attribute name is duplicated");
    assert_eq!(result.violations[1].line, 2);
    assert_eq!(result.violations[1].col, 41);
    assert_eq!(result.violations[1].raw, "data-attR");
}

/// TS: `[no-duplicate-attr-002]`
/// Same HTML as TS template literal (multi-line with tab indentation)
#[test]
fn no_duplicate_attr_002() {
    const _ID: &str = "no-duplicate-attr-002";
    // Exact TS template literal bytes: \n\t\t<div\n\t\t\tdata-attr="value"\n\t\t\tdata-Attr='db'\n\t\t\tdata-attR=tr>\n\t\t\tlorem\n\t\t\t<p>ipsam</p>\n\t\t</div>\n\t\t
    let arena = html_arena(
        "\n\t\t<div\n\t\t\tdata-attr=\"value\"\n\t\t\tdata-Attr='db'\n\t\t\tdata-attR=tr>\n\t\t\tlorem\n\t\t\t<p>ipsam</p>\n\t\t</div>\n\t\t",
    );
    let spec = spec();
    let config: LintConfig = serde_json::from_value(serde_json::json!({
        "rules": { "no-duplicate-attr": true }
    }))
    .unwrap();
    let result = lint(&arena, &spec, &config);
    assert_eq!(result.violations.len(), 2);
    assert_eq!(result.violations[0].severity, Severity::Error);
    assert_eq!(result.violations[0].message, "The attribute name is duplicated");
    assert_eq!(result.violations[0].line, 4);
    assert_eq!(result.violations[0].col, 4);
    assert_eq!(result.violations[0].raw, "data-Attr");
    assert_eq!(result.violations[1].severity, Severity::Error);
    assert_eq!(result.violations[1].message, "The attribute name is duplicated");
    assert_eq!(result.violations[1].line, 5);
    assert_eq!(result.violations[1].col, 4);
    assert_eq!(result.violations[1].raw, "data-attR");
}

/// TS: `[no-duplicate-attr-003]` Japanese message
#[test]
fn no_duplicate_attr_003() {
    const _ID: &str = "no-duplicate-attr-003";
    let arena = html_arena("<img src=\"/\" SRC=\"/\" >");
    let spec = spec();
    let config: LintConfig = serde_json::from_value(serde_json::json!({
        "rules": { "no-duplicate-attr": true },
        "ruleCommonSettings": { "locale": "ja" }
    }))
    .unwrap();
    let result = lint(&arena, &spec, &config);
    let messages: Vec<&str> = result.violations.iter().map(|v| v.message.as_str()).collect();
    assert_eq!(messages, ["属性名が重複しています"]);
}

/// TS: `[no-duplicate-attr-004]` — nodeRules disable
/// Input: `<div><span attr attr></span></div>` with nodeRule disabling span
/// Expect: 0 violations
#[test]
fn no_duplicate_attr_004() {
    const _ID: &str = "no-duplicate-attr-004";
    let arena = html_arena("<div><span attr attr></span></div>");
    let spec = spec();
    let config: LintConfig = serde_json::from_value(serde_json::json!({
        "rules": { "no-duplicate-attr": true },
        "nodeRules": [
            {
                "selector": "span",
                "rules": { "no-duplicate-attr": false }
            }
        ]
    }))
    .unwrap();
    let result = lint(&arena, &spec, &config);
    assert_eq!(result.violations.len(), 0);
}

// --- Rust-only tests (v6_) ---

// Legacy test helper used by lint.rs tests — kept for backward compatibility
pub(crate) fn make_element_with_attrs(tag: &str, attrs: &[(&str, &str)]) -> DomArena {
    let empty_token = || MLASTToken {
        uuid: String::new(),
        raw: String::new(),
        offset: 0,
        line: 1,
        col: 1,
    };

    let mut col = 1u32 + tag.len() as u32 + 1; // after "<tag "
    let attributes: Vec<MLASTAttr> = attrs
        .iter()
        .map(|(name, value)| {
            let attr_col = col;
            col += name.len() as u32 + 2 + value.len() as u32 + 1; // name="value" + space
            MLASTAttr::HTMLAttr(Box::new(MLASTHTMLAttr {
                uuid: String::new(),
                raw: format!("{name}=\"{value}\""),
                offset: 0,
                line: 1,
                col: attr_col,
                node_name: name.to_string(),
                spaces_before_name: empty_token(),
                name: MLASTToken {
                    raw: name.to_string(),
                    line: 1,
                    col: attr_col,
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
            id: 0,
            uuid: "el".to_string(),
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
    if let Some(DomNode::Element(e)) = builder.get_mut(el_id) {
        e.base.id = el_id;
    }
    if let Some(DomNode::Document(d)) = builder.get_mut(doc_id) {
        d.children = vec![el_id];
    }
    builder.finish()
}

/// Rust-only: no duplicate attrs
#[test]
fn v6_attr_duplication_001() {
    let arena = html_arena(r#"<div class="a" id="b"></div>"#);
    let spec = spec();
    let config: LintConfig = serde_json::from_value(serde_json::json!({
        "rules": { "no-duplicate-attr": true }
    }))
    .unwrap();
    let result = lint(&arena, &spec, &config);
    assert_eq!(result.violations.len(), 0);
}

/// Rust-only: case-insensitive duplicate
#[test]
fn v6_attr_duplication_002() {
    let arena = html_arena(r#"<div Class="a" class="b"></div>"#);
    let spec = spec();
    let config: LintConfig = serde_json::from_value(serde_json::json!({
        "rules": { "no-duplicate-attr": true }
    }))
    .unwrap();
    let result = lint(&arena, &spec, &config);
    assert_eq!(result.violations.len(), 1);
}

/// Rust-only: triple duplicate reports 2 violations
#[test]
fn v6_attr_duplication_003() {
    let arena = html_arena(r#"<div id="a" id="b" id="c"></div>"#);
    let spec = spec();
    let config: LintConfig = serde_json::from_value(serde_json::json!({
        "rules": { "no-duplicate-attr": true }
    }))
    .unwrap();
    let result = lint(&arena, &spec, &config);
    assert_eq!(result.violations.len(), 2);
}

/// Rust-only: no attrs, no violation
#[test]
fn v6_attr_duplication_004() {
    let arena = html_arena("<div></div>");
    let spec = spec();
    let config: LintConfig = serde_json::from_value(serde_json::json!({
        "rules": { "no-duplicate-attr": true }
    }))
    .unwrap();
    let result = lint(&arena, &spec, &config);
    assert_eq!(result.violations.len(), 0);
}

/// Rust-only: severity from config
#[test]
fn v6_attr_duplication_005() {
    let arena = html_arena(r#"<div id="a" id="b"></div>"#);
    let spec = spec();
    let config: LintConfig = serde_json::from_value(serde_json::json!({
        "rules": {
            "no-duplicate-attr": { "severity": "warning" }
        }
    }))
    .unwrap();
    let result = lint(&arena, &spec, &config);
    assert_eq!(result.violations.len(), 1);
    assert_eq!(result.violations[0].severity, Severity::Warning);
}

/// Rust-only: the attributes a pretender adds may repeat the ones written (TS
/// `isDuplicatable`), and a non-HTML element (by the element as written) compares names
/// case-sensitively. Expected values from the TS rule.
#[test]
fn v6_attr_duplication_006() {
    let run = |html: &str, pretenders: serde_json::Value| {
        crate::test_util::lint_brief(
            "no-duplicate-attr",
            html,
            serde_json::json!({ "rules": { "no-duplicate-attr": true }, "pretenders": pretenders }),
        )
    };
    let button = serde_json::json!([{ "selector": "x-btn", "as": { "element": "button", "inheritAttrs": true, "attrs": [
        { "name": "aria-label", "value": "b" }, { "name": "aria-label", "value": "c" }
    ] } }]);
    assert_eq!(run(r#"<x-btn aria-label="a"></x-btn>"#, button.clone()), []);
    let folded = [crate::test_util::brief(
        crate::violation::Severity::Error,
        1,
        14,
        "The attribute name is duplicated",
        "A",
    )];
    assert_eq!(run(r#"<x-btn a="1" A="2"></x-btn>"#, button), folded);
    assert_eq!(run(r#"<x-btn a="1" A="2"></x-btn>"#, serde_json::json!([])), folded);
    assert_eq!(
        run(r#"<div a="1" A="2"></div>"#, serde_json::json!([])),
        [crate::test_util::brief(
            crate::violation::Severity::Error,
            1,
            12,
            "The attribute name is duplicated",
            "A"
        )]
    );
}

/// Rust-only: the name an attribute goes by is the one the parser resolved (`potentialName`), as
/// TS `attr.name` is: Vue's `:href` is `href`, so it and a written `href` are duplicates, unless
/// the parser says the attribute may repeat (`:class` beside `class`). TS:
/// `[no-duplicate-attr-005]`, `[no-duplicate-attr-006]`, `[no-duplicate-attr-015]` and
/// `[no-duplicate-attr-021]` run the Vue parser.
#[test]
fn v6_attr_duplication_008() {
    let run = |attrs: &[(&str, &str, serde_json::Value)]| {
        crate::test_util::lint_mlast_brief(
            "no-duplicate-attr",
            &crate::test_util::mlast_element("a", attrs, &serde_json::json!({ "endTag": "xml" })),
            serde_json::json!({ "rules": { "no-duplicate-attr": true } }),
        )
    };
    let bound = serde_json::json!({ "potentialName": "href", "isDynamicValue": true });
    assert_eq!(
        run(&[(":href", "url", bound.clone()), ("href", "x", serde_json::json!({}))]),
        [crate::test_util::brief(
            crate::violation::Severity::Error,
            1,
            16,
            "The attribute name is duplicated",
            "href"
        )]
    );
    // Bound and written names that differ are not duplicates.
    assert_eq!(
        run(&[(":href", "url", bound), ("title", "x", serde_json::json!({}))]),
        []
    );
    let class = serde_json::json!({ "potentialName": "class", "isDuplicatable": true });
    assert_eq!(
        run(&[("class", "a", serde_json::json!({})), (":class", "b", class)]),
        []
    );
}

/// TS `MLAttr#duplicateKey`: `@keydown.enter` and `@keydown.space` are `onkeydown` to the DOM but two
/// listeners to the framework, so what is compared is the key the pattern declares, else the name
/// as written, folded only when the HTML parser of the browser reads the name. TS:
/// `[no-duplicate-attr-022]` to `[no-duplicate-attr-048]`.
#[test]
fn v6_attr_duplication_009() {
    let run = |settings: serde_json::Value, attrs: &[(&str, serde_json::Value)]| {
        let attrs: Vec<(&str, &str, serde_json::Value)> = attrs.iter().map(|(n, j)| (*n, "a", j.clone())).collect();
        crate::test_util::lint_mlast_brief(
            "no-duplicate-attr",
            &crate::test_util::mlast_element("button", &attrs, &settings),
            serde_json::json!({ "rules": { "no-duplicate-attr": true } }),
        )
    };
    let listener = || serde_json::json!({ "potentialName": "onkeydown", "isDirective": true, "isDynamicValue": true, "directiveKey": {} });
    let vue = serde_json::json!({ "endTag": "xml", "attrNameRoute": "dom-api" });
    let alpine = serde_json::json!({ "endTag": "xml" });

    // Modifiers that differ are two listeners (`[no-duplicate-attr-022]`).
    assert_eq!(
        run(
            vue.clone(),
            &[("@keydown.enter", listener()), ("@keydown.space", listener())]
        ),
        []
    );
    // The same spelling twice is a repeat (`[no-duplicate-attr-023]`).
    assert_eq!(
        run(
            vue.clone(),
            &[("@keydown.enter.stop", listener()), ("@keydown.enter.stop", listener())]
        )
        .len(),
        1
    );
    // The case is kept where code sets the name (Vue), and folded where the HTML parser reads it (Alpine).
    assert_eq!(
        run(vue.clone(), &[("@keydown", listener()), ("@KEYDOWN", listener())]),
        []
    );
    assert_eq!(
        run(alpine.clone(), &[("@click", listener()), ("@CLICK", listener())]).len(),
        1
    );
    assert_eq!(
        run(
            alpine,
            &[("@keydown.enter", listener()), ("@keydown.space", listener())]
        ),
        []
    );

    // A key the pattern declares replaces the name (`.id` and `:id.prop` are `.id` in Vue).
    let key = |k: &str| serde_json::json!({ "potentialName": "id", "isDirective": true, "directiveKey": { "key": k } });
    assert_eq!(
        run(vue.clone(), &[(".id", key(".id")), (":id.prop", key(".id"))]).len(),
        1
    );
    assert_eq!(
        run(vue.clone(), &[(".id", key(".id")), ("id", serde_json::json!({}))]),
        []
    );
    // A key that is the name of an attribute is folded as the attribute is.
    let folds =
        |k: &str| serde_json::json!({ "potentialName": "viewbox", "directiveKey": { "key": k, "folds": true } });
    assert_eq!(
        run(
            vue.clone(),
            &[(":view-box.camel", folds("viewBox")), (":viewbox", folds("viewbox"))]
        )
        .len(),
        1
    );
    // A pattern that never repeats (`on:click` twice in Svelte) is not counted.
    let never = serde_json::json!({ "isDirective": true, "isDuplicatable": true, "directiveKey": { "never": true } });
    assert_eq!(run(vue, &[("on:click", never.clone()), ("on:click", never)]), []);
}
