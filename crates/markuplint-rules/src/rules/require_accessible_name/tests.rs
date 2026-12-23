//! Tests for `require-accessible-name` rule.
//!
//! Test ID mapping (TS → Rust), for the tests ported so far:
//!   require-accessible-name-046  → require_accessible_name_046
//!   require-accessible-name-148, 149, 155, 158, 159 → require_accessible_name_148, 149, 155, 158, 159
//!
//! The pretender tests use the JSX parser; each is ported with custom elements in HTML:
//!   require-accessible-name-045        — v6_require_accessible_name_001
//!   require-accessible-name-061         — v6_require_accessible_name_002
//!   require-accessible-name-079..093 — v6_require_accessible_name_003..017
//!   (Rust-only) v6_require_accessible_name_018 — an element with a dynamic attribute is skipped (TS `accnameMayBeMutable`)
//!   (Rust-only) v6_require_accessible_name_019 — a reference may be to an element whose id is not known until it is rendered
//!   v6_require_accessible_name_020  — Rust-only: an empty `title` gives an `svg` no name
//!   v6_require_accessible_name_021  — Rust-only: a `label` and the controls in it, each a part of the name of the other

use super::*;
use crate::aria::may_be_focusable::tests::make_arena;
use crate::rule::{RuleConfig, RuleConfigSet};
use markuplint_types::spec::load_spec;

fn spec() -> MLMLSpec {
    load_spec(include_str!("../../../../../packages/@markuplint/html-spec/index.json")).unwrap()
}

#[test]
fn input_without_label_violation() {
    // <input type="text"> has implicit role "textbox" which requires accessible name
    let s = spec();
    let (arena, _id) = make_arena("input", &[("type", "text")]);
    let rule = RequireAccessibleName;
    let violations = rule.verify(&arena, &s, &RuleConfigSet::global_only(RuleConfig::default()));
    assert_eq!(violations.len(), 1);
    assert_eq!(violations[0].message, "Require accessible name");
}

#[test]
fn input_with_aria_label_no_violation() {
    let s = spec();
    let (arena, _id) = make_arena("input", &[("type", "text"), ("aria-label", "Username")]);
    let rule = RequireAccessibleName;
    let violations = rule.verify(&arena, &s, &RuleConfigSet::global_only(RuleConfig::default()));
    assert!(violations.is_empty());
}

#[test]
fn img_without_alt_violation() {
    // <img> has implicit role "img" which requires accessible name
    let s = spec();
    let (arena, _id) = make_arena("img", &[("src", "photo.jpg")]);
    let rule = RequireAccessibleName;
    let violations = rule.verify(&arena, &s, &RuleConfigSet::global_only(RuleConfig::default()));
    assert_eq!(violations.len(), 1);
    assert_eq!(violations[0].message, "Require accessible name");
}

#[test]
fn img_with_alt_no_violation() {
    let s = spec();
    let (arena, _id) = make_arena("img", &[("src", "photo.jpg"), ("alt", "A photo")]);
    let rule = RequireAccessibleName;
    let violations = rule.verify(&arena, &s, &RuleConfigSet::global_only(RuleConfig::default()));
    assert!(violations.is_empty());
}

#[test]
fn aria_version_option() {
    // With ariaVersion: "1.1", the rule should still work
    let s = spec();
    let (arena, _id) = make_arena("input", &[("type", "text")]);
    let rule = RequireAccessibleName;
    let config = RuleConfig {
        options: serde_json::json!({ "ariaVersion": "1.1" }),
        ..Default::default()
    };
    let violations = rule.verify(&arena, &s, &RuleConfigSet::global_only(config));
    assert_eq!(
        violations.len(),
        1,
        "ariaVersion 1.1 should still require accessible name for input[type=text]"
    );
}

#[test]
fn hidden_element_skipped() {
    // <input type="hidden"> is not exposed
    let s = spec();
    let (arena, _id) = make_arena("input", &[("type", "hidden")]);
    let rule = RequireAccessibleName;
    let violations = rule.verify(&arena, &s, &RuleConfigSet::global_only(RuleConfig::default()));
    assert!(violations.is_empty());
}

// ============================================================
// Pretenders. The TS tests other than `[require-accessible-name-046]` use the JSX parser; these are the
// same scenarios with custom elements parsed as HTML (`<MyButton />` →
// `<x-button>`), expected values from the TS engine run on the HTML input.
// ============================================================

use crate::test_util::{Brief, brief, lint_brief};
use crate::violation::Severity;

const REQUIRE: &str = "Require accessible name";

fn run(html: &str, pretenders: serde_json::Value) -> Vec<Brief> {
    lint_brief(
        "require-accessible-name",
        html,
        serde_json::json!({ "rules": { "require-accessible-name": true }, "pretenders": pretenders }),
    )
}

fn at(col: u32, raw: &str) -> Vec<Brief> {
    vec![brief(Severity::Error, 1, col, REQUIRE, raw)]
}

/// TS: `[require-accessible-name-148]` a reference to a text of U+00A0 only names the control
#[test]
fn require_accessible_name_148() {
    const _ID: &str = "require-accessible-name-148";
    assert_eq!(
        run(
            "<span id=\"t\">\u{00A0}</span> <button aria-labelledby=\"t\" type=\"button\"></button>",
            serde_json::json!([])
        ),
        []
    );
}

/// TS: `[require-accessible-name-149]` a content of U+00A0 only names the control
#[test]
fn require_accessible_name_149() {
    const _ID: &str = "require-accessible-name-149";
    assert_eq!(
        run("<button type=\"button\">\u{00A0}</button>", serde_json::json!([])),
        []
    );
}

/// TS: `[require-accessible-name-155]` the user agent names the install element
#[test]
fn require_accessible_name_155() {
    const _ID: &str = "require-accessible-name-155";
    assert_eq!(run("<install></install>", serde_json::json!([])), []);
}

/// TS: `[require-accessible-name-158]` a label of the host names the element that the reference target of its shadow
/// root forwards to
#[test]
fn require_accessible_name_158() {
    const _ID: &str = "require-accessible-name-158";
    let none = || serde_json::json!([]);
    assert_eq!(
        run(
            r#"<label for="n">Fancy</label><x-a id="n"><template shadowrootmode="open" shadowrootreferencetarget="i"><input id="i" type="text"></template></x-a>"#,
            none()
        ),
        []
    );
    // Without a reference target the label does not reach into the shadow root
    assert_eq!(
        run(
            r#"<label for="n">Fancy</label><x-a id="n"><template shadowrootmode="open"><input id="i" type="text"></template></x-a>"#,
            none()
        ),
        at(73, r#"<input id="i" type="text">"#)
    );
}

/// TS: `[require-accessible-name-159]` a label of the host names the element at the end of a chain of reference
/// targets
#[test]
fn require_accessible_name_159() {
    const _ID: &str = "require-accessible-name-159";
    let none = || serde_json::json!([]);
    assert_eq!(
        run(
            r#"<label for="n">F</label><x-a id="n"><template shadowrootmode="open" shadowrootreferencetarget="m"><x-b id="m"><template shadowrootmode="open" shadowrootreferencetarget="i"><input id="i" type="text"></template></x-b></template></x-a>"#,
            none()
        ),
        []
    );
    // An empty reference target forwards nothing
    let empty = run(
        r#"<label for="n">F</label><x-a id="n"><template shadowrootmode="open" shadowrootreferencetarget=""><input id="i" type="text"></template></x-a>"#,
        none(),
    );
    assert_eq!(empty.len(), 1);
    assert_eq!(empty[0].4, r#"<input id="i" type="text">"#);
}

/// TS `[require-accessible-name-046]`: the `as` attribute.
#[test]
fn require_accessible_name_046() {
    const _ID: &str = "require-accessible-name-046";
    let none = serde_json::json!([]);
    assert_eq!(
        run(r#"<x-button as="button"></x-button>"#, none.clone()),
        at(1, r#"<x-button as="button">"#)
    );
    assert_eq!(run(r#"<x-button as="button">Name</x-button>"#, none.clone()), []);
    assert_eq!(
        run(r#"<x-image as="img"></x-image>"#, none.clone()),
        at(1, r#"<x-image as="img">"#)
    );
    assert_eq!(run(r#"<x-image as="img" alt=""></x-image>"#, none.clone()), []);
    assert_eq!(run(r#"<x-image as="img" alt="Name"></x-image>"#, none), []);
}

/// TS `[require-accessible-name-045]`: a pretended child names its parent by
/// its `alt` and by the pretender's `aria.name`.
#[test]
fn v6_require_accessible_name_001() {
    let img = |extra: serde_json::Value| {
        let mut as_ = serde_json::json!({ "element": "img" });
        as_.as_object_mut().unwrap().extend(extra.as_object().unwrap().clone());
        serde_json::json!([{ "selector": "x-c", "as": as_ }])
    };
    let html = "<button><x-c></x-c></button>";
    assert_eq!(run(html, img(serde_json::json!({}))), at(1, "<button>"));
    assert_eq!(
        run(
            html,
            img(serde_json::json!({ "attrs": [{ "name": "alt", "value": "some text" }] }))
        ),
        []
    );
    assert_eq!(
        run(
            html,
            img(serde_json::json!({ "attrs": [{ "name": "alt", "value": "" }] }))
        ),
        at(1, "<button>")
    );
    assert_eq!(run(html, img(serde_json::json!({ "aria": { "name": true } }))), []);
    let from_label = img(serde_json::json!({ "aria": { "name": { "fromAttr": "label" } } }));
    assert_eq!(
        run(r#"<button><x-c label="accname"></x-c></button>"#, from_label.clone()),
        []
    );
    assert_eq!(
        run(r#"<button><x-c label=""></x-c></button>"#, from_label),
        at(1, "<button>")
    );
}

/// TS `[require-accessible-name-061]`: `nodeRules` match a pretended element by
/// its pretender name and by its own.
#[test]
fn v6_require_accessible_name_002() {
    let html = r#"<x-c href="https://markuplint.dev/"></x-c>"#;
    let raw = r#"<x-c href="https://markuplint.dev/">"#;
    let config = |node_rules: serde_json::Value| {
        serde_json::json!({
            "rules": { "require-accessible-name": true },
            "nodeRules": node_rules,
            "pretenders": [{ "selector": "x-c", "as": { "element": "a", "inheritAttrs": true } }]
        })
    };
    let lint = |node_rules| lint_brief("require-accessible-name", html, config(node_rules));
    assert_eq!(lint(serde_json::json!([])), at(1, raw));
    assert_eq!(
        lint(serde_json::json!([{ "selector": "a", "rules": { "require-accessible-name": false } }])),
        []
    );
    assert_eq!(
        lint(serde_json::json!([{ "selector": "x-c", "rules": { "require-accessible-name": true } }])),
        at(1, raw)
    );
    assert_eq!(
        lint(serde_json::json!([{ "selector": "x-c", "rules": { "require-accessible-name": false } }])),
        []
    );
}

fn dynamic_span(selector: &str, inherit: bool) -> serde_json::Value {
    serde_json::json!({ "selector": selector, "as": { "element": "span", "inheritAttrs": inherit, "contents": [{ "dynamic": true }] } })
}

/// TS `[require-accessible-name-079]`: the unknown content of the component
/// may be its name.
#[test]
fn v6_require_accessible_name_003() {
    assert_eq!(
        run(
            r#"<x-button label="Save"></x-button>"#,
            serde_json::json!([{ "selector": "x-button", "as": { "element": "button", "contents": [{ "dynamic": true }] } }])
        ),
        []
    );
}

/// TS `[require-accessible-name-080]`: a static content is still reported.
#[test]
fn v6_require_accessible_name_004() {
    assert_eq!(
        run(
            "<x-button></x-button>",
            serde_json::json!([{ "selector": "x-button", "as": { "element": "button", "contents": [{ "element": "span" }] } }])
        ),
        at(1, "<x-button>")
    );
}

/// TS `[require-accessible-name-081]`: a static name beside the unknown
/// content is still used.
#[test]
fn v6_require_accessible_name_005() {
    assert_eq!(
        run(
            "<x-button></x-button>",
            serde_json::json!([{ "selector": "x-button", "as": {
                "element": "button",
                "contents": [{ "element": "span" }, { "dynamic": true }],
                "attrs": [{ "name": "aria-label", "value": "Save" }]
            } }])
        ),
        []
    );
}

/// TS `[require-accessible-name-082]`: the unknown content of a single slot
/// wrapper may be the name.
#[test]
fn v6_require_accessible_name_006() {
    assert_eq!(
        run(
            "<x-button></x-button>",
            serde_json::json!([{ "selector": "x-button", "as": {
                "element": "button", "slots": [{ "element": "span", "contents": [{ "dynamic": true }] }]
            } }])
        ),
        []
    );
}

/// TS `[require-accessible-name-083]`: the unknown content of a pretended
/// child may be the name.
#[test]
fn v6_require_accessible_name_007() {
    assert_eq!(
        run(
            r#"<button><x-label text="Save"></x-label></button>"#,
            serde_json::json!([dynamic_span("x-label", false)])
        ),
        []
    );
}

/// TS `[require-accessible-name-084]`: the unknown content of a pretended
/// child placed in the contents may be the name.
#[test]
fn v6_require_accessible_name_008() {
    assert_eq!(
        run(
            r#"<x-button><x-label text="Save"></x-label></x-button>"#,
            serde_json::json!([
                { "selector": "x-button", "as": { "element": "button", "contents": [{ "element": "span" }, { "slot": true }] } },
                dynamic_span("x-label", false)
            ])
        ),
        []
    );
}

/// TS `[require-accessible-name-085]`: the unknown content of a pretended
/// child of the owned label may be the name.
#[test]
fn v6_require_accessible_name_009() {
    assert_eq!(
        run(
            r#"<label><x-label text="Name"></x-label><input></label>"#,
            serde_json::json!([dynamic_span("x-label", false)])
        ),
        []
    );
}

/// TS `[require-accessible-name-086]`: the unknown content of one of several
/// slot wrappers may be the name.
#[test]
fn v6_require_accessible_name_010() {
    assert_eq!(
        run(
            "<x-button></x-button>",
            serde_json::json!([{ "selector": "x-button", "as": { "element": "button", "slots": [
                { "element": "span", "contents": [{ "slot": true }] },
                { "element": "span", "contents": [{ "dynamic": true }] }
            ] } }])
        ),
        []
    );
}

/// TS `[require-accessible-name-087]`: a hidden pretended child is not read by
/// the name computation and is still reported.
#[test]
fn v6_require_accessible_name_011() {
    assert_eq!(
        run(
            r#"<button><x-icon aria-hidden="true"></x-icon></button>"#,
            serde_json::json!([dynamic_span("x-icon", true)])
        ),
        at(1, "<button>")
    );
}

/// TS `[require-accessible-name-088]`: the unknown content of the element
/// `aria-labelledby` refers to may be the name.
#[test]
fn v6_require_accessible_name_012() {
    assert_eq!(
        run(
            r#"<div><button aria-labelledby="label1"></button><x-label id="label1" text="Save"></x-label></div>"#,
            serde_json::json!([dynamic_span("x-label", true)])
        ),
        []
    );
}

/// TS `[require-accessible-name-089]`: a pretended child with a static content
/// is still reported.
#[test]
fn v6_require_accessible_name_013() {
    assert_eq!(
        run(
            "<button><x-icon></x-icon></button>",
            serde_json::json!([{ "selector": "x-icon", "as": { "element": "span", "contents": [{ "element": "svg" }] } }])
        ),
        at(1, "<button>")
    );
}

/// TS `[require-accessible-name-090]`: a pretended child with the `hidden`
/// attribute is not read by the name computation and is still reported.
#[test]
fn v6_require_accessible_name_014() {
    assert_eq!(
        run(
            "<button><x-icon hidden></x-icon></button>",
            serde_json::json!([dynamic_span("x-icon", true)])
        ),
        at(1, "<button>")
    );
}

/// TS `[require-accessible-name-091]`: `aria-labelledby` with a missing id and
/// a reference to unknown content is not reported.
#[test]
fn v6_require_accessible_name_015() {
    assert_eq!(
        run(
            r#"<div><button aria-labelledby="  missing   label1 "></button><x-label id="label1" text="Save"></x-label></div>"#,
            serde_json::json!([dynamic_span("x-label", true)])
        ),
        []
    );
}

/// TS `[require-accessible-name-092]`: `aria-labelledby` referring only to
/// static content is still reported.
#[test]
fn v6_require_accessible_name_016() {
    assert_eq!(
        run(
            r#"<div><button aria-labelledby="label1"></button><x-label id="label1"></x-label></div>"#,
            serde_json::json!([{ "selector": "x-label", "as": { "element": "span", "inheritAttrs": true, "contents": [{ "element": "svg" }] } }])
        ),
        at(6, r#"<button aria-labelledby="label1">"#)
    );
}

/// TS `[require-accessible-name-093]`: the unknown content of a pretended
/// child of the label referred to by `for` may be the name.
#[test]
fn v6_require_accessible_name_017() {
    assert_eq!(
        run(
            r#"<div><label for="input1"><x-label text="Name"></x-label></label><input id="input1"></div>"#,
            serde_json::json!([dynamic_span("x-label", false)])
        ),
        []
    );
}

/// Rust-only: an element with a dynamic attribute may get its name at runtime (TS
/// `accnameMayBeMutable`: `hasMutableAttributes`), so an empty link is not reported when
/// Vue binds `:class` on it, and is when nothing is bound. A spread attribute counts too.
#[test]
fn v6_require_accessible_name_018() {
    let run_mlast = |attrs: &[(&str, &str, serde_json::Value)]| {
        crate::test_util::lint_mlast_brief(
            "require-accessible-name",
            &crate::test_util::mlast_element("a", attrs, &serde_json::json!({ "endTag": "xml" })),
            serde_json::json!({ "rules": { "require-accessible-name": true } }),
        )
    };
    let href = || ("href", "x", serde_json::json!({}));
    assert_eq!(
        run_mlast(&[href()]),
        [crate::test_util::brief(
            crate::violation::Severity::Error,
            1,
            1,
            "Require accessible name",
            r#"<a href="x">"#
        )]
    );
    let bound = serde_json::json!({ "potentialName": "class", "isDynamicValue": true });
    assert_eq!(run_mlast(&[href(), (":class", "c", bound)]), []);

    // A spread attribute (`{...props}`) may carry anything, the name included.
    let mut mlast: serde_json::Value = serde_json::from_str(&crate::test_util::mlast_element(
        "a",
        &[href()],
        &serde_json::json!({ "endTag": "xml" }),
    ))
    .unwrap();
    mlast["nodeList"][0]["attributes"]
        .as_array_mut()
        .unwrap()
        .push(serde_json::json!({
            "uuid": "spread", "raw": "{...props}", "offset": 12, "line": 1, "col": 13,
            "type": "spread", "nodeName": "#spread"
        }));
    assert_eq!(
        crate::test_util::lint_mlast_brief(
            "require-accessible-name",
            &mlast.to_string(),
            serde_json::json!({ "rules": { "require-accessible-name": true } }),
        ),
        []
    );
}

/// Rust-only: a token of `aria-labelledby` that refers to no element may refer to an element whose `id` is not known
/// until it is rendered (`<h2 id={x}>`), in the tree of the element (TS `accnameMayComeFromUnknownContent`).
#[test]
fn v6_require_accessible_name_019() {
    let lint = |html: &str, dynamic: Option<&str>| {
        let mut arena = crate::test_util::document_arena(html);
        if let Some(id) = dynamic {
            crate::test_util::make_id_dynamic(&mut arena, id);
        }
        crate::test_util::lint_arena_brief(
            "require-accessible-name",
            &arena,
            serde_json::json!({ "rules": { "require-accessible-name": true } }),
        )
    };
    let html = r#"<h2 id="h">Q</h2><button aria-labelledby="t"></button>"#;
    assert_eq!(lint(html, None).len(), 1);
    assert_eq!(lint(html, Some("h")), []);
    // A list in which a token is known and another refers to nothing
    let html = r#"<h2 id="h">Q</h2><i id="e"></i><button aria-labelledby="e t"></button>"#;
    assert_eq!(lint(html, None).len(), 1);
    assert_eq!(lint(html, Some("h")), []);
    // The content of a `template` element is a tree of its own
    let html = r#"<div><template><h2 id="h">Q</h2></template></div><button aria-labelledby="t"></button>"#;
    assert_eq!(lint(html, Some("h")).len(), 1);
    let html = r#"<div><template><h2 id="h">Q</h2><button aria-labelledby="t"></button></template></div>"#;
    assert_eq!(lint(html, Some("h")), []);
}

#[test]
fn v6_require_accessible_name_020() {
    for html in [
        "<svg role=\"img\"><title></title></svg>",
        "<svg role=\"img\"><title> </title></svg>",
    ] {
        assert_eq!(
            crate::test_util::lint_brief(
                "require-accessible-name",
                html,
                serde_json::json!({ "rules": { "require-accessible-name": true } }),
            ),
            [crate::test_util::brief(
                crate::violation::Severity::Error,
                1,
                1,
                "Require accessible name",
                "<svg role=\"img\">"
            )],
            "{html}"
        );
    }
}

/// The name of the `label` holds those of its controls, and the name of a control is its `label`: the computation ends.
#[test]
fn v6_require_accessible_name_021() {
    let run = |html: &str| {
        let arena = crate::test_util::html_arena(html);
        RequireAccessibleName
            .verify(&arena, &spec(), &RuleConfigSet::global_only(RuleConfig::default()))
            .into_iter()
            .map(|v| (v.col, v.raw))
            .collect::<Vec<_>>()
    };
    assert_eq!(run("<label>a<input type=\"checkbox\"><button>b</button></label>"), []);
    assert_eq!(
        run("<label><input type=\"checkbox\"><button></button></label>"),
        [(8, "<input type=\"checkbox\">".to_owned()), (31, "<button>".to_owned())]
    );
}
