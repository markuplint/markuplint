//! `no-consecutive-br` rule: reports consecutive `<br>` elements.

use markuplint_core::i18n::Primitive as Kw;
use markuplint_core::mlast::NamespaceURI;
use markuplint_dom::arena::{DomArena, NodeId};
use markuplint_dom::node::DomNode;
use markuplint_types::spec::types::MLMLSpec;

use crate::fix::Fix;
use crate::rule::{Rule, RuleConfigSet};
use crate::violation::Violation;

pub struct NoConsecutiveBr;

impl Rule for NoConsecutiveBr {
    fn id(&self) -> &'static str {
        "no-consecutive-br"
    }

    fn default_severity(&self) -> crate::violation::Severity {
        crate::violation::Severity::Warning
    }

    fn verify(&self, arena: &DomArena, _spec: &MLMLSpec, config: &RuleConfigSet) -> Vec<Violation> {
        let mut violations = Vec::new();
        let tr = config.translator();

        for (node_id, el) in arena.queried_elements() {
            if el.base.node_name != "br" {
                continue;
            }

            // Any white space between the two `<br>`, of the decoded characters of the text (`&#32;`), a no-break
            // space (`&nbsp;`) and an ideographic space included, does not break consecutiveness: what the rule
            // looks for is a blank line made of `br`, which such a space does not fill (TS `nodeValue.trim()`).
            let is_blank = |&id: &NodeId| {
                matches!(arena.get(id), Some(DomNode::Text(_)))
                    && crate::decode::text_data(arena, id)
                        .trim_matches(crate::aria_check::is_js_whitespace)
                        .is_empty()
            };
            let next = std::iter::successors(arena.next_node_of_parent(node_id), |&id| arena.next_node_of_parent(id))
                .find(|id| !is_blank(id));
            if let Some(DomNode::Element(next_el)) = next.and_then(|id| arena.get(id))
                && next_el.base.node_name == "br"
                && next_el.namespace == NamespaceURI::XHTML
            {
                // TS reports with the second one as the scope, so its settings apply
                let rule_config = config.get(next_el.base.id);
                if rule_config.disabled {
                    continue;
                }
                violations.push(Violation {
                    spec_conformance: None,
                    rule_id: self.id().to_string(),
                    name: None,
                    severity: rule_config.severity,
                    message: tr.finish(&tr.t(
                        "{0} detected",
                        &[Kw::S(&tr.t(
                            "Consecutive {0}",
                            &[Kw::S(&tr.t("\"{0*}\" {1}", &[Kw::S("br"), Kw::S("elements")]))],
                        ))],
                    )),
                    line: next_el.base.line,
                    col: next_el.base.col,
                    raw: next_el.base.raw.clone(),
                    reason: rule_config.reason.clone(),
                    fix: Some(Fix::remove(
                        next_el.base.offset,
                        next_el.base.offset + next_el.base.raw.len(),
                    )),
                });
            }
        }

        violations
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::rule::{RuleConfig, RuleConfigSet};
    use crate::violation::Severity;
    use markuplint_core::mlast::{ElementType, NamespaceURI};
    use markuplint_dom::arena::DomArenaBuilder;
    use markuplint_dom::node::{DocumentData, DomNode, ElementData, NodeBase, TextData};
    use markuplint_types::spec::load_spec;

    fn spec() -> MLMLSpec {
        load_spec(include_str!("../../../../packages/@markuplint/html-spec/index.json")).unwrap()
    }

    fn fixed(html: &str) -> String {
        crate::test_util::fixed_code(html, &serde_json::json!({ "rules": { "no-consecutive-br": true } }))
    }

    fn lint_br(html: &str) -> Vec<crate::test_util::Brief> {
        crate::test_util::lint_brief(
            "no-consecutive-br",
            html,
            serde_json::json!({ "rules": { "no-consecutive-br": true } }),
        )
    }

    fn consecutive(col: u32) -> crate::test_util::Brief {
        crate::test_util::brief(
            Severity::Warning,
            1,
            col,
            "Consecutive \"br\" elements detected",
            "<br>",
        )
    }

    /// TS: `[no-consecutive-br-009]` — a reference to U+0020 between two br is white space between them
    #[test]
    fn no_consecutive_br_009() {
        const _ID: &str = "no-consecutive-br-009";
        assert_eq!(lint_br("<div><br>&#32;<br></div>"), [consecutive(15)]);
    }

    /// TS: `[no-consecutive-br-010]` — a no-break space between two br does not fill the blank line
    #[test]
    fn no_consecutive_br_010() {
        const _ID: &str = "no-consecutive-br-010";
        assert_eq!(lint_br("<div><br>&nbsp;<br></div>"), [consecutive(16)]);
        assert_eq!(lint_br("<div><br>\u{a0}<br></div>"), [consecutive(11)]);
    }

    /// TS: `[no-consecutive-br-011]` — an ideographic space between two br does not fill the blank line
    #[test]
    fn no_consecutive_br_011() {
        const _ID: &str = "no-consecutive-br-011";
        assert_eq!(lint_br("<div><br>\u{3000}<br></div>"), [consecutive(11)]);
    }

    /// TS: `[no-consecutive-br-004]` — remove second consecutive br
    #[test]
    fn no_consecutive_br_004() {
        const _ID: &str = "no-consecutive-br-004";
        assert_eq!(fixed("<p>text<br><br></p>"), "<p>text<br></p>");
    }

    /// TS: `[no-consecutive-br-005]` — three consecutive br elements
    #[test]
    fn no_consecutive_br_005() {
        const _ID: &str = "no-consecutive-br-005";
        assert_eq!(fixed("<p>text<br><br><br></p>"), "<p>text<br></p>");
    }

    /// TS: `[no-consecutive-br-006]` — consecutive br with whitespace between
    /// (`[no-consecutive-br-007]` and `[no-consecutive-br-008]` are Pug and Markdown parser cases, which the Rust engine does not have.)
    #[test]
    fn no_consecutive_br_006() {
        const _ID: &str = "no-consecutive-br-006";
        assert_eq!(fixed("<p>text<br>  \n  <br></p>"), "<p>text<br>  \n  </p>");
    }

    #[test]
    fn v6_no_consecutive_br_001() {
        assert_eq!(fixed("<p>日本語😀<br><br></p>"), "<p>日本語😀<br></p>");
    }

    fn make_br(id_placeholder: usize, line: u32, col: u32) -> ElementData {
        ElementData {
            pretender_context: None,
            base: NodeBase {
                id: id_placeholder,
                uuid: format!("br-{id_placeholder}"),
                raw: "<br>".to_string(),
                offset: 0,
                line,
                col,
                node_name: "br".to_string(),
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
            is_native_tag: None,
            written_name: None,
            pair_node_id: None,
            tag_open_char: "<".to_string(),
            tag_close_char: ">".to_string(),
            is_ghost: false,
            close_tag: None,
        }
    }

    #[test]
    fn no_consecutive_br() {
        // <div><br><span></span><br></div> — not consecutive
        let mut builder = DomArenaBuilder::new();
        let doc_id = builder.push(DomNode::Document(DocumentData {
            id: 0,
            raw: String::new(),
            is_fragment: true,
            unknown_parse_error: None,
            children: vec![],
        }));
        let br1_id = builder.push(DomNode::Element(make_br(0, 1, 1)));
        let span_id = builder.push(DomNode::Element(ElementData {
            pretender_context: None,
            base: NodeBase {
                id: 0,
                uuid: "span".to_string(),
                raw: "<span>".to_string(),
                offset: 0,
                line: 1,
                col: 5,
                node_name: "span".to_string(),
                parent: Some(doc_id),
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
            is_native_tag: None,
            written_name: None,
            pair_node_id: None,
            tag_open_char: "<".to_string(),
            tag_close_char: ">".to_string(),
            is_ghost: false,
            close_tag: None,
        }));
        let br2_id = builder.push(DomNode::Element(make_br(0, 1, 20)));

        // Wire up siblings
        if let Some(DomNode::Element(e)) = builder.get_mut(br1_id) {
            e.base.id = br1_id;
            e.base.parent = Some(doc_id);
            e.base.next_sibling = Some(span_id);
        }
        if let Some(DomNode::Element(e)) = builder.get_mut(span_id) {
            e.base.id = span_id;
            e.base.prev_sibling = Some(br1_id);
            e.base.next_sibling = Some(br2_id);
        }
        if let Some(DomNode::Element(e)) = builder.get_mut(br2_id) {
            e.base.id = br2_id;
            e.base.parent = Some(doc_id);
            e.base.prev_sibling = Some(span_id);
        }
        if let Some(DomNode::Document(d)) = builder.get_mut(doc_id) {
            d.children = vec![br1_id, span_id, br2_id];
        }

        let arena = builder.finish();
        let s = spec();
        let rule = NoConsecutiveBr;
        let violations = rule.verify(&arena, &s, &RuleConfigSet::global_only(RuleConfig::default()));
        assert!(violations.is_empty());
    }

    #[test]
    fn consecutive_br_detected() {
        // <br><br> — consecutive
        let mut builder = DomArenaBuilder::new();
        let doc_id = builder.push(DomNode::Document(DocumentData {
            id: 0,
            raw: String::new(),
            is_fragment: true,
            unknown_parse_error: None,
            children: vec![],
        }));
        let br1_id = builder.push(DomNode::Element(make_br(0, 1, 1)));
        let br2_id = builder.push(DomNode::Element(make_br(0, 1, 5)));

        if let Some(DomNode::Element(e)) = builder.get_mut(br1_id) {
            e.base.id = br1_id;
            e.base.parent = Some(doc_id);
            e.base.next_sibling = Some(br2_id);
        }
        if let Some(DomNode::Element(e)) = builder.get_mut(br2_id) {
            e.base.id = br2_id;
            e.base.parent = Some(doc_id);
            e.base.prev_sibling = Some(br1_id);
        }
        if let Some(DomNode::Document(d)) = builder.get_mut(doc_id) {
            d.children = vec![br1_id, br2_id];
        }

        let arena = builder.finish();
        let s = spec();
        let rule = NoConsecutiveBr;
        let violations = rule.verify(&arena, &s, &RuleConfigSet::global_only(RuleConfig::default()));
        assert_eq!(violations.len(), 1);
        assert_eq!(violations[0].message, "Consecutive \"br\" elements detected");
    }

    #[test]
    fn consecutive_br_with_whitespace_between() {
        // <br>  \n  <br> — whitespace text between, still consecutive
        let mut builder = DomArenaBuilder::new();
        let doc_id = builder.push(DomNode::Document(DocumentData {
            id: 0,
            raw: String::new(),
            is_fragment: true,
            unknown_parse_error: None,
            children: vec![],
        }));
        let br1_id = builder.push(DomNode::Element(make_br(0, 1, 1)));
        let text_id = builder.push(DomNode::Text(TextData {
            base: NodeBase {
                id: 0,
                uuid: "ws".to_string(),
                raw: "  \n  ".to_string(),
                offset: 0,
                line: 1,
                col: 5,
                node_name: "#text".to_string(),
                parent: Some(doc_id),
                children: vec![],
                next_sibling: None,
                prev_sibling: None,
                depth: 1,
            },
            is_bogus: false,
        }));
        let br2_id = builder.push(DomNode::Element(make_br(0, 2, 3)));

        if let Some(DomNode::Element(e)) = builder.get_mut(br1_id) {
            e.base.id = br1_id;
            e.base.parent = Some(doc_id);
            e.base.next_sibling = Some(text_id);
        }
        if let Some(DomNode::Text(t)) = builder.get_mut(text_id) {
            t.base.id = text_id;
            t.base.prev_sibling = Some(br1_id);
            t.base.next_sibling = Some(br2_id);
        }
        if let Some(DomNode::Element(e)) = builder.get_mut(br2_id) {
            e.base.id = br2_id;
            e.base.parent = Some(doc_id);
            e.base.prev_sibling = Some(text_id);
        }
        if let Some(DomNode::Document(d)) = builder.get_mut(doc_id) {
            d.children = vec![br1_id, text_id, br2_id];
        }

        let arena = builder.finish();
        let s = spec();
        let rule = NoConsecutiveBr;
        let violations = rule.verify(&arena, &s, &RuleConfigSet::global_only(RuleConfig::default()));
        assert_eq!(violations.len(), 1);
        assert_eq!(violations[0].message, "Consecutive \"br\" elements detected");
    }

    #[test]
    fn br_followed_by_non_br_element_no_violation() {
        // <p><br><span>text</span></p> — br followed by non-br element, no violation
        let mut builder = DomArenaBuilder::new();
        let doc_id = builder.push(DomNode::Document(DocumentData {
            id: 0,
            raw: String::new(),
            is_fragment: true,
            unknown_parse_error: None,
            children: vec![],
        }));
        let p_id = builder.push(DomNode::Element(ElementData {
            pretender_context: None,
            base: NodeBase {
                id: 0,
                uuid: "p".to_string(),
                raw: "<p>".to_string(),
                offset: 0,
                line: 1,
                col: 1,
                node_name: "p".to_string(),
                parent: Some(doc_id),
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
            is_native_tag: None,
            written_name: None,
            pair_node_id: None,
            tag_open_char: "<".to_string(),
            tag_close_char: ">".to_string(),
            is_ghost: false,
            close_tag: None,
        }));
        let br_id = builder.push(DomNode::Element(make_br(0, 1, 4)));
        let span_id = builder.push(DomNode::Element(ElementData {
            pretender_context: None,
            base: NodeBase {
                id: 0,
                uuid: "span".to_string(),
                raw: "<span>".to_string(),
                offset: 0,
                line: 1,
                col: 8,
                node_name: "span".to_string(),
                parent: Some(p_id),
                children: vec![],
                next_sibling: None,
                prev_sibling: None,
                depth: 2,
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
            is_native_tag: None,
            written_name: None,
            pair_node_id: None,
            tag_open_char: "<".to_string(),
            tag_close_char: ">".to_string(),
            is_ghost: false,
            close_tag: None,
        }));

        // Wire up siblings: br -> span
        if let Some(DomNode::Element(e)) = builder.get_mut(p_id) {
            e.base.id = p_id;
            e.base.children = vec![br_id, span_id];
        }
        if let Some(DomNode::Element(e)) = builder.get_mut(br_id) {
            e.base.id = br_id;
            e.base.parent = Some(p_id);
            e.base.next_sibling = Some(span_id);
        }
        if let Some(DomNode::Element(e)) = builder.get_mut(span_id) {
            e.base.id = span_id;
            e.base.parent = Some(p_id);
            e.base.prev_sibling = Some(br_id);
        }
        if let Some(DomNode::Document(d)) = builder.get_mut(doc_id) {
            d.children = vec![p_id];
        }

        let arena = builder.finish();
        let s = spec();
        let rule = NoConsecutiveBr;
        let violations = rule.verify(&arena, &s, &RuleConfigSet::global_only(RuleConfig::default()));
        assert!(violations.is_empty());
    }
}
