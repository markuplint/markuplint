//! Tests for `meter-value-bounds` rule.
//!
//! Test ID mapping (TS → Rust):
//!   meter-value-bounds-001     → meter_value_bounds_001
//!   meter-value-bounds-002     → meter_value_bounds_002
//!   meter-value-bounds-003     → meter_value_bounds_003
//!   meter-value-bounds-004     → meter_value_bounds_004
//!   meter-value-bounds-005     → meter_value_bounds_005
//!   meter-value-bounds-006     → meter_value_bounds_006
//!   meter-value-bounds-007     → meter_value_bounds_007
//!   meter-value-bounds-008     → meter_value_bounds_008
//!   meter-value-bounds-009     → meter_value_bounds_009
//!   meter-value-bounds-010     → meter_value_bounds_010
//!   meter-value-bounds-011     → meter_value_bounds_011
//!   meter-value-bounds-012     → meter_value_bounds_012
//!   meter-value-bounds-013     → meter_value_bounds_013
//!   meter-value-bounds-014     → meter_value_bounds_014
//!   meter-value-bounds-018     → meter_value_bounds_018
//!   v6_meter_value_bounds_001  — Rust-only: values are read with JS `Number()` semantics
//!   v6_meter_value_bounds_002  — Rust-only: every inequality reported, at the lower attribute
//!   v6_meter_value_bounds_003  — Rust-only: an implied value is reported at the element
//!   v6_meter_value_bounds_004  — Rust-only: attribute names are matched as the DOM names them
//!   v6_meter_value_bounds_005  — Rust-only: a pretender meter is judged when it passes the attributes on (`inheritAttrs`), and skipped when it does not
//!
//! Expected values of the `v6_*` tests come from running the TS rule. TS lists violations in
//! the order the rule reports them, and so does the Rust engine, so where a test has several,
//! they are listed here in the order the rule reports them.

use crate::test_util::{Brief, brief, lint_brief};
use crate::violation::Severity;

fn run(html: &str) -> Vec<Brief> {
    lint_brief(
        "meter-value-bounds",
        html,
        serde_json::json!({ "rules": { "meter-value-bounds": true } }),
    )
}

fn messages(html: &str) -> Vec<String> {
    run(html).into_iter().map(|(_, _, _, message, _)| message).collect()
}

fn assert_has(messages: &[String], expected: &str) {
    assert!(messages.iter().any(|m| m == expected), "{expected} not in {messages:?}");
}

const VALUE_LE_MAX: &str =
    "The value of the \"value\" attribute must be less than or equal to the value of the \"max\" attribute";
const VALUE_LE_ONE: &str =
    "The value of the \"value\" attribute must be less than or equal to one when the \"max\" attribute is absent";

/// TS: `[meter-value-bounds-001]` — meter without any attributes
#[test]
fn meter_value_bounds_001() {
    const _ID: &str = "meter-value-bounds-001";
    assert_eq!(run("<meter>5</meter>"), []);
}

/// TS: `[meter-value-bounds-002]` — meter with value within default bounds
#[test]
fn meter_value_bounds_002() {
    const _ID: &str = "meter-value-bounds-002";
    assert_eq!(run(r#"<meter value="0.5">half</meter>"#), []);
}

/// TS: `[meter-value-bounds-003]` — meter with all attributes consistent
#[test]
fn meter_value_bounds_003() {
    const _ID: &str = "meter-value-bounds-003";
    assert_eq!(
        run(r#"<meter value="5" min="0" max="10" low="3" high="7" optimum="6">5</meter>"#),
        []
    );
}

/// TS: `[meter-value-bounds-004]` — meter with negative range
#[test]
fn meter_value_bounds_004() {
    const _ID: &str = "meter-value-bounds-004";
    assert_eq!(run(r#"<meter value="-5" min="-10" max="0">-5</meter>"#), []);
}

/// TS: `[meter-value-bounds-005]` — value exceeds max
#[test]
fn meter_value_bounds_005() {
    const _ID: &str = "meter-value-bounds-005";
    assert_eq!(
        run(r#"<meter value="10" max="5">10 out of 5</meter>"#),
        [brief(Severity::Error, 1, 15, VALUE_LE_MAX, "10")]
    );
}

/// TS: `[meter-value-bounds-006]` — value exceeds default max (1)
#[test]
fn meter_value_bounds_006() {
    const _ID: &str = "meter-value-bounds-006";
    assert_eq!(
        run(r#"<meter value="2">2</meter>"#),
        [brief(Severity::Error, 1, 15, VALUE_LE_ONE, "2")]
    );
}

/// TS: `[meter-value-bounds-007]` — value below min
#[test]
fn meter_value_bounds_007() {
    const _ID: &str = "meter-value-bounds-007";
    let messages = messages(r#"<meter value="0" min="5">0 out of 10</meter>"#);
    // TS: /min.+less than or equal to one when the "max"/ and
    // /min.+less than or equal to the value of the "value"/.
    assert_has(
        &messages,
        "The value of the \"min\" attribute must be less than or equal to one when the \"max\" attribute is absent",
    );
    assert_has(
        &messages,
        "The value of the \"min\" attribute must be less than or equal to the value of the \"value\" attribute",
    );
}

/// TS: `[meter-value-bounds-008]` — min exceeds max
#[test]
fn meter_value_bounds_008() {
    const _ID: &str = "meter-value-bounds-008";
    let messages = messages(r#"<meter value="5" min="10" max="5">5</meter>"#);
    // TS: /min.+less than or equal to the value of the "max"/ and
    // /min.+less than or equal to the value of the "value"/.
    assert_has(
        &messages,
        "The value of the \"min\" attribute must be less than or equal to the value of the \"max\" attribute",
    );
    assert_has(
        &messages,
        "The value of the \"min\" attribute must be less than or equal to the value of the \"value\" attribute",
    );
}

/// TS: `[meter-value-bounds-009]` — high exceeds max
#[test]
fn meter_value_bounds_009() {
    const _ID: &str = "meter-value-bounds-009";
    assert_eq!(
        run(r#"<meter value="5" max="10" high="15">5</meter>"#),
        [brief(
            Severity::Error,
            1,
            33,
            "The value of the \"high\" attribute must be less than or equal to the value of the \"max\" attribute",
            "15"
        )]
    );
}

/// TS: `[meter-value-bounds-010]` — low exceeds high (both specified, max default)
#[test]
fn meter_value_bounds_010() {
    const _ID: &str = "meter-value-bounds-010";
    let messages = messages(r#"<meter value="5" low="8" high="3">5</meter>"#);
    for expected in [
        VALUE_LE_ONE,
        "The value of the \"low\" attribute must be less than or equal to one when the \"max\" attribute is absent",
        "The value of the \"high\" attribute must be less than or equal to one when the \"max\" attribute is absent",
        "The value of the \"low\" attribute must be less than or equal to the value of the \"high\" attribute",
    ] {
        assert_has(&messages, expected);
    }
}

/// TS: `[meter-value-bounds-011]` — optimum exceeds max
#[test]
fn meter_value_bounds_011() {
    const _ID: &str = "meter-value-bounds-011";
    assert_eq!(
        run(r#"<meter value="5" max="10" optimum="15">5</meter>"#),
        [brief(
            Severity::Error,
            1,
            36,
            "The value of the \"optimum\" attribute must be less than or equal to the value of the \"max\" attribute",
            "15"
        )]
    );
}

/// TS: `[meter-value-bounds-012]` — optimum below min
#[test]
fn meter_value_bounds_012() {
    const _ID: &str = "meter-value-bounds-012";
    let messages = messages(r#"<meter value="5" min="3" optimum="1">5</meter>"#);
    assert_has(
        &messages,
        "The value of the \"min\" attribute must be less than or equal to one when the \"max\" attribute is absent",
    );
    assert_has(&messages, VALUE_LE_ONE);
}

/// TS: `[meter-value-bounds-013]` — dynamic value attributes are skipped
///
/// With the HTML parser `{{ score }}` is not dynamic; it is skipped because it is not a number.
#[test]
fn meter_value_bounds_013() {
    const _ID: &str = "meter-value-bounds-013";
    assert_eq!(run(r#"<meter value="{{ score }}" max="10">{{ score }}</meter>"#), []);
}

/// TS: `[meter-value-bounds-014]` — unparsable specified value is left to
/// no-invalid-attr-value
#[test]
fn meter_value_bounds_014() {
    const _ID: &str = "meter-value-bounds-014";
    assert_eq!(run(r#"<meter value="abc" max="10">abc</meter>"#), []);
}

/// Values are read by the rules for parsing floating-point number values: ASCII white space before
/// the number is skipped and what follows it is ignored (`0x2` is 0, `0b11` is 0, `-0x2` is -0), an
/// exponent, a sign and a trailing dot are read, and `Infinity` and U+00A0 are not numbers.
/// Expected values are the TS output on the same input.
#[test]
fn v6_meter_value_bounds_001() {
    assert_eq!(run(r#"<meter value="0x2">2</meter>"#), []);
    assert_eq!(run(r#"<meter value=" 0.5 ">x</meter>"#), []);
    assert_eq!(
        run(r#"<meter value="1e1" max="5">x</meter>"#),
        [brief(Severity::Error, 1, 15, VALUE_LE_MAX, "1e1")]
    );
    assert_eq!(
        run(r#"<meter value="2." max="1.5">x</meter>"#),
        [brief(Severity::Error, 1, 15, VALUE_LE_MAX, "2.")]
    );
    assert_eq!(
        run(r#"<meter value="+3">x</meter>"#),
        [brief(Severity::Error, 1, 15, VALUE_LE_ONE, "+3")]
    );
    assert_eq!(run(r#"<meter value="0b11" max="2">x</meter>"#), []);
    assert_eq!(run(r#"<meter value="Infinity">x</meter>"#), []);
    assert_eq!(run(r#"<meter value="">x</meter>"#), []);
    assert_eq!(run(r#"<meter value="-0x2">x</meter>"#), []);
    assert_eq!(run("<meter value=\"1\u{a0}\">x</meter>"), []);
}

/// Each broken inequality is reported once, at the lower-bound attribute when it is written.
#[test]
fn v6_meter_value_bounds_002() {
    assert_eq!(
        run(r#"<meter value="0.5" min="0.2" max="0.8" low="0.9" high="0.1">x</meter>"#),
        [
            brief(
                Severity::Error,
                1,
                45,
                "The value of the \"low\" attribute must be less than or equal to the value of the \"max\" attribute",
                "0.9"
            ),
            brief(
                Severity::Error,
                1,
                25,
                "The value of the \"min\" attribute must be less than or equal to the value of the \"high\" attribute",
                "0.2"
            ),
            brief(
                Severity::Error,
                1,
                45,
                "The value of the \"low\" attribute must be less than or equal to the value of the \"high\" attribute",
                "0.9"
            ),
        ]
    );
    assert_eq!(
        run(r#"<meter value="5" min="3" optimum="1">5</meter>"#),
        [
            brief(
                Severity::Error,
                1,
                23,
                "The value of the \"min\" attribute must be less than or equal to one when the \"max\" attribute is absent",
                "3"
            ),
            brief(Severity::Error, 1, 15, VALUE_LE_ONE, "5"),
            brief(
                Severity::Error,
                1,
                23,
                "The value of the \"min\" attribute must be less than or equal to the value of the \"optimum\" attribute",
                "3"
            ),
        ]
    );
}

/// With `value` absent, the value is the minimum; when that exceeds the default maximum, neither
/// side of `value ≤ max` is written, so the element is reported.
#[test]
fn v6_meter_value_bounds_003() {
    assert_eq!(
        run(r#"<meter min="2">x</meter>"#),
        [
            brief(
                Severity::Error,
                1,
                13,
                "The value of the \"min\" attribute must be less than or equal to one when the \"max\" attribute is absent",
                "2"
            ),
            brief(Severity::Error, 1, 1, VALUE_LE_ONE, r#"<meter min="2">"#),
        ]
    );
}

/// TS `getAttrNode()` matches the attribute name as written (an upper-case `VALUE` is not
/// found), while the element name is case-insensitive.
#[test]
fn v6_meter_value_bounds_004() {
    assert_eq!(
        run(r#"<meter VALUE="2">x</meter>"#),
        [brief(Severity::Error, 1, 15, VALUE_LE_ONE, "2")]
    );
    assert_eq!(
        run(r#"<METER value="2">x</METER>"#),
        [brief(Severity::Error, 1, 15, VALUE_LE_ONE, "2")]
    );
}

/// A meter that a pretender with `inheritAttrs` makes is judged with no `as` written, as TS `[meter-value-bounds-021]`
/// pins; one that does not pass the attributes on is not.
#[test]
fn v6_meter_value_bounds_005() {
    let pretended = lint_brief(
        "meter-value-bounds",
        r#"<x-meter value="10" max="5">x</x-meter>"#,
        serde_json::json!({
            "rules": { "meter-value-bounds": true },
            "pretenders": [{ "selector": "x-meter", "as": { "element": "meter", "inheritAttrs": true } }],
        }),
    );
    assert_eq!(pretended, [brief(Severity::Error, 1, 17, VALUE_LE_MAX, "10")]);
    let bare = lint_brief(
        "meter-value-bounds",
        r#"<x-meter value="10" max="5">x</x-meter>"#,
        serde_json::json!({
            "rules": { "meter-value-bounds": true },
            "pretenders": [{ "selector": "x-meter", "as": "meter" }],
        }),
    );
    assert_eq!(bare, []);
    assert_eq!(
        run(r#"<x-meter as="meter" value="10" max="5">x</x-meter>"#),
        [brief(Severity::Error, 1, 28, VALUE_LE_MAX, "10")]
    );
}

/// TS: `[meter-value-bounds-018]` U+00A0 before the number is not ASCII white space, so the value has no number
#[test]
fn meter_value_bounds_018() {
    const _ID: &str = "meter-value-bounds-018";
    assert_eq!(run("<meter value=\"\u{a0}2\" max=\"1\"></meter>"), []);
}
