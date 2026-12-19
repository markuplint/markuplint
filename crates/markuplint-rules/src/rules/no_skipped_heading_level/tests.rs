//! Tests for `no-skipped-heading-level` rule.
//!
//! Test ID mapping (TS → Rust):
//!   no-skipped-heading-level-001       → no_skipped_heading_level_001
//!   no-skipped-heading-level-007       → no_skipped_heading_level_007
//!   no-skipped-heading-level-010..017  — SKIP: Markdown/MDX parsers not available in Rust
//!   no-skipped-heading-level-018       → no_skipped_heading_level_018
//!   no-skipped-heading-level-019       → no_skipped_heading_level_019
//!   no-skipped-heading-level-020       → no_skipped_heading_level_020
//!   no-skipped-heading-level-021       → no_skipped_heading_level_021
//!   no-skipped-heading-level-022       → no_skipped_heading_level_022
//!   no-skipped-heading-level-023       → no_skipped_heading_level_023
//!   no-skipped-heading-level-041       → no_skipped_heading_level_041
//!   no-skipped-heading-level-024..040  — SKIP: JSX, Svelte, Vue and Alpine.js parsers not available in Rust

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

/// TS: `[no-skipped-heading-level-001]` — no skipped levels
#[test]
fn no_skipped_heading_level_001() {
    const _ID: &str = "no-skipped-heading-level-001";
    let arena = html_arena(
        "\n<h1>...</h1>\n<p>...</p>\n<h2>...</h2>\n<p>...</p>\n<h3>...</h3>\n<p>...</p>\n<h2>...</h2>\n<p>...</p>\n<h3>...</h3>\n<p>...</p>\n<h4>...</h4>\n<p>...</p>\n<h2>...</h2>\n<p>...</p>\n",
    );
    let spec = spec();
    let config: LintConfig = serde_json::from_value(serde_json::json!({
        "rules": { "no-skipped-heading-level": true }
    }))
    .unwrap();
    let result = lint(&arena, &spec, &config);
    assert_eq!(result.violations.len(), 0);
}

/// TS: `[no-skipped-heading-level-007]` — skipped levels
#[test]
fn no_skipped_heading_level_007() {
    const _ID: &str = "no-skipped-heading-level-007";
    let arena = html_arena(
        "\n<h1>...</h1>\n<p>...</p>\n<h2>...</h2>\n<p>...</p>\n<h4>...</h4>\n<p>...</p>\n<h2>...</h2>\n<p>...</p>\n<h5>...</h5>\n<p>...</p>\n",
    );
    let spec = spec();
    let config: LintConfig = serde_json::from_value(serde_json::json!({
        "rules": { "no-skipped-heading-level": true }
    }))
    .unwrap();
    let result = lint(&arena, &spec, &config);
    assert_eq!(result.violations.len(), 2);
    assert_eq!(result.violations[0].severity, Severity::Error);
    assert_eq!(result.violations[0].line, 6);
    assert_eq!(result.violations[0].col, 1);
    assert_eq!(result.violations[0].message, "Heading levels must not be skipped");
    assert_eq!(result.violations[0].raw, "<h4>");
    assert_eq!(result.violations[1].severity, Severity::Error);
    assert_eq!(result.violations[1].line, 10);
    assert_eq!(result.violations[1].col, 1);
    assert_eq!(result.violations[1].message, "Heading levels must not be skipped");
    assert_eq!(result.violations[1].raw, "<h5>");
}

fn run_brief(html: &str) -> Vec<crate::test_util::Brief> {
    crate::test_util::lint_brief(
        "no-skipped-heading-level",
        html,
        serde_json::json!({ "rules": { "no-skipped-heading-level": true } }),
    )
}

fn skipped(col: u32, raw: &str) -> crate::test_util::Brief {
    crate::test_util::brief(Severity::Error, 1, col, "Heading levels must not be skipped", raw)
}

/// TS: `[no-skipped-heading-level-018]` headingoffset that skips a computed level is reported
#[test]
fn no_skipped_heading_level_018() {
    const _ID: &str = "no-skipped-heading-level-018";
    assert_eq!(
        run_brief(r#"<h1>Title</h1><section headingoffset="2"><h1>Section</h1></section>"#),
        [skipped(42, "<h1>")]
    );
}

/// TS: `[no-skipped-heading-level-019]` own headingoffset that fills the step is not reported
#[test]
fn no_skipped_heading_level_019() {
    const _ID: &str = "no-skipped-heading-level-019";
    assert_eq!(run_brief(r#"<h1 headingoffset="1">Title</h1><h3>Section</h3>"#), []);
}

/// TS: `[no-skipped-heading-level-020]` without headingreset an outer offset that skips is reported
#[test]
fn no_skipped_heading_level_020() {
    const _ID: &str = "no-skipped-heading-level-020";
    assert_eq!(
        run_brief(r#"<h1>a</h1><div headingoffset="3"><section><h2>b</h2></section></div>"#),
        [skipped(43, "<h2>")]
    );
}

/// TS: `[no-skipped-heading-level-021]` headingreset stops an outer offset from causing a skip
#[test]
fn no_skipped_heading_level_021() {
    const _ID: &str = "no-skipped-heading-level-021";
    assert_eq!(
        run_brief(r#"<h1>a</h1><div headingoffset="3"><section headingreset><h2>b</h2></section></div>"#),
        []
    );
}

/// TS: `[no-skipped-heading-level-022]` headingoffset inside a declarative shadow root is used in that tree
#[test]
fn no_skipped_heading_level_022() {
    const _ID: &str = "no-skipped-heading-level-022";
    assert_eq!(
        run_brief(
            r#"<div><template shadowrootmode="open"><h1>a</h1><section headingoffset="2"><h1>b</h1></section></template></div>"#
        ),
        [skipped(75, "<h1>")]
    );
}

/// TS: `[no-skipped-heading-level-023]` aria-level does not change the compared level
#[test]
fn no_skipped_heading_level_023() {
    const _ID: &str = "no-skipped-heading-level-023";
    assert_eq!(
        run_brief(r#"<h1>a</h1><h3 aria-level="2">b</h3>"#),
        [skipped(11, r#"<h3 aria-level="2">"#)]
    );
}

/// TS: `[no-skipped-heading-level-041]` two headings in the content of a template skip a level whatever the place of the template gives
#[test]
fn no_skipped_heading_level_041() {
    const _ID: &str = "no-skipped-heading-level-041";
    assert_eq!(
        run_brief(r#"<template><h1>a</h1><h3>b</h3></template>"#),
        [skipped(21, "<h3>")]
    );
}
