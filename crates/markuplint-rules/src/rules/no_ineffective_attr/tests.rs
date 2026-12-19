//! Tests for `no-ineffective-attr` rule.
//!
//! Test ID mapping (TS → Rust):
//!   no-ineffective-attr-001          → no_ineffective_attr_001
//!   no-ineffective-attr-002          → no_ineffective_attr_002
//!   v6_no_ineffective_attr_001       — Rust-only: non-ASCII text before the removed attribute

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

fn fixed(html: &str) -> String {
    crate::test_util::fixed_code(html, &serde_json::json!({ "rules": { "no-ineffective-attr": true } }))
}

/// TS: `[no-ineffective-attr-002]` — remove ineffective defer from inline script
#[test]
fn no_ineffective_attr_002() {
    const _ID: &str = "no-ineffective-attr-002";
    assert_eq!(
        fixed(r#"<script defer>const foo = "foo";</script>"#),
        r#"<script>const foo = "foo";</script>"#
    );
}

#[test]
fn v6_no_ineffective_attr_001() {
    assert_eq!(
        fixed("<p>日本語😀</p><script defer>1</script>"),
        "<p>日本語😀</p><script>1</script>"
    );
}

/// TS: `[no-ineffective-attr-001]` — script[defer] without src
#[test]
fn no_ineffective_attr_001() {
    const _ID: &str = "no-ineffective-attr-001";
    let arena = html_arena(r#"<script defer>const foo = "foo";</script>"#);
    let spec = spec();
    let config: LintConfig = serde_json::from_value(serde_json::json!({
        "rules": { "no-ineffective-attr": true }
    }))
    .unwrap();
    let result = lint(&arena, &spec, &config);
    assert_eq!(result.violations.len(), 1);
    assert_eq!(result.violations[0].severity, Severity::Warning);
    assert_eq!(result.violations[0].line, 1);
    assert_eq!(result.violations[0].col, 9);
    assert_eq!(
        result.violations[0].message,
        "The \"defer\" attribute is ineffective. It doesn't need the attribute"
    );
    assert_eq!(result.violations[0].raw, "defer");
}

// `defer` on `type=module` is not tested here, as on the TS side: HTML LS §4.12.1 ("Module
// scripts ... must not specify the defer attribute") is in `spec.script.jsonc`, so module+defer
// is disallowed rather than ineffective, and `[no-disallowed-attr-009]` covers it.

/// Lints `html` with the attributes named `dynamic` made values known only when they are rendered
/// (`type={t}` of JSX), and a spread attribute (`{...props}`) put at `spread` of the attributes of
/// the first element.
fn run_rendered(html: &str, dynamic: &[&str], spread: Option<usize>) -> Vec<crate::test_util::Brief> {
    let mut arena = html_arena(html);
    let id = arena.elements().next().unwrap().0;
    for attr in &mut arena.element_mut(id).unwrap().attributes {
        if let markuplint_core::mlast::MLASTAttr::HTMLAttr(attr) = attr
            && dynamic.contains(&markuplint_dom::helpers::attr_name(attr))
        {
            attr.is_dynamic_value = Some(true);
            attr.is_expression_value = Some(true);
        }
    }
    if let Some(index) = spread {
        crate::test_util::insert_spread_attr(&mut arena, id, index);
    }
    crate::test_util::lint_arena_brief(
        "no-ineffective-attr",
        &arena,
        serde_json::json!({ "rules": { "no-ineffective-attr": true } }),
    )
}

/// TS: `[no-ineffective-attr-021]` a condition on the value of another attribute is not known to
/// hold for a value that is known only when it is rendered
#[test]
fn no_ineffective_attr_021() {
    const _ID: &str = "no-ineffective-attr-021";
    assert_eq!(
        run_rendered(r#"<script type="t" async>const foo = "foo";</script>"#, &["type"], None),
        []
    );
    assert_eq!(
        run_rendered(
            r#"<script type="text/javascript" async>const foo = "foo";</script>"#,
            &[],
            None
        ),
        [crate::test_util::brief(
            Severity::Warning,
            1,
            32,
            "The \"async\" attribute is ineffective. It doesn't need the attribute",
            "async"
        )]
    );
}

/// TS: `[no-ineffective-attr-022]` a condition on an attribute that a spread attribute may set is not
/// known to hold
#[test]
fn no_ineffective_attr_022() {
    const _ID: &str = "no-ineffective-attr-022";
    assert_eq!(
        run_rendered(r#"<script async>const foo = "foo";</script>"#, &[], Some(1)),
        []
    );
    assert_eq!(
        run_rendered(
            r#"<script type="text/javascript" async>const foo = "foo";</script>"#,
            &[],
            Some(2)
        ),
        []
    );
    assert_eq!(
        run_rendered(
            r#"<script type="text/javascript" async>const foo = "foo";</script>"#,
            &[],
            Some(0)
        ),
        []
    );
    assert_eq!(run_rendered(r#"<script defer src="url"></script>"#, &["src"], None), []);
}
