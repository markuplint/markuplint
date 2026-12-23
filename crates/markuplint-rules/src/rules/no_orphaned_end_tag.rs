//! `no-orphaned-end-tag` rule: reports orphaned end tags with no matching start tag.

use markuplint_core::i18n::Primitive as Kw;
use markuplint_dom::arena::DomArena;
use markuplint_dom::node::DomNode;
use markuplint_types::spec::types::MLMLSpec;

use crate::fix::Fix;
use crate::rule::{Rule, RuleConfigSet};
use crate::violation::Violation;

pub struct NoOrphanedEndTag;

impl Rule for NoOrphanedEndTag {
    fn id(&self) -> &'static str {
        "no-orphaned-end-tag"
    }

    fn mirrored_parse_error_codes(&self) -> &'static [&'static str] {
        &["end-tag-without-matching-open-element"]
    }

    fn verify(&self, arena: &DomArena, _spec: &MLMLSpec, config: &RuleConfigSet) -> Vec<Violation> {
        let tr = config.translator();
        let mut violations = Vec::new();

        for i in 0..arena.len() {
            let config = config.get(i);
            if config.disabled {
                continue;
            }
            // Check bogus text nodes (orphaned end tags from HTML parser path)
            // Matches TS behavior: walkOn('Text', text => { if (text.isBogus) ... })
            if let Some(DomNode::Text(text)) = arena.get(i)
                && text.is_bogus
            {
                violations.push(Violation {
                    spec_conformance: None,
                    rule_id: self.id().to_string(),
                    name: None,
                    severity: config.severity,
                    message: tr.finish(&tr.t("{0} detected", &[Kw::S(&tr.t("Orphaned end tag", &[]))])),
                    line: text.base.line,
                    col: text.base.col,
                    raw: text.base.raw.clone(),
                    reason: config.reason.clone(),
                    fix: Some(Fix::remove(text.base.offset, text.base.offset + text.base.raw.len())),
                });
            }
            // Also check EndTag nodes (from MLAST JSON path)
            if let Some(DomNode::EndTag(end_tag)) = arena.get(i) {
                violations.push(Violation {
                    spec_conformance: None,
                    rule_id: self.id().to_string(),
                    name: None,
                    severity: config.severity,
                    message: tr.finish(&tr.t("{0} detected", &[Kw::S(&tr.t("Orphaned end tag", &[]))])),
                    line: end_tag.base.line,
                    col: end_tag.base.col,
                    raw: end_tag.base.raw.clone(),
                    reason: config.reason.clone(),
                    fix: Some(Fix::remove(
                        end_tag.base.offset,
                        end_tag.base.offset + end_tag.base.raw.len(),
                    )),
                });
            }
        }

        violations
    }
}

#[cfg(test)]
mod tests {
    //! Test ID mapping (TS → Rust):
    //!   no-orphaned-end-tag-003  → no_orphaned_end_tag_003
    //!   no-orphaned-end-tag-004  → no_orphaned_end_tag_004
    //!   no-orphaned-end-tag-005  → no_orphaned_end_tag_005
    //!   no-orphaned-end-tag-006  → no_orphaned_end_tag_006
    //!   no-orphaned-end-tag-013  → no_orphaned_end_tag_013
    //!   no-orphaned-end-tag-014  → no_orphaned_end_tag_014
    //!   no-orphaned-end-tag-015  → no_orphaned_end_tag_015
    //!   no-orphaned-end-tag-016  → no_orphaned_end_tag_016
    //!   no-orphaned-end-tag-017  → no_orphaned_end_tag_017
    //!   no-orphaned-end-tag-018  → no_orphaned_end_tag_018
    //!   no-orphaned-end-tag-019  → no_orphaned_end_tag_019
    //!   no-orphaned-end-tag-020  → no_orphaned_end_tag_020
    //!   v6_no_orphaned_end_tag_001  — Rust-only: a text node that holds a start tag is kept whole
    //!   v6_no_orphaned_end_tag_002  — Rust-only: non-ASCII text before the removed end tag
    //!   v6_no_orphaned_end_tag_003  — Rust-only: only the first `</html>` after the outermost frameset closes html

    use super::*;
    use crate::rule::{RuleConfig, RuleConfigSet};
    use crate::rules::no_duplicate_attr::tests::make_element_with_attrs;
    use crate::violation::Severity;
    use markuplint_dom::arena::DomArenaBuilder;
    use markuplint_dom::node::{DocumentData, EndTagData, NodeBase};
    use markuplint_types::spec::load_spec;

    fn spec() -> markuplint_types::spec::types::MLMLSpec {
        load_spec(include_str!("../../../../packages/@markuplint/html-spec/index.json")).unwrap()
    }

    #[test]
    fn no_orphaned_end_tags() {
        let arena = make_element_with_attrs("div", &[("class", "a")]);
        let s = spec();
        let rule = NoOrphanedEndTag;
        let violations = rule.verify(&arena, &s, &RuleConfigSet::global_only(RuleConfig::default()));
        assert!(violations.is_empty());
    }

    #[test]
    fn orphaned_end_tag_detected() {
        let mut builder = DomArenaBuilder::new();
        let doc_id = builder.push(DomNode::Document(DocumentData {
            id: 0,
            raw: String::new(),
            is_fragment: true,
            unknown_parse_error: None,
            children: vec![],
        }));
        let end_id = builder.push(DomNode::EndTag(EndTagData {
            base: NodeBase {
                id: 0,
                uuid: "end-1".to_string(),
                raw: "</div>".to_string(),
                offset: 0,
                line: 1,
                col: 1,
                node_name: "div".to_string(),
                parent: Some(doc_id),
                children: vec![],
                next_sibling: None,
                prev_sibling: None,
                depth: 1,
            },
        }));
        if let Some(DomNode::EndTag(e)) = builder.get_mut(end_id) {
            e.base.id = end_id;
        }
        if let Some(DomNode::Document(d)) = builder.get_mut(doc_id) {
            d.children = vec![end_id];
        }
        let arena = builder.finish();
        let s = spec();
        let rule = NoOrphanedEndTag;
        let violations = rule.verify(&arena, &s, &RuleConfigSet::global_only(RuleConfig::default()));
        assert_eq!(violations.len(), 1);
        assert_eq!(violations[0].message, "Orphaned end tag detected");
    }

    /// A text node that contains a start tag (here the ignored second `<body>`) is kept whole,
    /// the stray `</head>` in it included, so that end tag is not reported. TS (`mlRuleTest`)
    /// reports nothing on the same input.
    #[test]
    fn v6_no_orphaned_end_tag_001() {
        assert_eq!(
            crate::test_util::lint_brief(
                "no-orphaned-end-tag",
                "<!doctype html>\n<head>\n<meta charset=utf-8>\n<title>math in head</title>\n<math><mi>x</mi></math>\n</head>\n<body></body>\n",
                serde_json::json!({ "rules": { "no-orphaned-end-tag": true } }),
            ),
            []
        );
    }

    fn fixed(html: &str) -> String {
        crate::test_util::fixed_code(html, &serde_json::json!({ "rules": { "no-orphaned-end-tag": true } }))
    }

    fn lint_orphans(html: &str) -> Vec<crate::test_util::Brief> {
        crate::test_util::lint_brief(
            "no-orphaned-end-tag",
            html,
            serde_json::json!({ "rules": { "no-orphaned-end-tag": true } }),
        )
    }

    /// TS: `[no-orphaned-end-tag-003]` — the end tag of html in a frameset document is not orphaned
    #[test]
    fn no_orphaned_end_tag_003() {
        const _ID: &str = "no-orphaned-end-tag-003";
        assert_eq!(
            lint_orphans(
                r#"<!doctype html><html lang="en"><head><title>t</title></head><frameset cols=""><frame src=""></frameset></html>"#
            ),
            []
        );
    }

    /// TS: `[no-orphaned-end-tag-004]` — `</html>` before the outermost frameset is closed is orphaned
    #[test]
    fn no_orphaned_end_tag_004() {
        const _ID: &str = "no-orphaned-end-tag-004";
        assert_eq!(
            lint_orphans("<!doctype html><html><head></head><frameset><frameset></frameset></html></frameset></html>"),
            [crate::test_util::brief(
                crate::violation::Severity::Error,
                1,
                66,
                "Orphaned end tag detected",
                "</html>"
            )]
        );
    }

    #[test]
    fn v6_no_orphaned_end_tag_002() {
        assert_eq!(fixed("<p>日本語😀</p></span>"), "<p>日本語😀</p>");
    }

    /// Rust-only: only the first `</html>` after the outermost frameset closes html, as in "after after frameset" the
    /// later ones are ignored, and so is any other end tag after the frameset (TS reads the same from parse5).
    #[test]
    fn v6_no_orphaned_end_tag_003() {
        assert_eq!(
            lint_orphans("<!doctype html><html><head></head><frameset></frameset></html></html>"),
            [crate::test_util::brief(
                crate::violation::Severity::Error,
                1,
                63,
                "Orphaned end tag detected",
                "</html>"
            )]
        );
        assert_eq!(
            lint_orphans("<!doctype html><html><head></head><frameset></frameset></div></html>"),
            [crate::test_util::brief(
                crate::violation::Severity::Error,
                1,
                56,
                "Orphaned end tag detected",
                "</div>"
            )]
        );
    }

    /// TS: `[no-orphaned-end-tag-005]` — remove orphaned end tag
    #[test]
    fn no_orphaned_end_tag_005() {
        const _ID: &str = "no-orphaned-end-tag-005";
        assert_eq!(fixed("<div></div></span>"), "<div></div>");
    }

    /// TS: `[no-orphaned-end-tag-006]` — remove multiple orphaned end tags
    #[test]
    fn no_orphaned_end_tag_006() {
        const _ID: &str = "no-orphaned-end-tag-006";
        assert_eq!(fixed("<div></p></br><p></span></p></div>"), "<div><p></p></div>");
    }

    fn orphan(line: u32, col: u32, raw: &str) -> crate::test_util::Brief {
        crate::test_util::brief(
            crate::violation::Severity::Error,
            line,
            col,
            "Orphaned end tag detected",
            raw,
        )
    }

    /// TS: `[no-orphaned-end-tag-013]` — of two end tags of `body`, the second one is orphaned
    #[test]
    fn no_orphaned_end_tag_013() {
        const _ID: &str = "no-orphaned-end-tag-013";
        assert_eq!(
            lint_orphans("<!doctype html><html><head></head><body><p>x</p></body></body></html>"),
            [orphan(1, 56, "</body>")]
        );
    }

    /// TS: `[no-orphaned-end-tag-014]` — of two end tags of `html`, the second one is orphaned
    #[test]
    fn no_orphaned_end_tag_014() {
        const _ID: &str = "no-orphaned-end-tag-014";
        assert_eq!(
            lint_orphans("<!doctype html><html><head></head><body></body></html></html>"),
            [orphan(1, 55, "</html>")]
        );
    }

    /// TS: `[no-orphaned-end-tag-015]` — the fix removes the second end tag of `body` and keeps the first
    #[test]
    fn no_orphaned_end_tag_015() {
        const _ID: &str = "no-orphaned-end-tag-015";
        assert_eq!(
            fixed("<!doctype html><html><head></head><body><p>x</p></body>y</body></html>"),
            "<!doctype html><html><head></head><body><p>x</p></body>y</html>"
        );
    }

    /// TS: `[no-orphaned-end-tag-016]` — the fix removes the second end tag of `html` and keeps the first
    #[test]
    fn no_orphaned_end_tag_016() {
        const _ID: &str = "no-orphaned-end-tag-016";
        assert_eq!(
            fixed("<!doctype html><html><head></head><body></body></html></html>"),
            "<!doctype html><html><head></head><body></body></html>"
        );
    }

    /// TS: `[no-orphaned-end-tag-017]` — the second end tag of `html` after text
    #[test]
    fn no_orphaned_end_tag_017() {
        const _ID: &str = "no-orphaned-end-tag-017";
        assert_eq!(
            lint_orphans("<!doctype html><html><body></body></html>\n</html>"),
            [orphan(2, 1, "</html>")]
        );
        assert_eq!(
            lint_orphans("<!doctype html><html><body></body></html>x</html>"),
            [orphan(1, 43, "</html>")]
        );
    }

    /// TS: `[no-orphaned-end-tag-018]` — the end tag of an element that the parser makes again for a misnested
    /// formatting element
    #[test]
    fn no_orphaned_end_tag_018() {
        const _ID: &str = "no-orphaned-end-tag-018";
        assert_eq!(
            lint_orphans("<!doctype html><html><body><b><i>x</b> y</i></body></html>"),
            []
        );
    }

    /// TS: `[no-orphaned-end-tag-019]` — an end tag after the one that closes the element made again is orphaned
    #[test]
    fn no_orphaned_end_tag_019() {
        const _ID: &str = "no-orphaned-end-tag-019";
        assert_eq!(
            lint_orphans("<!doctype html><html><body><b><i>x</b> y</i> z</i></body></html>"),
            [orphan(1, 47, "</i>")]
        );
    }

    /// TS: `[no-orphaned-end-tag-020]` — the end tag that makes an element is not the end tag of that element
    #[test]
    fn no_orphaned_end_tag_020() {
        const _ID: &str = "no-orphaned-end-tag-020";
        for (code, raw) in [
            ("<!doctype html><html><body><div></p></div></body></html>", "</p>"),
            ("<!doctype html><html><body><div></br></div></body></html>", "</br>"),
        ] {
            assert_eq!(lint_orphans(code), [orphan(1, 33, raw)], "{code}");
        }
    }

    #[test]
    fn severity_from_config() {
        let mut builder = DomArenaBuilder::new();
        let doc_id = builder.push(DomNode::Document(DocumentData {
            id: 0,
            raw: String::new(),
            is_fragment: true,
            unknown_parse_error: None,
            children: vec![],
        }));
        let end_id = builder.push(DomNode::EndTag(EndTagData {
            base: NodeBase {
                id: 0,
                uuid: "end-2".to_string(),
                raw: "</span>".to_string(),
                offset: 0,
                line: 2,
                col: 5,
                node_name: "span".to_string(),
                parent: Some(doc_id),
                children: vec![],
                next_sibling: None,
                prev_sibling: None,
                depth: 1,
            },
        }));
        if let Some(DomNode::EndTag(e)) = builder.get_mut(end_id) {
            e.base.id = end_id;
        }
        if let Some(DomNode::Document(d)) = builder.get_mut(doc_id) {
            d.children = vec![end_id];
        }
        let arena = builder.finish();
        let s = spec();
        let rule = NoOrphanedEndTag;
        let config = RuleConfig {
            severity: Severity::Warning,
            ..Default::default()
        };
        let violations = rule.verify(&arena, &s, &RuleConfigSet::global_only(config));
        assert_eq!(violations[0].severity, Severity::Warning);
    }
}
