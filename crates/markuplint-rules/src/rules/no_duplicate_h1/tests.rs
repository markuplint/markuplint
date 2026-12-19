//! Tests for `no-duplicate-h1` rule.
//!
//! Test ID mapping (TS → Rust):
//!   no-duplicate-h1-001  → no_duplicate_h1_001
//!   no-duplicate-h1-005    → no_duplicate_h1_005
//!   no-duplicate-h1-006    → no_duplicate_h1_006
//!   no-duplicate-h1-007    → no_duplicate_h1_007
//!   no-duplicate-h1-008  → no_duplicate_h1_008
//!   no-duplicate-h1-009    → no_duplicate_h1_009
//!   no-duplicate-h1-010  → no_duplicate_h1_010
//!   no-duplicate-h1-011  → no_duplicate_h1_011
//!   no-duplicate-h1-012  → no_duplicate_h1_012
//!   no-duplicate-h1-013..016  — SKIP: JSX parser not available in Rust
//!   v6_no_duplicate_h1_001  — Rust-only: only the second `<h1>` is reported, however many follow
//!   v6_no_duplicate_h1_002  — Rust-only: tag case is ignored; a missing `<h1>` is not this rule's concern

use crate::lint::{LintConfig, lint};
use crate::violation::{Severity, Violation};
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

fn run(html: &str, rule: serde_json::Value) -> Vec<Violation> {
    let arena = html_arena(html);
    let spec = spec();
    let config: LintConfig = serde_json::from_value(serde_json::json!({
        "rules": { "no-duplicate-h1": rule }
    }))
    .unwrap();
    lint(&arena, &spec, &config).violations
}

fn assert_duplicated(violations: &[Violation], line: u32, col: u32) {
    assert_eq!(violations.len(), 1, "{violations:?}");
    assert_eq!(violations[0].rule_id, "no-duplicate-h1");
    assert_eq!(violations[0].severity, Severity::Warning);
    assert_eq!(violations[0].message, "A heading of level 1 is duplicated");
    assert_eq!(violations[0].line, line);
    assert_eq!(violations[0].col, col);
    assert_eq!(violations[0].raw, "<h1>");
}

/// TS: `[no-duplicate-h1-001]` h1
#[test]
fn no_duplicate_h1_001() {
    const _ID: &str = "no-duplicate-h1-001";
    let violations = run(
        "<html><body><h1>text</h1><h1>text</h1></body></html>",
        serde_json::json!(true),
    );
    assert_duplicated(&violations, 1, 26);
}

/// TS: `[no-duplicate-h1-005]` h1
#[test]
fn no_duplicate_h1_005() {
    const _ID: &str = "no-duplicate-h1-005";
    let violations = run("<html><body><h1>text</h1></body></html>", serde_json::json!(true));
    assert_eq!(violations.len(), 0);
}

/// TS: `[no-duplicate-h1-006]` rule disabled
#[test]
fn no_duplicate_h1_006() {
    const _ID: &str = "no-duplicate-h1-006";
    let violations = run(
        "<html><body><h1>text</h1><h1>text</h1></body></html>",
        serde_json::json!(false),
    );
    assert_eq!(violations.len(), 0);
}

/// TS: `[no-duplicate-h1-007]` fragment without in-document-fragment option
#[test]
fn no_duplicate_h1_007() {
    const _ID: &str = "no-duplicate-h1-007";
    let violations = run("<div><h1>text</h1><h1>text</h1></div>", serde_json::json!(true));
    assert_eq!(violations.len(), 0);
}

/// TS: `[no-duplicate-h1-008]` enable option "in-document-fragment"
#[test]
fn no_duplicate_h1_008() {
    const _ID: &str = "no-duplicate-h1-008";
    let violations = run(
        "<div><h1>text</h1><h1>text</h1></div>",
        serde_json::json!({ "options": { "in-document-fragment": true } }),
    );
    assert_eq!(violations.len(), 1);
}

/// TS: `[no-duplicate-h1-009]` Issue #57
#[test]
fn no_duplicate_h1_009() {
    const _ID: &str = "no-duplicate-h1-009";
    let violations = run("", serde_json::json!(true));
    assert_eq!(violations.len(), 0);
}

/// Rust-only: TS reports `h1Stack[1]` alone, so a third `<h1>` is not reported. Expected values
/// are the TS output.
#[test]
fn v6_no_duplicate_h1_001() {
    let violations = run(
        "<html><body><h1>a</h1><h1>b</h1>\n<h1>c</h1></body></html>",
        serde_json::json!(true),
    );
    assert_duplicated(&violations, 1, 23);
    let violations = run(
        "<div><h1>a</h1><h1>b</h1></div>",
        serde_json::json!({ "options": { "in-document-fragment": true } }),
    );
    assert_duplicated(&violations, 1, 16);
}

/// Rust-only: an `<H1>` counts as the first `<h1>`, and a document without any `<h1>` is left to
/// `require-h1`. Expected values are the TS output.
#[test]
fn v6_no_duplicate_h1_002() {
    let violations = run(
        "<html><body><H1>a</H1><h1>b</h1></body></html>",
        serde_json::json!(true),
    );
    assert_duplicated(&violations, 1, 23);
    assert_eq!(run("<html><body>text</body></html>", serde_json::json!(true)).len(), 0);
}

/// Rust-only: an `<h1>` in the content of a `<template>` is in a tree of its own, so it is not a
/// duplicate of the one of the document. Expected value is the TS output.
#[test]
fn v6_no_duplicate_h1_003() {
    let violations = run(
        "<!DOCTYPE html><html><body><h1>a</h1><template><h1>x</h1></template></body></html>",
        serde_json::json!(true),
    );
    assert!(violations.is_empty(), "{violations:?}");
}

fn run_brief(html: &str) -> Vec<crate::test_util::Brief> {
    crate::test_util::lint_brief(
        "no-duplicate-h1",
        html,
        serde_json::json!({ "rules": { "no-duplicate-h1": true } }),
    )
}

fn duplicated(col: u32, raw: &str) -> crate::test_util::Brief {
    crate::test_util::brief(Severity::Warning, 1, col, "A heading of level 1 is duplicated", raw)
}

/// TS: `[no-duplicate-h1-010]` two role=heading aria-level=1 are duplicated
#[test]
fn no_duplicate_h1_010() {
    const _ID: &str = "no-duplicate-h1-010";
    assert_eq!(
        run_brief(
            r#"<html><body><div role="heading" aria-level="1">a</div><div role="heading" aria-level="1">b</div></body></html>"#
        ),
        [duplicated(55, r#"<div role="heading" aria-level="1">"#)]
    );
}

/// TS: `[no-duplicate-h1-011]` h1 and role=heading aria-level=1 are duplicated
#[test]
fn no_duplicate_h1_011() {
    const _ID: &str = "no-duplicate-h1-011";
    assert_eq!(
        run_brief(r#"<html><body><h1>a</h1><div role="heading" aria-level="1">b</div></body></html>"#),
        [duplicated(23, r#"<div role="heading" aria-level="1">"#)]
    );
}

/// TS: `[no-duplicate-h1-012]` h1 and h1 with aria-level=2 are still duplicated via HTML level 1
#[test]
fn no_duplicate_h1_012() {
    const _ID: &str = "no-duplicate-h1-012";
    assert_eq!(
        run_brief(r#"<html><body><h1>a</h1><h1 aria-level="2">b</h1></body></html>"#),
        [duplicated(23, r#"<h1 aria-level="2">"#)]
    );
}
