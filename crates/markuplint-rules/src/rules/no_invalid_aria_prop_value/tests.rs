//! Tests for `no-invalid-aria-prop-value` rule.
//!
//! Test ID mapping (TS → Rust):
//!   no-invalid-aria-prop-value-001    → no_invalid_aria_prop_value_001
//!   no-invalid-aria-prop-value-002  → no_invalid_aria_prop_value_002
//!   no-invalid-aria-prop-value-022  → no_invalid_aria_prop_value_022
//!   no-invalid-aria-prop-value-024  → no_invalid_aria_prop_value_024
//!   no-invalid-aria-prop-value-026  → no_invalid_aria_prop_value_026
//!   no-invalid-aria-prop-value-027  → no_invalid_aria_prop_value_027
//!   no-invalid-aria-prop-value-028  → no_invalid_aria_prop_value_028
//!   no-invalid-aria-prop-value-029  → no_invalid_aria_prop_value_029
//!   v6_no_invalid_aria_prop_value_001  — Rust-only: token with the allowed values in the message
//!   v6_no_invalid_aria_prop_value_002  — Rust-only: token list
//!   v6_no_invalid_aria_prop_value_003  — Rust-only: an empty value of a property that is not required
//!   v6_no_invalid_aria_prop_value_004  — Rust-only: `conditionalValue` by the computed role
//!   v6_no_invalid_aria_prop_value_005  — Rust-only: a property name in upper case is the property; unknown properties; positions over lines
//!   v6_no_invalid_aria_prop_value_006  — Rust-only: dynamic value is skipped (the HTML parser has none, so the check function is called directly)
//!   v6_no_invalid_aria_prop_value_007  — Rust-only: `version` option, `rules: false`
//!   v6_no_invalid_aria_prop_value_008  — Rust-only: integer and number values through the pipeline
//!   v6_no_invalid_aria_prop_value_009  — Rust-only: character references are decoded before the check
//!   v6_no_invalid_aria_prop_value_010  — Rust-only: valid token, true/false and integer values
//!   v6_check_aria_value_*  — Rust-only: unit tests of `check_aria_value`; expectations are the results of the TS
//!                            `checkAriaValue` for the same inputs
//!   v6_no_invalid_aria_prop_value_011  — Rust-only: an empty value is the absent attribute with the `booleanish` setting of the document (JSX parser) too
//!   v6_no_invalid_aria_prop_value_012  — Rust-only: where the role is not known, a value is valid if the base type or any role-specific type allows it

use super::*;
use crate::aria_check::html_attrs;
use crate::lint::{LintConfig, lint};
use crate::violation::Severity;
use markuplint_dom::html_builder;
use markuplint_types::spec::aria::ARIAVersion;
use markuplint_types::spec::load_spec;

fn spec() -> MLMLSpec {
    load_spec(include_str!("../../../../../packages/@markuplint/html-spec/index.json")).unwrap()
}

fn html_arena(html: &str) -> markuplint_dom::arena::DomArena {
    let as_doc = markuplint_html_parser::should_parse_as_document(html);
    let is_fragment = !as_doc;
    let parser_arena = if is_fragment {
        markuplint_html_parser::parse_fragment(html)
    } else {
        markuplint_html_parser::parse_document(html)
    };
    html_builder::build_from_html_arena(html, &parser_arena, is_fragment)
}

fn config(value: serde_json::Value) -> LintConfig {
    serde_json::from_value(serde_json::json!({ "rules": { "no-invalid-aria-prop-value": value } })).unwrap()
}

/// `(severity, line, col, message, raw)` of every violation.
fn run(html: &str, value: serde_json::Value) -> Vec<(Severity, u32, u32, String, String)> {
    run_config(html, &config(value))
}

/// [`run`] in an edition of WAI-ARIA.
fn run_in(html: &str, aria_version: &str) -> Vec<(Severity, u32, u32, String, String)> {
    run_config(
        html,
        &crate::test_util::aria_version_config("no-invalid-aria-prop-value", aria_version),
    )
}

fn run_config(html: &str, config: &LintConfig) -> Vec<(Severity, u32, u32, String, String)> {
    let arena = html_arena(html);
    lint(&arena, &spec(), config)
        .violations
        .into_iter()
        .map(|v| (v.severity, v.line, v.col, v.message, v.raw))
        .collect()
}

fn violation(line: u32, col: u32, message: &str, raw: &str) -> (Severity, u32, u32, String, String) {
    (Severity::Error, line, col, message.to_string(), raw.to_string())
}

/// TS: `[no-invalid-aria-prop-value-001]`
#[test]
fn no_invalid_aria_prop_value_001() {
    const _ID: &str = "no-invalid-aria-prop-value-001";
    assert_eq!(
        run(
            r#"<div role="button" aria-pressed="true"></div>"#,
            serde_json::json!(true)
        ),
        vec![]
    );
}

/// TS: `[no-invalid-aria-prop-value-002]`
#[test]
fn no_invalid_aria_prop_value_002() {
    const _ID: &str = "no-invalid-aria-prop-value-002";
    assert_eq!(
        run(
            r#"<div role="button" aria-pressed="hoge"></div>"#,
            serde_json::json!(true)
        ),
        vec![violation(
            1,
            20,
            "The \"hoge\" is disallowed on the \"aria-pressed\" ARIA state",
            "aria-pressed=\"hoge\""
        )]
    );
}

#[test]
fn v6_no_invalid_aria_prop_value_001() {
    assert_eq!(
        run(r#"<div aria-live="hoge"></div>"#, serde_json::json!(true)),
        vec![violation(
            1,
            6,
            "The \"hoge\" is disallowed on the \"aria-live\" ARIA property. Allowed values are: \"assertive\", \"off\", \"polite\"",
            "aria-live=\"hoge\""
        )]
    );
    // The values are listed in the spec's order, not sorted.
    assert_eq!(
        run(r#"<div aria-haspopup="hoge"></div>"#, serde_json::json!(true)),
        vec![violation(
            1,
            6,
            "The \"hoge\" is disallowed on the \"aria-haspopup\" ARIA property. Allowed values are: \"false\", \"true\", \"menu\", \"listbox\", \"tree\", \"grid\", \"dialog\"",
            "aria-haspopup=\"hoge\""
        )]
    );
}

#[test]
fn v6_no_invalid_aria_prop_value_002() {
    assert_eq!(
        run(r#"<div aria-relevant="hoge additions"></div>"#, serde_json::json!(true)),
        vec![violation(
            1,
            6,
            "The \"hoge additions\" is disallowed on the \"aria-relevant\" ARIA property. Allowed values are: \"additions\", \"additions text\", \"all\", \"removals\", \"text\"",
            "aria-relevant=\"hoge additions\""
        )]
    );
    // Runs of whitespace separate tokens.
    assert_eq!(
        run(
            r#"<div aria-relevant="additions  text" aria-pressed="x"></div>"#,
            serde_json::json!(true)
        ),
        vec![violation(
            1,
            38,
            "The \"x\" is disallowed on the \"aria-pressed\" ARIA state",
            "aria-pressed=\"x\""
        )]
    );
}

/// An empty value is the absent attribute (TS `isValidAriaValue`), which these properties may be.
#[test]
fn v6_no_invalid_aria_prop_value_003() {
    assert_eq!(
        run(r#"<div aria-live="" aria-relevant=""></div>"#, serde_json::json!(true)),
        vec![]
    );
}

#[test]
fn v6_no_invalid_aria_prop_value_004() {
    // `aria-checked` is `tristate` on `checkbox` (explicit or implicit), `true/false` elsewhere.
    assert_eq!(
        run(
            r#"<div role="checkbox" aria-checked="mixed"></div>"#,
            serde_json::json!(true)
        ),
        vec![]
    );
    assert_eq!(
        run(
            r#"<input type="checkbox" aria-checked="mixed">"#,
            serde_json::json!(true)
        ),
        vec![]
    );
    assert_eq!(
        run(
            r#"<div role="radio" aria-checked="mixed"></div>"#,
            serde_json::json!(true)
        ),
        vec![violation(
            1,
            19,
            "The \"mixed\" is disallowed on the \"aria-checked\" ARIA state",
            "aria-checked=\"mixed\""
        )]
    );
}

#[test]
fn v6_no_invalid_aria_prop_value_005() {
    let html = "<div role=\"checkbox\" aria-checked=\"mixed\" aria-pressed=\"x\"></div>\n<p aria-level=\"a\" aria-label=\"\" aria-owns=\"\"></p>";
    assert_eq!(
        run(html, serde_json::json!(true)),
        vec![
            violation(
                1,
                43,
                "The \"x\" is disallowed on the \"aria-pressed\" ARIA state",
                "aria-pressed=\"x\""
            ),
            violation(
                2,
                4,
                "The \"a\" is disallowed on the \"aria-level\" ARIA property",
                "aria-level=\"a\""
            ),
        ]
    );
    // An unknown `aria-*` is not looked up; `ARIA-LIVE` is `aria-live` as the DOM names it (#4309).
    assert_eq!(
        run(r#"<div aria-foo="x" ARIA-LIVE="hoge"></div>"#, serde_json::json!(true)),
        vec![violation(
            1,
            19,
            "The \"hoge\" is disallowed on the \"ARIA-LIVE\" ARIA property. Allowed values are: \"assertive\", \"off\", \"polite\"",
            "ARIA-LIVE=\"hoge\""
        )]
    );
}

#[test]
fn v6_no_invalid_aria_prop_value_006() {
    let arena = html_arena(r#"<div aria-pressed="hoge"></div>"#);
    let spec = spec();
    let props = &markuplint_types::spec::aria::get_aria_spec(&spec, ARIAVersion::V1_3).props;
    let (_, el) = arena.elements().next().unwrap();
    let mut attr = html_attrs(el).next().unwrap().clone();

    assert_eq!(
        invalid_value_message(el, &attr, props, None).as_deref(),
        Some("The \"hoge\" is disallowed on the \"aria-pressed\" ARIA state")
    );
    attr.is_dynamic_value = Some(true);
    assert_eq!(invalid_value_message(el, &attr, props, None), None);
}

#[test]
fn v6_no_invalid_aria_prop_value_007() {
    let html = r#"<div aria-live="hoge"></div>"#;
    assert_eq!(
        run_in(html, "1.1"),
        vec![violation(
            1,
            6,
            "The \"hoge\" is disallowed on the \"aria-live\" ARIA property. Allowed values are: \"assertive\", \"off\", \"polite\"",
            "aria-live=\"hoge\""
        )]
    );
    assert_eq!(run(html, serde_json::json!(false)), vec![]);
}

#[test]
fn v6_no_invalid_aria_prop_value_008() {
    assert_eq!(
        run(
            r#"<div aria-level="1e3" aria-valuenow="1e-7" aria-valuemin="0.0000001" aria-valuemax="+Infinity"></div>"#,
            serde_json::json!(true)
        ),
        vec![
            violation(
                1,
                6,
                "The \"1e3\" is disallowed on the \"aria-level\" ARIA property",
                "aria-level=\"1e3\""
            ),
            violation(
                1,
                70,
                "The \"+Infinity\" is disallowed on the \"aria-valuemax\" ARIA property",
                "aria-valuemax=\"+Infinity\""
            ),
        ]
    );
}

/// The value is the one the DOM has: a character reference is the character it names, so `&#49;` is the
/// integer 1 and `&#111;ff` the token `off` (TS `[no-invalid-aria-prop-value-026]`).
#[test]
fn v6_no_invalid_aria_prop_value_009() {
    assert_eq!(
        run(
            r#"<div role="heading" aria-level="&#49;"></div>"#,
            serde_json::json!(true)
        ),
        vec![]
    );
    assert_eq!(
        run(r#"<div aria-live="&#111;ff"></div>"#, serde_json::json!(true)),
        vec![]
    );
    assert_eq!(
        run(r#"<div aria-live="&#111;f"></div>"#, serde_json::json!(true)),
        vec![violation(
            1,
            6,
            "The \"of\" is disallowed on the \"aria-live\" ARIA property. Allowed values are: \"assertive\", \"off\", \"polite\"",
            "aria-live=\"&#111;f\""
        )]
    );
}

fn valid_values(value_type: &ARIAAttributeValue, enum_values: &[&str], candidates: &[&str]) -> Vec<String> {
    let enum_values: Vec<String> = enum_values.iter().map(ToString::to_string).collect();
    candidates
        .iter()
        .filter(|v| check_aria_value(value_type, v, &enum_values))
        .map(ToString::to_string)
        .collect()
}

#[test]
fn v6_check_aria_value_token() {
    let enums = ["inline", "list", "both", "none"];
    assert_eq!(
        valid_values(
            &ARIAAttributeValue::Token,
            &enums,
            &["list", "invalid", "", " list", "List"]
        ),
        vec!["list", "List"]
    );
    assert_eq!(
        valid_values(&ARIAAttributeValue::Token, &["", "a"], &["", "a", " a"]),
        vec!["", "a"]
    );
}

#[test]
fn v6_check_aria_value_token_list() {
    let enums = ["ascending", "descending", "other"];
    assert_eq!(
        valid_values(
            &ARIAAttributeValue::TokenList,
            &enums,
            &[
                "ascending descending",
                "ascending invalid",
                "",
                " ascending",
                "ascending ",
                "ascending  descending",
                "ascending\tdescending",
                "ascending\u{a0}descending",
                "other",
            ]
        ),
        vec![
            "ascending descending",
            " ascending",
            "ascending ",
            "ascending  descending",
            "ascending\tdescending",
            "other",
        ]
    );
    // A list is split on ASCII white space, and has at least one token.
    assert_eq!(
        valid_values(&ARIAAttributeValue::TokenList, &["", "a"], &["", "a", "a "]),
        vec!["a", "a "]
    );
}

#[test]
fn v6_check_aria_value_booleans() {
    let candidates = ["true", "false", "mixed", "undefined", "", "TRUE", " true", "yes"];
    assert_eq!(
        valid_values(&ARIAAttributeValue::TrueFalse, &[], &candidates),
        vec!["true", "false", "TRUE"]
    );
    assert_eq!(
        valid_values(&ARIAAttributeValue::Tristate, &[], &candidates),
        vec!["true", "false", "mixed", "undefined", "TRUE"]
    );
    assert_eq!(
        valid_values(&ARIAAttributeValue::TrueFalseUndefined, &[], &candidates),
        vec!["true", "false", "undefined", "TRUE"]
    );
}

#[test]
fn v6_check_aria_value_integer() {
    let candidates = [
        "42",
        "-1",
        "3.5",
        "abc",
        "",
        " 1",
        "1 ",
        "+1",
        "-0",
        "0",
        "1e3",
        "1.0",
        "NaN",
        "Infinity",
        "0x10",
        "9007199254740992",
        "9007199254740993",
        "100000000000000000000",
        "123456789012345680000",
        "1234567890123456789012",
        "00",
        "\n1",
    ];
    assert_eq!(
        valid_values(&ARIAAttributeValue::Integer, &[], &candidates),
        vec![
            "42",
            "-1",
            " 1",
            "1 ",
            "-0",
            "0",
            "9007199254740992",
            "9007199254740993",
            "100000000000000000000",
            "123456789012345680000",
            "1234567890123456789012",
            "00",
            "\n1",
        ]
    );
}

#[test]
fn v6_check_aria_value_number() {
    let candidates = [
        "42",
        "-1",
        "3.5",
        "abc",
        "",
        " 1",
        "1 ",
        "+1",
        "-0",
        "0",
        "1e3",
        "1e-7",
        "1e21",
        "1e+21",
        "1.0",
        "1.",
        ".5",
        "0.5",
        "-0.5",
        "NaN",
        "Infinity",
        "-Infinity",
        "+Infinity",
        "0x10",
        "9007199254740992",
        "9007199254740993",
        "100000000000000000000",
        "123456789012345680000",
        "1234567890123456789012",
        "0.000001",
        "0.0000001",
        "5px",
        "00",
        "0.1",
        "0.30000000000000004",
        "1e100",
        "12e-1",
        "\n1",
    ];
    assert_eq!(
        valid_values(&ARIAAttributeValue::Number, &[], &candidates),
        vec![
            "42",
            "-1",
            "3.5",
            " 1",
            "1 ",
            "-0",
            "0",
            "1e3",
            "1e-7",
            "1e21",
            "1e+21",
            "1.0",
            ".5",
            "0.5",
            "-0.5",
            "9007199254740992",
            "9007199254740993",
            "100000000000000000000",
            "123456789012345680000",
            "1234567890123456789012",
            "0.000001",
            "0.0000001",
            "00",
            "0.1",
            "0.30000000000000004",
            "1e100",
            "12e-1",
            "\n1",
        ]
    );
}

#[test]
fn v6_check_aria_value_free_form_types() {
    assert!(check_aria_value(&ARIAAttributeValue::StringValue, "anything", &[]));
    assert!(check_aria_value(&ARIAAttributeValue::IdReference, "a", &[]));
    assert!(!check_aria_value(&ARIAAttributeValue::IdReference, "", &[]));
    assert!(!check_aria_value(&ARIAAttributeValue::IdReference, "a b", &[]));
    assert!(check_aria_value(&ARIAAttributeValue::IdReferenceList, "a b", &[]));
    assert!(check_aria_value(&ARIAAttributeValue::Uri, "x", &[]));
}

#[test]
fn v6_no_invalid_aria_prop_value_010() {
    for html in [
        r#"<input role="combobox" aria-autocomplete="list">"#,
        r#"<div role="button" aria-disabled="true"></div>"#,
        r#"<div role="heading" aria-level="2"></div>"#,
    ] {
        assert_eq!(run(html, serde_json::json!(true)), vec![], "{html}");
    }
}

/// An empty value is the absent attribute whatever the `booleanish` setting of the document (the JSX parser):
/// the shorthand `<Component aria-hidden />` is `true`, which the TS side renders into `potentialValue`, and a
/// value written empty is the empty string, which is an author error only for a property that the role
/// requires (TS `[no-invalid-aria-prop-value-016]`, `[no-invalid-aria-prop-value-024]`).
#[test]
fn v6_no_invalid_aria_prop_value_011() {
    let run_with = |html: &str, booleanish| {
        let mut arena = html_arena(html);
        arena.set_settings(markuplint_core::mlast::DocumentSettings {
            booleanish,
            ..Default::default()
        });
        lint(&arena, &spec(), &config(serde_json::json!(true))).violations.len()
    };
    for html in [
        r#"<div aria-hidden=""></div>"#,
        r#"<div aria-atomic=""></div>"#,
        r#"<div aria-live=""></div>"#,
    ] {
        assert_eq!(run_with(html, true), 0, "{html}");
        assert_eq!(run_with(html, false), 0, "{html}");
    }
    // `checkbox` requires `aria-checked` of its author
    for html in [r#"<div role="checkbox" aria-checked=""></div>"#] {
        assert_eq!(run_with(html, true), 1, "{html}");
        assert_eq!(run_with(html, false), 1, "{html}");
    }
}

/// The MLAST of a `div` with these attributes, linted by `no-invalid-aria-prop-value`: `(name, value, what the TS engine worked out)`.
fn lint_div(attrs: &[(&str, &str, serde_json::Value)]) -> Vec<crate::test_util::Brief> {
    crate::test_util::lint_mlast_brief(
        "no-invalid-aria-prop-value",
        &crate::test_util::mlast_element("div", attrs, &serde_json::json!({})),
        serde_json::json!({ "rules": { "no-invalid-aria-prop-value": true } }),
    )
}

fn code() -> serde_json::Value {
    serde_json::json!({ "isDynamicValue": true })
}

fn spread() -> serde_json::Value {
    serde_json::json!({ "isDirective": true, "isSpread": true, "isDynamicValue": true })
}

fn plain() -> serde_json::Value {
    serde_json::json!({})
}

/// Rust-only: `mixed` is a value of `aria-checked` for some roles only (`checkbox`, not `radio`), so where the role
/// is not known until it is rendered the value is judged by every type of the property, and a value that no type
/// allows is still invalid.
#[test]
fn v6_no_invalid_aria_prop_value_012() {
    let checked = |value: &'static str| ("aria-checked", value, plain());
    assert_eq!(lint_div(&[("role", "props.role", code()), checked("mixed")]), []);
    assert_eq!(lint_div(&[("role", "props.role", code()), checked("true")]), []);
    assert_eq!(lint_div(&[checked("mixed"), ("v-bind", "props", spread())]), []);
    assert_eq!(
        lint_div(&[
            ("role", "radio", plain()),
            ("v-bind", "props", spread()),
            checked("mixed")
        ]),
        []
    );
    assert_eq!(lint_div(&[("role", "props.role", code()), checked("foo")]).len(), 1);
    // The role that the markup tells decides the type
    assert_eq!(lint_div(&[("role", "radio", plain()), checked("mixed")]).len(), 1);
    assert_eq!(lint_div(&[("role", "checkbox", plain()), checked("mixed")]), []);
}

const _ID_022: &str = "no-invalid-aria-prop-value-022";
/// TS: a number or an integer that is not valid as a whole is reported
#[test]
fn no_invalid_aria_prop_value_022() {
    for (html, col, name, value) in [
        (
            r#"<div role="slider" aria-valuenow="5."></div>"#,
            20,
            "aria-valuenow",
            "5.",
        ),
        (
            r#"<div role="slider" aria-valuenow="+5"></div>"#,
            20,
            "aria-valuenow",
            "+5",
        ),
        (
            r#"<div role="slider" aria-valuenow="5abc"></div>"#,
            20,
            "aria-valuenow",
            "5abc",
        ),
        (
            "<div role=\"slider\" aria-valuenow=\"\u{a0}5\"></div>",
            20,
            "aria-valuenow",
            "\u{a0}5",
        ),
        (
            "<div role=\"slider\" aria-valuenow=\"5\u{a0}\"></div>",
            20,
            "aria-valuenow",
            "5\u{a0}",
        ),
        (r#"<h2 aria-level="2.5">a</h2>"#, 5, "aria-level", "2.5"),
    ] {
        assert_eq!(
            run(html, serde_json::json!(true)),
            vec![violation(
                1,
                col,
                &format!("The \"{value}\" is disallowed on the \"{name}\" ARIA property"),
                &format!("{name}=\"{value}\"")
            )],
            "{html}"
        );
    }
}

const _ID_024: &str = "no-invalid-aria-prop-value-024";
/// TS: an empty value is the absent attribute, and an author error for a required one
#[test]
fn no_invalid_aria_prop_value_024() {
    for html in [
        r#"<div role="button" aria-pressed="">x</div>"#,
        r#"<div role="textbox" aria-describedby=""></div>"#,
        r#"<input type="checkbox" aria-checked="">"#,
        r#"<h2 aria-level="">x</h2>"#,
        r#"<input type="checkbox" role="switch" checked aria-checked="">"#,
        r#"<div role="separator" aria-valuenow=""></div>"#,
    ] {
        assert_eq!(run(html, serde_json::json!(true)), vec![], "{html}");
    }
    assert_eq!(
        run(
            r#"<div role="separator" tabindex="0" aria-valuenow=""></div>"#,
            serde_json::json!(true)
        ),
        vec![violation(
            1,
            36,
            "The \"\" is disallowed on the \"aria-valuenow\" ARIA property",
            "aria-valuenow=\"\""
        )]
    );
    for value in ["", " "] {
        assert_eq!(
            run(
                &format!(r#"<div role="checkbox" aria-label="x" aria-checked="{value}"></div>"#),
                serde_json::json!(true)
            ),
            vec![violation(
                1,
                37,
                &format!("The \"{value}\" is disallowed on the \"aria-checked\" ARIA state"),
                &format!("aria-checked=\"{value}\"")
            )]
        );
    }
}

const _ID_026: &str = "no-invalid-aria-prop-value-026";
/// TS: a value is read with its character references decoded
#[test]
fn no_invalid_aria_prop_value_026() {
    assert_eq!(
        run(r#"<div aria-hidden="&#116;rue"></div>"#, serde_json::json!(true)),
        vec![]
    );
    assert_eq!(
        run(
            r#"<div role="button" aria-pressed="&#x20;"></div>"#,
            serde_json::json!(true)
        ),
        vec![violation(
            1,
            20,
            "The \" \" is disallowed on the \"aria-pressed\" ARIA state",
            "aria-pressed=\"&#x20;\""
        )]
    );
}

const _ID_027: &str = "no-invalid-aria-prop-value-027";
/// TS: an empty value of a property that a subclass role inherits as required
#[test]
fn no_invalid_aria_prop_value_027() {
    assert_eq!(
        run_in(
            r#"<div role="menuitemradio" aria-checked="" tabindex="0">a</div>"#,
            "1.2"
        ),
        vec![violation(
            1,
            27,
            "The \"\" is disallowed on the \"aria-checked\" ARIA state",
            "aria-checked=\"\""
        )]
    );
}

const _ID_028: &str = "no-invalid-aria-prop-value-028";
/// TS: in ARIA 1.1, an empty value of a focusable separator is an author error only for aria-valuenow
#[test]
fn no_invalid_aria_prop_value_028() {
    for html in [
        r#"<div role="separator" tabindex="0" aria-valuenow="5" aria-valuemin=""></div>"#,
        r#"<div role="separator" tabindex="0" aria-valuenow="5" aria-valuemax=""></div>"#,
    ] {
        assert_eq!(run_in(html, "1.1"), vec![], "{html}");
    }
    assert_eq!(
        run_in(r#"<div role="separator" tabindex="0" aria-valuenow=""></div>"#, "1.1"),
        vec![violation(
            1,
            36,
            "The \"\" is disallowed on the \"aria-valuenow\" ARIA property",
            "aria-valuenow=\"\""
        )]
    );
}

const _ID_029: &str = "no-invalid-aria-prop-value-029";
/// TS: an empty value of a property that the implicit role satisfies is the absent attribute
#[test]
fn no_invalid_aria_prop_value_029() {
    assert_eq!(
        run(r#"<hr tabindex="0" aria-valuenow="">"#, serde_json::json!(true)),
        vec![]
    );
}
