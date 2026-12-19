//! Tests for `no-experimental-features` rule.
//!
//! Test ID mapping (TS → Rust):
//!   no-experimental-features-001         → no_experimental_features_001
//!   no-experimental-features-002           → no_experimental_features_002
//!   no-experimental-features-003         → no_experimental_features_003
//!   no-experimental-features-004      → no_experimental_features_004
//!   v6_no_experimental_features_001  — Rust-only: message, position and `raw` of an attribute report
//!   v6_no_experimental_features_002  — Rust-only: global attributes and element attributes merged over them
//!   v6_no_experimental_features_003  — Rust-only: the attribute name is matched as the DOM names it, the element name lower-cased
//!   v6_no_experimental_features_004  — Rust-only: `ignoreFeatures` keys
//!   v6_no_experimental_features_005  — Rust-only: per-node `ignoreFeatures` and `rules: false`
//!   v6_no_experimental_features_006  — Rust-only: what is not checked
//!   v6_no_experimental_features_007  — Rust-only: a pretender is gated by the namespace of the element it pretends to be

use crate::lint::{LintConfig, lint};
use crate::violation::{Severity, Violation};
use markuplint_dom::html_builder;
use markuplint_types::spec::load_spec;
use markuplint_types::spec::types::MLMLSpec;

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

fn spec() -> MLMLSpec {
    load_spec(include_str!("../../../../../packages/@markuplint/html-spec/index.json")).unwrap()
}

fn run_config(html: &str, config: serde_json::Value) -> Vec<Violation> {
    let arena = html_arena(html);
    let spec = spec();
    let config: LintConfig = serde_json::from_value(config).unwrap();
    lint(&arena, &spec, &config).violations
}

fn run_rule(html: &str, rule: serde_json::Value) -> Vec<Violation> {
    run_config(
        html,
        serde_json::json!({ "rules": { "no-experimental-features": rule } }),
    )
}

fn run(html: &str) -> Vec<Violation> {
    run_rule(html, serde_json::json!(true))
}

fn ignoring(html: &str, ignore: &[&str]) -> Vec<Violation> {
    run_rule(html, serde_json::json!({ "options": { "ignoreFeatures": ignore } }))
}

/// Asserts each violation's `(line, col, attribute name)` in order; `raw` is the name.
fn assert_experimental(violations: &[Violation], expected: &[(u32, u32, &str)]) {
    assert_eq!(violations.len(), expected.len(), "{violations:?}");
    for (v, &(line, col, name)) in violations.iter().zip(expected) {
        assert_eq!(v.rule_id, "no-experimental-features");
        assert_eq!(v.severity, Severity::Warning);
        assert_eq!(v.message, format!("The \"{name}\" attribute is experimental"));
        assert_eq!(v.line, line);
        assert_eq!(v.col, col);
        assert_eq!(v.raw, name);
    }
}

/// TS: `[no-experimental-features-001]` warns about experimental attributes
#[test]
fn no_experimental_features_001() {
    const _ID: &str = "no-experimental-features-001";
    let violations = run("<iframe credentialless></iframe>");
    assert_eq!(violations.len(), 1);
    assert!(violations[0].message.contains("experimental"));
    assert!(violations[0].message.contains("\"credentialless\""));
}

/// TS: `[no-experimental-features-002]` ignore attribute by pattern
#[test]
fn no_experimental_features_002() {
    const _ID: &str = "no-experimental-features-002";
    let violations = ignoring("<iframe credentialless></iframe>", &["iframe[credentialless]"]);
    assert!(violations.is_empty(), "{violations:?}");
}

/// TS: `[no-experimental-features-003]` severity is warning by default
#[test]
fn no_experimental_features_003() {
    const _ID: &str = "no-experimental-features-003";
    let violations = run("<iframe credentialless></iframe>");
    assert_eq!(violations.len(), 1);
    assert_eq!(violations[0].severity, Severity::Warning);
}

/// Rust-only: the report points at the attribute name. Expected values are the TS output.
#[test]
fn v6_no_experimental_features_001() {
    assert_experimental(&run("<iframe credentialless></iframe>"), &[(1, 9, "credentialless")]);
    assert_experimental(&run("<iframe\n  credentialless></iframe>"), &[(2, 3, "credentialless")]);
    assert_experimental(
        &ignoring(
            "<iframe credentialless csp=\"default-src 'self'\"></iframe>",
            &["iframe[credentialless]"],
        ),
        &[(1, 24, "csp")],
    );
}

/// Rust-only: TS `getAttrSpecs()` merges the enabled global attributes under the element's own,
/// so an experimental global attribute (`focusgroup`) is reported on any HTML element. Expected
/// values are the TS output.
#[test]
fn v6_no_experimental_features_002() {
    assert_experimental(
        &run("<div focusgroup></div><p elementtiming=\"x\"></p>"),
        &[(1, 6, "focusgroup"), (1, 26, "elementtiming")],
    );
    assert_experimental(
        &run("<button interestfor=\"x\"></button><template shadowrootreferencetarget=\"x\"></template>"),
        &[(1, 9, "interestfor"), (1, 44, "shadowrootreferencetarget")],
    );
    assert_experimental(&run("<input type=\"checkbox\" switch>"), &[(1, 24, "switch")]);
}

/// Rust-only: TS compares the attribute name as written with the spec's name, so
/// `CREDENTIALLESS` is not found and only the spec's own spelling `privateToken` is; the element
/// name is the lower-cased local name. Expected values are the TS output.
#[test]
fn v6_no_experimental_features_003() {
    assert_experimental(&run("<IFRAME CREDENTIALLESS></IFRAME>"), &[(1, 9, "CREDENTIALLESS")]);
    assert_experimental(
        &run("<iframe privateToken=\"x\"></iframe><iframe privatetoken=\"x\"></iframe>"),
        &[(1, 9, "privateToken"), (1, 43, "privatetoken")],
    );
    assert_experimental(&run("<IFRAME credentialless></IFRAME>"), &[(1, 9, "credentialless")]);
}

/// Rust-only: an attribute is ignored only by its `element[attribute]` key, matched
/// case-sensitively against the lower-cased element name; a bare attribute or element name does
/// not ignore it. Expected values are the TS output.
#[test]
fn v6_no_experimental_features_004() {
    assert_experimental(
        &ignoring("<iframe credentialless></iframe>", &["credentialless", "iframe"]),
        &[(1, 9, "credentialless")],
    );
    assert!(ignoring("<iframe credentialless></iframe>", &["IFRAME[credentialless]"]).is_empty());
    assert!(ignoring("<IFRAME credentialless></IFRAME>", &["iframe[credentialless]"]).is_empty());
}

/// Rust-only: an element's own `ignoreFeatures` replaces the global list, and a node rule can
/// disable the rule for one element. Expected values are the TS output.
#[test]
fn v6_no_experimental_features_005() {
    let html = "<iframe credentialless data-x></iframe><iframe credentialless></iframe>";
    let violations = run_config(
        html,
        serde_json::json!({
            "rules": { "no-experimental-features": true },
            "nodeRules": [{
                "selector": "[data-x]",
                "rules": { "no-experimental-features": { "options": { "ignoreFeatures": ["iframe[credentialless]"] } } }
            }]
        }),
    );
    assert_experimental(&violations, &[(1, 48, "credentialless")]);
    let violations = run_config(
        html,
        serde_json::json!({
            "rules": { "no-experimental-features": { "options": { "ignoreFeatures": ["iframe[credentialless]"] } } },
            "nodeRules": [{
                "selector": "[data-x]",
                "rules": { "no-experimental-features": { "options": { "ignoreFeatures": [] } } }
            }]
        }),
    );
    assert_experimental(&violations, &[(1, 9, "credentialless")]);
    let violations = run_config(
        html,
        serde_json::json!({
            "rules": { "no-experimental-features": true },
            "nodeRules": [{ "selector": "[data-x]", "rules": { "no-experimental-features": false } }]
        }),
    );
    assert_experimental(&violations, &[(1, 48, "credentialless")]);
}

/// Rust-only: custom elements, foreign elements, standard features and non-standard-only
/// features are not reported, nor is anything when the rule is off. Expected values are the TS
/// output.
#[test]
fn v6_no_experimental_features_006() {
    assert!(run("<x-iframe credentialless></x-iframe><svg><g credentialless></g></svg>").is_empty());
    assert!(run("<div></div><div class=\"test\"></div>").is_empty());
    assert!(run("<canvas moz-opaque></canvas>").is_empty());
    assert!(run_rule("<iframe credentialless></iframe>", serde_json::json!(false)).is_empty());
}

fn run_pretended(html: &str, pretenders: serde_json::Value) -> Vec<crate::test_util::Brief> {
    crate::test_util::lint_brief(
        "no-experimental-features",
        html,
        serde_json::json!({ "rules": { "no-experimental-features": true }, "pretenders": pretenders }),
    )
}

fn credentialless(col: u32) -> Vec<crate::test_util::Brief> {
    vec![crate::test_util::brief(
        crate::violation::Severity::Warning,
        1,
        col,
        "The \"credentialless\" attribute is experimental",
        "credentialless",
    )]
}

/// TS: `[no-experimental-features-004]` — web-component pretendered to
/// experimental HTML reports
#[test]
fn no_experimental_features_004() {
    const _ID: &str = "no-experimental-features-004";
    assert_eq!(
        run_pretended(
            "<x-iframe credentialless></x-iframe>",
            serde_json::json!([{ "selector": "x-iframe", "as": { "element": "iframe", "inheritAttrs": true } }])
        ),
        credentialless(11)
    );
}

/// Rust-only: TS gates on the namespace of the element as written, so a pretender in the
/// SVG namespace is still checked and one written inside `<math>` is not. Expected values
/// from the TS rule.
#[test]
fn v6_no_experimental_features_007() {
    assert_eq!(
        run_pretended(
            "<x-iframe credentialless></x-iframe>",
            serde_json::json!([{ "selector": "x-iframe", "as": { "element": "iframe", "inheritAttrs": true, "namespace": "svg" } }])
        ),
        []
    );
    assert_eq!(
        run_pretended(
            "<x-iframe credentialless></x-iframe>",
            serde_json::json!([{ "selector": "x-iframe", "as": { "element": "iframe", "inheritAttrs": true } }])
        ),
        credentialless(11)
    );
    assert_eq!(
        run_pretended(
            "<math><x-iframe credentialless></x-iframe></math>",
            serde_json::json!([{ "selector": "x-iframe", "as": { "element": "iframe", "inheritAttrs": true } }])
        ),
        []
    );
}

/// The error of the file that a rule fails it with, if any.
fn fatal_error(html: &str, rule: serde_json::Value) -> Option<String> {
    let config: LintConfig =
        serde_json::from_value(serde_json::json!({ "rules": { "no-experimental-features": rule } })).unwrap();
    lint(&html_arena(html), &spec(), &config).fatal_error()
}

/// TS: `[no-experimental-features-022]` an ignoreFeatures key that is not a feature name is an
/// error, not a key that matches nothing
#[test]
fn no_experimental_features_022() {
    const _ID: &str = "no-experimental-features-022";
    for key in ["div[virtualkeyboardpolicy=manual]", "div span"] {
        let error = fatal_error(
            r#"<div virtualkeyboardpolicy="manual"></div>"#,
            serde_json::json!({ "options": { "ignoreFeatures": [key] } }),
        );
        assert!(
            error
                .as_deref()
                .is_some_and(|e| e.contains(&format!(r#""{key}" of "ignoreFeatures" is not a feature"#))),
            "{key}: {error:?}"
        );
    }
}

/// The keys that [`crate::feature_check`] takes, after TS `IGNORE_FEATURE_PATTERN`. Expected values
/// from the TS pattern on the same keys.
#[test]
fn v6_no_experimental_features_ignore_key_001() {
    for key in [
        "dialog",
        "input[list]",
        "svg[xml:lang]",
        "p[msg-*]",
        "a[interestfor]",
        "A-1[x]",
        "p[msg-*x]",
        "p[a\u{85}]",
    ] {
        assert_eq!(
            fatal_error(
                "<div></div>",
                serde_json::json!({ "options": { "ignoreFeatures": [key] } })
            ),
            None,
            "{key}"
        );
    }
    for key in [
        "",
        "1a",
        "p[Msg-*]",
        "p[-*]",
        "p[a-*-*]",
        "p[a b]",
        "p[]",
        "p[x]]",
        "p[x",
        "p[a=b]",
        "p[\u{A0}]",
        "p[\u{FEFF}]",
    ] {
        assert!(
            fatal_error(
                "<div></div>",
                serde_json::json!({ "options": { "ignoreFeatures": [key] } })
            )
            .is_some(),
            "{key:?}"
        );
    }
}

/// TS: `[no-experimental-features-044]` a key of ignoreFeatures with a family of names ignores
/// every member
#[test]
fn no_experimental_features_044() {
    const _ID: &str = "no-experimental-features-044";
    let mut spec = spec();
    let family: markuplint_types::spec::types::Attribute =
        serde_json::from_value(serde_json::json!({ "name": "foo-*", "type": "Any", "experimental": true })).unwrap();
    let div = spec.specs.iter_mut().find(|s| s.name == "div").unwrap();
    div.attributes.insert("foo-*".to_owned(), family);
    let run = |ignore: serde_json::Value| {
        let config: LintConfig = serde_json::from_value(serde_json::json!({
            "rules": { "no-experimental-features": { "options": { "ignoreFeatures": ignore } } }
        }))
        .unwrap();
        lint(&html_arena("<div foo-name foo-x></div>"), &spec, &config).violations
    };
    assert_experimental(&run(serde_json::json!([])), &[(1, 6, "foo-name"), (1, 15, "foo-x")]);
    assert!(run(serde_json::json!(["div[foo-*]"])).is_empty());
}

/// The spec with the keywords of the `value-flagged-fixture.mjs` of the TS rule: `mml:mi` takes
/// `mode` (`experimentalValues: ["b"]`), `tokens` (`experimentalTokens: ["new"]`) and `both` (both).
fn value_flagged_spec() -> MLMLSpec {
    let mut spec = spec();
    let mi = spec.specs.iter_mut().find(|s| s.name == "mml:mi").unwrap();
    for (name, attr) in [
        (
            "mode",
            serde_json::json!({ "name": "mode", "type": { "enum": ["a", "b"] }, "experimentalValues": ["b"] }),
        ),
        (
            "tokens",
            serde_json::json!({ "name": "tokens", "type": "Any", "experimentalTokens": ["new"] }),
        ),
        (
            "both",
            serde_json::json!({ "name": "both", "type": "Any", "experimentalValues": ["b"], "experimentalTokens": ["b"] }),
        ),
    ] {
        mi.attributes
            .insert(name.to_owned(), serde_json::from_value(attr).unwrap());
    }
    spec
}

fn run_value_flagged(html: &str) -> Vec<(u32, u32, String, String)> {
    let config: LintConfig =
        serde_json::from_value(serde_json::json!({ "rules": { "no-experimental-features": true } })).unwrap();
    lint(&html_arena(html), &value_flagged_spec(), &config)
        .violations
        .into_iter()
        .map(|v| (v.line, v.col, v.raw, v.message))
        .collect()
}

fn value_at(line: u32, col: u32, raw: &str, keyword: &str) -> (u32, u32, String, String) {
    (
        line,
        col,
        raw.to_owned(),
        format!("The \"{keyword}\" value is experimental"),
    )
}

/// TS: `[no-experimental-features-029]` a value that experimentalValues lists is reported at the value
#[test]
fn no_experimental_features_029() {
    const _ID: &str = "no-experimental-features-029";
    assert_eq!(
        run_value_flagged(r#"<math><mi mode="b">x</mi></math>"#),
        [value_at(1, 17, "b", "b")]
    );
}

/// TS: `[no-experimental-features-034]` a token that experimentalTokens lists is reported at the
/// token, ASCII case-insensitively
#[test]
fn no_experimental_features_034() {
    const _ID: &str = "no-experimental-features-034";
    assert_eq!(
        run_value_flagged("<math><mi tokens=\"old NEW\r\n  new\">x</mi></math>"),
        [value_at(1, 23, "NEW", "NEW"), value_at(2, 3, "new", "new")]
    );
}

/// TS: `[no-experimental-features-037]` experimentalValues compares the whole value stripped of
/// leading and trailing ASCII whitespace
#[test]
fn no_experimental_features_037() {
    const _ID: &str = "no-experimental-features-037";
    assert_eq!(run_value_flagged(r#"<math><mi mode="b c">x</mi></math>"#), []);
    assert_eq!(
        run_value_flagged(r#"<math><mi mode=" b">x</mi></math>"#),
        [value_at(1, 18, "b", "b")]
    );
    assert_eq!(
        run_value_flagged(r#"<math><mi mode="B ">x</mi></math>"#),
        [value_at(1, 17, "B", "B")]
    );
}

/// TS: `[no-experimental-features-038]` experimentalValues compares the whole value ASCII
/// case-insensitively
#[test]
fn no_experimental_features_038() {
    const _ID: &str = "no-experimental-features-038";
    assert_eq!(
        run_value_flagged(r#"<math><mi mode="B">x</mi></math>"#),
        [value_at(1, 17, "B", "B")]
    );
}

/// TS: `[no-experimental-features-042]` a value of one token that both lists have is reported once
#[test]
fn no_experimental_features_042() {
    const _ID: &str = "no-experimental-features-042";
    assert_eq!(
        run_value_flagged(r#"<math><mi both="b">x</mi></math>"#),
        [value_at(1, 17, "b", "b")]
    );
}

/// TS: `[no-experimental-features-047]` the commands of Declarative Overscroll Actions are
/// experimental
#[test]
fn no_experimental_features_047() {
    const _ID: &str = "no-experimental-features-047";
    for value in ["toggle-overscroll", "show-overscroll", "hide-overscroll"] {
        assert_eq!(
            run_value_flagged(&format!(r#"<button commandfor="m" command="{value}">x</button>"#)),
            [value_at(1, 33, value, value)]
        );
    }
}

/// TS: `[no-experimental-features-048]` an overscroll command is matched ASCII case-insensitively and
/// without ASCII whitespace around it
#[test]
fn no_experimental_features_048() {
    const _ID: &str = "no-experimental-features-048";
    assert_eq!(
        run_value_flagged(
            r#"<button commandfor="m" command="TOGGLE-OVERSCROLL">x</button><button commandfor="m" command=" show-overscroll ">x</button>"#
        ),
        [
            value_at(1, 33, "TOGGLE-OVERSCROLL", "TOGGLE-OVERSCROLL"),
            value_at(1, 95, "show-overscroll", "show-overscroll")
        ]
    );
}

/// TS: `[no-experimental-features-035]` a value written with a character reference is reported
/// where it is written
#[test]
fn no_experimental_features_035() {
    const _ID: &str = "no-experimental-features-035";
    assert_eq!(
        run_value_flagged(r#"<math><mi mode="&#98;">x</mi></math>"#),
        [value_at(1, 17, "&#98;", "b")]
    );
}
