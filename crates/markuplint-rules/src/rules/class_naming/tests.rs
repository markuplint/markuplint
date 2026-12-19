//! Tests for `class-naming` rule.
//!
//! Test ID mapping (TS → Rust):
//!   class-naming-001    → class_naming_001
//!   class-naming-002  → class_naming_002
//!   class-naming-003  → class_naming_003
//!   class-naming-004  → class_naming_004
//!   class-naming-005    → class_naming_005
//!   class-naming-006  → class_naming_006
//!   class-naming-007    → class_naming_007
//!   class-naming-009  → class_naming_009
//!   class-naming-010  → class_naming_010
//!   class-naming-017  → class_naming_017
//!   class-naming-012   → class_naming_012
//!   class-naming-013 → class_naming_013
//!   class-naming-014 → class_naming_014
//!   class-naming-016 → class_naming_016
//!   class-naming-015 → class_naming_015
//!   class-naming-018  → class_naming_018
//!   class-naming-008    — SKIP: dynamic value (JSX parser)
//!   class-naming-011   — SKIP: Pug parser
//!   v6_class_naming_001       — Rust-only: an empty-string pattern is a no-op
//!   v6_class_naming_002       — Rust-only: the attribute is read by its resolved name; dynamic values are skipped
//!   v6_class_naming_003       — Rust-only: a directive is not the `class` attribute
//!   v6_class_naming_004       — Rust-only: an array of empty strings is a no-op
//!   v6_class_naming_005       — Rust-only: a pattern that is not `/…/` is the class name itself; the list splits at JS white space

use crate::lint::{LintConfig, lint};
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

/// TS: `[class-naming-001]` — pass class name
#[test]
fn class_naming_001() {
    const _ID: &str = "class-naming-001";
    let arena = html_arena(
        "\n\t\t<div class=\"c-root\">\n\t\t\t<div class=\"c-root__el\"></div>\n\t\t\t<div class=\"c-root__el2\"></div>\n\t\t</div>\n\t\t",
    );
    let spec = spec();
    let config: LintConfig = serde_json::from_value(serde_json::json!({
        "rules": {
            "class-naming": {
                "severity": "error",
                "value": "/^c-[a-z]+/"
            }
        }
    }))
    .unwrap();
    let result = lint(&arena, &spec, &config);
    assert_eq!(result.violations.len(), 0);
}

/// TS: `[class-naming-002]` — unmatched with nodeRule override
#[test]
fn class_naming_002() {
    const _ID: &str = "class-naming-002";
    let arena = html_arena(
        "\n\t\t<div class=\"c-root\">\n\t\t\t<div class=\"c-root__el\"></div>\n\t\t\t<div class=\"c-root__el2\"></div>\n\t\t</div>\n\t\t",
    );
    let spec = spec();
    let config: LintConfig = serde_json::from_value(serde_json::json!({
        "rules": {
            "class-naming": {
                "severity": "error",
                "value": "/^c-[a-z]+/"
            }
        },
        "nodeRules": [
            {
                "selector": "[class^=\"c-\"]:not([class*=\"__\"])",
                "rules": {
                    "class-naming": {
                        "severity": "error",
                        "value": "/^c-[a-z]+__[a-z0-9]+/"
                    }
                }
            }
        ]
    }))
    .unwrap();
    let result = lint(&arena, &spec, &config);
    assert_eq!(result.violations.len(), 1);
    assert_eq!(result.violations[0].severity, Severity::Error);
    assert_eq!(
        result.violations[0].message,
        "The \"c-root\" class name is unmatched with the below patterns: \"/^c-[a-z]+__[a-z0-9]+/\""
    );
    assert_eq!(result.violations[0].line, 2);
    assert_eq!(result.violations[0].col, 15);
    assert_eq!(result.violations[0].raw, "c-root");
}

/// TS: `[class-naming-003]` — childNodeRules
#[test]
fn class_naming_003() {
    const _ID: &str = "class-naming-003";
    let arena = html_arena("\n\t\t<div class=\"c-root\">\n\t\t\t<div class=\"c-root_x\"></div>\n\t\t</div>\n\t\t");
    let spec = spec();
    let config: LintConfig = serde_json::from_value(serde_json::json!({
        "rules": {
            "class-naming": {
                "severity": "error",
                "value": "/^c-[a-z]+/"
            }
        },
        "childNodeRules": [
            {
                "selector": "[class^=\"c-\"]:not([class*=\"__\"])",
                "rules": {
                    "class-naming": {
                        "severity": "error",
                        "value": "/^c-[a-z]+__[a-z0-9]+/"
                    }
                }
            }
        ]
    }))
    .unwrap();
    let result = lint(&arena, &spec, &config);
    assert_eq!(result.violations.len(), 1);
    assert_eq!(result.violations[0].severity, Severity::Error);
    assert_eq!(
        result.violations[0].message,
        "The \"c-root_x\" class name is unmatched with the below patterns: \"/^c-[a-z]+__[a-z0-9]+/\""
    );
    assert_eq!(result.violations[0].line, 3);
    assert_eq!(result.violations[0].col, 16);
    assert_eq!(result.violations[0].raw, "c-root_x");
}

/// TS: `[class-naming-004]` — unmatched class name (2)
#[test]
fn class_naming_004() {
    const _ID: &str = "class-naming-004";
    let arena = html_arena(
        "\n\t\t<div class=\"c-root\">\n\t\t\t<div class=\"c-root__x\">\n\t\t\t\t<div class=\"c-root__y\"></div>\n\t\t\t\t<main>\n\t\t\t\t\t<div class=\"hoge\"></div>\n\t\t\t\t</main>\n\t\t\t</div>\n\t\t</div>\n\t\t",
    );
    let spec = spec();
    let config: LintConfig = serde_json::from_value(serde_json::json!({
        "rules": {
            "class-naming": {
                "severity": "error",
                "value": "/^c-[a-z]+/"
            }
        }
    }))
    .unwrap();
    let result = lint(&arena, &spec, &config);
    assert_eq!(result.violations.len(), 1);
    assert_eq!(result.violations[0].severity, Severity::Error);
    assert_eq!(
        result.violations[0].message,
        "The \"hoge\" class name is unmatched with the below patterns: \"/^c-[a-z]+/\""
    );
    assert_eq!(result.violations[0].line, 6);
    assert_eq!(result.violations[0].col, 18);
    assert_eq!(result.violations[0].raw, "hoge");
}

/// TS: `[class-naming-005]` — multi pattern
#[test]
fn class_naming_005() {
    const _ID: &str = "class-naming-005";
    let arena = html_arena(
        "\n\t\t<div class=\"c-root\">\n\t\t\t<div class=\"c-root__el\"></div>\n\t\t\t<div class=\"exceptional\"></div>\n\t\t</div>\n\t\t",
    );
    let spec = spec();
    let config: LintConfig = serde_json::from_value(serde_json::json!({
        "rules": {
            "class-naming": {
                "severity": "error",
                "value": ["/^c-[a-z]+/", "exceptional"]
            }
        }
    }))
    .unwrap();
    let result = lint(&arena, &spec, &config);
    assert_eq!(result.violations.len(), 0);
}

/// TS: `[class-naming-006]` — childNodeRules multi selectors
#[test]
fn class_naming_006() {
    const _ID: &str = "class-naming-006";
    // Exact TS template literal bytes
    let arena = html_arena(
        "\n\t\t<div class=\"c-root\">\n\t\t\t<div class=\"c-root__x\">\n\t\t\t\t<div class=\"c-root__y\"></div>\n\t\t\t\t<main>\n\t\t\t\t\t<div class=\"hoge\"></div>\n\t\t\t\t</main>\n\t\t\t</div>\n\t\t</div>\n\t\t",
    );
    let spec = spec();
    let config: LintConfig = serde_json::from_value(serde_json::json!({
        "rules": {
            "class-naming": {
                "severity": "error",
                "value": "/^c-[a-z]+/"
            }
        },
        "childNodeRules": [
            {
                "selector": ":where([class^=\"c-\"]:not([class*=\"__\"]))",
                "rules": {
                    "class-naming": {
                        "severity": "error",
                        "value": "/^c-[a-z]+__[a-z0-9]+/"
                    }
                },
                "inheritance": true
            },
            {
                "selector": "main",
                "rules": {
                    "class-naming": {
                        "severity": "error",
                        "value": "hoge2"
                    }
                },
                "inheritance": true
            }
        ]
    }))
    .unwrap();
    let result = lint(&arena, &spec, &config);
    assert_eq!(result.violations.len(), 1);
    assert_eq!(result.violations[0].severity, Severity::Error);
    assert_eq!(
        result.violations[0].message,
        "The \"hoge\" class name is unmatched with the below patterns: \"hoge2\""
    );
    assert_eq!(result.violations[0].line, 6);
    assert_eq!(result.violations[0].col, 18);
    assert_eq!(result.violations[0].raw, "hoge");
}

/// TS: `[class-naming-007]` — childNodeRules multi selectors (No error)
#[test]
fn class_naming_007() {
    const _ID: &str = "class-naming-007";
    let arena = html_arena(
        "\n\t\t<div class=\"c-root\">\n\t\t\t<div class=\"c-root__x\">\n\t\t\t\t<div class=\"c-root__y\"></div>\n\t\t\t\t<main>\n\t\t\t\t\t<div class=\"hoge\"></div>\n\t\t\t\t</main>\n\t\t\t</div>\n\t\t</div>\n\t\t",
    );
    let spec = spec();
    let config: LintConfig = serde_json::from_value(serde_json::json!({
        "rules": {
            "class-naming": {
                "severity": "error",
                "value": "/^c-[a-z]+/"
            }
        },
        "childNodeRules": [
            {
                "selector": ":where([class^=\"c-\"]:not([class*=\"__\"]))",
                "rules": {
                    "class-naming": {
                        "severity": "error",
                        "value": "/^c-[a-z]+__[a-z0-9]+/"
                    }
                },
                "inheritance": true
            },
            {
                "selector": "main",
                "rules": {
                    "class-naming": {
                        "severity": "error",
                        "value": "/^(?!c-).+$/"
                    }
                },
                "inheritance": true
            }
        ]
    }))
    .unwrap();
    let result = lint(&arena, &spec, &config);
    assert_eq!(result.violations.len(), 0);
}

/// TS: `[class-naming-009]` — regexSelector
#[test]
fn class_naming_009() {
    const _ID: &str = "class-naming-009";
    let arena = html_arena(
        "<section class=\"Card\">\n\t<div class=\"Card__header\">\n\t\t<div class=\"Heading\"><h3 class=\"Heading__lv3\">Title</h3></div>\n\t</div>\n\t<div class=\"Card__body\">\n\t\t<div class=\"List\">\n\t\t\t<ul class=\"List__group\">\n\t\t\t\t<li>...</li>\n\t\t\t\t<li>...</li>\n\t\t\t\t<li>...</li>\n\t\t\t</ul>\n\t\t</div>\n\t</div>\n</section>\n\n<section class=\"Card\">\n\t<div class=\"Card__header\">\n\t\t<!-- 👎 It is \"Card\" scope, Don't use the element owned \"Heading\" -->\n\t\t<h3 class=\"Heading__lv3\">Title</h3>\n\t</div>\n\t<div class=\"Card__body\">\n\t\t<div class=\"Card__body-el\">...</div>\n\t\t<!-- 👎 It is \"Card\" scope, Don't use the element owned \"List\" -->\n\t\t<ul class=\"List__group\">\n\t\t\t<li>...</li>\n\t\t\t<li>...</li>\n\t\t\t<li>...</li>\n\t\t</ul>\n\t\t<div class=\"List\">\n\t\t\t<!-- 👎 It is not \"Card\" scope instead of \"List\" scope here -->\n\t\t\t<ul class=\"Card__list\">\n\t\t\t\t<li>...</li>\n\t\t\t\t<li>...</li>\n\t\t\t\t<li>...</li>\n\t\t\t</ul>\n\t\t</div>\n\t</div>\n</section>\n",
    );
    let spec = spec();
    let config: LintConfig = serde_json::from_value(serde_json::json!({
        "rules": { "class-naming": "/.+/" },
        "childNodeRules": [
            {
                "regexSelector": {
                    "attrName": "class",
                    "attrValue": "/^(?<BlockName>[A-Z][a-z0-9]+)(?:__[a-z][a-z0-9-]+)?$/"
                },
                "rules": {
                    "class-naming": {
                        "value": ["/^{{BlockName}}__[a-z][a-z0-9-]+$/", "/^([A-Z][a-z0-9]+)$/"],
                        "reason": "Do not allow include the element in a no-own block."
                    }
                }
            }
        ]
    }))
    .unwrap();
    let result = lint(&arena, &spec, &config);
    assert_eq!(result.violations.len(), 3);
    assert_eq!(result.violations[0].severity, Severity::Warning);
    assert_eq!(result.violations[0].line, 19);
    assert_eq!(result.violations[0].col, 14);
    assert_eq!(result.violations[0].raw, "Heading__lv3");
    assert_eq!(
        result.violations[0].message,
        "The \"Heading__lv3\" class name is unmatched with the below patterns: \"/^Card__[a-z][a-z0-9-]+$/\", \"/^([A-Z][a-z0-9]+)$/\""
    );
    assert_eq!(
        result.violations[0].reason.as_deref(),
        Some("Do not allow include the element in a no-own block.")
    );
    assert_eq!(result.violations[1].severity, Severity::Warning);
    assert_eq!(result.violations[1].line, 24);
    assert_eq!(result.violations[1].col, 14);
    assert_eq!(result.violations[1].raw, "List__group");
    assert_eq!(
        result.violations[1].message,
        "The \"List__group\" class name is unmatched with the below patterns: \"/^Card__[a-z][a-z0-9-]+$/\", \"/^([A-Z][a-z0-9]+)$/\""
    );
    assert_eq!(
        result.violations[1].reason.as_deref(),
        Some("Do not allow include the element in a no-own block.")
    );
    assert_eq!(result.violations[2].severity, Severity::Warning);
    assert_eq!(result.violations[2].line, 31);
    assert_eq!(result.violations[2].col, 15);
    assert_eq!(result.violations[2].raw, "Card__list");
    assert_eq!(
        result.violations[2].message,
        "The \"Card__list\" class name is unmatched with the below patterns: \"/^List__[a-z][a-z0-9-]+$/\", \"/^([A-Z][a-z0-9]+)$/\""
    );
    assert_eq!(
        result.violations[2].reason.as_deref(),
        Some("Do not allow include the element in a no-own block.")
    );
}

/// TS: `[class-naming-010]` — regexSelector inheritance
#[test]
fn class_naming_010() {
    const _ID: &str = "class-naming-010";
    let arena = html_arena(
        "<html>\n<body class=\"Card\">\n\t<div class=\"Card__heading\">\n\t\t<div class=\"Heading\">\n\t\t\t<div class=\"Heading__text\"></div>\n\t\t</div>\n\t</div>\n\t<div class=\"Card__text\"></div>\n\t<div class=\"Heading_text\"></div>\n\t<div class=\"Card_text\"></div>\n</body>\n</html>\n",
    );
    let spec = spec();
    let config: LintConfig = serde_json::from_value(serde_json::json!({
        "rules": { "class-naming": "/.+/" },
        "childNodeRules": [
            {
                "regexSelector": {
                    "attrName": "class",
                    "attrValue": "/^(?<BlockName>[A-Z][a-z0-9]+)(?:__[a-z][a-z0-9-]+)?$/"
                },
                "inheritance": true,
                "rules": {
                    "class-naming": {
                        "value": ["/^{{BlockName}}__[a-z][a-z0-9-]+$/", "/^([A-Z][a-z0-9]+)$/"],
                        "reason": "Do not allow include the element in a no-own block."
                    }
                }
            }
        ]
    }))
    .unwrap();
    let result = lint(&arena, &spec, &config);
    assert_eq!(result.violations.len(), 2);
    assert_eq!(result.violations[0].severity, Severity::Warning);
    assert_eq!(result.violations[0].line, 9);
    assert_eq!(result.violations[0].col, 14);
    assert_eq!(result.violations[0].raw, "Heading_text");
    assert_eq!(
        result.violations[0].message,
        "The \"Heading_text\" class name is unmatched with the below patterns: \"/^Card__[a-z][a-z0-9-]+$/\", \"/^([A-Z][a-z0-9]+)$/\""
    );
    assert_eq!(
        result.violations[0].reason.as_deref(),
        Some("Do not allow include the element in a no-own block.")
    );
    assert_eq!(result.violations[1].severity, Severity::Warning);
    assert_eq!(result.violations[1].line, 10);
    assert_eq!(result.violations[1].col, 14);
    assert_eq!(result.violations[1].raw, "Card_text");
    assert_eq!(
        result.violations[1].message,
        "The \"Card_text\" class name is unmatched with the below patterns: \"/^Card__[a-z][a-z0-9-]+$/\", \"/^([A-Z][a-z0-9]+)$/\""
    );
    assert_eq!(
        result.violations[1].reason.as_deref(),
        Some("Do not allow include the element in a no-own block.")
    );
}

/// TS: `[class-naming-012]` — regexSelector + childNodeRule (valid)
#[test]
fn class_naming_012() {
    const _ID: &str = "class-naming-012";
    let arena = html_arena(
        "\n\t\t\t<div class=\"Carousel\">\n\t\t\t\t<div class=\"Carousel__slides\" aria-live=\"off\" >\n\t\t\t\t\t<div class=\"Carousel__slide\">\n\t\t\t\t\t<p class=\"Carousel__label\">slide 1</p>\n\t\t\t\t\t</div>\n\t\t\t\t</div>\n\t\t\t</div>\n\t\t",
    );
    let spec = spec();
    let config: LintConfig = serde_json::from_value(serde_json::json!({
        "rules": { "class-naming": "/.+/" },
        "childNodeRules": [
            {
                "regexSelector": {
                    "attrName": "class",
                    "attrValue": "/^(?<BlockName>[A-Z][a-z0-9]+)(?:__[a-z][a-z0-9-]+)?$/"
                },
                "rules": {
                    "class-naming": {
                        "value": ["/^{{BlockName}}__[a-z][a-z0-9-]+$/", "/^([A-Z][a-z0-9]+)$/"]
                    }
                }
            }
        ]
    }))
    .unwrap();
    let result = lint(&arena, &spec, &config);
    assert_eq!(result.violations.len(), 0, "violations: {:#?}", result.violations);
}

/// TS: `[class-naming-013]` — enabled without a pattern is a no-op
#[test]
fn class_naming_013() {
    const _ID: &str = "class-naming-013";
    let arena = html_arena(r#"<img class="a">"#);
    let spec = spec();
    let config: LintConfig = serde_json::from_value(serde_json::json!({
        "rules": { "class-naming": true }
    }))
    .unwrap();
    let result = lint(&arena, &spec, &config);
    assert_eq!(result.violations.len(), 0, "violations: {:#?}", result.violations);
}

/// TS: `[class-naming-014]` — empty pattern array is a no-op
#[test]
fn class_naming_014() {
    const _ID: &str = "class-naming-014";
    let arena = html_arena(r#"<img class="a">"#);
    let spec = spec();
    let config: LintConfig = serde_json::from_value(serde_json::json!({
        "rules": { "class-naming": { "value": [] } }
    }))
    .unwrap();
    let result = lint(&arena, &spec, &config);
    assert_eq!(result.violations.len(), 0, "violations: {:#?}", result.violations);
}

/// TS: `[class-naming-016]` — a pattern set only by childNodeRules still applies
#[test]
fn class_naming_016() {
    const _ID: &str = "class-naming-016";
    let arena = html_arena(r#"<div class="a"><p class="b"></p></div>"#);
    let spec = spec();
    let config: LintConfig = serde_json::from_value(serde_json::json!({
        "rules": { "class-naming": true },
        "childNodeRules": [
            {
                "selector": "div",
                "rules": { "class-naming": { "value": "a" } }
            }
        ]
    }))
    .unwrap();
    let result = lint(&arena, &spec, &config);
    assert_eq!(result.violations.len(), 1);
    assert_eq!(result.violations[0].severity, Severity::Warning);
    assert_eq!(
        result.violations[0].message,
        r#"The "b" class name is unmatched with the below patterns: "a""#
    );
    assert_eq!(result.violations[0].line, 1);
    assert_eq!(result.violations[0].col, 26);
    assert_eq!(result.violations[0].raw, "b");
}

/// TS: `[class-naming-015]` — null value is a no-op
#[test]
fn class_naming_015() {
    const _ID: &str = "class-naming-015";
    let arena = html_arena(r#"<img class="a">"#);
    let spec = spec();
    let config: LintConfig = serde_json::from_value(serde_json::json!({
        "rules": { "class-naming": { "value": null } }
    }))
    .unwrap();
    let result = lint(&arena, &spec, &config);
    assert_eq!(result.violations.len(), 0, "violations: {:#?}", result.violations);
}

/// Rust-only: an empty-string pattern is dropped like the other empty patterns, so the rule is a
/// no-op (TS on `dev` does the same, #4202).
#[test]
fn v6_class_naming_001() {
    let arena = html_arena(r#"<img class="a">"#);
    let spec = spec();
    let config: LintConfig = serde_json::from_value(serde_json::json!({
        "rules": { "class-naming": { "value": "" } }
    }))
    .unwrap();
    let result = lint(&arena, &spec, &config);
    assert_eq!(result.violations.len(), 0, "violations: {:#?}", result.violations);
}

/// Rust-only: an array of empty strings leaves no pattern, so the rule is a no-op.
#[test]
fn v6_class_naming_004() {
    let arena = html_arena(r#"<img class="a">"#);
    let spec = spec();
    let config: LintConfig = serde_json::from_value(serde_json::json!({
        "rules": { "class-naming": { "value": ["", ""] } }
    }))
    .unwrap();
    let result = lint(&arena, &spec, &config);
    assert_eq!(result.violations.len(), 0, "violations: {:#?}", result.violations);
}

/// TS: `[class-naming-017]` — every unmatched class of an attribute is reported at the
/// start of the attribute value with the whole value as `raw` (#4248); the position and `raw` do
/// not tell the classes apart, the message does.
#[test]
fn class_naming_017() {
    const _ID: &str = "class-naming-017";
    use crate::test_util::{brief, lint_brief};

    let run = |pattern: &str| {
        lint_brief(
            "class-naming",
            r#"<img class="a b">"#,
            serde_json::json!({ "rules": { "class-naming": { "value": pattern } } }),
        )
    };

    assert_eq!(
        run("/^a$/"),
        vec![brief(
            Severity::Warning,
            1,
            13,
            r#"The "b" class name is unmatched with the below patterns: "/^a$/""#,
            "a b"
        )]
    );
    assert_eq!(
        run("/^c$/"),
        vec![
            brief(
                Severity::Warning,
                1,
                13,
                r#"The "a" class name is unmatched with the below patterns: "/^c$/""#,
                "a b"
            ),
            brief(
                Severity::Warning,
                1,
                13,
                r#"The "b" class name is unmatched with the below patterns: "/^c$/""#,
                "a b"
            ),
        ]
    );
}

/// TS reads the attribute as the name the parser resolved (`potentialName`), and skips a value
/// that is a template expression: `:class="b"` of Vue is not a class name to check.
#[test]
fn v6_class_naming_002() {
    use crate::test_util::{brief, lint_mlast_brief, mlast_element};

    let config = serde_json::json!({ "rules": { "class-naming": "/^[a-z]$/" } });
    let mlast = mlast_element(
        "div",
        &[
            ("class", "a", serde_json::json!({ "potentialName": "class" })),
            ("class", "B", serde_json::json!({ "potentialName": "class" })),
            (
                ":class",
                "{ a: item.a }",
                serde_json::json!({ "potentialName": "class", "isDynamicValue": true }),
            ),
        ],
        &serde_json::json!({}),
    );

    assert_eq!(
        lint_mlast_brief("class-naming", &mlast, config),
        vec![brief(
            Severity::Warning,
            1,
            23,
            r#"The "B" class name is unmatched with the below patterns: "/^[a-z]$/""#,
            "B"
        )]
    );
}

/// A directive such as Svelte's `class:a={x}` is named `class:a` by the parser, so it is not the
/// `class` attribute for TS, whatever `nodeName` says.
#[test]
fn v6_class_naming_003() {
    use crate::test_util::{lint_mlast_brief, mlast_element};

    let config = serde_json::json!({ "rules": { "class-naming": "/^[a-z]$/" } });
    let mlast = mlast_element(
        "li",
        &[("class", "X", serde_json::json!({ "potentialName": "class:a" }))],
        &serde_json::json!({}),
    );

    assert_eq!(lint_mlast_brief("class-naming", &mlast, config), vec![]);
}

/// TS `match()` (`helpers.ts`): only `/…/flags` is a JavaScript regular expression, and any other
/// pattern is compared to the class name as a string. The class list splits at `\s` of JS.
#[test]
fn v6_class_naming_005() {
    let count = |class: &str, pattern: &str| {
        crate::test_util::lint_html(
            &format!("<div class=\"{class}\"></div>"),
            serde_json::json!({ "rules": { "class-naming": { "severity": "error", "value": pattern } } }),
        )
        .iter()
        .filter(|v| v.rule_id == "class-naming")
        .count()
    };
    assert_eq!(count("a.c", "a.c"), 0);
    assert_eq!(count("abc", "a.c"), 1);
    assert_eq!(count("abc", "/^a.c$/"), 0);
    // lookahead and a backreference are JavaScript
    assert_eq!(count("yes", "/^(?!no)/"), 0);
    assert_eq!(count("no", "/^(?!no)/"), 1);
    assert_eq!(count("aa", r"/^(a)\1$/"), 0);
    // A class name is split on ASCII white space only: U+FEFF and U+0085 are characters of it
    assert_eq!(count("a\u{FEFF}b", "/^[ab]$/"), 1);
    assert_eq!(count("a\u{85}b", "/^[ab]$/"), 1);
}

/// TS: `[class-naming-018]` a class name that holds U+00A0 is one class name
#[test]
fn class_naming_018() {
    const _ID: &str = "class-naming-018";
    assert_eq!(
        crate::test_util::lint_brief(
            "class-naming",
            "<div class=\"a\u{a0}b\"></div>",
            serde_json::json!({ "rules": { "class-naming": { "value": "a\u{a0}b" } } }),
        ),
        []
    );
}
