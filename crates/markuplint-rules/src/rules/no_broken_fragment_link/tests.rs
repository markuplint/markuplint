//! Tests for `no-broken-fragment-link` rule.
//!
//! The Rust-only tests lint a whole document (TS `parserOptions.documentMode: 'document'`): a file that is a part
//! of a page is not checked.
//!
//! Test ID mapping (TS → Rust):
//!   no-broken-fragment-link-001    → no_broken_fragment_link_001
//!   no-broken-fragment-link-002    → no_broken_fragment_link_002
//!   no-broken-fragment-link-003    → no_broken_fragment_link_003
//!   no-broken-fragment-link-004    → no_broken_fragment_link_004
//!                                             (its six JSX-parser assertions are SKIPPED:
//!                                             JSX parser not available in Rust)
//!   no-broken-fragment-link-005      — SKIP: PHP parser (preprocessor block) not available in Rust
//!   no-broken-fragment-link-006      — SKIP: PHP parser not available in Rust; the same
//!                                             markup through the HTML parser is v6_no_broken_fragment_link_002
//!   no-broken-fragment-link-007 → no_broken_fragment_link_007 (the MLAST of the JSX parser)
//!   no-broken-fragment-link-008 → no_broken_fragment_link_008 (the MLAST of the JSX parser)
//!   no-broken-fragment-link-009 → no_broken_fragment_link_009
//!   v6_no_broken_fragment_link_001  — Rust-only: the `href` is entity-decoded, as the ID is
//!   v6_no_broken_fragment_link_002  — Rust-only: percent-decoded fragments against entity-decoded IDs
//!   v6_no_broken_fragment_link_003  — Rust-only: a fragment that does not percent-decode is compared as written
//!   v6_no_broken_fragment_link_004  — Rust-only: `top` in any case, also percent-encoded, is the top of the document
//!   v6_no_broken_fragment_link_005  — Rust-only: only `a[href]` and `area[href]`; attribute names are case-sensitive
//!   v6_no_broken_fragment_link_006  — Rust-only: `fragmentRefersNameAttr` lets a `name` satisfy the link
//!   v6_no_broken_fragment_link_007  — Rust-only: a pretender is checked by the attributes of what it pretends to be
//!   v6_no_broken_fragment_link_008  — Rust-only: the fragment ends at a line terminator
//!   v6_no_broken_fragment_link_009  — Rust-only: numeric references in IDs; non-ASCII fragments
//!   v6_no_broken_fragment_link_010  — Rust-only: only an attribute named exactly `id` counts, the first of duplicates

use crate::test_util::{Brief, brief, document_arena, lint_arena_brief, lint_brief};
use crate::violation::Severity;

/// Lints `html` as the whole document.
fn run(html: &str) -> Vec<Brief> {
    run_with(
        html,
        serde_json::json!({ "rules": { "no-broken-fragment-link": true } }),
    )
}

fn run_with(html: &str, config: serde_json::Value) -> Vec<Brief> {
    lint_arena_brief("no-broken-fragment-link", &document_arena(html), config)
}

/// Lints `html` as the HTML parser decides it (a part of a page without a document type and an `html` element), as
/// the TS specs do.
fn run_auto(html: &str) -> Vec<Brief> {
    lint_brief(
        "no-broken-fragment-link",
        html,
        serde_json::json!({ "rules": { "no-broken-fragment-link": true } }),
    )
}

/// TS: `[no-broken-fragment-link-001]` the target of a link is an id of the document, not one in the content of a
/// template (a part of a page, which is not checked)
#[test]
fn no_broken_fragment_link_001() {
    const _ID: &str = "no-broken-fragment-link-001";
    assert_eq!(
        run_auto(r##"<a href="#x"></a><template><div id="x"></div></template>"##),
        []
    );
    // The same as the whole document
    assert_eq!(
        run(r##"<a href="#x"></a><template><div id="x"></div></template>"##),
        [missing(1, 10, "x", "#x")]
    );
}

/// TS: `[no-broken-fragment-link-002]` a link in the content of a template is checked against the ids of the document
#[test]
fn no_broken_fragment_link_002() {
    const _ID: &str = "no-broken-fragment-link-002";
    assert_eq!(
        run_auto(r##"<div id="x"></div><template><a href="#x"></a></template>"##),
        []
    );
    assert_eq!(run(r##"<div id="x"></div><template><a href="#x"></a></template>"##), []);
}

/// TS: `[no-broken-fragment-link-003]` a link in the content of a template to a missing id (a part of a page, which
/// is not checked)
#[test]
fn no_broken_fragment_link_003() {
    const _ID: &str = "no-broken-fragment-link-003";
    assert_eq!(run_auto(r##"<template><a href="#x"></a></template>"##), []);
    // The same as the whole document
    assert_eq!(
        run(r##"<template><a href="#x"></a></template>"##),
        [missing(1, 20, "x", "#x")]
    );
}

/// TS: `[no-broken-fragment-link-009]` a file that is a part of a page may be completed by a file that has the target
#[test]
fn no_broken_fragment_link_009() {
    const _ID: &str = "no-broken-fragment-link-009";
    let page = r##"<!doctype html><html><head><title>t</title></head><body><a href="#main">a</a></body></html>"##;
    assert_eq!(run_auto(page), [missing(1, 66, "main", "#main")]);
    assert_eq!(run_auto(r##"<a href="#main">a</a>"##), []);
}

/// TS: `[no-broken-fragment-link-008]` an id that the framework does not output is not an id. The MLAST is a part of
/// a page, as the JSX parser sends `<><div id={null}></div><a href="#x"></a></>`.
#[test]
fn no_broken_fragment_link_008() {
    const _ID: &str = "no-broken-fragment-link-008";
    let mlast = crate::test_util::mlast_element("a", &[("href", "#x", serde_json::json!({}))], &serde_json::json!({}));
    assert_eq!(
        crate::test_util::lint_mlast_brief(
            "no-broken-fragment-link",
            &mlast,
            serde_json::json!({ "rules": { "no-broken-fragment-link": true } }),
        ),
        []
    );
}

fn missing(line: u32, col: u32, id: &str, raw: &str) -> Brief {
    brief(Severity::Warning, line, col, &format!("Missing \"{id}\" ID"), raw)
}

/// TS: `[no-broken-fragment-link-004]` fragment (its HTML-parser assertions)
#[test]
fn no_broken_fragment_link_004() {
    const _ID: &str = "no-broken-fragment-link-004";
    assert_eq!(run_auto(r##"<a href="#foo"></a>"##), []);
    assert_eq!(run_auto(r##"<a href="#"></a>"##), []);
    assert_eq!(run_auto(r##"<a href="#top"></a>"##), []);
    assert_eq!(run_auto(r##"<a href="#TOP"></a>"##), []);
    // `encodeURI('あいうえお')`
    assert_eq!(
        run_auto(r##"<a href="#%E3%81%82%E3%81%84%E3%81%86%E3%81%88%E3%81%8A"></a><div id="あいうえお"></div>"##),
        []
    );
    // The same as the whole document
    assert_eq!(run(r##"<a href="#foo"></a>"##), [missing(1, 10, "foo", "#foo")]);
    assert_eq!(run(r##"<a href="#"></a>"##), []);
    assert_eq!(run(r##"<a href="#top"></a>"##), []);
    assert_eq!(run(r##"<a href="#TOP"></a>"##), []);
}

/// The value of the `href` is the one the DOM has, as the id is. Expected values from the TS rule on the same input.
#[test]
fn v6_no_broken_fragment_link_001() {
    assert_eq!(run(r##"<a href="#a&amp;b"></a><p id="a&amp;b"></p>"##), []);
    assert_eq!(
        run(r##"<a href="#a&amp;b"></a><p id="a&amp;amp;b"></p>"##),
        [missing(1, 10, "a&b", "#a&amp;b")]
    );
}

/// The markup of TS `[no-broken-fragment-link-006]`, which TS also passes with
/// its HTML parser.
#[test]
fn v6_no_broken_fragment_link_002() {
    let html = "
\t\t\t\t\t\t<a href=\"#apple%3Aorange\">apple:orange</a>
\t\t\t\t\t\t<p id=\"apple:orange\">apple:orange</p>

\t\t\t\t\t\t<a href=\"#apple%26orange\">apple&amp;orange</a>
\t\t\t\t\t\t<p id=\"apple&amp;orange\">apple&amp;orange</p>

\t\t\t\t\t\t<a href=\"#apple%26lemon\">apple&amp;lemon</a>
\t\t\t\t\t\t<p id=\"apple&lemon\">apple&amp;lemon</p>
\t\t\t\t\t";
    assert_eq!(run(html), []);
}

/// Expected values from the TS rule on the same input.
#[test]
fn v6_no_broken_fragment_link_003() {
    assert_eq!(
        run(r##"<a href="#foo%"></a><div id="foo%"></div><a href="#bar%"></a>"##),
        [missing(1, 51, "bar%", "#bar%")]
    );
}

/// Expected values from the TS rule on the same input.
#[test]
fn v6_no_broken_fragment_link_004() {
    assert_eq!(
        run(r##"<a href="#Top"></a><a href="#%74op"></a><a href="#%"></a>"##),
        [missing(1, 50, "%", "#%")]
    );
}

/// Expected values from the TS rule on the same input.
#[test]
fn v6_no_broken_fragment_link_005() {
    assert_eq!(
        run(r##"<map name="m"><area href="#x"></map><link href="#y"><a>z</a><A HREF="#w"></A>"##),
        [missing(1, 27, "x", "#x")]
    );
}

/// Expected values from the TS rule on the same input.
#[test]
fn v6_no_broken_fragment_link_006() {
    let html = r##"<a href="#foo"></a><input name="foo">"##;
    assert_eq!(run(html), [missing(1, 10, "foo", "#foo")]);
    assert_eq!(
        run_with(
            html,
            serde_json::json!({ "rules": { "no-broken-fragment-link": {
                "options": { "fragmentRefersNameAttr": true }
            } } })
        ),
        []
    );
}

/// A pretender built from a bare element name has no attributes of its own; one that
/// inherits them has the `href`. Expected values from the TS rule on the same input.
#[test]
fn v6_no_broken_fragment_link_007() {
    let html = r##"<x-link href="#foo"></x-link>"##;
    let config = |pretend_as: serde_json::Value| {
        serde_json::json!({
            "rules": { "no-broken-fragment-link": true },
            "pretenders": [{ "selector": "x-link", "as": pretend_as }],
        })
    };
    assert_eq!(run_with(html, config(serde_json::json!("a"))), []);
    assert_eq!(
        run_with(
            html,
            config(serde_json::json!({ "element": "a", "inheritAttrs": true }))
        ),
        [missing(1, 15, "foo", "#foo")]
    );
}

/// Expected values from the TS rule on the same input.
#[test]
fn v6_no_broken_fragment_link_008() {
    assert_eq!(
        run("<a href=\"#\nfoo\"></a><a href=\"#foo\nbar\"></a>"),
        [missing(2, 19, "foo", "#foo\nbar")]
    );
}

/// Expected values from the TS rule on the same input.
#[test]
fn v6_no_broken_fragment_link_009() {
    assert_eq!(
        run(r##"<a href="#&#x41;"></a><div id="A"></div><a href="#B"></a><div id="&#66;"></div>"##),
        []
    );
    assert_eq!(
        run(r##"<a href="#%E3%81%82"></a><div id="あ"></div><a href="#い"></a><div id="&#x3044;"></div>"##),
        []
    );
}

/// Expected values from the TS rule on the same input.
#[test]
fn v6_no_broken_fragment_link_010() {
    assert_eq!(
        run(r##"<a href="#x"></a><div ID="x"></div><div id="y" id="z"></div><a href="#z"></a>"##),
        [missing(1, 10, "x", "#x"), missing(1, 70, "z", "#z")]
    );
}

/// TS: `[no-broken-fragment-link-007]` the id that is a literal is the id the element
/// has, a character reference of it is not decoded. The MLAST is what the JSX parser sends for
/// `<><div id={"a&amp;b"}></div><a href={"#a&amp;b"}></a></>`: an expression value.
#[test]
fn no_broken_fragment_link_007() {
    const _ID: &str = "no-broken-fragment-link-007";
    let violations_of = |href: &str| {
        let expression = serde_json::json!({ "isExpressionValue": true });
        // The whole document, so that the second assertion has a link to check
        let document = serde_json::json!({ "isFragment": false });
        let mut mlast: serde_json::Value = serde_json::from_str(&crate::test_util::mlast_element(
            "div",
            &[("id", "a&amp;b", expression.clone())],
            &document,
        ))
        .unwrap();
        let second: serde_json::Value = serde_json::from_str(&crate::test_util::mlast_element(
            "a",
            &[("href", href, expression)],
            &document,
        ))
        .unwrap();
        let mut a = second["nodeList"][0].clone();
        a["uuid"] = serde_json::json!("el2");
        mlast["nodeList"].as_array_mut().unwrap().push(a);
        crate::test_util::lint_mlast_brief(
            "no-broken-fragment-link",
            &mlast.to_string(),
            serde_json::json!({ "rules": { "no-broken-fragment-link": true } }),
        )
    };
    assert_eq!(violations_of("#a&amp;b"), []);
    // The id is not decoded, so the decoded spelling is not it
    assert_eq!(violations_of("#a&b").len(), 1);
}
