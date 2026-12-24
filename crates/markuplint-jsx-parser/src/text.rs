//! The text of JSX, which is neither that of HTML nor that of a JavaScript string.

use oxc_syntax::xml_entities::decode_entity;

use crate::tree::Span;

/// A character reference, which JSX decodes by rules of its own: the names are the 252 of HTML 4 and `apos`, and the
/// semicolon is required.
///
/// @see <https://react.github.io/jsx/> (1.5.2 HTML Character References)
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Reference {
    /// The offset of the `&`.
    pub start: usize,
    /// The offset after the `;`.
    pub end: usize,
    /// The code point. It can be a half of a surrogate pair, which is why it is not a `char`.
    pub value: u32,
}

/// Finds the character references of a `JSXText`, with their offsets in bytes from the start of the text. What only looks
/// like one (an unknown name, a number that is no code point) is text.
pub(crate) fn references(text: &str) -> Vec<Reference> {
    let mut found = Vec::new();
    for (start, _) in text.match_indices('&') {
        let rest = &text[start + 1..];
        let length = rest
            .bytes()
            .take_while(|byte| byte.is_ascii_alphanumeric() || *byte == b'#')
            .count();
        if rest.as_bytes().get(length) != Some(&b';') {
            continue;
        }
        if let Some(value) = decode_entity(&rest[..length]) {
            found.push(Reference {
                start,
                end: start + 1 + length + 1,
                value: value.to_u32(),
            });
        }
    }
    found
}

/// The text of a place with its references decoded. Everything is in UTF-16 code units, the offsets of the references from
/// the start of the source.
pub(crate) fn decode(source: &[u16], text: Span, references: &[Reference]) -> Vec<u16> {
    let mut decoded = Vec::with_capacity(text.end - text.start);
    let mut end = text.start;
    for reference in references {
        decoded.extend_from_slice(&source[end..reference.start]);
        match char::from_u32(reference.value) {
            Some(ch) => decoded.extend_from_slice(ch.encode_utf16(&mut [0; 2])),
            // Only a surrogate is a code point and not a `char`, and it is one code unit
            None => decoded.extend(u16::try_from(reference.value)),
        }
        end = reference.end;
    }
    decoded.extend_from_slice(&source[end..text.end]);
    decoded
}

/// Puts back the surrogates without their other half that U+FFFD stands for in the text of a string or a template: Rust
/// reads the source with that in their place.
///
/// `written` is the literal as Rust reads it, and `source` the same place of the source in UTF-16 code units.
pub(crate) fn restore_surrogates(text: &mut [u16], written: &str, source: &[u16]) {
    let mut replaced = text.iter_mut().filter(|unit| **unit == REPLACEMENT);
    let mut at = 0;
    let mut rest = written.chars();
    while let Some(ch) = rest.next() {
        let unit = source.get(at).copied();
        at += ch.len_utf16();
        match ch {
            char::REPLACEMENT_CHARACTER => {
                if let (Some(place), Some(unit)) = (replaced.next(), unit) {
                    *place = unit;
                }
            }
            '\\' => {
                // What is escaped is itself but for `u`, and one that is replaced is read above
                let escaped = rest.as_str();
                if escaped.starts_with(char::REPLACEMENT_CHARACTER) {
                    continue;
                }
                at += rest.next().map_or(0, char::len_utf16);
                if escaped.strip_prefix('u').is_some_and(is_escaped_replacement) {
                    replaced.next();
                }
            }
            _ => {}
        }
    }
}

/// Whether what follows the `\u` is U+FFFD: `FFFD` or `{FFFD}`.
fn is_escaped_replacement(digits: &str) -> bool {
    let digits = match digits.strip_prefix('{') {
        Some(rest) => rest.split('}').next(),
        None => digits.get(..4),
    };
    digits.is_some_and(|digits| u32::from_str_radix(digits, 16) == Ok(u32::from(REPLACEMENT)))
}

const REPLACEMENT: u16 = 0xFFFD;
const TAB: u16 = b'\t' as u16;
const SPACE: u16 = b' ' as u16;
const LF: u16 = b'\n' as u16;
const CR: u16 = b'\r' as u16;

/// What a decoded `JSXText` renders: its lines are trimmed of the spaces and tabs where they meet, the lines that are
/// left empty are dropped, and the others are joined by a space. A tab that is left is a space.
///
/// @see <https://github.com/babel/babel/blob/main/packages/babel-types/src/utils/react/cleanJSXElementLiteralChild.ts>
pub(crate) fn collapse(text: &[u16]) -> Vec<u16> {
    // A CR and the LF after it are one line break, but the empty line between them is dropped anyway
    let lines: Vec<&[u16]> = text.split(|unit| matches!(*unit, LF | CR)).collect();
    let last = lines.len() - 1;
    let is_blank = |unit: &u16| matches!(*unit, TAB | SPACE);
    let last_with_text = lines.iter().rposition(|line| !line.iter().all(is_blank)).unwrap_or(0);
    let mut rendered = Vec::with_capacity(text.len());
    for (index, line) in lines.iter().enumerate() {
        let start = if index == 0 {
            0
        } else {
            line.iter().take_while(|unit| is_blank(unit)).count()
        };
        let line = &line[start..];
        let end = if index == last {
            0
        } else {
            line.iter().rev().take_while(|unit| is_blank(unit)).count()
        };
        let line = &line[..line.len() - end];
        if line.is_empty() {
            continue;
        }
        rendered.extend(line.iter().map(|unit| if *unit == TAB { SPACE } else { *unit }));
        if index != last_with_text {
            rendered.push(SPACE);
        }
    }
    rendered
}

#[cfg(test)]
mod tests {
    use super::*;

    fn utf16(text: &str) -> Vec<u16> {
        text.encode_utf16().collect()
    }

    /// Of a text whose code units are its bytes.
    fn decoded(text: &str) -> Vec<u16> {
        let whole = Span {
            start: 0,
            end: text.len(),
        };
        decode(&utf16(text), whole, &references(text))
    }

    #[test]
    fn a_reference_is_a_name_of_xhtml_or_a_number_with_its_semicolon() {
        assert_eq!(decoded("&lt;&#65;&#x1F600;&nbsp;b"), utf16("<A\u{1f600}\u{a0}b"));
        // `&copy=1` and `&notit;` are references in HTML
        for text in [
            "&copy=1",
            "&notit;",
            "&;",
            "&#;",
            "&#x;",
            "&#X41;",
            "&#+65;",
            "&#x110000;",
            "&",
            "& amp;",
            "&am\u{e9};",
        ] {
            assert_eq!(references(text), [], "{text}");
        }
    }

    #[test]
    fn a_reference_starts_at_the_last_ampersand() {
        assert_eq!(decoded("&&amp;amp;"), utf16("&&amp;"));
        assert_eq!(
            references("a &lt; b"),
            [Reference {
                start: 2,
                end: 6,
                value: 0x3c
            }]
        );
    }

    #[test]
    fn a_reference_can_be_a_half_of_a_surrogate_pair() {
        assert_eq!(decoded("&#xD83D;&#xDE00;"), utf16("\u{1f600}"));
        assert_eq!(decoded("&#xD83D;"), [0xd83d]);
    }

    #[test]
    fn lines_are_trimmed_where_they_meet() {
        for (text, rendered) in [
            ("a", "a"),
            (" a\tb ", " a b "),
            ("\n  a  \n\n\tb\n", "a b"),
            ("a\r\nb\rc", "a b c"),
            ("a\r\n", "a"),
            ("  ", "  "),
            (" \n ", ""),
            ("", ""),
            // Only spaces and tabs are trimmed
            ("\u{a0}\n\u{a0}", "\u{a0} \u{a0}"),
        ] {
            assert_eq!(collapse(&utf16(text)), utf16(rendered), "{text:?}");
        }
    }
}
