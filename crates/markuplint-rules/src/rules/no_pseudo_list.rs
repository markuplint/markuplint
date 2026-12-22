//! `no-pseudo-list` rule: suggest using `<li>` elements instead of text with bullet characters.

use markuplint_core::i18n::Primitive as Kw;
use markuplint_dom::arena::DomArena;
use markuplint_dom::node::DomNode;
use markuplint_types::spec::types::MLMLSpec;

use crate::rule::{Rule, RuleConfig, RuleConfigSet};
use crate::violation::Violation;

pub struct NoPseudoList;

/// Default bullet-like characters that suggest list semantics.
/// Matches the TS `defaultValue` in `no-pseudo-list/index.ts`.
const DEFAULT_BULLETS: &[&str] = &[
    "\u{2022}", // • BULLET
    "\u{2023}", // ‣ TRIANGULAR BULLET
    "\u{2043}", // ⁃ HYPHEN BULLET
    "\u{204C}", // ⁌ BLACK LEFTWARDS BULLET
    "\u{204D}", // ⁍ BLACK RIGHTWARDS BULLET
    "\u{2219}", // ∙ BULLET OPERATOR
    "\u{25CB}", // ○ WHITE CIRCLE
    "\u{25CF}", // ● BLACK CIRCLE
    "\u{25D8}", // ◘ INVERSE BULLET
    "\u{25E6}", // ◦ WHITE BULLET
    "\u{2619}", // ☙ REVERSED ROTATED FLORAL HEART BULLET
    "\u{2765}", // ❥ ROTATED HEAVY BLACK HEART BULLET
    "\u{2767}", // ❧ ROTATED FLORAL HEART BULLET
    "\u{29BE}", // ⦾ CIRCLED WHITE BULLET
    "\u{29BF}", // ⦿ CIRCLED BULLET
    "\u{00B7}", // · MIDDLE DOT (Japanese)
    "\u{0387}", // · GREEK ANO TELIA
    "\u{22C5}", // ⋅ DOT OPERATOR
    "\u{30FB}", // ・ KATAKANA MIDDLE DOT
    "\u{FF65}", // ・ HALFWIDTH KATAKANA MIDDLE DOT
    "-", "*", "+",
];

/// Bullets that require a trailing space to be recognized as list markers.
/// Matches the TS `defaultOptions.spaceNeededBullets`.
const SPACE_NEEDED_BULLETS: &[&str] = &["-", "*", "+"];

/// The configuration of a text.
#[allow(clippy::struct_excessive_bools)]
struct Settings<'a> {
    bullets: Vec<&'a str>,
    space_needed: Vec<&'a str>,
    no_prev: bool,
    prev_element: bool,
    prev_comment: bool,
    prev_code_block: bool,
}

impl<'a> Settings<'a> {
    fn new(config: &'a RuleConfig) -> Self {
        let strings = |value: Option<&'a serde_json::Value>| -> Vec<&'a str> {
            value
                .and_then(serde_json::Value::as_array)
                .map_or_default(|list| list.iter().filter_map(serde_json::Value::as_str).collect())
        };
        let flag = |name: &str, default: bool| {
            config
                .options
                .get(name)
                .and_then(serde_json::Value::as_bool)
                .unwrap_or(default)
        };
        let mut bullets = DEFAULT_BULLETS.to_vec();
        bullets.extend(strings(Some(&config.value)));
        let mut space_needed = strings(config.options.get("spaceNeededBullets"));
        if space_needed.is_empty() {
            space_needed = SPACE_NEEDED_BULLETS.to_vec();
        }
        Self {
            bullets,
            space_needed,
            no_prev: flag("noPrev", true),
            prev_element: flag("prevElement", true),
            prev_comment: flag("prevComment", true),
            prev_code_block: flag("prevCodeBlock", false),
        }
    }
}

impl Rule for NoPseudoList {
    fn id(&self) -> &'static str {
        "no-pseudo-list"
    }

    fn default_severity(&self) -> crate::violation::Severity {
        crate::violation::Severity::Warning
    }

    fn verify(&self, arena: &DomArena, _spec: &MLMLSpec, config: &RuleConfigSet) -> Vec<Violation> {
        let tr = config.translator();
        let global = Settings::new(config.global());
        let mut violations = Vec::new();

        for node in arena.descendants(0) {
            let DomNode::Text(text) = node else {
                continue;
            };

            // The decoded characters of the text (TS `textNode.data.trim()`): a bullet written as a
            // character reference (`&bullet;`) is the bullet, and a bullet that a Markdown backslash
            // escapes is a character of the paragraph. Any white space, a no-break space (`&nbsp;`) and
            // an ideographic space included, is trimmed: a bullet indented with one still looks like a
            // list item, which is what the rule is about
            let data = crate::decode::text_data(arena, text.base.id);
            let trimmed = data.trim_matches(crate::aria_check::is_js_whitespace);
            if trimmed.is_empty() {
                continue;
            }

            // Single character only → skip (TS: text.length === 1)
            let chars: Vec<char> = trimmed.chars().collect();
            if chars.len() == 1 {
                continue;
            }

            let text_node_id = text.base.id;
            let rule_config = config.get(text_node_id);
            if rule_config.disabled {
                continue;
            }
            let own_settings = (!std::ptr::eq(rule_config, config.global())).then(|| Settings::new(rule_config));
            let settings = own_settings.as_ref().unwrap_or(&global);
            let prev = arena.prev_sibling(text_node_id);
            if !settings.no_prev && prev.is_none() {
                continue;
            }
            if let Some(prev_node) = prev {
                if !settings.prev_element && prev_node.as_element().is_some() {
                    continue;
                }
                if !settings.prev_comment && matches!(prev_node, DomNode::Comment(_)) {
                    continue;
                }
                if !settings.prev_code_block && matches!(prev_node, DomNode::PSBlock(_)) {
                    continue;
                }
            }

            if !is_may_list_item(trimmed, &settings.bullets, &settings.space_needed) {
                continue;
            }

            violations.push(Violation {
                spec_conformance: None,
                rule_id: self.id().to_string(),
                name: None,
                severity: rule_config.severity,
                message: tr.finish(&tr.t(
                    "Use {0}",
                    &[Kw::S(&tr.t("the \"{0*}\" {1}", &[Kw::S("li"), Kw::S("element")]))],
                )),
                line: text.base.line,
                col: text.base.col,
                raw: text.base.raw.clone(),
                reason: rule_config.reason.clone(),
                fix: None,
            });
        }

        violations
    }
}

/// Matches TS `isMayListItem()`:
/// - Consecutive identical chars (e.g., `--`) → not a list item
/// - Space-needed bullets (e.g., `-`, `*`, `+`) require whitespace after → `- item` yes, `-item` no
/// - Other bullets → always match
fn is_may_list_item(text: &str, bullets: &[&str], space_needed_bullets: &[&str]) -> bool {
    let matched_bullet = bullets.iter().find(|b| text.starts_with(**b));
    let Some(bullet) = matched_bullet else {
        return false;
    };

    let after_bullet = &text[bullet.len()..];
    let chars_after: Vec<char> = after_bullet.chars().collect();

    // Consecutive identical characters (e.g., `--`, `**`) → not a list item
    if let Some(first_after) = chars_after.first() {
        let bullet_chars: Vec<char> = bullet.chars().collect();
        if bullet_chars.last().is_some_and(|last| first_after == last) {
            return false;
        }
    }

    // Space-needed bullets require whitespace after
    if space_needed_bullets.contains(bullet) {
        return chars_after.first().is_some_and(|c| c.is_whitespace());
    }

    true
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::rule::{RuleConfig, RuleConfigSet};
    use markuplint_core::mlast::{ElementType, NamespaceURI};
    use markuplint_dom::arena::DomArenaBuilder;
    use markuplint_dom::node::{DocumentData, DomNode, ElementData, NodeBase, TextData};
    use markuplint_types::spec::load_spec;

    fn spec() -> MLMLSpec {
        load_spec(include_str!("../../../../packages/@markuplint/html-spec/index.json")).unwrap()
    }

    fn make_text_node(text: &str) -> DomArena {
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
        }));
        let text_id = builder.push(DomNode::Text(TextData {
            base: NodeBase {
                id: 0,
                uuid: "t".to_string(),
                raw: text.to_string(),
                offset: 0,
                line: 1,
                col: 6,
                node_name: "#text".to_string(),
                parent: Some(el_id),
                children: vec![],
                next_sibling: None,
                prev_sibling: None,
                depth: 2,
            },
            is_bogus: false,
        }));
        if let Some(DomNode::Element(e)) = builder.get_mut(el_id) {
            e.base.id = el_id;
            e.base.children = vec![text_id];
        }
        if let Some(DomNode::Text(t)) = builder.get_mut(text_id) {
            t.base.id = text_id;
        }
        if let Some(DomNode::Document(d)) = builder.get_mut(doc_id) {
            d.children = vec![el_id];
        }
        builder.finish()
    }

    #[test]
    fn normal_text_no_violation() {
        let arena = make_text_node("Hello world");
        let s = spec();
        let rule = NoPseudoList;
        let violations = rule.verify(&arena, &s, &RuleConfigSet::global_only(RuleConfig::default()));
        assert!(violations.is_empty());
    }

    #[test]
    fn bullet_text_reported() {
        let arena = make_text_node("\u{2022} Item one");
        let s = spec();
        let rule = NoPseudoList;
        let violations = rule.verify(&arena, &s, &RuleConfigSet::global_only(RuleConfig::default()));
        assert_eq!(violations.len(), 1);
        assert_eq!(violations[0].message, "Use the \"li\" element");
    }

    #[test]
    fn dash_text_reported() {
        let arena = make_text_node("- Item");
        let s = spec();
        let rule = NoPseudoList;
        let violations = rule.verify(&arena, &s, &RuleConfigSet::global_only(RuleConfig::default()));
        assert_eq!(violations.len(), 1);
        assert_eq!(violations[0].message, "Use the \"li\" element");
    }

    #[test]
    fn asterisk_bullet_reported() {
        let arena = make_text_node("* Item one");
        let s = spec();
        let rule = NoPseudoList;
        let violations = rule.verify(&arena, &s, &RuleConfigSet::global_only(RuleConfig::default()));
        assert_eq!(violations.len(), 1);
        assert_eq!(violations[0].message, "Use the \"li\" element");
    }

    #[test]
    fn whitespace_only_text_no_violation() {
        // Text node containing only spaces → no violation (whitespace text is skipped)
        let arena = make_text_node("   ");
        let s = spec();
        let rule = NoPseudoList;
        let violations = rule.verify(&arena, &s, &RuleConfigSet::global_only(RuleConfig::default()));
        assert!(violations.is_empty());
    }

    #[test]
    fn space_needed_bullet_without_space_no_violation() {
        // TS: spaceNeededBullets ["-", "*", "+"] require whitespace after bullet
        // "*hello" → no violation (no space after *)
        let arena = make_text_node("*hello");
        let s = spec();
        let rule = NoPseudoList;
        let violations = rule.verify(&arena, &s, &RuleConfigSet::global_only(RuleConfig::default()));
        assert!(violations.is_empty());
    }

    #[test]
    fn consecutive_dashes_no_violation() {
        // TS: consecutive identical chars (e.g., "--") → not a list item
        let arena = make_text_node("-- separator");
        let s = spec();
        let rule = NoPseudoList;
        let violations = rule.verify(&arena, &s, &RuleConfigSet::global_only(RuleConfig::default()));
        assert!(violations.is_empty());
    }

    #[test]
    fn single_bullet_char_only_no_violation() {
        // TS: text.length === 1 → skip
        let arena = make_text_node("\u{2022}");
        let s = spec();
        let rule = NoPseudoList;
        let violations = rule.verify(&arena, &s, &RuleConfigSet::global_only(RuleConfig::default()));
        assert!(violations.is_empty());
    }

    #[test]
    fn custom_space_needed_bullets() {
        // With spaceNeededBullets: [">"], ">" should need space after it
        // "> item" should match, ">item" should not
        let arena = make_text_node("> item");
        let s = spec();
        let rule = NoPseudoList;
        let config = RuleConfig {
            value: serde_json::json!(["-", "*", "+", ">"]),
            options: serde_json::json!({ "spaceNeededBullets": [">"] }),
            ..Default::default()
        };
        let violations = rule.verify(&arena, &s, &RuleConfigSet::global_only(config));
        assert_eq!(violations.len(), 1);

        // ">item" should NOT match (no space after >)
        let arena2 = make_text_node(">item");
        let config2 = RuleConfig {
            value: serde_json::json!(["-", "*", "+", ">"]),
            options: serde_json::json!({ "spaceNeededBullets": [">"] }),
            ..Default::default()
        };
        let violations2 = rule.verify(&arena2, &s, &RuleConfigSet::global_only(config2));
        assert!(violations2.is_empty());
    }

    #[test]
    fn no_prev_false_skips_no_prev_sibling() {
        // When noPrev=false, text with no prev sibling should be skipped
        let arena = make_text_node("- Item");
        let s = spec();
        let rule = NoPseudoList;
        let config = RuleConfig {
            options: serde_json::json!({ "noPrev": false }),
            ..Default::default()
        };
        let violations = rule.verify(&arena, &s, &RuleConfigSet::global_only(config));
        // The text node has no prev sibling, so it should be skipped
        assert!(
            violations.is_empty(),
            "noPrev=false should skip text nodes with no previous sibling"
        );
    }

    #[test]
    fn prev_element_false_skips_element_prev() {
        // When prevElement=false, text with element prev sibling should be skipped
        // Build: <div><span></span>- Item</div>
        let mut builder = DomArenaBuilder::new();
        let doc_id = builder.push(DomNode::Document(DocumentData {
            id: 0,
            raw: String::new(),
            is_fragment: true,
            unknown_parse_error: None,
            children: vec![],
        }));
        let div_id = builder.push(DomNode::Element(ElementData {
            pretender_context: None,
            base: NodeBase {
                id: 0,
                uuid: "div".to_string(),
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
        }));
        let span_id = builder.push(DomNode::Element(ElementData {
            pretender_context: None,
            base: NodeBase {
                id: 0,
                uuid: "span".to_string(),
                raw: "<span>".to_string(),
                offset: 0,
                line: 1,
                col: 6,
                node_name: "span".to_string(),
                parent: Some(div_id),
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
            pair_node_id: None,
            tag_open_char: "<".to_string(),
            tag_close_char: ">".to_string(),
            is_ghost: false,
            close_tag: None,
        }));
        let text_id = builder.push(DomNode::Text(TextData {
            base: NodeBase {
                id: 0,
                uuid: "t".to_string(),
                raw: "- Item".to_string(),
                offset: 0,
                line: 1,
                col: 13,
                node_name: "#text".to_string(),
                parent: Some(div_id),
                children: vec![],
                next_sibling: None,
                prev_sibling: Some(span_id),
                depth: 2,
            },
            is_bogus: false,
        }));
        if let Some(DomNode::Element(e)) = builder.get_mut(div_id) {
            e.base.id = div_id;
            e.base.children = vec![span_id, text_id];
        }
        if let Some(DomNode::Element(e)) = builder.get_mut(span_id) {
            e.base.id = span_id;
            e.base.next_sibling = Some(text_id);
        }
        if let Some(DomNode::Text(t)) = builder.get_mut(text_id) {
            t.base.id = text_id;
        }
        if let Some(DomNode::Document(d)) = builder.get_mut(doc_id) {
            d.children = vec![div_id];
        }
        let arena = builder.finish();
        let s = spec();
        let rule = NoPseudoList;

        // Default: prevElement=true → violation reported
        let violations = rule.verify(&arena, &s, &RuleConfigSet::global_only(RuleConfig::default()));
        assert_eq!(violations.len(), 1, "Default should report violation");

        // prevElement=false → no violation
        let config = RuleConfig {
            options: serde_json::json!({ "prevElement": false }),
            ..Default::default()
        };
        let violations = rule.verify(&arena, &s, &RuleConfigSet::global_only(config));
        assert!(
            violations.is_empty(),
            "prevElement=false should skip text nodes whose previous sibling is an Element"
        );
    }

    #[test]
    fn prev_comment_false_skips_comment_prev() {
        // Build: <div><!-- comment -->- Item</div>
        use markuplint_dom::node::CommentData;

        let mut builder = DomArenaBuilder::new();
        let doc_id = builder.push(DomNode::Document(DocumentData {
            id: 0,
            raw: String::new(),
            is_fragment: true,
            unknown_parse_error: None,
            children: vec![],
        }));
        let div_id = builder.push(DomNode::Element(ElementData {
            pretender_context: None,
            base: NodeBase {
                id: 0,
                uuid: "div".to_string(),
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
        }));
        let comment_id = builder.push(DomNode::Comment(CommentData {
            base: NodeBase {
                id: 0,
                uuid: "c".to_string(),
                raw: "<!-- comment -->".to_string(),
                offset: 0,
                line: 1,
                col: 6,
                node_name: "#comment".to_string(),
                parent: Some(div_id),
                children: vec![],
                next_sibling: None,
                prev_sibling: None,
                depth: 2,
            },
            is_bogus: false,
        }));
        let text_id = builder.push(DomNode::Text(TextData {
            base: NodeBase {
                id: 0,
                uuid: "t".to_string(),
                raw: "- Item".to_string(),
                offset: 0,
                line: 1,
                col: 22,
                node_name: "#text".to_string(),
                parent: Some(div_id),
                children: vec![],
                next_sibling: None,
                prev_sibling: Some(comment_id),
                depth: 2,
            },
            is_bogus: false,
        }));
        if let Some(DomNode::Element(e)) = builder.get_mut(div_id) {
            e.base.id = div_id;
            e.base.children = vec![comment_id, text_id];
        }
        if let Some(DomNode::Comment(c)) = builder.get_mut(comment_id) {
            c.base.id = comment_id;
            c.base.next_sibling = Some(text_id);
        }
        if let Some(DomNode::Text(t)) = builder.get_mut(text_id) {
            t.base.id = text_id;
        }
        if let Some(DomNode::Document(d)) = builder.get_mut(doc_id) {
            d.children = vec![div_id];
        }
        let arena = builder.finish();
        let s = spec();
        let rule = NoPseudoList;

        // Default: prevComment=true → violation
        let violations = rule.verify(&arena, &s, &RuleConfigSet::global_only(RuleConfig::default()));
        assert_eq!(violations.len(), 1, "Default should report violation after comment");

        // prevComment=false → no violation
        let config = RuleConfig {
            options: serde_json::json!({ "prevComment": false }),
            ..Default::default()
        };
        let violations = rule.verify(&arena, &s, &RuleConfigSet::global_only(config));
        assert!(
            violations.is_empty(),
            "prevComment=false should skip text nodes whose previous sibling is a Comment"
        );
    }

    #[test]
    fn prev_code_block_false_skips_psblock_prev() {
        // Build: <div>{block}- Item</div>
        use markuplint_dom::node::PSBlockData;

        let mut builder = DomArenaBuilder::new();
        let doc_id = builder.push(DomNode::Document(DocumentData {
            id: 0,
            raw: String::new(),
            is_fragment: true,
            unknown_parse_error: None,
            children: vec![],
        }));
        let div_id = builder.push(DomNode::Element(ElementData {
            pretender_context: None,
            base: NodeBase {
                id: 0,
                uuid: "div".to_string(),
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
        }));
        let psblock_id = builder.push(DomNode::PSBlock(PSBlockData {
            base: NodeBase {
                id: 0,
                uuid: "ps".to_string(),
                raw: "{block}".to_string(),
                offset: 0,
                line: 1,
                col: 6,
                node_name: "#ps:block".to_string(),
                parent: Some(div_id),
                children: vec![],
                next_sibling: None,
                prev_sibling: None,
                depth: 2,
            },
            is_fragment: false,
            block_behavior: None,
            is_bogus: false,
        }));
        let text_id = builder.push(DomNode::Text(TextData {
            base: NodeBase {
                id: 0,
                uuid: "t".to_string(),
                raw: "- Item".to_string(),
                offset: 0,
                line: 1,
                col: 13,
                node_name: "#text".to_string(),
                parent: Some(div_id),
                children: vec![],
                next_sibling: None,
                prev_sibling: Some(psblock_id),
                depth: 2,
            },
            is_bogus: false,
        }));
        if let Some(DomNode::Element(e)) = builder.get_mut(div_id) {
            e.base.id = div_id;
            e.base.children = vec![psblock_id, text_id];
        }
        if let Some(DomNode::PSBlock(p)) = builder.get_mut(psblock_id) {
            p.base.id = psblock_id;
            p.base.next_sibling = Some(text_id);
        }
        if let Some(DomNode::Text(t)) = builder.get_mut(text_id) {
            t.base.id = text_id;
        }
        if let Some(DomNode::Document(d)) = builder.get_mut(doc_id) {
            d.children = vec![div_id];
        }
        let arena = builder.finish();
        let s = spec();
        let rule = NoPseudoList;

        // Default: prevCodeBlock=false → no violation (PSBlock prev is skipped by default)
        let violations = rule.verify(&arena, &s, &RuleConfigSet::global_only(RuleConfig::default()));
        assert!(
            violations.is_empty(),
            "Default prevCodeBlock=false should skip text after PSBlock"
        );

        // prevCodeBlock=true → violation
        let config = RuleConfig {
            options: serde_json::json!({ "prevCodeBlock": true }),
            ..Default::default()
        };
        let violations = rule.verify(&arena, &s, &RuleConfigSet::global_only(config));
        assert_eq!(
            violations.len(),
            1,
            "prevCodeBlock=true should report violation after PSBlock"
        );
    }

    fn lint_pseudo(html: &str) -> Vec<crate::test_util::Brief> {
        crate::test_util::lint_brief(
            "no-pseudo-list",
            html,
            serde_json::json!({ "rules": { "no-pseudo-list": true } }),
        )
    }

    #[test]
    fn v6_no_pseudo_list_001() {
        let count = |node_rule: serde_json::Value| {
            crate::test_util::lint_brief(
                "no-pseudo-list",
                "<p>- a</p><div>- b</div>",
                serde_json::json!({
                    "rules": { "no-pseudo-list": true },
                    "childNodeRules": [{ "selector": "p", "rules": { "no-pseudo-list": node_rule } }]
                }),
            )
            .into_iter()
            .map(|v| v.0)
            .collect::<Vec<_>>()
        };
        use crate::violation::Severity::{Error, Warning};
        assert_eq!(count(serde_json::json!(true)), [Warning, Warning]);
        assert_eq!(count(serde_json::json!(false)), [Warning]);
        assert_eq!(count(serde_json::json!({ "severity": "error" })), [Error, Warning]);
    }

    /// TS: `[no-pseudo-list-010]` a leading reference to U+0020 is white space before the bullet
    #[test]
    fn no_pseudo_list_010() {
        const _ID: &str = "no-pseudo-list-010";
        assert_eq!(
            lint_pseudo("<p>&#32;・ item</p>"),
            [crate::test_util::brief(
                crate::violation::Severity::Warning,
                1,
                4,
                "Use the \"li\" element",
                "&#32;・ item"
            )]
        );
    }

    /// TS: `[no-pseudo-list-012]` a bullet indented with a space that is not ASCII is still a bullet
    #[test]
    fn no_pseudo_list_012() {
        const _ID: &str = "no-pseudo-list-012";
        for content in ["\u{3000}・項目", "&nbsp;- item"] {
            assert_eq!(
                lint_pseudo(&format!("<p>{content}</p>")),
                [crate::test_util::brief(
                    crate::violation::Severity::Warning,
                    1,
                    4,
                    "Use the \"li\" element",
                    content
                )],
                "{content}"
            );
        }
    }
}
