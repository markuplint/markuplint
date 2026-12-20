//! `no-duplicate-dt` rule: no duplicate `<dt>` text within a `<dl>`.

use std::collections::HashSet;

use markuplint_core::i18n::Primitive as Kw;
use markuplint_dom::arena::DomArena;
use markuplint_dom::node::DomNode;
use markuplint_types::spec::types::MLMLSpec;

use crate::rule::{Rule, RuleConfigSet};
use crate::violation::Violation;

pub struct NoDuplicateDt;

impl Rule for NoDuplicateDt {
    fn id(&self) -> &'static str {
        "no-duplicate-dt"
    }

    fn default_severity(&self) -> crate::violation::Severity {
        crate::violation::Severity::Warning
    }

    fn verify(&self, arena: &DomArena, _spec: &MLMLSpec, config: &RuleConfigSet) -> Vec<Violation> {
        let mut violations = Vec::new();
        let tr = config.translator();
        let message = tr.finish(&tr.t(
            "{0} {1:c}",
            &[Kw::S(&tr.t("The {0}", &[Kw::S("name")])), Kw::S("duplicated")],
        ));

        for (node_id, el) in arena.elements() {
            let rule_config = config.get(node_id);
            if rule_config.disabled {
                continue;
            }
            if !el.base.node_name.eq_ignore_ascii_case("dl") {
                continue;
            }

            // TS `:scope > dt, :scope > div > dt`, in document order
            let mut dts = Vec::new();
            for child_id in arena.children_of(el.base.id).into_iter().flatten().copied() {
                let Some(DomNode::Element(child_el)) = arena.get(child_id) else {
                    continue;
                };
                if child_el.base.node_name.eq_ignore_ascii_case("dt") {
                    dts.push(child_id);
                } else if child_el.base.node_name.eq_ignore_ascii_case("div") {
                    for grandchild_id in arena.children_of(child_id).into_iter().flatten().copied() {
                        if let Some(DomNode::Element(g)) = arena.get(grandchild_id)
                            && g.base.node_name.eq_ignore_ascii_case("dt")
                        {
                            dts.push(grandchild_id);
                        }
                    }
                }
            }

            let mut names: HashSet<String> = HashSet::new();
            for dt_id in dts {
                let Some(DomNode::Element(dt)) = arena.get(dt_id) else {
                    continue;
                };
                // The characters of the text, with the character references decoded, trimmed of ASCII
                // white space only (TS `trimAsciiWhitespace(dt.textContent)`): a no-break space is a
                // character of the name
                let name = collect_text_content(arena, dt_id).trim_ascii().to_string();
                if name.is_empty() {
                    continue;
                }
                if names.contains(&name) {
                    violations.push(Violation {
                        spec_conformance: None,
                        rule_id: self.id().to_string(),
                        name: None,
                        severity: rule_config.severity,
                        message: message.clone(),
                        line: dt.base.line,
                        col: dt.base.col,
                        raw: dt.base.raw.clone(),
                        reason: rule_config.reason.clone(),
                        fix: None,
                    });
                } else {
                    names.insert(name);
                }
            }
        }

        violations
    }
}

fn collect_text_content(arena: &DomArena, node_id: usize) -> String {
    let mut result = String::new();
    if let Some(children) = arena.children_of(node_id) {
        for &child_id in children {
            match arena.get(child_id) {
                Some(DomNode::Text(_)) => {
                    result.push_str(&crate::decode::text_data(arena, child_id));
                }
                Some(DomNode::Element(_)) => {
                    result.push_str(&collect_text_content(arena, child_id));
                }
                _ => {}
            }
        }
    }
    result
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::rule::{RuleConfig, RuleConfigSet};
    use markuplint_core::mlast::{ElementType, NamespaceURI};
    use markuplint_dom::arena::DomArenaBuilder;
    use markuplint_dom::node::{DocumentData, DomNode, ElementData, NodeBase, TextData};
    use markuplint_types::spec::load_spec;
    use markuplint_types::spec::types::MLMLSpec;

    fn spec() -> MLMLSpec {
        load_spec(include_str!("../../../../packages/@markuplint/html-spec/index.json")).unwrap()
    }

    fn make_element(tag: &str, line: u32, col: u32) -> ElementData {
        ElementData {
            pretender_context: None,
            base: NodeBase {
                id: 0,
                uuid: String::new(),
                raw: format!("<{tag}>"),
                offset: 0,
                line,
                col,
                node_name: tag.to_string(),
                parent: None,
                children: vec![],
                next_sibling: None,
                prev_sibling: None,
                depth: 1,
            },
            namespace: NamespaceURI::XHTML,
            element_type: ElementType::Html,
            is_fragment: false,
            attributes: vec![],
            has_spread_attr: false,
            block_behavior: None,
            rendered_away: None,
            rendered_raw_text: None,
            slot_target: None,
            is_pass_through_component: false,
            pair_node_id: None,
            tag_open_char: "<".to_string(),
            tag_close_char: ">".to_string(),
            is_ghost: false,
            close_tag: None,
        }
    }

    fn make_text(content: &str, line: u32) -> TextData {
        TextData {
            base: NodeBase {
                id: 0,
                uuid: String::new(),
                raw: content.to_string(),
                offset: 0,
                line,
                col: 1,
                node_name: "#text".to_string(),
                parent: None,
                children: vec![],
                next_sibling: None,
                prev_sibling: None,
                depth: 2,
            },
            is_bogus: false,
        }
    }

    /// TS: `[no-duplicate-dt-003]` Duplicate with <div>
    #[test]
    fn no_duplicate_dt_003() {
        const _ID: &str = "no-duplicate-dt-003";
        let violations = crate::test_util::lint_brief(
            "no-duplicate-dt",
            "\n<dl>\n  <div>\n    <dt>name1</dt>\n    <dd>description1</dd>\n  </div>\n  <div>\n    <dt>name1</dt>\n    <dd>description2</dd>\n  </div>\n</dl>\n",
            serde_json::json!({ "rules": { "no-duplicate-dt": true } }),
        );
        assert_eq!(
            violations,
            [crate::test_util::brief(
                crate::violation::Severity::Warning,
                8,
                5,
                "The name duplicated",
                "<dt>"
            )]
        );
    }

    /// TS: `[no-duplicate-dt-004]` Nested
    #[test]
    fn no_duplicate_dt_004() {
        const _ID: &str = "no-duplicate-dt-004";
        let violations = crate::test_util::lint_brief(
            "no-duplicate-dt",
            "\n<dl>\n  <div>\n    <dt>name1</dt>\n    <dd>description1</dd>\n  </div>\n  <dd>\n    <dl>\n      <dt>name1</dt>\n      <dd>description2</dd>\n    </dl>\n  </dd>\n</dl>\n",
            serde_json::json!({ "rules": { "no-duplicate-dt": true } }),
        );
        assert_eq!(violations, []);
    }

    #[test]
    fn no_duplicate_dt_text() {
        // <dl><dt>Apple</dt><dt>Banana</dt></dl>
        let mut builder = DomArenaBuilder::new();
        let doc_id = builder.push(DomNode::Document(DocumentData {
            id: 0,
            raw: String::new(),
            is_fragment: true,
            unknown_parse_error: None,
            children: vec![],
        }));

        let dl_id = builder.push(DomNode::Element(make_element("dl", 1, 1)));
        let dt1_id = builder.push(DomNode::Element(make_element("dt", 1, 5)));
        let text1_id = builder.push(DomNode::Text(make_text("Apple", 1)));
        let dt2_id = builder.push(DomNode::Element(make_element("dt", 2, 1)));
        let text2_id = builder.push(DomNode::Text(make_text("Banana", 2)));

        if let Some(DomNode::Element(e)) = builder.get_mut(dl_id) {
            e.base.id = dl_id;
            e.base.parent = Some(doc_id);
            e.base.children = vec![dt1_id, dt2_id];
        }
        if let Some(DomNode::Element(e)) = builder.get_mut(dt1_id) {
            e.base.id = dt1_id;
            e.base.parent = Some(dl_id);
            e.base.children = vec![text1_id];
        }
        if let Some(DomNode::Text(t)) = builder.get_mut(text1_id) {
            t.base.id = text1_id;
            t.base.parent = Some(dt1_id);
        }
        if let Some(DomNode::Element(e)) = builder.get_mut(dt2_id) {
            e.base.id = dt2_id;
            e.base.parent = Some(dl_id);
            e.base.children = vec![text2_id];
        }
        if let Some(DomNode::Text(t)) = builder.get_mut(text2_id) {
            t.base.id = text2_id;
            t.base.parent = Some(dt2_id);
        }
        if let Some(DomNode::Document(d)) = builder.get_mut(doc_id) {
            d.children = vec![dl_id];
        }

        let arena = builder.finish();
        let s = spec();
        let rule = NoDuplicateDt;
        let violations = rule.verify(&arena, &s, &RuleConfigSet::global_only(RuleConfig::default()));
        assert!(violations.is_empty());
    }

    #[test]
    fn duplicate_dt_text_reported() {
        // <dl><dt>Apple</dt><dt>Apple</dt></dl>
        let mut builder = DomArenaBuilder::new();
        let doc_id = builder.push(DomNode::Document(DocumentData {
            id: 0,
            raw: String::new(),
            is_fragment: true,
            unknown_parse_error: None,
            children: vec![],
        }));

        let dl_id = builder.push(DomNode::Element(make_element("dl", 1, 1)));
        let dt1_id = builder.push(DomNode::Element(make_element("dt", 1, 5)));
        let text1_id = builder.push(DomNode::Text(make_text("Apple", 1)));
        let dt2_id = builder.push(DomNode::Element(make_element("dt", 2, 1)));
        let text2_id = builder.push(DomNode::Text(make_text("Apple", 2)));

        if let Some(DomNode::Element(e)) = builder.get_mut(dl_id) {
            e.base.id = dl_id;
            e.base.parent = Some(doc_id);
            e.base.children = vec![dt1_id, dt2_id];
        }
        if let Some(DomNode::Element(e)) = builder.get_mut(dt1_id) {
            e.base.id = dt1_id;
            e.base.parent = Some(dl_id);
            e.base.children = vec![text1_id];
        }
        if let Some(DomNode::Text(t)) = builder.get_mut(text1_id) {
            t.base.id = text1_id;
            t.base.parent = Some(dt1_id);
        }
        if let Some(DomNode::Element(e)) = builder.get_mut(dt2_id) {
            e.base.id = dt2_id;
            e.base.parent = Some(dl_id);
            e.base.children = vec![text2_id];
        }
        if let Some(DomNode::Text(t)) = builder.get_mut(text2_id) {
            t.base.id = text2_id;
            t.base.parent = Some(dt2_id);
        }
        if let Some(DomNode::Document(d)) = builder.get_mut(doc_id) {
            d.children = vec![dl_id];
        }

        let arena = builder.finish();
        let s = spec();
        let rule = NoDuplicateDt;
        let violations = rule.verify(&arena, &s, &RuleConfigSet::global_only(RuleConfig::default()));
        assert_eq!(violations.len(), 1);
        assert_eq!(violations[0].message, "The name duplicated");
    }

    #[test]
    fn empty_dl_no_violation() {
        // <dl></dl> with no children → no violation
        let mut builder = DomArenaBuilder::new();
        let doc_id = builder.push(DomNode::Document(DocumentData {
            id: 0,
            raw: String::new(),
            is_fragment: true,
            unknown_parse_error: None,
            children: vec![],
        }));

        let dl_id = builder.push(DomNode::Element(make_element("dl", 1, 1)));

        if let Some(DomNode::Element(e)) = builder.get_mut(dl_id) {
            e.base.id = dl_id;
            e.base.parent = Some(doc_id);
            e.base.children = vec![];
        }
        if let Some(DomNode::Document(d)) = builder.get_mut(doc_id) {
            d.children = vec![dl_id];
        }

        let arena = builder.finish();
        let s = spec();
        let rule = NoDuplicateDt;
        let violations = rule.verify(&arena, &s, &RuleConfigSet::global_only(RuleConfig::default()));
        assert!(violations.is_empty());
    }

    #[test]
    fn non_dl_element_ignored() {
        // <div><dt>Apple</dt><dt>Apple</dt></div> — not a dl, so ignored
        let mut builder = DomArenaBuilder::new();
        let doc_id = builder.push(DomNode::Document(DocumentData {
            id: 0,
            raw: String::new(),
            is_fragment: true,
            unknown_parse_error: None,
            children: vec![],
        }));

        let div_id = builder.push(DomNode::Element(make_element("div", 1, 1)));
        let dt1_id = builder.push(DomNode::Element(make_element("dt", 1, 5)));
        let text1_id = builder.push(DomNode::Text(make_text("Apple", 1)));
        let dt2_id = builder.push(DomNode::Element(make_element("dt", 2, 1)));
        let text2_id = builder.push(DomNode::Text(make_text("Apple", 2)));

        if let Some(DomNode::Element(e)) = builder.get_mut(div_id) {
            e.base.id = div_id;
            e.base.parent = Some(doc_id);
            e.base.children = vec![dt1_id, dt2_id];
        }
        if let Some(DomNode::Element(e)) = builder.get_mut(dt1_id) {
            e.base.id = dt1_id;
            e.base.parent = Some(div_id);
            e.base.children = vec![text1_id];
        }
        if let Some(DomNode::Text(t)) = builder.get_mut(text1_id) {
            t.base.id = text1_id;
            t.base.parent = Some(dt1_id);
        }
        if let Some(DomNode::Element(e)) = builder.get_mut(dt2_id) {
            e.base.id = dt2_id;
            e.base.parent = Some(div_id);
            e.base.children = vec![text2_id];
        }
        if let Some(DomNode::Text(t)) = builder.get_mut(text2_id) {
            t.base.id = text2_id;
            t.base.parent = Some(dt2_id);
        }
        if let Some(DomNode::Document(d)) = builder.get_mut(doc_id) {
            d.children = vec![div_id];
        }

        let arena = builder.finish();
        let s = spec();
        let rule = NoDuplicateDt;
        let violations = rule.verify(&arena, &s, &RuleConfigSet::global_only(RuleConfig::default()));
        assert!(violations.is_empty());
    }

    fn lint_dt(html: &str) -> Vec<crate::test_util::Brief> {
        crate::test_util::lint_brief(
            "no-duplicate-dt",
            html,
            serde_json::json!({ "rules": { "no-duplicate-dt": true } }),
        )
    }

    /// TS: `[no-duplicate-dt-006]` a name is compared as its characters, with the character references decoded
    #[test]
    fn no_duplicate_dt_006() {
        const _ID: &str = "no-duplicate-dt-006";
        assert_eq!(
            lint_dt("<dl><dt>a&amp;b</dt><dd>x</dd><dt>a&b</dt><dd>y</dd></dl>"),
            [crate::test_util::brief(
                crate::violation::Severity::Warning,
                1,
                31,
                "The name duplicated",
                "<dt>"
            )]
        );
    }

    /// TS: `[no-duplicate-dt-007]` a no-break space is a character of the name, not white space around it
    #[test]
    fn no_duplicate_dt_007() {
        const _ID: &str = "no-duplicate-dt-007";
        assert_eq!(lint_dt("<dl><dt>&nbsp;a</dt><dd>x</dd><dt>a</dt><dd>y</dd></dl>"), []);
    }
}
