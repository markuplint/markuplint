//! The text of JSX, which is neither that of HTML nor that of a JavaScript string.

use oxc_syntax::xml_entities::decode_entity;

/// A character reference, which JSX decodes by rules of its own: the names are the 252 of HTML 4 and `apos`, and the
/// semicolon is required.
///
/// @see <https://react.github.io/jsx/> (1.5.2 HTML Character References)
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Reference {
    /// The offset of the `&`, in bytes from the start of the text.
    pub start: usize,
    /// The offset after the `;`.
    pub end: usize,
    /// The code point. It can be a half of a surrogate pair, which is why it is not a `char`.
    pub value: u32,
}

/// Finds the character references of a `JSXText`, or of an attribute value in quotes. What only looks like one (an
/// unknown name, a number that is no code point) is text.
///
/// They are given instead of the decoded text because the source can hold what a Rust string cannot, a surrogate without
/// its other half. The caller has the source as it is, and only has to put these in.
pub fn references(text: &str) -> Vec<Reference> {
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

/// The text with its references decoded, in UTF-16 code units.
pub(crate) fn decode(text: &str) -> Vec<u16> {
    let mut decoded = Vec::with_capacity(text.len());
    let mut end = 0;
    for reference in references(text) {
        decoded.extend(text[end..reference.start].encode_utf16());
        match char::from_u32(reference.value) {
            Some(ch) => decoded.extend_from_slice(ch.encode_utf16(&mut [0; 2])),
            // Only a surrogate is a code point and not a `char`, and it is one code unit
            None => decoded.extend(u16::try_from(reference.value)),
        }
        end = reference.end;
    }
    decoded.extend(text[end..].encode_utf16());
    decoded
}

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

    #[test]
    fn a_reference_is_a_name_of_xhtml_or_a_number_with_its_semicolon() {
        assert_eq!(decode("&lt;&#65;&#x1F600;&nbsp;b"), utf16("<A\u{1f600}\u{a0}b"));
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
        assert_eq!(decode("&&amp;amp;"), utf16("&&amp;"));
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
        assert_eq!(decode("&#xD83D;&#xDE00;"), utf16("\u{1f600}"));
        assert_eq!(decode("&#xD83D;"), [0xd83d]);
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
