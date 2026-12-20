//! Tests for `input-list-references-datalist` rule.
//!
//! Test ID mapping (TS → Rust):
//!   input-list-references-datalist-001    → input_list_references_datalist_001
//!   input-list-references-datalist-002    → input_list_references_datalist_002
//!   input-list-references-datalist-003    → input_list_references_datalist_003
//!   input-list-references-datalist-004    → input_list_references_datalist_004
//!   input-list-references-datalist-010    → input_list_references_datalist_010
//!   input-list-references-datalist-005  → input_list_references_datalist_005
//!   input-list-references-datalist-006  → input_list_references_datalist_006
//!   input-list-references-datalist-007  → input_list_references_datalist_007
//!   input-list-references-datalist-008  → input_list_references_datalist_008
//!   input-list-references-datalist-009  → input_list_references_datalist_009
//!   input-list-references-datalist-015  → input_list_references_datalist_015
//!   input-list-references-datalist-016  → input_list_references_datalist_016
//!   input-list-references-datalist-011   — SKIPPED: needs the Vue parser (`:list` binding)
//!   v6_input_list_references_datalist_001  — Rust-only: a duplicated ID resolves to the first element in tree order
//!   v6_input_list_references_datalist_002  — Rust-only: the attribute node is looked up by its source name (`LIST` is not `list`)
//!   v6_input_list_references_datalist_003  — Rust-only: only `input` is checked
//!   v6_input_list_references_datalist_004  — Rust-only: an element pretended by a pretender is judged when it passes the attributes on (`inheritAttrs`), and skipped when it does not
//!   v6_input_list_references_datalist_005  — Rust-only: the target's element type is the one it pretends to be

use crate::test_util::{Brief, brief, lint_brief};
use crate::violation::Severity;

const MESSAGE: &str = "The \"list\" attribute of the \"input\" element must reference a \"datalist\" element";

fn run(html: &str) -> Vec<Brief> {
    run_with(html, serde_json::json!([]))
}

fn run_with(html: &str, pretenders: serde_json::Value) -> Vec<Brief> {
    lint_brief(
        "input-list-references-datalist",
        html,
        serde_json::json!({ "rules": { "input-list-references-datalist": true }, "pretenders": pretenders }),
    )
}

/// TS: `[input-list-references-datalist-001]` — list attribute references actual datalist element
#[test]
fn input_list_references_datalist_001() {
    const _ID: &str = "input-list-references-datalist-001";
    assert_eq!(
        run(r#"<input type="text" list="colors"><datalist id="colors"><option value="Red"></option></datalist>"#),
        []
    );
}

/// TS: `[input-list-references-datalist-002]` — no list attribute on input
#[test]
fn input_list_references_datalist_002() {
    const _ID: &str = "input-list-references-datalist-002";
    assert_eq!(run(r#"<input type="text">"#), []);
}

/// TS: `[input-list-references-datalist-003]` — list attribute on non-input element ignored
#[test]
fn input_list_references_datalist_003() {
    const _ID: &str = "input-list-references-datalist-003";
    assert_eq!(run(r#"<div list="anything">x</div>"#), []);
}

/// TS: `[input-list-references-datalist-004]` — missing target id is left to no-refer-to-non-existent-id
#[test]
fn input_list_references_datalist_004() {
    const _ID: &str = "input-list-references-datalist-004";
    assert_eq!(run(r#"<input type="text" list="missing">"#), []);
}

/// TS: `[input-list-references-datalist-005]` — list attribute references non-datalist element (following div)
#[test]
fn input_list_references_datalist_005() {
    const _ID: &str = "input-list-references-datalist-005";
    assert_eq!(
        run(r#"<input type="text" list="notdatalist"><div id="notdatalist">Not a datalist</div>"#),
        [brief(Severity::Error, 1, 26, MESSAGE, "notdatalist")]
    );
}

/// TS: `[input-list-references-datalist-006]` — list attribute references non-datalist element (preceding div)
#[test]
fn input_list_references_datalist_006() {
    const _ID: &str = "input-list-references-datalist-006";
    assert_eq!(
        run(r#"<div id="target-1">Not a datalist</div><input type="text" list="target-1">"#),
        [brief(Severity::Error, 1, 65, MESSAGE, "target-1")]
    );
}

/// TS: `[input-list-references-datalist-007]` — list attribute references span element
#[test]
fn input_list_references_datalist_007() {
    const _ID: &str = "input-list-references-datalist-007";
    assert_eq!(
        run(r#"<input type="text" list="target"><span id="target">not datalist</span>"#),
        [brief(Severity::Error, 1, 26, MESSAGE, "target")]
    );
}

/// TS: `[input-list-references-datalist-008]` — fires independently for each input sharing a non-datalist target
#[test]
fn input_list_references_datalist_008() {
    const _ID: &str = "input-list-references-datalist-008";
    assert_eq!(
        run(
            r#"<div id="notdatalist"></div><input type="text" list="notdatalist"><input type="text" list="notdatalist">"#
        ),
        [
            brief(Severity::Error, 1, 54, MESSAGE, "notdatalist"),
            brief(Severity::Error, 1, 92, MESSAGE, "notdatalist"),
        ]
    );
}

/// TS: `[input-list-references-datalist-009]` — list on input[type=hidden] still requires a datalist target
#[test]
fn input_list_references_datalist_009() {
    const _ID: &str = "input-list-references-datalist-009";
    assert_eq!(
        run(r#"<input type="hidden" list="notdatalist"><div id="notdatalist"></div>"#),
        [brief(Severity::Error, 1, 28, MESSAGE, "notdatalist")]
    );
}

/// TS: `[input-list-references-datalist-010]` — list on input[type=hidden] pointing at a datalist is accepted
#[test]
fn input_list_references_datalist_010() {
    const _ID: &str = "input-list-references-datalist-010";
    assert_eq!(
        run(r#"<input type="hidden" list="colors"><datalist id="colors"><option value="Red"></option></datalist>"#),
        []
    );
}

/// The first element with the ID in tree order is the target.
#[test]
fn v6_input_list_references_datalist_001() {
    assert_eq!(
        run(r#"<datalist id="x"></datalist><div id="x"></div><input list="x">"#),
        []
    );
    assert_eq!(
        run(r#"<div id="x"></div><datalist id="x"></datalist><input list="x">"#),
        [brief(Severity::Error, 1, 60, MESSAGE, "x")]
    );
}

/// `LIST` is the `list` attribute of an HTML element, as the DOM names it (TS
/// `getAttrNode()` asks `MLAttr#isNamedBy`, #4309).
#[test]
fn v6_input_list_references_datalist_002() {
    assert_eq!(
        run(r#"<div id="x"></div><input LIST="x">"#),
        [brief(Severity::Error, 1, 32, MESSAGE, "x")]
    );
}

/// Only `input` is checked.
#[test]
fn v6_input_list_references_datalist_003() {
    assert_eq!(
        run(r#"<div id="x"></div><select list="x"></select><textarea list="x"></textarea>"#),
        []
    );
}

/// A pretender that passes on the attributes (`inheritAttrs`) makes the element judged, with no `as` written, as TS
/// `[input-list-references-datalist-019]`; one that does not is not.
#[test]
fn v6_input_list_references_datalist_004() {
    assert_eq!(
        run_with(
            r#"<div id="d"></div><x-input list="d"></x-input>"#,
            serde_json::json!([{ "selector": "x-input", "as": { "element": "input", "inheritAttrs": true } }]),
        ),
        [brief(Severity::Error, 1, 34, MESSAGE, "d")]
    );
    assert_eq!(
        run_with(
            r#"<div id="d"></div><x-input list="d"></x-input>"#,
            serde_json::json!([{ "selector": "x-input", "as": "input" }]),
        ),
        []
    );
    assert_eq!(
        run(r#"<div id="d"></div><x-input as="input" list="d"></x-input>"#),
        [brief(Severity::Error, 1, 45, MESSAGE, "d")]
    );
}

/// The target is classified by what it pretends to be.
#[test]
fn v6_input_list_references_datalist_005() {
    assert_eq!(
        run_with(
            r#"<x-dl id="d"></x-dl><input list="d">"#,
            serde_json::json!([{ "selector": "x-dl", "as": { "element": "datalist", "inheritAttrs": true } }]),
        ),
        []
    );
}

/// TS: `[input-list-references-datalist-015]` a reference to a host whose shadow root has a reference target is
/// forwarded: not reported
#[test]
fn input_list_references_datalist_015() {
    const _ID: &str = "input-list-references-datalist-015";
    assert_eq!(
        run(
            r#"<input list="n"><x-a id="n"><template shadowrootmode="open" shadowrootreferencetarget="d"><datalist id="d"></datalist></template></x-a>"#
        ),
        []
    );
}

/// TS: `[input-list-references-datalist-016]` a reference to a host whose shadow root has no reference target is
/// still checked
#[test]
fn input_list_references_datalist_016() {
    const _ID: &str = "input-list-references-datalist-016";
    assert_eq!(
        run(
            r#"<input list="n"><x-a id="n"><template shadowrootmode="open"><datalist id="d"></datalist></template></x-a>"#
        ),
        [brief(Severity::Error, 1, 14, MESSAGE, "n")]
    );
}
