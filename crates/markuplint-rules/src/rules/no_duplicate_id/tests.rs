//! Tests for `no-duplicate-id` rule.
//!
//! Test ID mapping (TS → Rust):
//!   no-duplicate-id-001  → no_duplicate_id_001
//!   no-duplicate-id-002  → no_duplicate_id_002
//!   no-duplicate-id-003  → no_duplicate_id_003
//!   no-duplicate-id-004  → no_duplicate_id_004
//!   no-duplicate-id-005  — SKIP: Vue parser not available in Rust
//!   no-duplicate-id-022  → no_duplicate_id_022
//!   no-duplicate-id-027  → no_duplicate_id_027
//!   no-duplicate-id-029  → no_duplicate_id_029
//!   no-duplicate-id-016…021, 023…026, 028 — SKIP: JSX parser not available in Rust; the declared ids are
//!                                           covered with the HTML parser by no_duplicate_id_022
//!   v6_no_duplicate_id_002  — Rust-only: an id that a spread after it may override is not judged (TS `no-duplicate-id-031`, with a spread attribute put on the element)

use crate::lint::{LintConfig, lint};
use crate::violation::Severity;
use markuplint_dom::html_builder;
use markuplint_types::spec::load_spec;
use markuplint_types::spec::types::MLMLSpec;

fn html_arena(html: &str) -> markuplint_dom::arena::DomArena {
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

/// TS: `[no-duplicate-id-001]`
#[test]
fn no_duplicate_id_001() {
    const _ID: &str = "no-duplicate-id-001";
    let arena = html_arena(r#"<div id="a"><p id="a"></p></div>"#);
    let spec = spec();
    let config: LintConfig = serde_json::from_value(serde_json::json!({
        "rules": { "no-duplicate-id": true }
    }))
    .unwrap();
    let result = lint(&arena, &spec, &config);
    assert_eq!(result.violations.len(), 1);
    assert_eq!(result.violations[0].severity, Severity::Error);
    assert_eq!(
        result.violations[0].message,
        "The value of the \"id\" attribute is duplicated"
    );
    assert_eq!(result.violations[0].line, 1);
    assert_eq!(result.violations[0].col, 16);
    assert_eq!(result.violations[0].raw, r#"id="a""#);
}

/// TS: `[no-duplicate-id-002]`
#[test]
fn no_duplicate_id_002() {
    const _ID: &str = "no-duplicate-id-002";
    let arena = html_arena(r#"<div id="a"></div>"#);
    let spec = spec();
    let config: LintConfig = serde_json::from_value(serde_json::json!({
        "rules": { "no-duplicate-id": true }
    }))
    .unwrap();
    let result = lint(&arena, &spec, &config);
    assert_eq!(result.violations.len(), 0);
}

/// TS: `[no-duplicate-id-003]`
#[test]
fn no_duplicate_id_003() {
    const _ID: &str = "no-duplicate-id-003";
    let arena = html_arena(r#"<div id="a"></div><div id="a"></div><div id="a"></div>"#);
    let spec = spec();
    let config: LintConfig = serde_json::from_value(serde_json::json!({
        "rules": { "no-duplicate-id": true }
    }))
    .unwrap();
    let result = lint(&arena, &spec, &config);
    assert_eq!(result.violations.len(), 2);
    assert_eq!(result.violations[0].severity, Severity::Error);
    assert_eq!(
        result.violations[0].message,
        "The value of the \"id\" attribute is duplicated"
    );
    assert_eq!(result.violations[0].line, 1);
    assert_eq!(result.violations[0].col, 24);
    assert_eq!(result.violations[0].raw, r#"id="a""#);
    assert_eq!(result.violations[1].severity, Severity::Error);
    assert_eq!(
        result.violations[1].message,
        "The value of the \"id\" attribute is duplicated"
    );
    assert_eq!(result.violations[1].line, 1);
    assert_eq!(result.violations[1].col, 42);
    assert_eq!(result.violations[1].raw, r#"id="a""#);
}

/// TS: `[no-duplicate-id-004]`
#[test]
fn no_duplicate_id_004() {
    const _ID: &str = "no-duplicate-id-004";
    let arena = html_arena(r#"<div id="a"></div><div id="b"></div><div id="c"></div>"#);
    let spec = spec();
    let config: LintConfig = serde_json::from_value(serde_json::json!({
        "rules": { "no-duplicate-id": true }
    }))
    .unwrap();
    let result = lint(&arena, &spec, &config);
    assert_eq!(result.violations.len(), 0);
}

fn run_brief(html: &str, pretenders: serde_json::Value) -> Vec<crate::test_util::Brief> {
    crate::test_util::lint_brief(
        "no-duplicate-id",
        html,
        serde_json::json!({ "rules": { "no-duplicate-id": true }, "pretenders": pretenders }),
    )
}

fn duplicated(col: u32, raw: &str) -> crate::test_util::Brief {
    crate::test_util::brief(
        Severity::Error,
        1,
        col,
        "The value of the \"id\" attribute is duplicated",
        raw,
    )
}

/// TS: `[no-duplicate-id-022]` a declared element in no tree of the document is not compared with the document
#[test]
fn no_duplicate_id_022() {
    const _ID: &str = "no-duplicate-id-022";
    let pretenders = serde_json::json!([{
        "selector": "Heading",
        "as": { "element": "div", "contents": [{ "element": "h2", "attrs": [{ "name": "id", "value": "t" }] }, { "slot": true }] }
    }]);
    assert_eq!(
        run_brief(
            r#"<div><template><Heading>Q</Heading></template></div><p id="t"></p>"#,
            pretenders.clone()
        ),
        []
    );
    // The same markup outside the template is a duplicate, of the declared id that comes first
    assert_eq!(
        run_brief(r#"<div><Heading>Q</Heading></div><p id="t"></p>"#, pretenders),
        [duplicated(35, r#"id="t""#)]
    );
}

/// TS: `[no-duplicate-id-027]` the HTML parser keeps the first: the second is no id
#[test]
fn no_duplicate_id_027() {
    const _ID: &str = "no-duplicate-id-027";
    let none = serde_json::json!([]);
    assert_eq!(
        run_brief(r#"<div id="a" id="b"></div><div id="b"></div>"#, none.clone()),
        []
    );
    assert_eq!(run_brief(r#"<div id="a" id="a"></div>"#, none.clone()), []);
    assert_eq!(
        run_brief(r#"<div id="a" id="b"></div><div id="a"></div>"#, none),
        [duplicated(31, r#"id="a""#)]
    );
}

/// TS: `[no-duplicate-id-028]` JSX keeps the last: the first `id` of the element is the one that
/// another of its name decides over (`not_deciding`, which the TS side sends for JSX)
#[test]
fn no_duplicate_id_028() {
    const _ID: &str = "no-duplicate-id-028";
    let jsx_like = |html: &str| {
        let mut arena = html_arena(html);
        let first = arena.elements().next().unwrap().0;
        if let Some(markuplint_core::mlast::MLASTAttr::HTMLAttr(attr)) =
            arena.element_mut(first).unwrap().attributes.first_mut()
        {
            attr.not_deciding = Some(true);
        }
        crate::test_util::lint_arena_brief(
            "no-duplicate-id",
            &arena,
            serde_json::json!({ "rules": { "no-duplicate-id": true } }),
        )
    };
    assert_eq!(jsx_like(r#"<div id="a" id="b"></div><div id="a"></div>"#), []);
    assert_eq!(
        jsx_like(r#"<div id="a" id="b"></div><div id="b"></div>"#),
        [duplicated(31, r#"id="b""#)]
    );
}

/// TS: `[no-duplicate-id-029]` the id is the value with its character references decoded
#[test]
fn no_duplicate_id_029() {
    const _ID: &str = "no-duplicate-id-029";
    assert_eq!(
        run_brief(r#"<div id="a&amp;b"></div><div id="a&b"></div>"#, serde_json::json!([])),
        [duplicated(30, r#"id="a&b""#)]
    );
}

/// The elements that a pretender declares are compared in the order the component renders them, and a repeated one
/// is reported on the component (the HTML-parser input of TS `[no-duplicate-id-016]`, `-019`, `-020`, `-021` and
/// `-023`). Expected values from the TS rule on the same input.
#[test]
fn v6_no_duplicate_id_001() {
    let heading = |contents: serde_json::Value| serde_json::json!([{ "selector": "x-h", "as": { "element": "div", "contents": contents } }]);
    let h2 = |id: &str| serde_json::json!({ "element": "h2", "attrs": [{ "name": "id", "value": id }] });
    let slot = serde_json::json!({ "slot": true });
    // Before the children given: the child is the one reported
    assert_eq!(
        run_brief(
            r#"<x-h><p id="t"></p></x-h>"#,
            heading(serde_json::json!([h2("t"), slot]))
        ),
        [duplicated(9, r#"id="t""#)]
    );
    // After the children given: the component is the one reported
    assert_eq!(
        run_brief(
            r#"<x-h><p id="t"></p></x-h>"#,
            heading(serde_json::json!([slot, h2("t")]))
        ),
        [duplicated(1, "<x-h>")]
    );
    // Two declared elements of one pretender
    assert_eq!(
        run_brief(r#"<x-h>Q</x-h>"#, heading(serde_json::json!([h2("t"), slot, h2("t")]))),
        [duplicated(1, "<x-h>")]
    );
}

/// TS `[no-duplicate-id-031]`: an id that a spread after it may override is not judged
#[test]
fn v6_no_duplicate_id_002() {
    let html = r#"<div id="a"></div><div id="a"></div>"#;
    let config = serde_json::json!({ "rules": { "no-duplicate-id": true } });
    let written =
        crate::test_util::lint_arena_brief("no-duplicate-id", &crate::test_util::html_arena(html), config.clone());
    assert_eq!(written.len(), 1, "{written:?}");
    let mut arena = crate::test_util::html_arena(html);
    crate::test_util::push_spread_attr(&mut arena, "div", 1);
    let spread = crate::test_util::lint_arena_brief("no-duplicate-id", &arena, config);
    assert!(spread.is_empty(), "{spread:?}");
}
