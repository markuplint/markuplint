//! What a string is in JavaScript, for the checkers that port one of TS.
//!
//! The character classes that regular expressions name with `\s` and `.`: Rust's `char::is_whitespace` is another set (it
//! has U+0085 and not U+FEFF). And the code units, which a pattern without the `u` flag, `length` and `slice` count: a
//! character outside the BMP is two of them.

use std::borrow::Cow;
use std::ops::RangeInclusive;

/// The two halves of a character outside the BMP.
pub const SURROGATES: RangeInclusive<u32> = 0xD800..=0xDFFF;

/// The private characters that stand for the halves, which a Rust string cannot have: the last ones of Unicode. None is
/// in a text that is written anew, where each character outside the BMP is its halves.
pub const HALVES: u32 = 0x10_F800;

/// The text with one character for each code unit, [`HALVES`] for those of a character outside the BMP.
#[must_use]
pub fn code_units(text: &str) -> Cow<'_, str> {
    if text.chars().all(|c| c.len_utf16() == 1) {
        return Cow::Borrowed(text);
    }
    let written = text.encode_utf16().map(u32::from).map(|unit| {
        if SURROGATES.contains(&unit) {
            HALVES + unit - SURROGATES.start()
        } else {
            unit
        }
    });
    Cow::Owned(written.filter_map(char::from_u32).collect())
}

/// The text that [`code_units`] has written, or a part of it. Half of a character alone is U+FFFD.
#[must_use]
pub fn from_code_units(units: &str) -> Cow<'_, str> {
    if units.chars().all(|c| c.len_utf16() == 1) {
        return Cow::Borrowed(units);
    }
    let units: Vec<u16> = units
        .chars()
        .filter_map(|c| {
            let unit = u32::from(c);
            u16::try_from(unit.checked_sub(HALVES).map_or(unit, |half| half + SURROGATES.start())).ok()
        })
        .collect();
    Cow::Owned(String::from_utf16_lossy(&units))
}

/// What half of a character outside the BMP is in a byte offset: two of its four bytes. An offset within a character is
/// so the place between its halves.
pub const HALF_LEN: usize = 2;

/// The byte offset of the place that is `units` code units after `offset`. `None` when the text ends before it.
#[must_use]
pub fn offset_after(text: &str, offset: usize, units: usize) -> Option<usize> {
    let mut offset = offset;
    for _ in 0..units {
        let character = text[text.floor_char_boundary(offset)..].chars().next()?;
        offset += if character.len_utf16() == 1 {
            character.len_utf8()
        } else {
            HALF_LEN
        };
    }
    (offset <= text.len()).then_some(offset)
}

/// JS `text.slice(start, end)`, with the byte offsets of the places. Half of a character is U+FFFD.
#[must_use]
pub fn slice(text: &str, start: usize, end: usize) -> Cow<'_, str> {
    if let Some(part) = text.get(start..end) {
        return Cow::Borrowed(part);
    }
    let (end, mut start) = (end.min(text.len()), start);
    let mut part = String::new();
    while start < end {
        let boundary = text.floor_char_boundary(start);
        let next = text.ceil_char_boundary(start + 1);
        let is_whole = boundary == start && next <= end;
        part.push_str(if is_whole { &text[start..next] } else { "\u{FFFD}" });
        start = next;
    }
    Cow::Owned(part)
}

/// A character of JS `\s`: the white space and line terminators of ECMAScript.
#[must_use]
pub fn is_white_space(c: char) -> bool {
    matches!(
        c,
        '\t' | '\n' | '\u{0B}' | '\u{0C}' | '\r' | ' ' | '\u{A0}' | '\u{1680}' | '\u{2000}'
            ..='\u{200A}' | '\u{2028}' | '\u{2029}' | '\u{202F}' | '\u{205F}' | '\u{3000}' | '\u{FEFF}'
    )
}

/// JS `String.prototype.trim()` (and the white space `parseFloat` skips): the `\s` set at both ends.
#[must_use]
pub fn trim(value: &str) -> &str {
    value.trim_matches(is_white_space)
}

/// A JS line terminator, which JS `.` does not match.
#[must_use]
pub fn is_line_terminator(c: char) -> bool {
    matches!(c, '\n' | '\r' | '\u{2028}' | '\u{2029}')
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The code points that match JS `/\s/u`, enumerated over every scalar value in Node.js 26.
    const WHITE_SPACE: [u32; 25] = [
        0x9, 0xA, 0xB, 0xC, 0xD, 0x20, 0xA0, 0x1680, 0x2000, 0x2001, 0x2002, 0x2003, 0x2004, 0x2005, 0x2006, 0x2007,
        0x2008, 0x2009, 0x200A, 0x2028, 0x2029, 0x202F, 0x205F, 0x3000, 0xFEFF,
    ];

    /// The code points that JS `/./u` does not match, enumerated the same way.
    const LINE_TERMINATORS: [u32; 4] = [0xA, 0xD, 0x2028, 0x2029];

    fn code_points(set: fn(char) -> bool) -> Vec<u32> {
        (0..=0x0010_FFFFu32)
            .filter_map(char::from_u32)
            .filter(|c| set(*c))
            .map(u32::from)
            .collect()
    }

    #[test]
    fn white_space_is_every_code_point_of_js_s() {
        assert_eq!(code_points(is_white_space), WHITE_SPACE);
    }

    #[test]
    fn line_terminators_are_every_code_point_js_dot_excludes() {
        assert_eq!(code_points(is_line_terminator), LINE_TERMINATORS);
    }

    #[test]
    fn trim_strips_the_js_set_and_not_the_unicode_one() {
        assert_eq!(trim("\u{FEFF} a b\u{3000}\n"), "a b");
        assert_eq!(trim("\u{85}a\u{85}"), "\u{85}a\u{85}");
        assert_eq!(trim("\u{180E}a"), "\u{180E}a");
    }

    #[test]
    fn white_space_is_ecmascript_not_unicode_white_space() {
        assert!(is_white_space('\u{FEFF}'));
        assert!(!is_white_space('\u{85}'));
        assert!(is_white_space('\u{A0}'));
        assert!(!is_white_space('\u{180E}'));
    }

    #[test]
    fn a_character_outside_the_bmp_is_two_code_units() {
        let units = code_units("a\u{1F600}\u{10FFFF}\u{FFFD}b");
        assert_eq!(units.chars().count(), 7);
        assert_eq!(from_code_units(&units), "a\u{1F600}\u{10FFFF}\u{FFFD}b");
        let half = units.char_indices().nth(2).unwrap().0;
        assert_eq!(from_code_units(&units[..half]), "a\u{FFFD}");
        assert_eq!(from_code_units(&units[half..]), "\u{FFFD}\u{10FFFF}\u{FFFD}b");
        assert!(matches!(code_units("a\u{E9}"), Cow::Borrowed(_)));
    }

    #[test]
    fn an_offset_is_moved_by_code_units() {
        let text = "\u{E9}\u{1F600}a";
        let places: Vec<_> = (0..=5).map(|units| offset_after(text, 0, units)).collect();
        assert_eq!(places, [Some(0), Some(2), Some(4), Some(6), Some(7), None]);
        assert_eq!(offset_after(text, 4, 2), Some(7));
        assert_eq!(offset_after(text, 8, 0), None);
    }

    #[test]
    fn a_slice_may_have_half_of_a_character() {
        let text = "\u{E9}\u{1F600}\u{1F601}a";
        assert_eq!(slice(text, 0, 6), "\u{E9}\u{1F600}");
        assert_eq!(slice(text, 0, 4), "\u{E9}\u{FFFD}");
        assert_eq!(slice(text, 4, 6), "\u{FFFD}");
        assert_eq!(slice(text, 4, 8), "\u{FFFD}\u{FFFD}");
        assert_eq!(slice(text, 4, 11), "\u{FFFD}\u{1F601}a");
        assert_eq!(slice(text, 4, 4), "");
        assert_eq!(slice(text, 11, 20), "");
    }

    #[test]
    fn line_terminators_are_four() {
        assert!(['\n', '\r', '\u{2028}', '\u{2029}'].into_iter().all(is_line_terminator));
        assert!(!is_line_terminator('\u{85}'));
    }
}
