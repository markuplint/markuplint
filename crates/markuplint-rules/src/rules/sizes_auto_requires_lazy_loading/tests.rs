//! Tests for `sizes-auto-requires-lazy-loading` rule.
//!
//! Test ID mapping (TS → Rust):
//!   sizes-auto-requires-lazy-loading-001    → sizes_auto_requires_lazy_loading_001
//!   sizes-auto-requires-lazy-loading-002    → sizes_auto_requires_lazy_loading_002
//!   sizes-auto-requires-lazy-loading-003    → sizes_auto_requires_lazy_loading_003 (was `sizes_auto_with_loading_lazy`)
//!   sizes-auto-requires-lazy-loading-004    → sizes_auto_requires_lazy_loading_004 (was `sizes_auto_comma_with_loading_lazy`)
//!   sizes-auto-requires-lazy-loading-005    → sizes_auto_requires_lazy_loading_005 (was `source_sizes_auto_with_sibling_img_lazy`)
//!   sizes-auto-requires-lazy-loading-006    → sizes_auto_requires_lazy_loading_006
//!   sizes-auto-requires-lazy-loading-007  → sizes_auto_requires_lazy_loading_007 (was `check3_sizes_auto_without_loading`)
//!   sizes-auto-requires-lazy-loading-008  → sizes_auto_requires_lazy_loading_008 (was `check3_sizes_auto_with_loading_eager`)
//!   sizes-auto-requires-lazy-loading-009    → sizes_auto_requires_lazy_loading_009
//!   sizes-auto-requires-lazy-loading-010  → sizes_auto_requires_lazy_loading_010 (was `check3_sizes_auto_comma_without_loading`)
//!   sizes-auto-requires-lazy-loading-011    → sizes_auto_requires_lazy_loading_011
//!   sizes-auto-requires-lazy-loading-012  → sizes_auto_requires_lazy_loading_012 (was `check3_sizes_uppercase_auto_without_loading`)
//!   sizes-auto-requires-lazy-loading-013    → sizes_auto_requires_lazy_loading_013 (was `check3_sizes_auto_whitespace_with_lazy`)
//!   sizes-auto-requires-lazy-loading-014  → sizes_auto_requires_lazy_loading_014 (was `check4_source_sizes_auto_img_no_loading`)
//!   sizes-auto-requires-lazy-loading-015  → sizes_auto_requires_lazy_loading_015 (was `check4_source_sizes_auto_img_eager`)
//!   sizes-auto-requires-lazy-loading-016    → sizes_auto_requires_lazy_loading_016 (was `check4_source_sizes_auto_img_lazy`)
//!   sizes-auto-requires-lazy-loading-017  → sizes_auto_requires_lazy_loading_017 (was `check4_source_sizes_auto_no_following_img`)
//!   sizes-auto-requires-lazy-loading-018    → sizes_auto_requires_lazy_loading_018
//!   sizes-auto-requires-lazy-loading-019  → sizes_auto_requires_lazy_loading_019
//!   sizes-auto-requires-lazy-loading-020  → sizes_auto_requires_lazy_loading_020
//!   v6_sizes_auto_requires_lazy_loading_001  — Rust-only: `auto` followed by a tab is not auto
//!   v6_sizes_auto_requires_lazy_loading_002  — Rust-only: without `srcset` there is nothing to check
//!   v6_sizes_auto_requires_lazy_loading_003  — Rust-only: `autox` is not `auto`
//!   v6_sizes_auto_requires_lazy_loading_004  — Rust-only: `loading` is compared case-insensitively; multi-line position
//!   v6_sizes_auto_requires_lazy_loading_005  — Rust-only: the following `img` has a spread attribute (TS `sizes-auto-requires-lazy-loading-048`)

use crate::lint::{LintConfig, lint};
use crate::violation::{Severity, Violation};
use markuplint_dom::html_builder;
use markuplint_types::spec::load_spec;
use markuplint_types::spec::types::MLMLSpec;

const RULE: &str = "sizes-auto-requires-lazy-loading";
const SOURCE_SIZES_AUTO: &str =
    "The \"source\" element with sizes=\"auto\" requires the following sibling \"img\" element to have sizes=\"auto\"";
const IMG_MESSAGE: &str = "The \"sizes\" attribute with \"auto\" requires the \"loading\" attribute to be \"lazy\"";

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

const LITERAL_MESSAGE: &str = "The \"sizes\" attribute with \"auto\" must be exactly \"auto\" or start with \"auto,\" on the \"img\" element, with no whitespace or comments before or directly after \"auto\"";

fn run_rule(html: &str, value: serde_json::Value) -> Vec<Violation> {
    let config: LintConfig = serde_json::from_value(serde_json::json!({ "rules": { RULE: value } })).unwrap();
    lint(&html_arena(html), &spec(), &config).violations
}

fn run(html: &str) -> Vec<Violation> {
    run_rule(html, serde_json::json!(true))
}

/// `(severity, line, col, message, raw)`, the fields the TS specs assert.
type Expected<'a> = (Severity, u32, u32, &'a str, &'a str);

fn assert_violations(actual: &[Violation], expected: &[Expected<'_>]) {
    assert_eq!(actual.len(), expected.len(), "violations: {actual:?}");
    for (violation, (severity, line, col, message, raw)) in actual.iter().zip(expected) {
        assert_eq!(violation.rule_id, RULE);
        assert_eq!(violation.severity, *severity);
        assert_eq!(violation.line, *line);
        assert_eq!(violation.col, *col);
        assert_eq!(violation.message, *message);
        assert_eq!(violation.raw, *raw);
    }
}

/// TS: `[sizes-auto-requires-lazy-loading-001]`
#[test]
fn sizes_auto_requires_lazy_loading_001() {
    const _ID: &str = "sizes-auto-requires-lazy-loading-001";
    assert_violations(&run(r#"<img src="image.png" alt="photo">"#), &[]);
}

/// TS: `[sizes-auto-requires-lazy-loading-002]`
#[test]
fn sizes_auto_requires_lazy_loading_002() {
    const _ID: &str = "sizes-auto-requires-lazy-loading-002";
    assert_violations(&run(r#"<video><source src="video.mp4" type="video/mp4"></video>"#), &[]);
}

/// TS: `[sizes-auto-requires-lazy-loading-003]`
#[test]
fn sizes_auto_requires_lazy_loading_003() {
    const _ID: &str = "sizes-auto-requires-lazy-loading-003";
    assert_violations(
        &run(
            r#"<img srcset="small.png 480w, large.png 1024w" sizes="auto" loading="lazy" src="large.png" alt="photo">"#,
        ),
        &[],
    );
}

/// TS: `[sizes-auto-requires-lazy-loading-004]`
#[test]
fn sizes_auto_requires_lazy_loading_004() {
    const _ID: &str = "sizes-auto-requires-lazy-loading-004";
    assert_violations(
        &run(
            r#"<img srcset="small.png 480w, large.png 1024w" sizes="auto, 100vw" loading="lazy" src="large.png" alt="photo">"#,
        ),
        &[],
    );
}

/// TS: `[sizes-auto-requires-lazy-loading-005]`
#[test]
fn sizes_auto_requires_lazy_loading_005() {
    const _ID: &str = "sizes-auto-requires-lazy-loading-005";
    assert_violations(
        &run(
            r#"<picture><source srcset="s.webp 480w, l.webp 1024w" sizes="auto"><img src="l.jpg" loading="lazy" alt="photo"></picture>"#,
        ),
        &[(Severity::Error, 1, 60, SOURCE_SIZES_AUTO, "auto")],
    );
}

/// TS: `[sizes-auto-requires-lazy-loading-006]`
#[test]
fn sizes_auto_requires_lazy_loading_006() {
    const _ID: &str = "sizes-auto-requires-lazy-loading-006";
    assert_violations(
        &run(
            r#"<picture><source srcset="a.webp 480w" sizes="auto" type="image/webp"><source srcset="a.jpg 480w" sizes="100vw"><img src="a.jpg" loading="lazy" alt="p"></picture>"#,
        ),
        &[(Severity::Error, 1, 46, SOURCE_SIZES_AUTO, "auto")],
    );
}

/// TS: `[sizes-auto-requires-lazy-loading-007]`
#[test]
fn sizes_auto_requires_lazy_loading_007() {
    const _ID: &str = "sizes-auto-requires-lazy-loading-007";
    let violations = run(r#"<img srcset="s.png 480w, l.png 1024w" sizes="auto" src="l.png" alt="p">"#);
    assert_eq!(violations.len(), 1, "violations: {violations:?}");
    assert_eq!(violations[0].raw, "auto");
}

/// TS: `[sizes-auto-requires-lazy-loading-008]`
#[test]
fn sizes_auto_requires_lazy_loading_008() {
    const _ID: &str = "sizes-auto-requires-lazy-loading-008";
    let violations = run(r#"<img srcset="s.png 480w, l.png 1024w" sizes="auto" loading="eager" src="l.png" alt="p">"#);
    assert_eq!(violations.len(), 1, "violations: {violations:?}");
}

/// TS: `[sizes-auto-requires-lazy-loading-009]`
#[test]
fn sizes_auto_requires_lazy_loading_009() {
    const _ID: &str = "sizes-auto-requires-lazy-loading-009";
    assert_violations(
        &run(r#"<img srcset="s.png 480w, l.png 1024w" sizes="auto" loading="lazy" src="l.png" alt="p">"#),
        &[],
    );
}

/// TS: `[sizes-auto-requires-lazy-loading-010]`
#[test]
fn sizes_auto_requires_lazy_loading_010() {
    const _ID: &str = "sizes-auto-requires-lazy-loading-010";
    let violations = run(r#"<img srcset="s.png 480w" sizes="auto, 100vw" src="s.png" alt="p">"#);
    assert_eq!(violations.len(), 1, "violations: {violations:?}");
}

/// TS: `[sizes-auto-requires-lazy-loading-011]`
#[test]
fn sizes_auto_requires_lazy_loading_011() {
    const _ID: &str = "sizes-auto-requires-lazy-loading-011";
    assert_violations(
        &run(r#"<img srcset="s.png 480w" sizes="100vw, auto" loading="lazy" src="s.png" alt="p">"#),
        &[],
    );
}

/// TS: `[sizes-auto-requires-lazy-loading-012]`
#[test]
fn sizes_auto_requires_lazy_loading_012() {
    const _ID: &str = "sizes-auto-requires-lazy-loading-012";
    let violations = run(r#"<img srcset="s.png 480w" sizes="AUTO" src="s.png" alt="p">"#);
    assert_eq!(violations.len(), 1, "violations: {violations:?}");
}

/// TS: `[sizes-auto-requires-lazy-loading-013]`
#[test]
fn sizes_auto_requires_lazy_loading_013() {
    const _ID: &str = "sizes-auto-requires-lazy-loading-013";
    assert_violations(
        &run(r#"<img srcset="s.png 480w" sizes=" auto " loading="lazy" src="s.png" alt="p">"#),
        &[(Severity::Error, 1, 33, LITERAL_MESSAGE, " auto ")],
    );
}

/// TS: `[sizes-auto-requires-lazy-loading-014]`
#[test]
fn sizes_auto_requires_lazy_loading_014() {
    const _ID: &str = "sizes-auto-requires-lazy-loading-014";
    let violations = run(r#"<picture><source srcset="s.webp 480w" sizes="auto"><img src="s.jpg" alt="p"></picture>"#);
    assert_eq!(violations.len(), 1, "violations: {violations:?}");
    assert_eq!(violations[0].raw, "auto");
}

/// TS: `[sizes-auto-requires-lazy-loading-015]`
#[test]
fn sizes_auto_requires_lazy_loading_015() {
    const _ID: &str = "sizes-auto-requires-lazy-loading-015";
    let violations = run(
        r#"<picture><source srcset="s.webp 480w" sizes="auto"><img src="s.jpg" loading="eager" alt="p"></picture>"#,
    );
    assert_eq!(violations.len(), 1, "violations: {violations:?}");
}

/// TS: `[sizes-auto-requires-lazy-loading-016]`
#[test]
fn sizes_auto_requires_lazy_loading_016() {
    const _ID: &str = "sizes-auto-requires-lazy-loading-016";
    assert_violations(
        &run(
            r#"<picture><source srcset="s.webp 480w" sizes="auto"><img src="s.jpg" loading="lazy" alt="p"></picture>"#,
        ),
        &[(Severity::Error, 1, 46, SOURCE_SIZES_AUTO, "auto")],
    );
}

/// TS: `[sizes-auto-requires-lazy-loading-017]`
#[test]
fn sizes_auto_requires_lazy_loading_017() {
    const _ID: &str = "sizes-auto-requires-lazy-loading-017";
    let violations = run(r#"<picture><source srcset="s.webp 480w" sizes="auto"></picture>"#);
    assert_eq!(violations.len(), 1, "violations: {violations:?}");
}

/// TS: `[sizes-auto-requires-lazy-loading-018]`
#[test]
fn sizes_auto_requires_lazy_loading_018() {
    const _ID: &str = "sizes-auto-requires-lazy-loading-018";
    assert_violations(
        &run(
            r#"<picture><source srcset="a.webp 480w" sizes="auto" media="(min-width: 600px)"><source srcset="b.jpg 480w"><img src="b.jpg" loading="lazy" alt="p"></picture>"#,
        ),
        &[(Severity::Error, 1, 46, SOURCE_SIZES_AUTO, "auto")],
    );
}

/// TS: `[sizes-auto-requires-lazy-loading-019]`
#[test]
fn sizes_auto_requires_lazy_loading_019() {
    const _ID: &str = "sizes-auto-requires-lazy-loading-019";
    let violations = run(r#"<img srcset="s.png 480w, l.png 2x" sizes="auto" src="l.png" alt="p">"#);
    assert_eq!(violations.len(), 1, "violations: {violations:?}");
}

/// TS: `[sizes-auto-requires-lazy-loading-020]`
#[test]
fn sizes_auto_requires_lazy_loading_020() {
    const _ID: &str = "sizes-auto-requires-lazy-loading-020";
    assert_violations(
        &run_rule(
            r#"<img srcset="s.png 480w" sizes="auto" src="l.png" alt="p">"#,
            serde_json::json!(false),
        ),
        &[],
    );
}

#[test]
fn v6_sizes_auto_requires_lazy_loading_001() {
    // `auto` followed by a space is not auto (TS `hasSizesAuto`), so nothing is required
    assert_violations(
        &run("<img srcset=\"s.png 480w\" sizes=\"auto\t100vw\" src=\"s.png\" alt=\"p\">"),
        &[],
    );
}

#[test]
fn v6_sizes_auto_requires_lazy_loading_002() {
    assert_violations(&run(r#"<img sizes="auto" src="s.png" alt="p">"#), &[]);
}

#[test]
fn v6_sizes_auto_requires_lazy_loading_003() {
    assert_violations(
        &run(r#"<img srcset="s.png 480w" sizes="autox" src="s.png" alt="p">"#),
        &[],
    );
}

#[test]
fn v6_sizes_auto_requires_lazy_loading_004() {
    // `loading` is compared ASCII case-insensitively
    assert_violations(
        &run("<img\n  srcset=\"s.png 480w\"\n  sizes=\"auto\" loading=\"LAZY\" alt=\"p\">"),
        &[],
    );
    assert_violations(
        &run("<img\n  srcset=\"s.png 480w\"\n  sizes=\"auto\" loading=\"eager\" alt=\"p\">"),
        &[(Severity::Error, 3, 10, IMG_MESSAGE, "auto")],
    );
}

/// The input of TS `[sizes-auto-requires-lazy-loading-048]`, with the spread attribute put on the HTML syntax tree after
/// the attributes of the following `img`: what the `img` has for `loading` is not known, so the `source` is not judged.
#[test]
fn v6_sizes_auto_requires_lazy_loading_005() {
    let html = r#"<picture><source srcset="a.png 100w" sizes="auto"><img src="a.png" alt="" loading="eager" sizes="auto"></picture>"#;
    let config = serde_json::json!({ "rules": { "sizes-auto-requires-lazy-loading": true } });
    let written = crate::test_util::lint_arena_brief(
        "sizes-auto-requires-lazy-loading",
        &crate::test_util::html_arena(html),
        config.clone(),
    );
    assert_eq!(written.len(), 1, "{written:?}");
    let mut arena = crate::test_util::html_arena(html);
    crate::test_util::push_spread_attr(&mut arena, "img", 0);
    let spread = crate::test_util::lint_arena_brief("sizes-auto-requires-lazy-loading", &arena, config);
    assert!(spread.is_empty(), "{spread:?}");
}
