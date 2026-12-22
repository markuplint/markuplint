//! Tests for `no-content-after-body` rule.
//!
//! Test ID mapping (TS → Rust):
//!   no-content-after-body-001  → no_content_after_body_001
//!   no-content-after-body-002  → no_content_after_body_002
//!   no-content-after-body-003    → no_content_after_body_003
//!   no-content-after-body-004    → no_content_after_body_004
//!   no-content-after-body-005    → no_content_after_body_005
//!   no-content-after-body-008    → no_content_after_body_008
//!   no-content-after-body-009    → no_content_after_body_009
//!   no-content-after-body-010    → no_content_after_body_010
//!   no-content-after-body-011    → no_content_after_body_011
//!   no-content-after-body-012    → no_content_after_body_012
//!   no-content-after-body-013    → no_content_after_body_013
//!   no-content-after-body-014    → no_content_after_body_014
//!   no-content-after-body-015    → no_content_after_body_015
//!   no-content-after-body-016    → no_content_after_body_016
//!   no-content-after-body-017    → no_content_after_body_017
//!   no-content-after-body-018    → no_content_after_body_018
//!   no-content-after-body-019    → no_content_after_body_019
//!   no-content-after-body-020    → no_content_after_body_020
//!   v6_no_content_after_body_001  — Rust-only: elements after `</body>` and after `</html>` are reported, a comment is not
//!   v6_no_content_after_body_002  — Rust-only: a text of the tree builder that `</body>` splits is reported from the end tag on
//!   v6_no_content_after_body_003  — Rust-only: the whitespace around `</html>` after `</body>` is not content

use crate::test_util::{Brief, brief, lint_brief};
use crate::violation::Severity;

const RULE: &str = "no-content-after-body";
const MESSAGE: &str = "Content after the end tag of the \"body\" element is not allowed";
const MESSAGE_HTML: &str = "Content after the end tag of the \"html\" element is not allowed";

fn run(html: &str) -> Vec<Brief> {
    lint_brief(RULE, html, serde_json::json!({ "rules": { RULE: true } }))
}

/// TS: `[no-content-after-body-001]` a start tag after the body end tag
#[test]
fn no_content_after_body_001() {
    const _ID: &str = "no-content-after-body-001";
    assert_eq!(
        run("<!doctype html>\n<body>\n</body>\n<p>stray paragraph</p>\n"),
        [brief(Severity::Error, 4, 1, MESSAGE, "<p>")]
    );
}

/// TS: `[no-content-after-body-002]` non-whitespace text after the body end tag
#[test]
fn no_content_after_body_002() {
    const _ID: &str = "no-content-after-body-002";
    assert_eq!(
        run("<!doctype html>\n<body></body>text\n"),
        [brief(Severity::Error, 2, 14, MESSAGE, "text\n")]
    );
}

/// TS: `[no-content-after-body-003]` trailing whitespace after the body end tag is allowed
#[test]
fn no_content_after_body_003() {
    const _ID: &str = "no-content-after-body-003";
    assert_eq!(run("<!doctype html>\n<body></body>\n\n"), []);
}

/// TS: `[no-content-after-body-004]` no explicit body end tag
#[test]
fn no_content_after_body_004() {
    const _ID: &str = "no-content-after-body-004";
    assert_eq!(run("<!doctype html>\n<body><p>only paragraph</p>"), []);
}

/// TS: `[no-content-after-body-005]` content nested inside the body element
#[test]
fn no_content_after_body_005() {
    const _ID: &str = "no-content-after-body-005";
    assert_eq!(run("<!doctype html>\n<body><p>inside body</p></body>"), []);
}

/// Expected values from the TS rule (`mlRuleTest`) on the same input.
#[test]
fn v6_no_content_after_body_001() {
    assert_eq!(
        run("<!doctype html>\n<body>\n</body>\nb<div>x</div>\n<!-- c -->\n</html>\n<span>y</span>"),
        [
            brief(Severity::Error, 3, 8, MESSAGE, "\nb"),
            brief(Severity::Error, 4, 2, MESSAGE, "<div>"),
            brief(Severity::Error, 7, 1, MESSAGE, "<span>"),
        ]
    );
}

/// The tree builder makes one text node of `a</body>b`; the end tag splits it. Expected values from the TS rule
/// (`mlRuleTest`) on the same input.
#[test]
fn v6_no_content_after_body_002() {
    assert_eq!(
        run("<!doctype html>\n<body>a</body>b"),
        [brief(Severity::Error, 2, 15, MESSAGE, "b")]
    );
}

/// A document whose `<body>` ends with an element: the whitespace text after `</body>` spans
/// `</html>`, which the parser consumed. TS (`mlRuleTest`) reports nothing either.
#[test]
fn v6_no_content_after_body_003() {
    assert_eq!(run("<!doctype html>\n<html>\n<body>\n<p>x</p></body>\n</html>\n"), []);
}

/// TS: `[no-content-after-body-008]` the first of two end tags of `body` closes it, so the text between them is after it
#[test]
fn no_content_after_body_008() {
    const _ID: &str = "no-content-after-body-008";
    assert_eq!(
        run("<!doctype html><html><head></head><body><p>x</p></body>y</body></html>"),
        [brief(Severity::Error, 1, 56, MESSAGE, "y")]
    );
}

/// TS: `[no-content-after-body-009]` the end tag of `html` closes `body` when it comes first, and a later end tag of `body` does not
#[test]
fn no_content_after_body_009() {
    const _ID: &str = "no-content-after-body-009";
    assert_eq!(
        run("<!doctype html><html><head></head><body><p>x</p></html></body><p>z</p>"),
        [brief(Severity::Error, 1, 63, MESSAGE_HTML, "<p>")]
    );
}

/// TS: `[no-content-after-body-010]` content after the end tag of `html` that closed `body` is reported
#[test]
fn no_content_after_body_010() {
    const _ID: &str = "no-content-after-body-010";
    assert_eq!(
        run("<!doctype html><html><head></head><body><p>x</p></html><p>z</p>"),
        [brief(Severity::Error, 1, 56, MESSAGE_HTML, "<p>")]
    );
}

/// TS: `[no-content-after-body-011]` the end tag of `html` closes `body` whose start tag is omitted
#[test]
fn no_content_after_body_011() {
    const _ID: &str = "no-content-after-body-011";
    assert_eq!(
        run("<!doctype html><title>t</title><p>x</p></html><p>z</p>"),
        [brief(Severity::Error, 1, 47, MESSAGE_HTML, "<p>")]
    );
}

/// TS: `[no-content-after-body-012]` trailing whitespace after the end tag of `html` that closed `body` is allowed
#[test]
fn no_content_after_body_012() {
    const _ID: &str = "no-content-after-body-012";
    assert_eq!(run("<!doctype html><html><head></head><body><p>x</p></html>\n  "), []);
}

/// TS: `[no-content-after-body-013]` the message names `html` in Japanese with locale ja
#[test]
fn no_content_after_body_013() {
    const _ID: &str = "no-content-after-body-013";
    assert_eq!(
        lint_brief(
            RULE,
            "<!doctype html><html><head></head><body><p>x</p></html><p>z</p>",
            serde_json::json!({ "rules": { RULE: true }, "ruleCommonSettings": { "locale": "ja" } }),
        ),
        [brief(
            Severity::Error,
            1,
            56,
            "「html」要素の終了タグの後にコンテンツを置くことはできません",
            "<p>"
        )]
    );
}

/// TS: `[no-content-after-body-014]` a reference to U+0020 after the end tag of body is white space
#[test]
fn no_content_after_body_014() {
    const _ID: &str = "no-content-after-body-014";
    assert_eq!(run("<html><body></body>&#32;</html>"), []);
}

/// TS: `[no-content-after-body-015]` U+00A0 after the end tag of body is a character, not ASCII white space
#[test]
fn no_content_after_body_015() {
    const _ID: &str = "no-content-after-body-015";
    for content in ["\u{a0}", "&nbsp;"] {
        assert_eq!(
            run(&format!("<html><body></body>{content}</html>")),
            [brief(Severity::Error, 1, 20, MESSAGE, content)],
            "{content}"
        );
    }
}

/// TS: `[no-content-after-body-016]` text after an orphaned end tag after the end of body
#[test]
fn no_content_after_body_016() {
    const _ID: &str = "no-content-after-body-016";
    assert_eq!(
        run("<!doctype html><html><body><p>a</p></body>b</expected>c<div>x</div></html>"),
        [
            brief(Severity::Error, 1, 43, MESSAGE, "b"),
            brief(Severity::Error, 1, 55, MESSAGE, "c"),
            brief(Severity::Error, 1, 56, MESSAGE, "<div>"),
        ]
    );
}

/// TS: `[no-content-after-body-017]` content in an element that is still open at the end of body
#[test]
fn no_content_after_body_017() {
    const _ID: &str = "no-content-after-body-017";
    assert_eq!(
        run("<!doctype html><body><div></body><p>x</p>"),
        [brief(Severity::Error, 1, 34, MESSAGE, "<p>")]
    );
    assert_eq!(
        run("<!doctype html><body><div></html><p>z</p>"),
        [brief(Severity::Error, 1, 34, MESSAGE_HTML, "<p>")]
    );
}

/// TS: `[no-content-after-body-018]` an element still open at the end of body with nothing after the end
#[test]
fn no_content_after_body_018() {
    const _ID: &str = "no-content-after-body-018";
    assert_eq!(run("<!doctype html><body><div><p>x</p></body>"), []);
}

/// TS: `[no-content-after-body-019]` content in an element that the parser makes again after the end of body
#[test]
fn no_content_after_body_019() {
    const _ID: &str = "no-content-after-body-019";
    assert_eq!(
        run("<!doctype html><body><p><b>x</p></body>y"),
        [brief(Severity::Error, 1, 40, MESSAGE, "y")]
    );
}

/// TS: `[no-content-after-body-020]` a `</body>` that the parser ignores closes nothing
#[test]
fn no_content_after_body_020() {
    const _ID: &str = "no-content-after-body-020";
    for code in [
        "<!doctype html><body><template><div></body><p>x</p></div></template></body>",
        "<!doctype html><body><table><tr><td>a</body><p>x</p></td></tr></table></body>",
    ] {
        assert_eq!(run(code), [], "{code}");
    }
}
