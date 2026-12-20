//! Tests for `usemap-references-map` rule.
//!
//! Test ID mapping (TS → Rust):
//!   usemap-references-map-001    → usemap_references_map_001
//!   usemap-references-map-002    → usemap_references_map_002
//!   usemap-references-map-003    — SKIPPED: needs the Mustache parser (`{{mapRef}}` dynamic value)
//!   usemap-references-map-004  → usemap_references_map_004
//!   usemap-references-map-005  → usemap_references_map_005
//!   usemap-references-map-006  → usemap_references_map_006
//!   usemap-references-map-007  → usemap_references_map_007
//!   usemap-references-map-008  → usemap_references_map_008
//!   usemap-references-map-009  → usemap_references_map_009
//!   usemap-references-map-010    — SKIPPED: needs the Mustache parser (`{{x}}` dynamic value)
//!   usemap-references-map-011  → usemap_references_map_011
//!   usemap-references-map-012  → usemap_references_map_012
//!   v6_usemap_references_map_001  — Rust-only: a value that is not a hash-name reference is not checked
//!   v6_usemap_references_map_002  — Rust-only: an img pretended by a pretender is judged when it passes the attributes on (`inheritAttrs`), and skipped when it does not
//!   v6_usemap_references_map_003  — Rust-only: a pretended map is found by the `name` it carries
//!   v6_usemap_references_map_004  — Rust-only: `usemap` and `name` are looked up as the DOM names them
//!   v6_usemap_references_map_005  — Rust-only: the name comparison is case-sensitive, and any map with the name resolves
//!
//! The Rust-only tests lint a whole document (TS `parserOptions.documentMode: 'document'`): the document of a file that
//! is a part of a page is not checked.

use crate::test_util::{Brief, brief, document_arena, lint_arena_brief, lint_brief};
use crate::violation::Severity;

const MESSAGE: &str =
    "The \"usemap\" attribute of the \"img\" element must be a valid hash-name reference to a \"map\" element";

/// Lints `html` as the whole document.
fn run(html: &str) -> Vec<Brief> {
    run_with(html, serde_json::json!([]))
}

fn run_with(html: &str, pretenders: serde_json::Value) -> Vec<Brief> {
    lint_arena_brief(
        "usemap-references-map",
        &document_arena(html),
        serde_json::json!({ "rules": { "usemap-references-map": true }, "pretenders": pretenders }),
    )
}

/// Lints `html` as the HTML parser decides it, as the TS specs do: without a document type and an `html` element,
/// it is a part of a page.
fn run_auto(html: &str) -> Vec<Brief> {
    lint_brief(
        "usemap-references-map",
        html,
        serde_json::json!({ "rules": { "usemap-references-map": true } }),
    )
}

/// TS: `[usemap-references-map-001]` — resolves to a map element
#[test]
fn usemap_references_map_001() {
    const _ID: &str = "usemap-references-map-001";
    assert_eq!(
        run_auto(r##"<img src="shapes.png" alt="" usemap="#shapes"><map name="shapes"></map>"##),
        []
    );
}

/// TS: `[usemap-references-map-002]` — no usemap attribute
#[test]
fn usemap_references_map_002() {
    const _ID: &str = "usemap-references-map-002";
    assert_eq!(run_auto(r#"<img src="shapes.png" alt="">"#), []);
}

/// TS: `[usemap-references-map-004]` — no map element in the document
#[test]
fn usemap_references_map_004() {
    const _ID: &str = "usemap-references-map-004";
    assert_eq!(run_auto(r##"<img src="shapes.png" alt="" usemap="#nonexistent">"##), []);
    // The same as the whole document
    assert_eq!(
        run(r##"<img src="shapes.png" alt="" usemap="#nonexistent">"##),
        [brief(Severity::Error, 1, 38, MESSAGE, "#nonexistent")]
    );
}

/// TS: `[usemap-references-map-005]` — map element exists but with a different name
#[test]
fn usemap_references_map_005() {
    const _ID: &str = "usemap-references-map-005";
    assert_eq!(
        run_auto(r##"<img src="shapes.png" alt="" usemap="#shapes"><map name="other-shapes"></map>"##).len(),
        0
    );
    // The same as the whole document
    assert_eq!(
        run(r##"<img src="shapes.png" alt="" usemap="#shapes"><map name="other-shapes"></map>"##).len(),
        1
    );
}

/// TS: `[usemap-references-map-006]` — the reference resolves only via id, not name
#[test]
fn usemap_references_map_006() {
    const _ID: &str = "usemap-references-map-006";
    assert_eq!(
        run_auto(r##"<img src="shapes.png" alt="" usemap="#shapes"><map id="shapes"></map>"##).len(),
        0
    );
    // The same as the whole document
    assert_eq!(
        run(r##"<img src="shapes.png" alt="" usemap="#shapes"><map id="shapes"></map>"##).len(),
        1
    );
}

/// TS: `[usemap-references-map-007]` the map is looked for in the tree of the image
#[test]
fn usemap_references_map_007() {
    const _ID: &str = "usemap-references-map-007";
    assert_eq!(
        run_auto(r##"<template><img src="a.png" alt="" usemap="#m"><map name="m"></map></template>"##),
        []
    );
}

/// TS: `[usemap-references-map-008]` a map in another tree is not the target: the content of a `template` element is
/// a tree of its own, which is checked in a part of a page as well
#[test]
fn usemap_references_map_008() {
    const _ID: &str = "usemap-references-map-008";
    assert_eq!(
        run_auto(r##"<map name="m"></map><template><img src="a.png" alt="" usemap="#m"></template>"##),
        [brief(Severity::Error, 1, 63, MESSAGE, "#m")]
    );
}

/// TS: `[usemap-references-map-009]` the name is compared after the character references are resolved
#[test]
fn usemap_references_map_009() {
    const _ID: &str = "usemap-references-map-009";
    assert_eq!(
        run_auto(r##"<img src="a.png" alt="" usemap="#&#109;"><map name="m"></map>"##),
        []
    );
}

/// TS: `[usemap-references-map-011]` the message is in Japanese with locale ja
#[test]
fn usemap_references_map_011() {
    const _ID: &str = "usemap-references-map-011";
    assert_eq!(
        lint_brief(
            "usemap-references-map",
            r##"<img usemap="#x" src="a.png" alt="">"##,
            serde_json::json!({ "rules": { "usemap-references-map": true }, "ruleCommonSettings": { "locale": "ja" } }),
        ),
        []
    );
}

/// TS: `[usemap-references-map-012]` a file that is a part of a page may be completed by a file that has the map
#[test]
fn usemap_references_map_012() {
    const _ID: &str = "usemap-references-map-012";
    let page = r##"<!doctype html><html><head><title>t</title></head><body><img src="a.png" alt="" usemap="#m"></body></html>"##;
    assert_eq!(run_auto(page), [brief(Severity::Error, 1, 89, MESSAGE, "#m")]);
    assert_eq!(run_auto(r##"<img src="a.png" alt="" usemap="#m">"##), []);
}

/// A value without `#`, or `#` alone, is not a hash-name reference and is left alone.
#[test]
fn v6_usemap_references_map_001() {
    assert_eq!(run(r#"<img src="a.png" alt="" usemap="shapes">"#), []);
    assert_eq!(run(r##"<img src="a.png" alt="" usemap="#">"##), []);
}

/// An img pretended by a pretender with `inheritAttrs` is judged with no `as` written, as TS `[usemap-references-map-014]`
/// pins; one that does not pass the attributes on is skipped.
#[test]
fn v6_usemap_references_map_002() {
    assert_eq!(
        run_with(
            r##"<x-img usemap="#a"></x-img>"##,
            serde_json::json!([{ "selector": "x-img", "as": { "element": "img", "inheritAttrs": true } }]),
        ),
        [brief(Severity::Error, 1, 16, MESSAGE, "#a")]
    );
    assert_eq!(
        run_with(
            r##"<x-img usemap="#a"></x-img>"##,
            serde_json::json!([{ "selector": "x-img", "as": "img" }]),
        ),
        []
    );
    assert_eq!(
        run(r##"<x-img as="img" usemap="#a"></x-img>"##),
        [brief(Severity::Error, 1, 25, MESSAGE, "#a")]
    );
}

/// A pretended map resolves through the `name` it carries; a bare-name pretender has no
/// attributes, so it carries none.
#[test]
fn v6_usemap_references_map_003() {
    assert_eq!(
        run_with(
            r##"<img usemap="#a"><x-map name="a"></x-map>"##,
            serde_json::json!([{ "selector": "x-map", "as": { "element": "map", "inheritAttrs": true } }]),
        ),
        []
    );
    assert_eq!(
        run_with(
            r##"<img usemap="#a"><x-map name="a"></x-map>"##,
            serde_json::json!([{ "selector": "x-map", "as": "map" }]),
        ),
        [brief(Severity::Error, 1, 14, MESSAGE, "#a")]
    );
}

/// `USEMAP` and `NAME` are the `usemap` and `name` attributes of an HTML element, as the DOM
/// names them (TS `getAttrNode()` asks `MLAttr#isNamedBy`, #4309).
#[test]
fn v6_usemap_references_map_004() {
    assert_eq!(
        run(r##"<img USEMAP="#a">"##),
        [brief(Severity::Error, 1, 14, MESSAGE, "#a")]
    );
    assert_eq!(run(r##"<img usemap="#a"><map NAME="a"></map>"##), []);
}

/// The name is compared case-sensitively, against every map in the document.
#[test]
fn v6_usemap_references_map_005() {
    assert_eq!(
        run(r##"<img usemap="#Shapes"><map name="shapes"></map>"##),
        [brief(Severity::Error, 1, 14, MESSAGE, "#Shapes")]
    );
    assert_eq!(
        run(r##"<img usemap="#a"><map name="b"></map><map name="a"></map>"##),
        []
    );
}
