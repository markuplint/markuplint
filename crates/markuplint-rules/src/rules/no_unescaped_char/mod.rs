//! `no-unescaped-char` rule: characters that must be written as character
//! references in text and attribute values.
//!
//! The unescaped-character half of the former `character-reference` rule; malformed
//! references are `no-malformed-character-reference`. HTML LS §13.1.2.3–4 prohibits
//! only a literal `<` and an ambiguous ampersand; recognizing the latter needs the
//! named-reference table, which is the parser's job (reported by the other rule). So
//! by default only `<` is checked, and `strict` restores the pre-split set (`<`, `>`,
//! `"`, any bare `&`), with entity-shaped sequences masked.

use markuplint_core::i18n::Primitive as Kw;

use markuplint_core::i18n::Translator;
use markuplint_core::mlast::MLASTAttr;
use markuplint_dom::arena::DomArena;
use markuplint_dom::node::DomNode;
use markuplint_types::spec::types::MLMLSpec;

use crate::rule::{Rule, RuleConfig, RuleConfigSet};
use crate::violation::{Severity, Violation};

#[cfg(test)]
mod tests;

/// The length of the character reference at the start of `text` (which starts with `&`): TS
/// `/&(?:[a-z]+|#\d+|#x[\da-f]+);/i`, whose classes are ASCII. Named references are letters
/// only, so a name with digits (`&x25BC;`) is not one.
fn entity_len(text: &str) -> Option<usize> {
    let body = text.strip_prefix('&')?;
    let run = |rest: &str, set: fn(&u8) -> bool| rest.bytes().take_while(set).count();
    let (digits, prefix) = if let Some(rest) = body.strip_prefix('#') {
        match rest.strip_prefix(['x', 'X']) {
            Some(hex) => (run(hex, u8::is_ascii_hexdigit), 2),
            None => (run(rest, u8::is_ascii_digit), 1),
        }
    } else {
        (run(body, u8::is_ascii_alphabetic), 0)
    };
    (digits > 0 && body[prefix + digits..].starts_with(';')).then_some(1 + prefix + digits + 1)
}

/// `raw` with each character reference replaced by as many `*` as it has characters, so a `&`
/// that starts one is not read as an unescaped character.
fn mask_entities(raw: &str) -> String {
    let mut masked = String::with_capacity(raw.len());
    let mut rest = raw;
    while let Some(start) = rest.find('&') {
        masked.push_str(&rest[..start]);
        rest = &rest[start..];
        if let Some(len) = entity_len(rest) {
            masked.push_str(&"*".repeat(len));
            rest = &rest[len..];
        } else {
            masked.push('&');
            rest = &rest[1..];
        }
    }
    masked.push_str(rest);
    masked
}

/// Characters that must always be escaped.
const DEFAULT_CHARS: &[char] = &['<'];

/// Characters `strict: true` requires to be escaped.
const STRICT_CHARS: &[char] = &['"', '&', '<', '>'];

/// Parent elements whose text content is not parsed as HTML.
const IGNORE_PARENTS: &[&str] = &["script", "style"];

pub struct NoUnescapedChar;

impl Rule for NoUnescapedChar {
    fn id(&self) -> &'static str {
        "no-unescaped-char"
    }

    fn verify(&self, arena: &DomArena, _spec: &MLMLSpec, config: &RuleConfigSet) -> Vec<Violation> {
        let mut violations = Vec::new();
        let tr = config.translator();

        for text in arena.texts_in_source_order() {
            // Bogus text nodes (e.g. orphaned end tags) are not real text content.
            if text.is_bogus {
                continue;
            }
            if let Some(parent_id) = arena.parent_in_dom(text.base.id)
                && let Some(DomNode::Element(parent_el)) = arena.get(parent_id)
                && IGNORE_PARENTS
                    .iter()
                    .any(|p| parent_el.base.node_name.eq_ignore_ascii_case(p))
            {
                continue;
            }
            let rule_config = config.get(text.base.id);
            if rule_config.disabled {
                continue;
            }

            check_chars(
                &text.base.raw,
                text.base.line,
                text.base.col,
                self.id(),
                rule_config,
                tr,
                &mut violations,
            );
        }

        for (node_id, el) in arena.elements() {
            let rule_config = config.get(node_id);
            if rule_config.disabled {
                continue;
            }
            for attr in &el.attributes {
                let MLASTAttr::HTMLAttr(html_attr) = attr else {
                    continue;
                };
                if html_attr.is_expression_value == Some(true) || html_attr.is_directive == Some(true) {
                    continue;
                }
                if html_attr.value.raw.is_empty() {
                    continue;
                }
                check_chars(
                    &html_attr.value.raw,
                    html_attr.value.line,
                    html_attr.value.col,
                    self.id(),
                    rule_config,
                    tr,
                    &mut violations,
                );
            }
        }

        violations
    }
}

fn check_chars(
    raw: &str,
    start_line: u32,
    start_col: u32,
    rule_id: &str,
    rule_config: &RuleConfig,
    tr: Translator<'static>,
    violations: &mut Vec<Violation>,
) {
    let strict = rule_config
        .options
        .get("strict")
        .and_then(serde_json::Value::as_bool)
        .unwrap_or(false);
    let (chars, text) = if strict {
        (STRICT_CHARS, std::borrow::Cow::Owned(mask_entities(raw)))
    } else {
        (DEFAULT_CHARS, std::borrow::Cow::Borrowed(raw))
    };
    let modal = if rule_config.severity == Severity::Error {
        "must"
    } else {
        "should"
    };
    let message = tr.finish(&tr.t(
        &format!("{{0}} {modal} {{1}}"),
        &[Kw::S("Illegal characters"), Kw::S("escape in character reference")],
    ));

    let mut line = start_line;
    let mut col = start_col;
    for ch in text.chars() {
        if chars.contains(&ch) {
            violations.push(Violation {
                spec_conformance: None,
                rule_id: rule_id.to_string(),
                name: None,
                severity: rule_config.severity,
                message: message.clone(),
                line,
                col,
                raw: ch.to_string(),
                reason: rule_config.reason.clone(),
                fix: None,
            });
        }
        if ch == '\n' {
            line += 1;
            col = 1;
        } else {
            col += markuplint_core::utf16::units(ch);
        }
    }
}
