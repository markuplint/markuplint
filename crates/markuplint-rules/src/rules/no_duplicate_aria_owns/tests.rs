//! Tests for `no-duplicate-aria-owns` rule.
//!
//! Test ID mapping (TS → Rust):
//!   no-duplicate-aria-owns-001  → no_duplicate_aria_owns_001
//!   no-duplicate-aria-owns-002  → no_duplicate_aria_owns_002
//!   no-duplicate-aria-owns-003  → no_duplicate_aria_owns_003
//!   no-duplicate-aria-owns-004  → no_duplicate_aria_owns_004
//!   no-duplicate-aria-owns-005  — TS only: it needs the JSX parser (an `aria-owns` whose value is code)
//!   no-duplicate-aria-owns-008  → no_duplicate_aria_owns_008
//!   no-duplicate-aria-owns-006  → no_duplicate_aria_owns_006
//!   no-duplicate-aria-owns-007  → no_duplicate_aria_owns_007
//!   v6_no_duplicate_aria_owns_001  — Rust-only: an aria-owns that a spread after it may override is not judged, and is not the first referrer

use crate::test_util::{brief, lint_brief};
use crate::violation::Severity;

const RULE: &str = "no-duplicate-aria-owns";

fn run(html: &str) -> Vec<crate::test_util::Brief> {
    lint_brief(RULE, html, serde_json::json!({ "rules": { RULE: true } }))
}

/// TS: `[no-duplicate-aria-owns-001]` each element has one owner
#[test]
fn no_duplicate_aria_owns_001() {
    const _ID: &str = "no-duplicate-aria-owns-001";
    assert!(run(r#"<div aria-owns="a"></div><div aria-owns="b"></div><p id="a"></p><p id="b"></p>"#).is_empty());
}

/// TS: `[no-duplicate-aria-owns-002]` an ID listed twice in one aria-owns is one owner
#[test]
fn no_duplicate_aria_owns_002() {
    const _ID: &str = "no-duplicate-aria-owns-002";
    assert!(run(r#"<div aria-owns="a a"></div><p id="a"></p>"#).is_empty());
}

/// TS: `[no-duplicate-aria-owns-003]` an ID that no element has is left to
/// no-refer-to-non-existent-id
#[test]
fn no_duplicate_aria_owns_003() {
    const _ID: &str = "no-duplicate-aria-owns-003";
    assert!(run(r#"<div aria-owns="a"></div><div aria-owns="a"></div>"#).is_empty());
}

/// TS: `[no-duplicate-aria-owns-004]` an ID is resolved in the tree of the aria-owns
#[test]
fn no_duplicate_aria_owns_004() {
    const _ID: &str = "no-duplicate-aria-owns-004";
    assert!(
        run(r#"<div aria-owns="a"></div><p id="a"></p><template><div aria-owns="a"></div><p id="a"></p></template>"#)
            .is_empty()
    );
}

/// TS: `[no-duplicate-aria-owns-008]` an element that lists its own ID is not an owner of it
#[test]
fn no_duplicate_aria_owns_008() {
    const _ID: &str = "no-duplicate-aria-owns-008";
    assert!(run(r#"<div id="a" aria-owns="a"></div><div aria-owns="a"></div>"#).is_empty());
}

/// TS: `[no-duplicate-aria-owns-006]` a later aria-owns that lists an ID an earlier one lists
#[test]
fn no_duplicate_aria_owns_006() {
    const _ID: &str = "no-duplicate-aria-owns-006";
    assert_eq!(
        run(r#"<div aria-owns="a"></div><div aria-owns="b a"></div><p id="a"></p><p id="b"></p>"#),
        [brief(
            Severity::Error,
            1,
            44,
            "The \"a\" ID is already referred to by the \"aria-owns\" of another element",
            "a"
        )]
    );
}

/// TS: `[no-duplicate-aria-owns-007]` with locale ja
#[test]
fn no_duplicate_aria_owns_007() {
    const _ID: &str = "no-duplicate-aria-owns-007";
    let violations = lint_brief(
        RULE,
        r#"<div aria-owns="a"></div><div aria-owns="a"></div><p id="a"></p>"#,
        serde_json::json!({ "rules": { RULE: true }, "ruleCommonSettings": { "locale": "ja" } }),
    );
    assert_eq!(
        violations,
        [brief(
            Severity::Error,
            1,
            42,
            "ID「a」はすでに別の要素のaria-owns属性で参照されています",
            "a"
        )]
    );
}

/// TS `[no-duplicate-aria-owns-013]`: an aria-owns that a spread after it may override is not judged, with a spread attribute of the syntax tree in place of the JSX that the TS test is written in
#[test]
fn v6_no_duplicate_aria_owns_001() {
    let rule_id = "no-duplicate-aria-owns";
    let config = serde_json::json!({ "rules": { rule_id: true } });
    let html = r#"<div id="a" aria-owns="t"></div><div id="b" aria-owns="t"></div><p id="t"></p>"#;
    // The markup tells it: the element is judged
    let arena = crate::test_util::html_arena(html);
    assert_eq!(
        crate::test_util::lint_arena_brief(rule_id, &arena, config.clone()).len(),
        1
    );
    // A spread attribute that may set or override it: the element is not judged
    let mut arena = crate::test_util::html_arena(html);
    let el = crate::test_util::element_with_attr(&arena, "id", "a");
    crate::test_util::insert_spread_attr(&mut arena, el, 2);
    assert_eq!(crate::test_util::lint_arena_brief(rule_id, &arena, config), []);
}
