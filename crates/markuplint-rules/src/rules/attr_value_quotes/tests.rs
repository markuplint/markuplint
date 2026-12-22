//! Tests for `attr-value-quotes` rule.
//!
//! Test ID mapping (TS → Rust):
//!   attr-value-quotes-001     → attr_value_quotes_001
//!   attr-value-quotes-002     → attr_value_quotes_002
//!   attr-value-quotes-003     → attr_value_quotes_003
//!   attr-value-quotes-004     → attr_value_quotes_004
//!   attr-value-quotes-005     → attr_value_quotes_005
//!   attr-value-quotes-006     → attr_value_quotes_006
//!   attr-value-quotes-007     — SKIP: Pug parser not available in Rust
//!   attr-value-quotes-008     — SKIP: Vue parser not available in Rust
//!   attr-value-quotes-009     — SKIP: Markdown parser not available in Rust
//!   v6_attr_value_quotes_001  — Rust-only: boolean attr skipped
//!   v6_attr_value_quotes_002  — Rust-only: no-quote attr reported
//!   v6_attr_value_quotes_003  — Rust-only: non-ASCII text before the fixed quotes
//!   v6_attr_value_quotes_004  — Rust-only: whitespace between the equal sign and an unquoted value
//!   v6_attr_value_quotes_005  — Rust-only: a directive is not a quoted string
//!   v6_attr_value_quotes_006  — Rust-only: a value written as code is not a quoted string
//!   v6_attr_value_quotes_007  — Rust-only: an equal sign with no value after it

use crate::lint::{LintConfig, lint};
use crate::test_util::fixed_code;
use crate::violation::Severity;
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

/// TS: `[attr-value-quotes-005]` — empty
#[test]
fn attr_value_quotes_005() {
    const _ID: &str = "attr-value-quotes-005";
    let config = serde_json::json!({ "rules": { "attr-value-quotes": true } });
    assert_eq!(
        fixed_code(r#"<div attr noop=noop foo="bar" hoge='fuga'>"#, &config),
        r#"<div attr noop="noop" foo="bar" hoge="fuga">"#
    );
}

/// TS: `[attr-value-quotes-006]` — empty
#[test]
fn attr_value_quotes_006() {
    const _ID: &str = "attr-value-quotes-006";
    let config = serde_json::json!({ "rules": { "attr-value-quotes": { "value": "single" } } });
    assert_eq!(
        fixed_code(r#"<div attr noop=noop foo="bar" hoge='fuga'>"#, &config),
        "<div attr noop='noop' foo='bar' hoge='fuga'>"
    );
}

/// The quotes go around the value, not right after the equal sign: whitespace between them is
/// not part of the value.
#[test]
fn v6_attr_value_quotes_004() {
    let config = serde_json::json!({ "rules": { "attr-value-quotes": true } });
    assert_eq!(fixed_code("<a b= c></a>", &config), r#"<a b= "c"></a>"#);
    assert_eq!(fixed_code("<a b =\n c></a>", &config), "<a b =\n \"c\"></a>");
}

#[test]
fn v6_attr_value_quotes_003() {
    let config = serde_json::json!({ "rules": { "attr-value-quotes": true } });
    assert_eq!(
        fixed_code("<p>日本語😀</p><div a=b>", &config),
        r#"<p>日本語😀</p><div a="b">"#
    );
}

/// TS: `[attr-value-quotes-001]` — default (double)
#[test]
fn attr_value_quotes_001() {
    const _ID: &str = "attr-value-quotes-001";
    // Exact TS template literal bytes (tab indentation = \t\t)
    let arena = html_arena(
        "\n\t\t<div data-attr=\"value\" data-Attr='db' data-attR=tr>\n\t\t\tlorem\n\t\t\t<p>ipsam</p>\n\t\t</div>\n\t\t",
    );
    let spec = spec();
    // TS default severity for style rules is "warning"; Rust has no category system,
    // so we pass severity explicitly to match TS behavior.
    let config: LintConfig = serde_json::from_value(serde_json::json!({
        "rules": {
            "attr-value-quotes": { "severity": "warning" }
        }
    }))
    .unwrap();
    let result = lint(&arena, &spec, &config);
    assert_eq!(result.violations.len(), 2);
    assert_eq!(result.violations[0].severity, Severity::Warning);
    assert_eq!(
        result.violations[0].message,
        "Attribute value must be quoted with double quotation marks"
    );
    assert_eq!(result.violations[0].line, 2);
    assert_eq!(result.violations[0].col, 26);
    assert_eq!(result.violations[0].raw, "data-Attr='db'");
    assert_eq!(result.violations[1].severity, Severity::Warning);
    assert_eq!(
        result.violations[1].message,
        "Attribute value must be quoted with double quotation marks"
    );
    assert_eq!(result.violations[1].line, 2);
    assert_eq!(result.violations[1].col, 41);
    assert_eq!(result.violations[1].raw, "data-attR=tr");
}

/// TS: `[attr-value-quotes-002]` — double with error severity
#[test]
fn attr_value_quotes_002() {
    const _ID: &str = "attr-value-quotes-002";
    let arena = html_arena(
        "\n\t\t<div data-attr=\"value\" data-Attr='db' data-attR=tr>\n\t\t\tlorem\n\t\t\t<p>ipsam</p>\n\t\t</div>\n\t\t",
    );
    let spec = spec();
    let config: LintConfig = serde_json::from_value(serde_json::json!({
        "rules": {
            "attr-value-quotes": {
                "severity": "error",
                "value": "double"
            }
        }
    }))
    .unwrap();
    let result = lint(&arena, &spec, &config);
    assert_eq!(result.violations.len(), 2);
    assert_eq!(result.violations[0].severity, Severity::Error);
    assert_eq!(
        result.violations[0].message,
        "Attribute value must be quoted with double quotation marks"
    );
    assert_eq!(result.violations[0].line, 2);
    assert_eq!(result.violations[0].col, 26);
    assert_eq!(result.violations[0].raw, "data-Attr='db'");
    assert_eq!(result.violations[1].severity, Severity::Error);
    assert_eq!(result.violations[1].line, 2);
    assert_eq!(result.violations[1].col, 41);
    assert_eq!(result.violations[1].raw, "data-attR=tr");
}

/// TS: `[attr-value-quotes-003]` — single
#[test]
fn attr_value_quotes_003() {
    const _ID: &str = "attr-value-quotes-003";
    let arena = html_arena(
        "\n\t\t<div data-attr=\"value\" data-Attr='db' data-attR=tr>\n\t\t\tlorem\n\t\t\t<p>ipsam</p>\n\t\t</div>\n\t\t",
    );
    let spec = spec();
    let config: LintConfig = serde_json::from_value(serde_json::json!({
        "rules": {
            "attr-value-quotes": {
                "severity": "error",
                "value": "single"
            }
        }
    }))
    .unwrap();
    let result = lint(&arena, &spec, &config);
    assert_eq!(result.violations.len(), 2);
    assert_eq!(result.violations[0].severity, Severity::Error);
    assert_eq!(
        result.violations[0].message,
        "Attribute value must be quoted with single quotation marks"
    );
    assert_eq!(result.violations[0].line, 2);
    assert_eq!(result.violations[0].col, 8);
    assert_eq!(result.violations[0].raw, "data-attr=\"value\"");
    assert_eq!(result.violations[1].severity, Severity::Error);
    assert_eq!(result.violations[1].line, 2);
    assert_eq!(result.violations[1].col, 41);
    assert_eq!(result.violations[1].raw, "data-attR=tr");
}

/// TS: `[attr-value-quotes-004]` — boolean attr (no value)
#[test]
fn attr_value_quotes_004() {
    const _ID: &str = "attr-value-quotes-004";
    let arena = html_arena("\n\t\t<div data-attr>\n\t\t\tlorem\n\t\t\t<p>ipsam</p>\n\t\t</div>\n\t\t");
    let spec = spec();
    let config: LintConfig = serde_json::from_value(serde_json::json!({
        "rules": { "attr-value-quotes": true }
    }))
    .unwrap();
    let result = lint(&arena, &spec, &config);
    assert_eq!(result.violations.len(), 0);
}

/// Rust-only: boolean attr skipped
#[test]
fn v6_attr_value_quotes_001() {
    let arena = html_arena("<input disabled />");
    let spec = spec();
    let config: LintConfig = serde_json::from_value(serde_json::json!({
        "rules": { "attr-value-quotes": true }
    }))
    .unwrap();
    let result = lint(&arena, &spec, &config);
    assert_eq!(result.violations.len(), 0);
}

/// Rust-only: unquoted attr reported
#[test]
fn v6_attr_value_quotes_002() {
    let arena = html_arena("<div class=foo></div>");
    let spec = spec();
    let config: LintConfig = serde_json::from_value(serde_json::json!({
        "rules": { "attr-value-quotes": true }
    }))
    .unwrap();
    let result = lint(&arena, &spec, &config);
    assert_eq!(result.violations.len(), 1);
    assert_eq!(
        result.violations[0].message,
        "Attribute value must be quoted with double quotation marks"
    );
}

/// Rust-only: a directive is not a quoted string; an attribute with an equal sign and no quotes
/// is otherwise reported, a value that is only not known (`isDynamicValue`) as well. TS skips
/// `isExpressionValue`, `isDirective` and an attribute without an equal sign.
#[test]
fn v6_attr_value_quotes_005() {
    let unquoted = |resolved: serde_json::Value| {
        let token = |offset: usize| serde_json::json!({ "uuid": format!("q{offset}"), "raw": "", "offset": offset, "line": 1, "col": offset + 1 });
        let mut attr = serde_json::json!({ "startQuote": token(8), "endQuote": token(11) });
        attr.as_object_mut()
            .unwrap()
            .extend(resolved.as_object().unwrap().clone());
        let json = crate::test_util::mlast_element("a", &[("href", "url", attr)], &serde_json::json!({}));
        crate::test_util::lint_mlast_brief(
            "attr-value-quotes",
            &json,
            serde_json::json!({ "rules": { "attr-value-quotes": true } }),
        )
    };
    assert_eq!(unquoted(serde_json::json!({ "isDynamicValue": true })).len(), 1);
    assert_eq!(unquoted(serde_json::json!({ "isDirective": true })), []);
    assert_eq!(unquoted(serde_json::json!({})).len(), 1);
}

/// Rust-only: a value written as code (`href={url}` in JSX, `:href` in Vue) is not a quoted
/// string whatever it is written with. TS skips `isExpressionValue`.
#[test]
fn v6_attr_value_quotes_006() {
    let token = |offset: usize| serde_json::json!({ "uuid": format!("q{offset}"), "raw": "", "offset": offset, "line": 1, "col": offset + 1 });
    let attr = serde_json::json!({
        "startQuote": token(8),
        "endQuote": token(11),
        "isDynamicValue": true,
        "isExpressionValue": true,
    });
    let json = crate::test_util::mlast_element("a", &[("href", "url", attr)], &serde_json::json!({}));
    assert_eq!(
        crate::test_util::lint_mlast_brief(
            "attr-value-quotes",
            &json,
            serde_json::json!({ "rules": { "attr-value-quotes": true } }),
        ),
        []
    );
}

/// Rust-only: the attribute has an equal sign, so it is not a boolean attribute that is written by its name alone.
#[test]
fn v6_attr_value_quotes_007() {
    for (html, count) in [("<p a=></p>", 1), ("<p a= ></p>", 1), ("<p a></p>", 0)] {
        let found = crate::test_util::lint_brief(
            "attr-value-quotes",
            html,
            serde_json::json!({ "rules": { "attr-value-quotes": true } }),
        );
        assert_eq!(found.len(), count, "{html}");
    }
}
