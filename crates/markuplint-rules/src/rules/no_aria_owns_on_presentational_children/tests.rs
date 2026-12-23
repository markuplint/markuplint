//! Tests for `no-aria-owns-on-presentational-children` rule.
//!
//! Test ID mapping (TS → Rust):
//!   no-aria-owns-on-presentational-children-001  → no_aria_owns_on_presentational_children_001
//!   no-aria-owns-on-presentational-children-002  → no_aria_owns_on_presentational_children_002
//!   no-aria-owns-on-presentational-children-003  → no_aria_owns_on_presentational_children_003
//!   no-aria-owns-on-presentational-children-004  → no_aria_owns_on_presentational_children_004
//!   no-aria-owns-on-presentational-children-005  → no_aria_owns_on_presentational_children_005
//!   no-aria-owns-on-presentational-children-006  → no_aria_owns_on_presentational_children_006
//!   v6_no_aria_owns_on_presentational_children_001  — Rust-only: an aria-owns that a spread after it may remove is not judged

use crate::test_util::{brief, lint_brief};
use crate::violation::Severity;

const RULE: &str = "no-aria-owns-on-presentational-children";

fn run(html: &str) -> Vec<crate::test_util::Brief> {
    lint_brief(RULE, html, serde_json::json!({ "rules": { RULE: true } }))
}

fn message(role: &str) -> String {
    format!(
        "\"aria-owns\" must not be specified on an element with the \"{role}\" role, whose children are presentational"
    )
}

/// TS: `[no-aria-owns-on-presentational-children-001]` aria-owns on a role whose children are
/// not presentational
#[test]
fn no_aria_owns_on_presentational_children_001() {
    const _ID: &str = "no-aria-owns-on-presentational-children-001";
    assert!(run(r#"<div role="listbox" aria-owns="o"></div><div id="o" role="option"></div>"#).is_empty());
}

/// TS: `[no-aria-owns-on-presentational-children-002]` an implicit role whose children are
/// presentational
#[test]
fn no_aria_owns_on_presentational_children_002() {
    const _ID: &str = "no-aria-owns-on-presentational-children-002";
    assert_eq!(
        run(r#"<button type="button" aria-owns="x">Save</button><span id="x"></span>"#),
        [brief(Severity::Error, 1, 23, &message("button"), r#"aria-owns="x""#)]
    );
}

/// TS: `[no-aria-owns-on-presentational-children-003]` an explicit role whose children are
/// presentational
#[test]
fn no_aria_owns_on_presentational_children_003() {
    const _ID: &str = "no-aria-owns-on-presentational-children-003";
    assert_eq!(
        run(r#"<div role="img" aria-label="Logo" aria-owns="x"></div><span id="x"></span>"#),
        [brief(Severity::Error, 1, 35, &message("img"), r#"aria-owns="x""#)]
    );
}

/// TS: `[no-aria-owns-on-presentational-children-004]` with locale ja
#[test]
fn no_aria_owns_on_presentational_children_004() {
    const _ID: &str = "no-aria-owns-on-presentational-children-004";
    let violations = lint_brief(
        RULE,
        r#"<button type="button" aria-owns="x">Save</button><span id="x"></span>"#,
        serde_json::json!({ "rules": { RULE: true }, "ruleCommonSettings": { "locale": "ja" } }),
    );
    assert_eq!(
        violations,
        [brief(
            Severity::Error,
            1,
            23,
            "子孫がプレゼンテーショナルになる「button」ロールの要素にaria-owns属性を指定してはいけません",
            r#"aria-owns="x""#
        )]
    );
}

/// TS: `[no-aria-owns-on-presentational-children-005]` reported under WAI-ARIA 1.2 as well
#[test]
fn no_aria_owns_on_presentational_children_005() {
    const _ID: &str = "no-aria-owns-on-presentational-children-005";
    let violations = lint_brief(
        RULE,
        r#"<button type="button" aria-owns="x">Save</button><span id="x"></span>"#,
        serde_json::json!({ "rules": { RULE: true }, "ruleCommonSettings": { "ariaVersion": "1.2" } }),
    );
    assert_eq!(
        violations,
        [brief(Severity::Error, 1, 23, &message("button"), r#"aria-owns="x""#)]
    );
}

/// TS: `[no-aria-owns-on-presentational-children-006]` an empty aria-owns is still specified
#[test]
fn no_aria_owns_on_presentational_children_006() {
    const _ID: &str = "no-aria-owns-on-presentational-children-006";
    assert_eq!(
        run(r#"<button type="button" aria-owns="">Save</button>"#),
        [brief(Severity::Error, 1, 23, &message("button"), r#"aria-owns="""#)]
    );
}

/// TS `[no-aria-owns-on-presentational-children-008]`: an aria-owns that a spread may override is not judged, with a spread attribute of the syntax tree in place of the JSX that the TS test is written in
#[test]
fn v6_no_aria_owns_on_presentational_children_001() {
    let rule_id = "no-aria-owns-on-presentational-children";
    let config = serde_json::json!({ "rules": { rule_id: true } });
    let html = r#"<button aria-owns="a"></button><p id="a"></p>"#;
    // The markup tells it: the element is judged
    let arena = crate::test_util::html_arena(html);
    assert_eq!(
        crate::test_util::lint_arena_brief(rule_id, &arena, config.clone()).len(),
        1
    );
    // A spread attribute that may set or override it: the element is not judged
    let mut arena = crate::test_util::html_arena(html);
    let el = crate::test_util::element_with_attr(&arena, "aria-owns", "a");
    crate::test_util::insert_spread_attr(&mut arena, el, 1);
    assert_eq!(crate::test_util::lint_arena_brief(rule_id, &arena, config), []);
}
