//! A processing instruction of the HTML syntax: port of `processing-instruction.ts` of `@markuplint/html-parser`.
//!
//! The tokenizer reads `<?start name="feed"?>` as a bogus comment, at the same place in the tree. The HTML Standard
//! has the tokenizer make a processing instruction of it, and the `template` element that patches content
//! (`<template for>`) looks for the `<?start>`, `<?end>` and `<?marker>` instructions of the same `name`. Which
//! comment is an instruction is read from its source.
//!
//! @see <https://html.spec.whatwg.org/multipage/syntax.html#processing-instructions>
//! @see <https://html.spec.whatwg.org/multipage/parsing.html#processing-instruction-target-state>

use std::collections::BTreeMap;

/// A processing instruction: its target and the pseudo-attributes of its data, which are empty when the data is not
/// a series of pseudo-attributes (the instruction stays, with no attribute).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ProcessingInstruction {
    pub target: String,
    pub attributes: BTreeMap<String, String>,
}

/// TS `readProcessingInstruction`: reads the source of one token as a processing instruction.
///
/// It is one when the source starts with `<?` and is closed by `>`, and has a target of ASCII alphanumerics, `-` and
/// `_` that starts with an ASCII alpha or `_` and is none of `xml` and `xml-stylesheet` (ASCII case-insensitively). A
/// token that does not meet these is a comment.
#[must_use]
pub fn read_processing_instruction(raw: &str) -> Option<ProcessingInstruction> {
    let inner = raw.strip_prefix("<?")?.strip_suffix('>')?;
    let first = inner.chars().next()?;
    if !(first.is_ascii_alphabetic() || first == '_') {
        return None;
    }
    let target_len = inner
        .find(|c: char| !(c.is_ascii_alphanumeric() || c == '_' || c == '-'))
        .unwrap_or(inner.len());
    let target = &inner[..target_len];
    if target.eq_ignore_ascii_case("xml") || target.eq_ignore_ascii_case("xml-stylesheet") {
        return None;
    }
    let mut rest = &inner[target_len..];
    if !rest.is_empty() && !rest.starts_with(['\t', '\n', '\x0C', '\r', ' ', '?']) {
        return None;
    }
    if let Some(stripped) = rest.strip_suffix('?') {
        rest = stripped;
    }
    let data = rest.trim_start_matches(['\t', '\n', '\x0C', '\r', ' ']);
    Some(ProcessingInstruction {
        target: target.to_owned(),
        attributes: read_pseudo_attributes(data),
    })
}

/// TS `isProcessingInstructionAt`: whether the `<?` whose `?` is at the byte offset `offset` starts a processing
/// instruction that ends in the source. The Standard has no parse error for one, while a `<?` that is none is
/// `unexpected-question-mark-instead-of-tag-name`.
///
/// @see <https://html.spec.whatwg.org/multipage/parsing.html#tag-open-state>
#[must_use]
pub fn is_processing_instruction_at(source: &str, offset: usize) -> bool {
    let Some(start) = offset.checked_sub(1).filter(|&start| source[start..].starts_with("<?")) else {
        return false;
    };
    source[start..]
        .find('>')
        .is_some_and(|end| read_processing_instruction(&source[start..=start + end]).is_some())
}

fn is_xml_space(c: char) -> bool {
    matches!(c, '\t' | '\n' | '\r' | ' ')
}

fn is_name_start_char(c: char) -> bool {
    c == ':'
        || c.is_ascii_alphabetic()
        || c == '_'
        || matches!(c, '\u{C0}'..='\u{D6}' | '\u{D8}'..='\u{F6}' | '\u{F8}'..='\u{2FF}' | '\u{370}'..='\u{37D}'
            | '\u{37F}'..='\u{1FFF}' | '\u{200C}' | '\u{200D}' | '\u{2070}'..='\u{218F}' | '\u{2C00}'..='\u{2FEF}'
            | '\u{3001}'..='\u{D7FF}' | '\u{F900}'..='\u{FDCF}' | '\u{FDF0}'..='\u{FFFD}' | '\u{10000}'..='\u{EFFFF}')
}

fn is_name_char(c: char) -> bool {
    is_name_start_char(c)
        || c.is_ascii_digit()
        || matches!(
            c,
            '-' | '.' | '\u{B7}' | '\u{300}'..='\u{36F}' | '\u{203F}' | '\u{2040}'
        )
}

/// TS `readPseudoAttributes`: the rules for parsing pseudo-attributes from a string, `PseudoAtt? (S PseudoAtt)* S?`.
/// A name that repeats, a reference to a character that XML does not allow, and anything else that the production
/// does not match, make the result an error (no pseudo-attribute).
///
/// @see <https://www.w3.org/TR/xml-stylesheet/#pseudo-attributes>
fn read_pseudo_attributes(data: &str) -> BTreeMap<String, String> {
    let mut attributes = BTreeMap::new();
    let mut rest = data;
    while !rest.is_empty() {
        let trimmed = rest.trim_start_matches(is_xml_space);
        if !attributes.is_empty() && trimmed.len() == rest.len() {
            return BTreeMap::new();
        }
        rest = trimmed;
        if rest.is_empty() {
            break;
        }
        let mut chars = rest.char_indices();
        if !chars.next().is_some_and(|(_, c)| is_name_start_char(c)) {
            return BTreeMap::new();
        }
        let name_len = rest.find(|c: char| !is_name_char(c)).unwrap_or(rest.len());
        let name = &rest[..name_len];
        if attributes.contains_key(name) {
            return BTreeMap::new();
        }
        rest = rest[name_len..].trim_start_matches(is_xml_space);
        let Some(after_eq) = rest.strip_prefix('=') else {
            return BTreeMap::new();
        };
        rest = after_eq.trim_start_matches(is_xml_space);
        let Some(quote) = rest.chars().next().filter(|c| *c == '"' || *c == '\'') else {
            return BTreeMap::new();
        };
        let Some(close) = rest[1..].find(quote) else {
            return BTreeMap::new();
        };
        let Some(value) = decode_value(&rest[1..=close]) else {
            return BTreeMap::new();
        };
        attributes.insert(name.to_owned(), value);
        rest = &rest[close + 2..];
    }
    attributes
}

/// TS `decodeValue`: the value with its character references and the five predefined entities decoded, or `None`
/// when it holds `<`, a `&` that starts no reference, an unknown entity or a reference to a character that XML does
/// not allow.
fn decode_value(value: &str) -> Option<String> {
    if value.contains('<') {
        return None;
    }
    let mut out = String::with_capacity(value.len());
    let mut rest = value;
    while let Some(index) = rest.find('&') {
        out.push_str(&rest[..index]);
        let after = &rest[index + 1..];
        let end = after.find(';')?;
        let reference = &after[..end];
        let decoded = if let Some(hex) = reference.strip_prefix("#x") {
            if hex.is_empty() || !hex.bytes().all(|b| b.is_ascii_hexdigit()) {
                return None;
            }
            xml_char(u32::from_str_radix(hex, 16).ok()?)?
        } else if let Some(dec) = reference.strip_prefix('#') {
            if dec.is_empty() || !dec.bytes().all(|b| b.is_ascii_digit()) {
                return None;
            }
            xml_char(dec.parse::<u32>().ok()?)?
        } else {
            if reference.is_empty() || !reference.bytes().all(|b| b.is_ascii_alphabetic()) {
                return None;
            }
            match reference {
                "amp" => '&',
                "lt" => '<',
                "gt" => '>',
                "quot" => '"',
                "apos" => '\'',
                _ => return None,
            }
        };
        out.push(decoded);
        rest = &after[end + 1..];
    }
    out.push_str(rest);
    Some(out)
}

/// A character that XML allows (`Char`), from its code point.
fn xml_char(code_point: u32) -> Option<char> {
    let c = char::from_u32(code_point)?;
    matches!(c, '\t' | '\n' | '\r' | '\u{20}'..='\u{D7FF}' | '\u{E000}'..='\u{FFFD}' | '\u{10000}'..='\u{10FFFF}')
        .then_some(c)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn name_of(raw: &str) -> Option<String> {
        read_processing_instruction(raw).and_then(|pi| pi.attributes.get("name").cloned())
    }

    #[test]
    fn an_instruction_has_a_target_and_pseudo_attributes() {
        let pi = read_processing_instruction(r#"<?start name="x"?>"#).unwrap();
        assert_eq!(pi.target, "start");
        assert_eq!(name_of(r#"<?start name="x"?>"#).as_deref(), Some("x"));
        assert_eq!(name_of(r"<?marker name='a&amp;b'>").as_deref(), Some("a&b"));
        assert_eq!(read_processing_instruction("<?end?>").unwrap().target, "end");
    }

    #[test]
    fn what_is_not_an_instruction() {
        assert!(read_processing_instruction("<!-- x -->").is_none());
        assert!(read_processing_instruction(r#"<?xml version="1.0"?>"#).is_none());
        assert!(read_processing_instruction("<?1a?>").is_none());
        assert!(read_processing_instruction("<?a/b?>").is_none());
    }

    #[test]
    fn data_that_is_not_pseudo_attributes_has_none() {
        assert_eq!(name_of(r#"<?start name="x"name="y"?>"#), None);
        assert_eq!(name_of(r#"<?start name="x" name="y"?>"#), None);
        assert_eq!(name_of(r#"<?start name="a<b"?>"#), None);
        assert_eq!(name_of(r#"<?start name="a&b"?>"#), None);
        assert_eq!(name_of(r#"<?start name="&#0;"?>"#), None);
        assert_eq!(name_of("<?start name?>"), None);
    }
}
