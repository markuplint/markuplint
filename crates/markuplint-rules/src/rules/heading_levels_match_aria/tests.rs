//! Tests for `heading-levels-match-aria` rule.
//!
//! Test ID mapping (TS → Rust):
//!   heading-levels-match-aria-001..005 → heading_levels_match_aria_001..005
//!   heading-levels-match-aria-006..012 — SKIP: they take the JSX or Alpine parser; the parity run of the TS specs
//!     (`yarn test:rust-rules`) runs them against the Rust engine, as the Rust tests parse HTML

use crate::test_util::{Brief, brief, lint_brief};
use crate::violation::Severity;

const MISMATCH: &str = "The HTML heading level and the accessibility heading level do not match";

fn run(html: &str) -> Vec<Brief> {
    lint_brief(
        "heading-levels-match-aria",
        html,
        serde_json::json!({ "rules": { "heading-levels-match-aria": true } }),
    )
}

/// TS: `[heading-levels-match-aria-001]` headingoffset that diverges from implicit aria-level is reported
#[test]
fn heading_levels_match_aria_001() {
    const _ID: &str = "heading-levels-match-aria-001";
    assert_eq!(
        run(r#"<section headingoffset="1"><h1>x</h1></section>"#),
        [brief(Severity::Warning, 1, 28, MISMATCH, "<h1>")]
    );
}

/// TS: `[heading-levels-match-aria-002]` explicit aria-level that the HTML level of a fragment may be is clean
#[test]
fn heading_levels_match_aria_002() {
    const _ID: &str = "heading-levels-match-aria-002";
    assert_eq!(run(r#"<h1 aria-level="3">x</h1>"#), []);
}

/// TS: `[heading-levels-match-aria-003]` headingreset that restores a matching level is clean
#[test]
fn heading_levels_match_aria_003() {
    const _ID: &str = "heading-levels-match-aria-003";
    assert_eq!(run(r#"<div headingoffset="2"><h1 headingreset>x</h1></div>"#), []);
}

/// TS: `[heading-levels-match-aria-004]` role=heading without an HTML level is not compared
#[test]
fn heading_levels_match_aria_004() {
    const _ID: &str = "heading-levels-match-aria-004";
    assert_eq!(run(r#"<div role="heading" aria-level="2">x</div>"#), []);
}

/// TS: `[heading-levels-match-aria-005]` a matching native heading is clean
#[test]
fn heading_levels_match_aria_005() {
    const _ID: &str = "heading-levels-match-aria-005";
    assert_eq!(run("<h2>x</h2>"), []);
}

/// Rust-only: a document whose levels are all known is reported when the explicit level differs, and `rules: false`
/// on the element turns the rule off there.
#[test]
fn v6_heading_levels_match_aria_001() {
    assert_eq!(
        run(r#"<!doctype html><html><body><h2 aria-level="3">t</h2></body></html>"#),
        [brief(Severity::Warning, 1, 28, MISMATCH, r#"<h2 aria-level="3">"#)]
    );
    assert_eq!(
        lint_brief(
            "heading-levels-match-aria",
            r#"<!doctype html><html><body><h2 aria-level="3">t</h2></body></html>"#,
            serde_json::json!({
                "rules": { "heading-levels-match-aria": true },
                "nodeRules": [{ "selector": "h2", "rules": { "heading-levels-match-aria": false } }]
            }),
        ),
        []
    );
}
