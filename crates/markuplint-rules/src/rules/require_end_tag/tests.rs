//! Tests for `require-end-tag` rule.
//!
//! Test ID mapping (TS → Rust):
//!   require-end-tag-001    → require_end_tag_001
//!   require-end-tag-002  → require_end_tag_002
//!   require-end-tag-003    → require_end_tag_003
//!   require-end-tag-004  → require_end_tag_004
//!   require-end-tag-011  → require_end_tag_011
//!   require-end-tag-005   → v6_require_end_tag_002 (Pug: `endTag` of the document is `never`)
//!   require-end-tag-007..009 → v6_require_end_tag_003 (Vue/Svelte/Astro: `endTag` is `xml`)
//!   require-end-tag-006   — SKIP: the JSX parser itself rejects the input (the `parse-error` is TS's)
//!   require-end-tag-010   — SKIP: Nunjucks parser
//!     (the framework parsers stay in TS; `ml-engine.rust-framework.spec.ts` compares whole files)
//!   v6_require_end_tag_001       — Rust-only: a pretender is foreign by the namespace of the element written
//!   v6_require_end_tag_004  — Rust-only: an `iframe` without its end tag is reported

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

/// TS: `[require-end-tag-001]` — basic (two sub-tests)
#[test]
fn require_end_tag_001() {
    const _ID: &str = "require-end-tag-001";
    // Sub-test 1: complete tags → no violations
    let arena = html_arena("<html><body></body></html>");
    let spec = spec();
    let config: LintConfig = serde_json::from_value(serde_json::json!({
        "rules": { "require-end-tag": true }
    }))
    .unwrap();
    let result = lint(&arena, &spec, &config);
    assert_eq!(result.violations.len(), 0);

    // Sub-test 2: missing </html> → 1 violation
    let arena2 = html_arena("<html><body></body>");
    let result2 = lint(&arena2, &spec, &config);
    assert_eq!(result2.violations.len(), 1);
    assert_eq!(result2.violations[0].severity, Severity::Warning);
    assert_eq!(result2.violations[0].line, 1);
    assert_eq!(result2.violations[0].col, 1);
    assert_eq!(result2.violations[0].message, "Missing the end tag");
    assert_eq!(result2.violations[0].raw, "<html>");
}

/// TS: `[require-end-tag-002]` — missing end tags on span
#[test]
fn require_end_tag_002() {
    const _ID: &str = "require-end-tag-002";
    let arena = html_arena("<div><span><span /></div>");
    let spec = spec();
    let config: LintConfig = serde_json::from_value(serde_json::json!({
        "rules": { "require-end-tag": true }
    }))
    .unwrap();
    let result = lint(&arena, &spec, &config);
    assert_eq!(result.violations.len(), 2);
    assert_eq!(result.violations[0].severity, Severity::Warning);
    assert_eq!(result.violations[0].line, 1);
    assert_eq!(result.violations[0].col, 6);
    assert_eq!(result.violations[0].message, "Missing the end tag");
    assert_eq!(result.violations[0].raw, "<span>");
    assert_eq!(result.violations[1].severity, Severity::Warning);
    assert_eq!(result.violations[1].line, 1);
    assert_eq!(result.violations[1].col, 12);
    assert_eq!(result.violations[1].message, "Missing the end tag");
    assert_eq!(result.violations[1].raw, "<span />");
}

/// TS: `[require-end-tag-003]` — void elements (img)
#[test]
fn require_end_tag_003() {
    const _ID: &str = "require-end-tag-003";
    let arena = html_arena("<div><img><img /></div>");
    let spec = spec();
    let config: LintConfig = serde_json::from_value(serde_json::json!({
        "rules": { "require-end-tag": true }
    }))
    .unwrap();
    let result = lint(&arena, &spec, &config);
    assert_eq!(result.violations.len(), 0);
}

/// TS: `[require-end-tag-004]` — SVG self-closing is OK
#[test]
fn require_end_tag_004() {
    const _ID: &str = "require-end-tag-004";
    // SVG with self-closing <circle /> and <circle></circle> — both OK
    let arena = html_arena(
        "<svg>\n\t<defs>\n\t\t<clipPath>\n\t\t\t<circle />\n\t\t\t<circle></circle>\n\t\t</clipPath>\n\t</defs>\n</svg>",
    );
    let spec = spec();
    let config: LintConfig = serde_json::from_value(serde_json::json!({
        "rules": { "require-end-tag": true }
    }))
    .unwrap();
    let result = lint(&arena, &spec, &config);
    assert_eq!(result.violations.len(), 0);
}

/// Rust-only: TS lets a foreign element self-close by the namespace of the element as
/// written, so a component pretending to be an SVG `rect` still needs its end tag; the void
/// check reads the pretender name. Expected values from the TS rule.
#[test]
fn v6_require_end_tag_001() {
    let run = |html: &str, pretenders: serde_json::Value| {
        crate::test_util::lint_brief(
            "require-end-tag",
            html,
            serde_json::json!({ "rules": { "require-end-tag": true }, "pretenders": pretenders }),
        )
    };
    assert_eq!(
        run(
            "<div><x-rect/></div>",
            serde_json::json!([{ "selector": "x-rect", "as": { "element": "rect", "namespace": "svg" } }])
        ),
        [crate::test_util::brief(
            crate::violation::Severity::Warning,
            1,
            6,
            "Missing the end tag",
            "<x-rect/>"
        )]
    );
    assert_eq!(
        run("<x-img>", serde_json::json!([{ "selector": "x-img", "as": "img" }])),
        []
    );
}

/// Rust-only: `endTag` is what the parser says about the markup, and `never` (Pug) means no
/// element has an end tag, so none is missing. TS: `[require-end-tag-005]`.
#[test]
fn v6_require_end_tag_002() {
    use markuplint_core::mlast::{DocumentSettings, EndTagType};
    let violations = |end_tag| {
        crate::test_util::lint_brief_with_settings(
            "require-end-tag",
            "<div><p>text</div>",
            serde_json::json!({ "rules": { "require-end-tag": true } }),
            DocumentSettings {
                end_tag,
                ..DocumentSettings::default()
            },
        )
    };
    assert_eq!(violations(EndTagType::Never), []);
    assert_eq!(
        violations(EndTagType::Omittable),
        [crate::test_util::brief(
            crate::violation::Severity::Warning,
            1,
            6,
            "Missing the end tag",
            "<p>"
        )]
    );
}

/// Rust-only: with `xml` (JSX, Vue, Svelte, Astro), `<span />` closes itself, as it does for a
/// foreign element. The MLAST of `<span />` is what a TS parser sends, `endTag` beside the
/// nodes. TS: `[require-end-tag-007]`.
#[test]
fn v6_require_end_tag_003() {
    let lint_mlast = |extra: serde_json::Value| {
        let mut mlast = serde_json::json!({
            "raw": "<span />",
            "isFragment": true,
            "nodeList": [{
                "uuid": "a1", "raw": "<span />", "offset": 0, "line": 1, "col": 1, "depth": 0,
                "nodeName": "span", "parentNodeUuid": null, "type": "starttag", "elementType": "html",
                "namespace": "http://www.w3.org/1999/xhtml", "attributes": [], "childNodes": [],
                "pairNodeUuid": null, "tagOpenChar": "<", "tagCloseChar": "/>", "blockBehavior": null,
                "isGhost": false, "isFragment": false
            }]
        });
        mlast
            .as_object_mut()
            .unwrap()
            .extend(extra.as_object().unwrap().clone());
        let arena = markuplint_dom::builder::build_from_json(&mlast.to_string()).unwrap();
        let config: LintConfig =
            serde_json::from_value(serde_json::json!({ "rules": { "require-end-tag": true } })).unwrap();
        lint(&arena, &spec(), &config).violations
    };
    assert_eq!(lint_mlast(serde_json::json!({ "endTag": "xml" })).len(), 0);
    let violations = lint_mlast(serde_json::json!({}));
    assert_eq!(violations.len(), 1);
    assert_eq!(violations[0].message, "Missing the end tag");
    assert_eq!(violations[0].raw, "<span />");
}

/// TS: `[require-end-tag-011]` — `body` that `</html>` closed before its end tag has no end tag of its own
#[test]
fn require_end_tag_011() {
    const _ID: &str = "require-end-tag-011";
    assert_eq!(
        crate::test_util::lint_brief(
            "require-end-tag",
            "<!doctype html><html><head></head><body><p>x</p></html></body>",
            serde_json::json!({ "rules": { "require-end-tag": true } }),
        ),
        [crate::test_util::brief(
            Severity::Warning,
            1,
            35,
            "Missing the end tag",
            "<body>"
        )]
    );
}

/// `iframe` holds no content the specification allows, but it is not a void element.
#[test]
fn v6_require_end_tag_004() {
    assert_eq!(
        crate::test_util::lint_brief(
            "require-end-tag",
            "<div><iframe></div>",
            serde_json::json!({ "rules": { "require-end-tag": true } }),
        ),
        [
            crate::test_util::brief(Severity::Warning, 1, 1, "Missing the end tag", "<div>"),
            crate::test_util::brief(Severity::Warning, 1, 6, "Missing the end tag", "<iframe>"),
        ]
    );
}
