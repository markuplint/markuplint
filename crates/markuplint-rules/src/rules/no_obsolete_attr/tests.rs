//! Tests for `no-obsolete-attr` rule.
//!
//! Test ID mapping (TS → Rust):
//!   no-obsolete-attr-001     → no_obsolete_attr_001
//!   no-obsolete-attr-002     → no_obsolete_attr_002
//!   no-obsolete-attr-005     → no_obsolete_attr_005
//!   no-obsolete-attr-006     → no_obsolete_attr_006
//!   v6_no_obsolete_attr_001  — Rust-only: an obsolete attribute written in another case is the attribute, named as the spec spells it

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

fn run(html: &str) -> Vec<crate::violation::Violation> {
    let arena = html_arena(html);
    let spec = spec();
    let config: LintConfig = serde_json::from_value(serde_json::json!({
        "rules": { "no-obsolete-attr": true }
    }))
    .unwrap();
    lint(&arena, &spec, &config).violations
}

/// TS: `[no-obsolete-attr-001]`
#[test]
fn no_obsolete_attr_001() {
    const _ID: &str = "no-obsolete-attr-001";
    let violations = run(r#"<link rel="alternate" href="/feed" charset="utf-8">"#);
    assert_eq!(violations.len(), 1);
    assert_eq!(violations[0].rule_id, "no-obsolete-attr");
    assert_eq!(violations[0].severity, Severity::Error);
    assert_eq!(violations[0].line, 1);
    assert_eq!(violations[0].col, 36);
    assert_eq!(violations[0].raw, "charset");
    assert_eq!(violations[0].message, "The \"charset\" attribute is obsolete");
}

/// TS: `[no-obsolete-attr-002]`
#[test]
fn no_obsolete_attr_002() {
    const _ID: &str = "no-obsolete-attr-002";
    let violations = run(r#"<link rel="made" href="/author" rev="made">"#);
    assert_eq!(violations.len(), 1);
    assert_eq!(violations[0].severity, Severity::Error);
    assert_eq!(violations[0].line, 1);
    assert_eq!(violations[0].col, 33);
    assert_eq!(violations[0].raw, "rev");
    assert_eq!(violations[0].message, "The \"rev\" attribute is obsolete");
}

/// TS: `[no-obsolete-attr-005]`
#[test]
fn no_obsolete_attr_005() {
    const _ID: &str = "no-obsolete-attr-005";
    let violations = run(r#"<link rel="alternate" href="/feed">"#);
    assert_eq!(violations.len(), 0);
}

/// TS: `[no-obsolete-attr-006]`
#[test]
fn no_obsolete_attr_006() {
    const _ID: &str = "no-obsolete-attr-006";
    let violations = run(r#"<img align="top">"#);
    assert_eq!(violations.len(), 1);
    assert_eq!(violations[0].severity, Severity::Error);
    assert_eq!(violations[0].line, 1);
    assert_eq!(violations[0].col, 6);
    assert_eq!(violations[0].raw, "align");
    assert_eq!(violations[0].message, "The \"align\" attribute is obsolete");
}

/// Rust-only: the attribute name is matched exactly as written, as TS `attr.name` is.
/// Expected values from the TS rule.
#[test]
fn v6_no_obsolete_attr_001() {
    let violations = run(r#"<link rel="alternate" href="/feed" CHARSET="utf-8">"#);
    assert_eq!(violations.len(), 1);
    assert_eq!(violations[0].line, 1);
    assert_eq!(violations[0].col, 36);
    assert_eq!(violations[0].raw, "CHARSET");
    assert_eq!(violations[0].message, "The \"charset\" attribute is obsolete");
}

/// TS: `[no-obsolete-attr-026]` a member of an obsolete family of names is reported by its written
/// name (the `old-*` of the `name-pattern-fixture.mjs` of the TS rules)
#[test]
fn no_obsolete_attr_026() {
    const _ID: &str = "no-obsolete-attr-026";
    let mut spec = spec();
    let family: markuplint_types::spec::types::Attribute =
        serde_json::from_value(serde_json::json!({ "name": "old-*", "type": "Any", "obsolete": true })).unwrap();
    let div = spec.specs.iter_mut().find(|s| s.name == "div").unwrap();
    div.attributes.insert("old-*".to_owned(), family);
    let config: LintConfig =
        serde_json::from_value(serde_json::json!({ "rules": { "no-obsolete-attr": true } })).unwrap();
    let violations = lint(&html_arena("<div old-x></div>"), &spec, &config).violations;
    let brief: Vec<_> = violations
        .iter()
        .map(|v| (v.severity, v.line, v.col, v.raw.as_str(), v.message.as_str()))
        .collect();
    assert_eq!(
        brief,
        [(Severity::Error, 1, 6, "old-x", "The \"old-x\" attribute is obsolete")]
    );
}
