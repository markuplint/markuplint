//! #4222: every place that reads a selector from the spec or the config reports one the
//! parser rejects. Each test breaks one input and fails if that site goes back to dropping
//! it silently.
//!
//! Test ID mapping (Rust-only):
//!   v6_lint_diagnostics_010  — `require-ancestor`: spec `descendantOf`
//!   v6_lint_diagnostics_011  — `no-disallowed-ancestor`: spec `forbiddenAncestors`
//!   v6_lint_diagnostics_012  — `no-ineffective-attr`: spec `ineffective`
//!   v6_lint_diagnostics_013  — ARIA resolution: spec `aria.conditions`
//!   v6_lint_diagnostics_014  — `require-element`: config selector
//!   v6_lint_diagnostics_015  — `no-restricted-element`: config selector
//!   v6_lint_diagnostics_016  — `head-element-order`: config selector
//!   v6_lint_diagnostics_017  — pretenders: config selector, which fails the document
//!   v6_lint_diagnostics_018  — `require-attr`: spec `required`
//!   v6_lint_diagnostics_019  — `no-disallowed-attr`: spec `condition`
//!   v6_lint_diagnostics_020  — `permitted-contents`: spec content model
//!   v6_lint_diagnostics_021  — `permitted-contents`: spec transparent model
//!   v6_lint_diagnostics_022  — the role of an element: spec `aria.conditions` that gives one
//!   v6_lint_diagnostics_023  — `:model()`: an entry of a content model category
//!   v6_lint_diagnostics_024  — `no-deprecated-attr`: spec `deprecatedWhen`
//!   v6_lint_diagnostics_025  — a selector that several rules come to is one warning
//!   v6_lint_diagnostics_026  — the result of a config selector fails the file, that of a spec selector does not
//!   v6_lint_diagnostics_027  — a regular expression literal of a type, in the config and in the spec

use serde_json::Value;

use crate::lint::{LintConfig, lint};
use markuplint_types::spec::load_spec;
use markuplint_types::spec::types::MLMLSpec;

const SPEC_JSON: &str = include_str!("../../../packages/@markuplint/html-spec/index.json");

fn spec_with(edit: impl FnOnce(&mut Value)) -> MLMLSpec {
    let mut json: Value = serde_json::from_str(SPEC_JSON).unwrap();
    edit(&mut json);
    load_spec(&json.to_string()).unwrap()
}

fn element_spec<'a>(json: &'a mut Value, name: &str) -> &'a mut Value {
    json["specs"]
        .as_array_mut()
        .unwrap()
        .iter_mut()
        .find(|s| s["name"] == name)
        .unwrap()
}

type Reported = (Option<String>, String, String);

/// `(rule id, origin, selector)` of what `lint` reported.
fn reported(html: &str, spec: &MLMLSpec, config: Value) -> Vec<Reported> {
    let arena = crate::test_util::html_arena(html);
    let config: LintConfig = serde_json::from_value(config).unwrap();
    lint(&arena, spec, &config)
        .diagnostics
        .into_iter()
        .map(|d| (d.rule_id, d.origin, d.selector))
        .collect()
}

fn entry(rule: Option<&str>, origin: &str, selector: &str) -> Reported {
    (rule.map(str::to_string), origin.to_string(), selector.to_string())
}

#[test]
fn v6_lint_diagnostics_010() {
    let spec = spec_with(|j| element_spec(j, "area")["contentModel"]["descendantOf"] = "map:bad(".into());
    let got = reported(
        "<area>",
        &spec,
        serde_json::json!({ "rules": { "require-ancestor": true } }),
    );
    assert_eq!(
        got,
        vec![entry(
            Some("require-ancestor"),
            "spec content model descendantOf",
            "map:bad("
        )]
    );
}

#[test]
fn v6_lint_diagnostics_011() {
    let spec = spec_with(|j| {
        element_spec(j, "address")["contentModel"]["forbiddenAncestors"] = serde_json::json!(["address:bad("]);
    });
    let got = reported(
        "<address></address>",
        &spec,
        serde_json::json!({ "rules": { "no-disallowed-ancestor": true } }),
    );
    assert_eq!(
        got,
        vec![entry(
            Some("no-disallowed-ancestor"),
            "spec content model forbiddenAncestors",
            "address:bad("
        )]
    );
}

#[test]
fn v6_lint_diagnostics_012() {
    let spec = spec_with(|j| {
        element_spec(j, "iframe")["attributes"]["src"]["ineffective"] = serde_json::json!(["iframe:bad("]);
    });
    let got = reported(
        r#"<iframe src="a"></iframe>"#,
        &spec,
        serde_json::json!({ "rules": { "no-ineffective-attr": true } }),
    );
    assert_eq!(
        got,
        vec![entry(
            Some("no-ineffective-attr"),
            "spec attribute ineffective condition",
            "iframe:bad("
        )]
    );
}

#[test]
fn v6_lint_diagnostics_013() {
    let spec = spec_with(|j| {
        element_spec(j, "a")["aria"]["conditions"][":bad("] = serde_json::json!({});
    });
    let got = reported(
        r#"<a href="/" role="link">x</a>"#,
        &spec,
        serde_json::json!({ "rules": { "no-redundant-role": true } }),
    );
    assert!(
        got.iter()
            .any(|(_, origin, selector)| origin == "spec ARIA condition" && selector == ":bad("),
        "{got:?}"
    );
}

#[test]
fn v6_lint_diagnostics_014() {
    let got = reported(
        "<div></div>",
        &spec_with(|_| {}),
        serde_json::json!({ "rules": { "require-element": ["main:bad("] } }),
    );
    assert_eq!(
        got,
        vec![entry(
            Some("require-element"),
            "config require-element selector",
            "main:bad("
        )]
    );
}

#[test]
fn v6_lint_diagnostics_015() {
    let got = reported(
        "<div></div>",
        &spec_with(|_| {}),
        serde_json::json!({ "rules": { "no-restricted-element": ["div:bad("] } }),
    );
    assert_eq!(
        got,
        vec![entry(
            Some("no-restricted-element"),
            "config no-restricted-element selector",
            "div:bad("
        )]
    );
}

#[test]
fn v6_lint_diagnostics_016() {
    let got = reported(
        "<!doctype html><html><head><title>a</title><meta charset=\"utf-8\"></head><body></body></html>",
        &spec_with(|_| {}),
        serde_json::json!({ "rules": { "head-element-order": ["meta:bad(", "title"] } }),
    );
    assert_eq!(
        got,
        vec![entry(
            Some("head-element-order"),
            "config head-element-order selector",
            "meta:bad("
        )]
    );
}

#[test]
fn v6_lint_diagnostics_017() {
    let violations = crate::test_util::lint_html(
        "<x-foo></x-foo>",
        serde_json::json!({ "pretenders": [{ "selector": "x-foo:bad(", "as": "div" }] }),
    );
    let got: Vec<_> = violations
        .iter()
        .map(|v| (v.rule_id.as_str(), v.severity, v.raw.as_str()))
        .collect();
    assert_eq!(got, [("config-error", crate::violation::Severity::Error, "x-foo:bad(")]);
}

#[test]
fn v6_lint_reports_a_namespace_wildcard_that_is_not_false_once_for_each_element() {
    let violations = crate::test_util::lint_html(
        "<div></div><div></div><p></p>",
        serde_json::json!({ "nodeRules": [{ "selector": "div", "rules": { "a11y/*": true } }] }),
    );
    let messages: Vec<(&str, u32, u32, &str)> = violations
        .iter()
        .map(|v| (v.rule_id.as_str(), v.line, v.col, v.message.as_str()))
        .collect();
    let message = "Namespace wildcard \"a11y/*\" only accepts false; use a specific rule name for options";
    assert_eq!(
        messages,
        [("config-error", 1, 1, message), ("config-error", 1, 1, message)]
    );
}

#[test]
fn v6_lint_reports_no_namespace_wildcard_that_is_false() {
    let violations = crate::test_util::lint_html(
        "<div></div>",
        serde_json::json!({ "nodeRules": [{ "selector": "div", "rules": { "a11y/*": false } }] }),
    );
    assert!(violations.is_empty());
}

#[test]
fn v6_lint_disables_the_rules_of_a_namespace_where_a_wildcard_that_is_false_matches() {
    let html = "<div id=\"a\"></div><div id=\"a\"></div>";
    let rules = serde_json::json!({ "x/dup": { "rules": { "no-duplicate-id": true } } });
    let with_wildcard = |namespace: &str| {
        crate::test_util::lint_html(
            html,
            serde_json::json!({
                "rules": rules,
                "nodeRules": [{ "selector": "div", "rules": { namespace: false } }],
            }),
        )
    };

    assert!(with_wildcard("x/*").is_empty());
    let kept = with_wildcard("y/*");
    assert_eq!(kept.len(), 1);
    assert_eq!(kept[0].rule_id, "no-duplicate-id");
    assert_eq!(kept[0].name.as_deref(), Some("x/dup"));
}

/// The violations of `rule` alone. A selector of the spec that cannot be read is one warning; what depends on it is not
/// judged, so there must be nothing else.
fn linted(html: &str, spec: &MLMLSpec, config: Value) -> Vec<(String, String)> {
    let arena = crate::test_util::html_arena(html);
    let config: LintConfig = serde_json::from_value(config).unwrap();
    lint(&arena, spec, &config)
        .violations
        .into_iter()
        .map(|v| (v.rule_id, v.message))
        .collect()
}

/// Asserts what `html` has with the selector that `edit` breaks: the diagnostic, and the warning as the only violation.
/// `html` has a violation of `rule` with the spec as it is, or it would say nothing of what the selector decides.
fn assert_not_judged(rule: &str, html: &str, origin: &str, selector: &str, edit: impl FnOnce(&mut Value)) {
    let config = serde_json::json!({ "rules": { rule: true } });
    let as_it_is = linted(html, &spec_with(|_| {}), config.clone());
    assert!(as_it_is.iter().any(|(id, _)| id == rule), "{as_it_is:?}");

    let broken = spec_with(edit);
    assert_eq!(
        reported(html, &broken, config.clone()),
        [entry(Some(rule), origin, selector)]
    );
    let violations = linted(html, &broken, config);
    assert_eq!(violations.len(), 1, "{violations:?}");
    assert_eq!(violations[0].0, "config-error");
    let message = &violations[0].1;
    assert!(
        message.starts_with(&format!("Invalid selector: \"{selector}\""))
            && message.ends_with(&format!(" in the {origin}")),
        "{message}"
    );
}

#[test]
fn v6_lint_diagnostics_018() {
    assert_not_judged(
        "require-attr",
        "<video><source></video>",
        "spec attribute condition",
        "source:bad(",
        |j| element_spec(j, "source")["attributes"]["src"]["required"] = "source:bad(".into(),
    );
}

#[test]
fn v6_lint_diagnostics_019() {
    assert_not_judged(
        "no-disallowed-attr",
        "<picture><source src=\"a\" srcset=\"a\"><img src=\"a\" alt=\"\"></picture>",
        "spec attribute condition",
        "source:bad(",
        |j| element_spec(j, "source")["attributes"]["src"]["condition"] = "source:bad(".into(),
    );
}

#[test]
fn v6_lint_diagnostics_020() {
    assert_not_judged(
        "permitted-contents",
        "<ul><div></div></ul>",
        "spec content model",
        "li:bad(",
        |j| element_spec(j, "ul")["contentModel"]["contents"] = serde_json::json!([{ "zeroOrMore": "li:bad(" }]),
    );
}

#[test]
fn v6_lint_diagnostics_021() {
    assert_not_judged(
        "permitted-contents",
        "<a href=\"/\"><button>a</button></a>",
        "spec content model",
        ":not(a:bad()",
        |j| {
            element_spec(j, "a")["contentModel"]["contents"] = serde_json::json!([{ "transparent": ":not(a:bad()" }]);
        },
    );
}

#[test]
fn v6_lint_diagnostics_022() {
    assert_not_judged(
        "no-redundant-role",
        "<nav role=\"navigation\"></nav>",
        "spec ARIA condition",
        "nav:bad(",
        |j| {
            element_spec(j, "nav")["aria"]["conditions"] =
                serde_json::json!({ "nav:bad(": { "implicitRole": "region" } });
        },
    );
}

#[test]
fn v6_lint_diagnostics_023() {
    assert_not_judged(
        "permitted-contents",
        "<span><div></div></span>",
        "spec content model",
        "b:bad(",
        |j| {
            j["def"]["#contentModels"]["#phrasing"]
                .as_array_mut()
                .unwrap()
                .push("b:bad(".into());
        },
    );
}

#[test]
fn v6_lint_diagnostics_024() {
    assert_not_judged(
        "no-deprecated-attr",
        "<script type=\"text/javascript\"></script>",
        "spec attribute deprecatedWhen",
        "script:bad(",
        |j| element_spec(j, "script")["attributes"]["type"]["deprecatedWhen"] = "script:bad(".into(),
    );
}

#[test]
fn v6_lint_diagnostics_025() {
    let spec = spec_with(|j| {
        element_spec(j, "nav")["aria"]["conditions"] =
            serde_json::json!({ "nav:bad(": { "implicitRole": "region", "permittedRoles": true } });
    });
    let config = serde_json::json!({ "rules": { "no-redundant-role": true, "permitted-roles": true } });
    let html = "<nav role=\"navigation\"></nav><nav role=\"button\"></nav>";
    let origin = "spec ARIA condition";
    assert_eq!(
        reported(html, &spec, config.clone()),
        [
            entry(Some("no-redundant-role"), origin, "nav:bad("),
            entry(Some("permitted-roles"), origin, "nav:bad("),
        ]
    );
    let violations = linted(html, &spec, config);
    let rule_ids: Vec<_> = violations.iter().map(|(rule_id, _)| rule_id.as_str()).collect();
    assert_eq!(rule_ids, ["config-error"], "{violations:?}");
}

#[test]
fn v6_lint_diagnostics_026() {
    let result = |spec: &MLMLSpec, config: Value| {
        let config: LintConfig = serde_json::from_value(config).unwrap();
        lint(&crate::test_util::html_arena("<ul><li></li></ul>"), spec, &config)
    };
    let of_config = result(
        &spec_with(|_| {}),
        serde_json::json!({ "rules": { "no-restricted-element": ["li:nothing"] } }),
    );
    assert_eq!(
        of_config.fatal_error().as_deref(),
        Some("InvalidSelectorError: Unsupported pseudo :nothing selector. (li:nothing)")
    );

    let of_spec = result(
        &spec_with(|j| {
            element_spec(j, "ul")["contentModel"]["contents"] = serde_json::json!([{ "zeroOrMore": "li:nothing" }]);
        }),
        serde_json::json!({ "rules": { "permitted-contents": true, "require-attr": ["id"] } }),
    );
    assert_eq!(of_spec.fatal_error(), None);
    let violations: Vec<_> = of_spec
        .violations
        .iter()
        .map(|v| (v.rule_id.as_str(), v.message.as_str()))
        .collect();
    assert_eq!(
        violations,
        [
            (
                "config-error",
                "Invalid selector: \"li:nothing\" (Unsupported pseudo :nothing selector.) in the spec content model"
            ),
            ("require-attr", "The \"ul\" element expects the \"id\" attribute"),
            ("require-attr", "The \"li\" element expects the \"id\" attribute"),
        ]
    );
}

/// A regular expression literal of a type that cannot be read: TS throws an `InvalidRegexLiteralError`.
#[test]
fn v6_lint_diagnostics_027() {
    let result = |spec: &MLMLSpec, rules: Value| {
        let config: LintConfig = serde_json::from_value(serde_json::json!({ "rules": rules })).unwrap();
        lint(
            &crate::test_util::html_arena("<p dir=\"a\" title=\"a\"></p>"),
            spec,
            &config,
        )
    };
    let of_config = |rules: Value| result(&spec_with(|_| {}), rules).fatal_error();
    let message = "Invalid regular expression literal \"/[/\"";
    let entry = serde_json::json!([{ "name": "title", "value": { "pattern": "/[/" } }]);
    assert_eq!(
        of_config(serde_json::json!({ "no-restricted-attr": { "options": { "disallowAttrs": entry } } })).as_deref(),
        Some(message)
    );
    assert_eq!(
        of_config(serde_json::json!({ "no-invalid-attr-value": { "options": { "allowAttrs": entry } } })).as_deref(),
        Some(message)
    );
    assert_eq!(
        of_config(serde_json::json!({ "class-naming": "/[/", "no-hardcoded-id": true })),
        None,
        "there is no class to compare with the pattern"
    );

    let of_spec = result(
        &spec_with(|j| {
            j["def"]["#globalAttrs"]["#HTMLGlobalAttrs"]["title"]["type"] = serde_json::json!({ "pattern": "/[/" });
        }),
        serde_json::json!({ "no-invalid-attr-value": true }),
    );
    assert_eq!(of_spec.fatal_error(), None);
    let violations: Vec<_> = of_spec
        .violations
        .iter()
        .map(|v| (v.rule_id.as_str(), v.message.as_str()))
        .collect();
    assert_eq!(
        violations,
        [
            (
                "config-error",
                "Invalid regular expression literal \"/[/\" in the spec type of the \"title\" attribute"
            ),
            (
                "no-invalid-attr-value",
                "The \"dir\" attribute expects either \"ltr\", \"rtl\", \"auto\""
            ),
        ]
    );
}
