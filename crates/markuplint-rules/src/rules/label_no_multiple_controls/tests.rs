//! Tests for `label-no-multiple-controls` rule.
//!
//! Test ID mapping (TS → Rust):
//!   label-no-multiple-controls-001  → label_no_multiple_controls_001
//!   label-no-multiple-controls-002  → label_no_multiple_controls_002
//!   label-no-multiple-controls-003  → label_no_multiple_controls_003
//!   label-no-multiple-controls-007  → label_no_multiple_controls_007
//!   label-no-multiple-controls-010  → label_no_multiple_controls_010
//!   label-no-multiple-controls-011  → label_no_multiple_controls_011
//!   label-no-multiple-controls-012  → label_no_multiple_controls_012
//!   label-no-multiple-controls-004  → label_no_multiple_controls_004
//!   label-no-multiple-controls-005  → label_no_multiple_controls_005
//!   label-no-multiple-controls-006  → label_no_multiple_controls_006
//!   label-no-multiple-controls-008  → label_no_multiple_controls_008
//!   label-no-multiple-controls-009  → label_no_multiple_controls_009
//!   label-no-multiple-controls-019  → label_no_multiple_controls_019
//!   label-no-multiple-controls-013  — SKIPPED: needs the Vue parser (`:for` binding)
//!   label-no-multiple-controls-014  — SKIPPED: needs the JSX parser (unresolved `<Label>` pretender);
//!                                             the HTML equivalent is v6_label_no_multiple_controls_001
//!   v6_label_no_multiple_controls_001  — Rust-only: a label pretended by a pretender is judged when it passes the attributes on, and skipped when it does not
//!   v6_label_no_multiple_controls_002  — Rust-only: a pretended descendant counts as the control it pretends to be
//!   v6_label_no_multiple_controls_003  — Rust-only: every descendant counts, not only children; every control type counts
//!   v6_label_no_multiple_controls_004  — Rust-only: a `for` naming the label itself is not an external control
//!   v6_label_no_multiple_controls_005  — Rust-only: an `<input type=hidden>` target is not labelable, but a hidden descendant still counts
//!   v6_label_no_multiple_controls_006  — Rust-only: the attribute node is looked up by its source name (`FOR` is not `for`)
//!   v6_label_no_multiple_controls_007  — Rust-only: TS `[label-no-multiple-controls-024]` with a custom element for the component

use crate::test_util::{Brief, brief, lint_brief};
use crate::violation::Severity;

const AT_MOST_ONE: &str = "The \"label\" element may contain at most one form-control descendant (button, input, meter, output, progress, select, or textarea)";
const EXTERNAL: &str = "The \"label\" element must not contain a form-control descendant when the \"for\" attribute references an external labelable element";

fn run(html: &str) -> Vec<Brief> {
    run_with(html, serde_json::json!([]))
}

fn run_with(html: &str, pretenders: serde_json::Value) -> Vec<Brief> {
    lint_brief(
        "label-no-multiple-controls",
        html,
        serde_json::json!({ "rules": { "label-no-multiple-controls": true }, "pretenders": pretenders }),
    )
}

/// TS: `[label-no-multiple-controls-001]` — empty label
#[test]
fn label_no_multiple_controls_001() {
    const _ID: &str = "label-no-multiple-controls-001";
    assert_eq!(run("<label>Name</label>").len(), 0);
}

/// TS: `[label-no-multiple-controls-002]` — one input
#[test]
fn label_no_multiple_controls_002() {
    const _ID: &str = "label-no-multiple-controls-002";
    assert_eq!(run(r#"<label>Name <input type="text"></label>"#).len(), 0);
}

/// TS: `[label-no-multiple-controls-003]` — meter alone
#[test]
fn label_no_multiple_controls_003() {
    const _ID: &str = "label-no-multiple-controls-003";
    assert_eq!(
        run(r#"<label>Score <meter value="3" max="10">3</meter></label>"#).len(),
        0
    );
}

/// TS: `[label-no-multiple-controls-004]` — two inputs
#[test]
fn label_no_multiple_controls_004() {
    const _ID: &str = "label-no-multiple-controls-004";
    assert_eq!(
        run(r#"<label>Name: <input type="text" name="first"> <input type="text" name="last"></label>"#),
        [brief(
            Severity::Error,
            1,
            47,
            AT_MOST_ONE,
            r#"<input type="text" name="last">"#
        )]
    );
}

/// TS: `[label-no-multiple-controls-005]` — mixed control types
#[test]
fn label_no_multiple_controls_005() {
    const _ID: &str = "label-no-multiple-controls-005";
    let violations = run(r#"<label>Score <progress value="50" max="100">50</progress> <input type="number"></label>"#);
    assert_eq!(violations.len(), 1);
    assert_eq!(violations[0].1, 1);
    assert_eq!(violations[0].2, 59);
}

/// TS: `[label-no-multiple-controls-006]` — three controls reports two excess
#[test]
fn label_no_multiple_controls_006() {
    const _ID: &str = "label-no-multiple-controls-006";
    let violations = run("<label><input> <select><option>x</option></select> <textarea></textarea></label>");
    assert_eq!(violations.len(), 2);
    assert_eq!(violations.iter().map(|v| v.2).collect::<Vec<_>>(), [16, 52]);
}

/// TS: `[label-no-multiple-controls-007]` — for references external labelable, no descendant control
#[test]
fn label_no_multiple_controls_007() {
    const _ID: &str = "label-no-multiple-controls-007";
    assert_eq!(run(r#"<input id="x"><label for="x">Name</label>"#).len(), 0);
}

/// TS: `[label-no-multiple-controls-008]` — for external labelable with descendant control
#[test]
fn label_no_multiple_controls_008() {
    const _ID: &str = "label-no-multiple-controls-008";
    assert_eq!(
        run(r#"<input id="x"><label for="x"><input></label>"#),
        [brief(Severity::Error, 1, 30, EXTERNAL, "<input>")]
    );
}

/// TS: `[label-no-multiple-controls-009]` — for external labelable with multiple descendant controls reports all
#[test]
fn label_no_multiple_controls_009() {
    const _ID: &str = "label-no-multiple-controls-009";
    let violations = run(r#"<input id="x"><label for="x"><input><textarea></textarea></label>"#);
    assert_eq!(violations.len(), 2);
    assert_eq!(
        violations.iter().map(|v| v.4.as_str()).collect::<Vec<_>>(),
        ["<input>", "<textarea>"]
    );
}

/// TS: `[label-no-multiple-controls-010]` — for target is non-labelable falls back to internal rule
#[test]
fn label_no_multiple_controls_010() {
    const _ID: &str = "label-no-multiple-controls-010";
    assert_eq!(run(r#"<div id="x"></div><label for="x"><input></label>"#).len(), 0);
}

/// TS: `[label-no-multiple-controls-011]` — for target is missing falls back to internal rule
#[test]
fn label_no_multiple_controls_011() {
    const _ID: &str = "label-no-multiple-controls-011";
    assert_eq!(run(r#"<label for="missing"><input></label>"#).len(), 0);
}

/// TS: `[label-no-multiple-controls-012]` — for target is a descendant with matching id
#[test]
fn label_no_multiple_controls_012() {
    const _ID: &str = "label-no-multiple-controls-012";
    assert_eq!(run(r#"<label for="x"><input id="x"></label>"#).len(), 0);
}

/// A label pretended by a pretender that passes on the attributes (`inheritAttrs`) is judged with no `as` written, as
/// TS `[label-no-multiple-controls-022]` pins; one that does not is skipped, as TS `[label-no-multiple-controls-014]`
/// pins for an unresolved JSX `<Label>`.
#[test]
fn v6_label_no_multiple_controls_001() {
    assert_eq!(
        run_with(
            "<x-label><input><input></x-label>",
            serde_json::json!([{ "selector": "x-label", "as": { "element": "label", "inheritAttrs": true } }]),
        ),
        [brief(Severity::Error, 1, 17, AT_MOST_ONE, "<input>")]
    );
    assert_eq!(
        run_with(
            "<x-label><input><input></x-label>",
            serde_json::json!([{ "selector": "x-label", "as": "label" }]),
        ),
        []
    );
    assert_eq!(
        run(r#"<x-label as="label"><input><input></x-label>"#),
        [brief(Severity::Error, 1, 28, AT_MOST_ONE, "<input>")]
    );
}

/// A descendant that pretends to be a control counts as one.
#[test]
fn v6_label_no_multiple_controls_002() {
    assert_eq!(
        run_with(
            "<label><input><x-in></x-in></label>",
            serde_json::json!([{ "selector": "x-in", "as": "input" }]),
        ),
        [brief(Severity::Error, 1, 15, AT_MOST_ONE, "<x-in>")]
    );
}

/// Controls nested at any depth count, and so does every control type.
#[test]
fn v6_label_no_multiple_controls_003() {
    assert_eq!(
        run("<label><span><input></span><select></select></label>"),
        [brief(Severity::Error, 1, 28, AT_MOST_ONE, "<select>")]
    );
    assert_eq!(
        run("<label><button></button><meter></meter><output></output><progress></progress></label>"),
        [
            brief(Severity::Error, 1, 25, AT_MOST_ONE, "<meter>"),
            brief(Severity::Error, 1, 40, AT_MOST_ONE, "<output>"),
            brief(Severity::Error, 1, 57, AT_MOST_ONE, "<progress>"),
        ]
    );
}

/// A `for` resolving to the label itself is not an external control (the label contains
/// itself, as DOM `contains()` does).
#[test]
fn v6_label_no_multiple_controls_004() {
    assert_eq!(run(r#"<label id="x" for="x"><input></label>"#), []);
}

/// An `<input type=hidden>` target is not labelable, so the label falls back to its
/// descendants; while a hidden input inside a label bound elsewhere still counts as a
/// form control.
#[test]
fn v6_label_no_multiple_controls_005() {
    assert_eq!(run(r#"<input type="hidden" id="x"><label for="x"><input></label>"#), []);
    assert_eq!(
        run(r#"<input id="x"><label for="x"><span><input type="hidden"></span></label>"#),
        [brief(Severity::Error, 1, 36, EXTERNAL, r#"<input type="hidden">"#)]
    );
}

/// `FOR` is the `for` attribute of an HTML element, as the DOM names it (TS
/// `getAttrNode()` asks `MLAttr#isNamedBy`, #4309), so the label references the external
/// control.
#[test]
fn v6_label_no_multiple_controls_006() {
    assert_eq!(
        run(r#"<input id="x"><label FOR="x"><input></label>"#),
        [brief(Severity::Error, 1, 30, EXTERNAL, "<input>")]
    );
}

/// TS: `[label-no-multiple-controls-019]` a label of a host whose shadow root forwards the reference is for the element
/// that the reference target names
#[test]
fn label_no_multiple_controls_019() {
    const _ID: &str = "label-no-multiple-controls-019";
    assert_eq!(
        run(
            r#"<label for="n">F<input></label><x-a id="n"><template shadowrootmode="open" shadowrootreferencetarget="i"><input id="i"></template></x-a>"#
        ),
        [brief(Severity::Error, 1, 17, EXTERNAL, "<input>")]
    );
    // The element that it names is not in the shadow root: whether the label has an external control is not known,
    // and the second control is one too many either way
    assert_eq!(
        run(
            r#"<label for="n"><input><input></label><x-a id="n"><template shadowrootmode="open" shadowrootreferencetarget="nothere"><input id="i"></template></x-a>"#
        ),
        [brief(Severity::Error, 1, 23, AT_MOST_ONE, "<input>")]
    );
}

/// TS `[label-no-multiple-controls-024]` with a custom element standing in for the component: a control that the
/// pretender declares in the contents of the label is one of its controls.
#[test]
fn v6_label_no_multiple_controls_007() {
    assert_eq!(
        run_with(
            "<x-field><select></select></x-field>",
            serde_json::json!([{
                "selector": "x-field",
                "as": { "element": "label", "inheritAttrs": true, "contents": [{ "element": "input" }, { "slot": true }] },
            }]),
        ),
        [brief(Severity::Error, 1, 10, AT_MOST_ONE, "<select>")]
    );
}
