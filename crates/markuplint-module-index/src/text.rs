use std::fmt::{self, Write as _};

use oxc_str::JSStr;

/// A string of JavaScript: UTF-16 code units, in which a surrogate can be without its other half.
#[derive(Clone, PartialEq, Eq, Hash)]
pub struct Text(pub Vec<u16>);

impl Text {
    /// The empty specifier names no module.
    pub(crate) fn is_empty(&self) -> bool {
        self.0.is_empty()
    }
}

impl From<&str> for Text {
    fn from(text: &str) -> Self {
        Self(text.encode_utf16().collect())
    }
}

impl From<JSStr<'_>> for Text {
    fn from(text: JSStr<'_>) -> Self {
        Self(text.encode_utf16().collect())
    }
}

impl PartialEq<str> for Text {
    fn eq(&self, other: &str) -> bool {
        self.0.iter().copied().eq(other.encode_utf16())
    }
}

impl PartialEq<&str> for Text {
    fn eq(&self, other: &&str) -> bool {
        *self == **other
    }
}

/// For a message: a surrogate without its other half is U+FFFD.
impl fmt::Display for Text {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(&String::from_utf16_lossy(&self.0))
    }
}

impl fmt::Debug for Text {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        fmt::Debug::fmt(&String::from_utf16_lossy(&self.0), f)
    }
}

/// Whether a specifier names a file by its place: `./a`, `..` or `/a`.
pub fn is_relative(specifier: JSStr<'_>) -> bool {
    specifier == "." || specifier == ".." || ["./", "../", "/"].iter().any(|start| specifier.starts_with(*start))
}

/// The source in UTF-8, in which a surrogate without its other half is the escape that stands for it in a string
/// (`\uD800`). Only the value of a string is ever read with one in it: anywhere else it is an error or says nothing.
///
/// No place in the source is given to anyone, so the source can become longer.
pub fn to_utf8(source: &[u16]) -> String {
    let mut text = String::with_capacity(source.len());
    let mut backslashes = 0_usize;
    for ch in char::decode_utf16(source.iter().copied()) {
        match ch {
            Ok(ch) => {
                text.push(ch);
                backslashes = if ch == '\\' { backslashes + 1 } else { 0 };
            }
            Err(error) => {
                // After a backslash that escapes it, that is the backslash of the escape
                if backslashes.is_multiple_of(2) {
                    text.push('\\');
                }
                // Writing to a string does not fail
                let _ = write!(text, "u{:04X}", error.unpaired_surrogate());
                backslashes = 0;
            }
        }
    }
    text
}

#[cfg(test)]
mod tests {
    use super::to_utf8;

    fn units(parts: &[&[u16]]) -> Vec<u16> {
        parts.concat()
    }

    fn of(text: &str) -> Vec<u16> {
        text.encode_utf16().collect()
    }

    #[test]
    fn a_surrogate_without_its_other_half_becomes_its_escape() {
        assert_eq!(to_utf8(&units(&[&of("'"), &[0xD800], &of("'")])), r"'\uD800'");
    }

    #[test]
    fn one_that_is_escaped_already_takes_the_backslash() {
        assert_eq!(to_utf8(&units(&[&of(r"'\"), &[0xDC00], &of("'")])), r"'\uDC00'");
        assert_eq!(to_utf8(&units(&[&of(r"'\\"), &[0xDC00], &of("'")])), r"'\\\uDC00'");
    }

    #[test]
    fn a_pair_stays_a_character() {
        assert_eq!(to_utf8(&of("'\u{1f600}é'")), "'\u{1f600}é'");
    }
}
