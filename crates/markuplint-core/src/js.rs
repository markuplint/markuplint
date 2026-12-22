//! What JavaScript takes for a character class, for the ports of TypeScript code.

/// The ECMAScript `WhiteSpace` and `LineTerminator` code points: what `String.prototype.trim` strips
/// and what `\s` of a regular expression matches. Unlike [`char::is_whitespace`], that includes
/// U+FEFF and excludes U+0085.
///
/// @see <https://tc39.es/ecma262/#sec-white-space>
#[must_use]
pub fn is_js_whitespace(c: char) -> bool {
    c == '\u{FEFF}' || (c.is_whitespace() && c != '\u{85}')
}

#[cfg(test)]
mod tests {
    use super::is_js_whitespace;

    #[test]
    fn it_is_the_white_space_of_unicode_but_for_two_characters() {
        assert!(is_js_whitespace('\u{FEFF}'));
        assert!(!is_js_whitespace('\u{85}'));
        assert!(
            ['\t', '\u{B}', '\n', ' ', '\u{A0}', '\u{2028}', '\u{3000}']
                .into_iter()
                .all(is_js_whitespace)
        );
        assert!(!is_js_whitespace('\u{200B}'));
    }
}
