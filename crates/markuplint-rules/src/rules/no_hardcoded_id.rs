//! `no-hardcoded-id` rule: reports hard-coded `id` attributes in fragment documents.

use markuplint_core::i18n::Primitive as Kw;
use markuplint_core::mlast::MLASTAttr;
use markuplint_dom::arena::DomArena;
use markuplint_dom::node::DomNode;
use markuplint_types::spec::types::MLMLSpec;

use crate::rule::{Rule, RuleConfigSet};
use crate::violation::Violation;

pub struct NoHardcodedId;

impl Rule for NoHardcodedId {
    fn id(&self) -> &'static str {
        "no-hardcoded-id"
    }

    fn default_severity(&self) -> crate::violation::Severity {
        crate::violation::Severity::Warning
    }

    fn verify(&self, arena: &DomArena, _spec: &MLMLSpec, config: &RuleConfigSet) -> Vec<Violation> {
        let is_fragment = match arena.document() {
            Some(DomNode::Document(doc)) => doc.is_fragment,
            _ => return vec![],
        };
        if !is_fragment {
            return vec![];
        }

        let mut violations = Vec::new();
        let tr = config.translator();
        let message = tr.finish(&tr.t("It is {0:c}", &[Kw::S("hard-coded")]));

        for (node_id, el) in arena.elements() {
            let rule_config = config.get(node_id);
            if rule_config.disabled {
                continue;
            }
            for attr in &el.attributes {
                let MLASTAttr::HTMLAttr(html_attr) = attr else {
                    continue;
                };

                // A prop that the component may take for itself is not an attribute that the markup tells
                // (TS `MLAttr#mayBeConsumed`)
                if crate::helpers::attr_may_be_consumed(el, html_attr) {
                    continue;
                }

                // TS `!attr.isDynamicValue && attr.valueType !== 'code'`
                if html_attr.is_dynamic_value == Some(true)
                    || (html_attr.value_type.as_deref() == Some("code") && html_attr.potential_value.is_none())
                {
                    continue;
                }

                // TS `attr.nameKey === 'id'`
                if markuplint_dom::helpers::name_key(el, html_attr) == "id" {
                    violations.push(Violation {
                        spec_conformance: None,
                        rule_id: self.id().to_string(),
                        name: None,
                        severity: rule_config.severity,
                        message: message.clone(),
                        line: html_attr.name.line,
                        col: html_attr.name.col,
                        raw: html_attr.raw.clone(),
                        reason: rule_config.reason.clone(),
                        fix: None,
                    });
                }
            }
        }

        violations
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::rule::{RuleConfig, RuleConfigSet};
    use crate::rules::no_duplicate_attr::tests::make_element_with_attrs;
    use markuplint_core::mlast::{ElementType, MLASTHTMLAttr, MLASTToken, NamespaceURI};
    use markuplint_dom::arena::DomArenaBuilder;
    use markuplint_dom::node::{DocumentData, DomNode, ElementData, NodeBase};
    use markuplint_types::spec::load_spec;

    fn spec() -> MLMLSpec {
        load_spec(include_str!("../../../../packages/@markuplint/html-spec/index.json")).unwrap()
    }

    fn empty_token() -> MLASTToken {
        MLASTToken {
            uuid: String::new(),
            raw: String::new(),
            offset: 0,
            line: 1,
            col: 1,
        }
    }

    fn make_non_fragment_arena(tag: &str, attrs: &[(&str, &str)]) -> DomArena {
        let attributes: Vec<markuplint_core::mlast::MLASTAttr> = attrs
            .iter()
            .map(|(name, value)| {
                MLASTAttr::HTMLAttr(Box::new(MLASTHTMLAttr {
                    uuid: String::new(),
                    raw: format!("{name}=\"{value}\""),
                    offset: 0,
                    line: 1,
                    col: 1,
                    node_name: name.to_string(),
                    spaces_before_name: empty_token(),
                    name: MLASTToken {
                        raw: name.to_string(),
                        line: 1,
                        col: 1,
                        ..empty_token()
                    },
                    spaces_before_equal: empty_token(),
                    equal: MLASTToken {
                        raw: "=".to_string(),
                        ..empty_token()
                    },
                    spaces_after_equal: empty_token(),
                    start_quote: MLASTToken {
                        raw: "\"".to_string(),
                        ..empty_token()
                    },
                    value: MLASTToken {
                        raw: value.to_string(),
                        ..empty_token()
                    },
                    end_quote: MLASTToken {
                        raw: "\"".to_string(),
                        ..empty_token()
                    },
                    is_dynamic_value: None,
                    is_expression_value: None,
                    is_absent: None,
                    is_set_through_dom_api: false,
                    keeps_last: false,
                    value_decoded: None,
                    is_spread: None,
                    spread_overrides_written: None,
                    is_inner_html: None,
                    literal_expression: None,
                    is_component_name: None,
                    decoded_value: None,
                    value_decoding: markuplint_core::attr_value::AttrValueDecoding::default(),
                    is_unescaped_value: None,
                    is_directive: None,
                    potential_name: None,
                    potential_value: None,
                    value_type: None,
                    candidate: None,
                    is_duplicatable: false,
                    name_fold: None,
                    directive_key: None,
                }))
            })
            .collect();

        let mut builder = DomArenaBuilder::new();
        let doc_id = builder.push(DomNode::Document(DocumentData {
            id: 0,
            raw: String::new(),
            is_fragment: false, // NOT a fragment
            unknown_parse_error: None,
            children: vec![],
        }));
        let el_id = builder.push(DomNode::Element(ElementData {
            pretender_context: None,
            base: NodeBase {
                id: 0,
                uuid: "el".to_string(),
                raw: format!("<{tag}>"),
                offset: 0,
                line: 1,
                col: 1,
                node_name: tag.to_string(),
                parent: Some(doc_id),
                children: vec![],
                next_sibling: None,
                prev_sibling: None,
                depth: 1,
            },
            namespace: NamespaceURI::XHTML,
            element_type: ElementType::Html,
            is_fragment: false,
            attributes,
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
        if let Some(DomNode::Element(e)) = builder.get_mut(el_id) {
            e.base.id = el_id;
        }
        if let Some(DomNode::Document(d)) = builder.get_mut(doc_id) {
            d.children = vec![el_id];
        }
        builder.finish()
    }

    #[test]
    fn fragment_with_hard_coded_id() {
        // make_element_with_attrs creates fragment documents
        let arena = make_element_with_attrs("div", &[("id", "my-id")]);
        let s = spec();
        let rule = NoHardcodedId;
        let violations = rule.verify(&arena, &s, &RuleConfigSet::global_only(RuleConfig::default()));
        assert_eq!(violations.len(), 1);
        assert_eq!(violations[0].message, "It is hard-coded");
    }

    #[test]
    fn non_fragment_no_violation() {
        let arena = make_non_fragment_arena("div", &[("id", "my-id")]);
        let s = spec();
        let rule = NoHardcodedId;
        let violations = rule.verify(&arena, &s, &RuleConfigSet::global_only(RuleConfig::default()));
        assert!(violations.is_empty());
    }

    #[test]
    fn fragment_without_id_no_violation() {
        let arena = make_element_with_attrs("div", &[("class", "foo")]);
        let s = spec();
        let rule = NoHardcodedId;
        let violations = rule.verify(&arena, &s, &RuleConfigSet::global_only(RuleConfig::default()));
        assert!(violations.is_empty());
    }

    #[test]
    fn fragment_with_dynamic_id_no_violation() {
        // A fragment document with id="foo" but is_dynamic_value=true — should NOT report
        let mut builder = DomArenaBuilder::new();
        let doc_id = builder.push(DomNode::Document(DocumentData {
            id: 0,
            raw: String::new(),
            is_fragment: true,
            unknown_parse_error: None,
            children: vec![],
        }));
        let el_id = builder.push(DomNode::Element(ElementData {
            pretender_context: None,
            base: NodeBase {
                id: 0,
                uuid: "el".to_string(),
                raw: "<div>".to_string(),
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
            namespace: NamespaceURI::XHTML,
            element_type: ElementType::Html,
            is_fragment: false,
            attributes: vec![MLASTAttr::HTMLAttr(Box::new(MLASTHTMLAttr {
                uuid: String::new(),
                raw: "id=\"foo\"".to_string(),
                offset: 0,
                line: 1,
                col: 1,
                node_name: "id".to_string(),
                spaces_before_name: empty_token(),
                name: MLASTToken {
                    raw: "id".to_string(),
                    line: 1,
                    col: 1,
                    ..empty_token()
                },
                spaces_before_equal: empty_token(),
                equal: MLASTToken {
                    raw: "=".to_string(),
                    ..empty_token()
                },
                spaces_after_equal: empty_token(),
                start_quote: MLASTToken {
                    raw: "\"".to_string(),
                    ..empty_token()
                },
                value: MLASTToken {
                    raw: "foo".to_string(),
                    ..empty_token()
                },
                end_quote: MLASTToken {
                    raw: "\"".to_string(),
                    ..empty_token()
                },
                is_dynamic_value: Some(true),
                is_expression_value: Some(true),
                is_absent: None,
                is_set_through_dom_api: false,
                keeps_last: false,
                value_decoded: None,
                is_spread: None,
                spread_overrides_written: None,
                is_inner_html: None,
                literal_expression: None,
                is_component_name: None,
                decoded_value: None,
                value_decoding: markuplint_core::attr_value::AttrValueDecoding::default(),
                is_unescaped_value: None,
                is_directive: None,
                potential_name: None,
                potential_value: None,
                value_type: None,
                candidate: None,
                is_duplicatable: false,
                name_fold: None,
                directive_key: None,
            }))],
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
        if let Some(DomNode::Element(e)) = builder.get_mut(el_id) {
            e.base.id = el_id;
        }
        if let Some(DomNode::Document(d)) = builder.get_mut(doc_id) {
            d.children = vec![el_id];
        }
        let arena = builder.finish();
        let s = spec();
        let rule = NoHardcodedId;
        let violations = rule.verify(&arena, &s, &RuleConfigSet::global_only(RuleConfig::default()));
        assert!(violations.is_empty());
    }
}
