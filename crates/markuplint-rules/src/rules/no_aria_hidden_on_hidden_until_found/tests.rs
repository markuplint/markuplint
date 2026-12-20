//! Tests for `no-aria-hidden-on-hidden-until-found` rule.
//!
//! Test ID mapping (TS → Rust):
//!   no-aria-hidden-on-hidden-until-found-001    → no_aria_hidden_on_hidden_until_found_001
//!   no-aria-hidden-on-hidden-until-found-002    → no_aria_hidden_on_hidden_until_found_002
//!   no-aria-hidden-on-hidden-until-found-003    → no_aria_hidden_on_hidden_until_found_003
//!   no-aria-hidden-on-hidden-until-found-004  → no_aria_hidden_on_hidden_until_found_004
//!   no-aria-hidden-on-hidden-until-found-006  → no_aria_hidden_on_hidden_until_found_006
//!   no-aria-hidden-on-hidden-until-found-007   — SKIP: Vue parser (dynamic `:aria-hidden`) not available in Rust
//!   v6_no_aria_hidden_on_hidden_until_found_001  — Rust-only: tab/newline padding across lines is not trimmed
//!   v6_no_aria_hidden_on_hidden_until_found_002  — Rust-only: `aria-hidden` and `hidden` are looked up as the DOM names them
//!   v6_no_aria_hidden_on_hidden_until_found_003  — Rust-only: the first of duplicate `aria-hidden` attributes counts
//!   v6_no_aria_hidden_on_hidden_until_found_004  — Rust-only: a hidden that a spread after it may override is not judged

use crate::test_util::{Brief, brief, lint_brief};
use crate::violation::Severity;

const RULE: &str = "no-aria-hidden-on-hidden-until-found";
const MESSAGE: &str = "\"aria-hidden\" must not be \"true\" on an element with \"hidden\" value \"until-found\"";

fn run(html: &str) -> Vec<Brief> {
    lint_brief(RULE, html, serde_json::json!({ "rules": { RULE: true } }))
}

/// TS: `[no-aria-hidden-on-hidden-until-found-001]` hidden=until-found without aria-hidden
#[test]
fn no_aria_hidden_on_hidden_until_found_001() {
    const _ID: &str = "no-aria-hidden-on-hidden-until-found-001";
    assert_eq!(run(r#"<div hidden="until-found">Hidden content</div>"#), []);
}

/// TS: `[no-aria-hidden-on-hidden-until-found-002]` aria-hidden=true with a plain hidden attribute
#[test]
fn no_aria_hidden_on_hidden_until_found_002() {
    const _ID: &str = "no-aria-hidden-on-hidden-until-found-002";
    assert_eq!(run(r#"<div hidden aria-hidden="true">Hidden content</div>"#), []);
}

/// TS: `[no-aria-hidden-on-hidden-until-found-003]` aria-hidden=false with hidden=until-found
#[test]
fn no_aria_hidden_on_hidden_until_found_003() {
    const _ID: &str = "no-aria-hidden-on-hidden-until-found-003";
    assert_eq!(
        run(r#"<div hidden="until-found" aria-hidden="false">Hidden content</div>"#),
        []
    );
}

/// TS: `[no-aria-hidden-on-hidden-until-found-004]` aria-hidden=true with hidden=until-found
#[test]
fn no_aria_hidden_on_hidden_until_found_004() {
    const _ID: &str = "no-aria-hidden-on-hidden-until-found-004";
    assert_eq!(
        run(r#"<div hidden="until-found" aria-hidden="true">Hidden content</div>"#),
        [brief(Severity::Error, 1, 27, MESSAGE, r#"aria-hidden="true""#)]
    );
}

/// TS: `[no-aria-hidden-on-hidden-until-found-006]` a whitespace-padded hidden value is not the until-found keyword
#[test]
fn no_aria_hidden_on_hidden_until_found_006() {
    const _ID: &str = "no-aria-hidden-on-hidden-until-found-006";
    assert_eq!(
        run(r#"<div hidden=" UNTIL-FOUND " aria-hidden=" TRUE ">Hidden content</div>"#),
        []
    );
}

/// Expected values from the TS rule (`mlRuleTest`) on the same input: white space around `true` is not
/// trimmed (`isAriaTrue`).
#[test]
fn v6_no_aria_hidden_on_hidden_until_found_001() {
    assert_eq!(
        run("<div\n  aria-hidden=\"\ttrue\n\"\n  hidden=until-found>x</div>"),
        []
    );
}

/// Expected values from the TS rule (`mlRuleTest`) on the same inputs. TS
/// `getAttrNode('aria-hidden')` compares the lower-cased query with the name as written,
/// so `ARIA-HIDDEN` is not found, while `getAttrValue('hidden')` lower-cases both sides.
#[test]
fn v6_no_aria_hidden_on_hidden_until_found_002() {
    assert_eq!(
        run(r#"<div ARIA-HIDDEN="true" hidden="until-found">x</div>"#),
        [brief(Severity::Error, 1, 6, MESSAGE, r#"ARIA-HIDDEN="true""#)]
    );
    assert_eq!(
        run(r#"<div aria-hidden="true" HIDDEN="until-found">x</div>"#),
        [brief(Severity::Error, 1, 6, MESSAGE, r#"aria-hidden="true""#)]
    );
}

/// Expected values from the TS rule (`mlRuleTest`) on the same input.
#[test]
fn v6_no_aria_hidden_on_hidden_until_found_003() {
    assert_eq!(
        run(r#"<p hidden="until-found" aria-hidden="true" aria-hidden="false">x</p>"#),
        [brief(Severity::Error, 1, 25, MESSAGE, r#"aria-hidden="true""#)]
    );
}

/// TS `[no-aria-hidden-on-hidden-until-found-013]`: a hidden that a spread may override is not judged, with a spread attribute of the syntax tree in place of the JSX that the TS test is written in
#[test]
fn v6_no_aria_hidden_on_hidden_until_found_004() {
    let rule_id = "no-aria-hidden-on-hidden-until-found";
    let config = serde_json::json!({ "rules": { rule_id: true } });
    let html = r#"<div aria-hidden="true" hidden="until-found"></div>"#;
    // The markup tells it: the element is judged
    let arena = crate::test_util::html_arena(html);
    assert_eq!(
        crate::test_util::lint_arena_brief(rule_id, &arena, config.clone()).len(),
        1
    );
    // A spread attribute that may set or override it: the element is not judged
    let mut arena = crate::test_util::html_arena(html);
    let el = crate::test_util::element_with_attr(&arena, "hidden", "until-found");
    crate::test_util::insert_spread_attr(&mut arena, el, 2);
    assert_eq!(crate::test_util::lint_arena_brief(rule_id, &arena, config), []);
}
