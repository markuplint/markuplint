//! Port of `packages/@markuplint/types/src/rfc/structured-field.ts`: the parsing algorithm of a
//! Structured Field List of RFC 9651 (Structured Field Values for HTTP).
//!
//! Every value past the first check is ASCII, so the byte offsets of this port are the UTF-16
//! offsets of TS.
//!
//! @see <https://www.rfc-editor.org/rfc/rfc9651#name-parsing-structured-fields>

use std::rc::Rc;

use crate::check::types::{CheckResult, Reason, UnmatchedOpts};
use crate::token::Token;

/// The type of a Bare Item.
///
/// @see <https://www.rfc-editor.org/rfc/rfc9651#name-items>
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum BareItemType {
    Integer,
    Decimal,
    String,
    Token,
    ByteSequence,
    Boolean,
    Date,
    DisplayString,
}

/// An Item of an Inner List: its Bare Item's type and text (its Parameters excluded).
#[derive(Debug, Clone)]
pub struct InnerListItem {
    pub type_: BareItemType,
    pub token: Token,
}

/// A Parameter: its key, and its value's type and text; a Parameter written without a value is
/// the Boolean `true`, and its text is then the key's.
#[derive(Debug, Clone)]
pub struct Parameter {
    pub key: String,
    pub type_: BareItemType,
    pub token: Token,
}

/// A top-level member of a Structured Field List, with the part of the value it was parsed from
/// (its Parameters included). An Inner List also has its Items and its own Parameters.
#[derive(Debug, Clone)]
pub enum ListMember {
    Item {
        token: Token,
    },
    InnerList {
        token: Token,
        items: Vec<InnerListItem>,
        parameters: Vec<Parameter>,
    },
}

impl ListMember {
    /// The part of the value the member was parsed from.
    #[must_use]
    pub fn token(&self) -> &Token {
        match self {
            Self::Item { token } | Self::InnerList { token, .. } => token,
        }
    }
}

struct Parser<'a> {
    value: &'a str,
    bytes: &'a [u8],
    original: Rc<str>,
    pos: usize,
    failure: Option<CheckResult>,
}

impl Parser<'_> {
    fn token(&self, start: usize, end: usize) -> Token {
        Token::new(&self.value[start..end], start, Rc::clone(&self.original), &[])
    }

    fn peek(&self) -> Option<u8> {
        self.bytes.get(self.pos).copied()
    }

    /// Records the failure (the first one only) and returns `false`.
    fn fail(&mut self, reason: Reason, start: usize, end: usize) -> bool {
        if self.failure.is_none() {
            self.failure = Some(
                self.token(start, end)
                    .unmatched_result(Some(reason), UnmatchedOpts::default()),
            );
        }
        false
    }

    /// Fails on the character at `pos`, or at the end when there is none.
    fn fail_here(&mut self) -> bool {
        let len = self.value.len();
        if self.pos >= len {
            return self.fail(Reason::MissingToken, len, len);
        }
        let c = self.value[self.pos..].chars().next().unwrap_or(' ');
        let reason = match c {
            '\n' | '\r' => Reason::UnexpectedNewline,
            ' ' | '\t' => Reason::UnexpectedSpace,
            _ => Reason::UnexpectedToken,
        };
        self.fail(reason, self.pos, self.pos + c.len_utf8())
    }

    fn discard_sp(&mut self) {
        while self.peek() == Some(b' ') {
            self.pos += 1;
        }
    }

    fn discard_ows(&mut self) {
        while matches!(self.peek(), Some(b' ' | b'\t')) {
            self.pos += 1;
        }
    }

    fn is_digit(c: Option<u8>) -> bool {
        c.is_some_and(|c| c.is_ascii_digit())
    }

    fn is_lc_alpha(c: Option<u8>) -> bool {
        c.is_some_and(|c| c.is_ascii_lowercase())
    }

    /// Integer or Decimal; `None` on failure.
    ///
    /// > If input_number contains more than 12 characters, fail parsing.
    ///
    /// > If type is "integer" and input_number contains more than 15 characters, fail parsing.
    ///
    /// > If type is "decimal" and input_number contains more than 16 characters, fail parsing.
    ///
    /// > If the final character of input_number is ".", fail parsing.
    ///
    /// > If the number of characters after "." in input_number is greater than three, fail parsing.
    ///
    /// @see <https://www.rfc-editor.org/rfc/rfc9651#name-parsing-an-integer-or-decim>
    fn parse_number(&mut self) -> Option<BareItemType> {
        let start = self.pos;
        if self.peek() == Some(b'-') {
            self.pos += 1;
        }
        if !Self::is_digit(self.peek()) {
            self.fail_here();
            return None;
        }
        let mut is_decimal = false;
        let mut digits = 0usize;
        let mut fraction = 0usize;
        while let Some(c) = self.peek() {
            if c.is_ascii_digit() {
                digits += 1;
                if is_decimal {
                    fraction += 1;
                }
            } else if !is_decimal && c == b'.' {
                if digits > 12 {
                    self.fail(Reason::SyntaxError, start, self.pos);
                    return None;
                }
                digits += 1;
                is_decimal = true;
            } else {
                break;
            }
            self.pos += 1;
            if digits > if is_decimal { 16 } else { 15 } {
                self.fail(Reason::SyntaxError, start, self.pos);
                return None;
            }
        }
        if is_decimal && (fraction == 0 || fraction > 3) {
            self.fail(Reason::SyntaxError, start, self.pos);
            return None;
        }
        Some(if is_decimal {
            BareItemType::Decimal
        } else {
            BareItemType::Integer
        })
    }

    /// @see <https://www.rfc-editor.org/rfc/rfc9651#name-parsing-a-string>
    fn parse_string(&mut self) -> bool {
        self.pos += 1;
        loop {
            let Some(c) = self.peek() else {
                return self.fail_here();
            };
            if c == b'\\' {
                self.pos += 1;
                if !matches!(self.peek(), Some(b'"' | b'\\')) {
                    return self.fail_here();
                }
            } else if c == b'"' {
                self.pos += 1;
                return true;
            } else if !(b' '..=b'~').contains(&c) {
                return self.fail_here();
            }
            self.pos += 1;
        }
    }

    /// Token; the first character is checked by the caller. `tchar` is RFC 9110's.
    ///
    /// @see <https://www.rfc-editor.org/rfc/rfc9651#name-parsing-a-token>
    /// @see <https://www.rfc-editor.org/rfc/rfc9110#name-tokens>
    fn parse_token(&mut self) -> bool {
        self.pos += 1;
        while self
            .peek()
            .is_some_and(|c| c.is_ascii_alphanumeric() || b"_!#$%&'*+.^`|~:/-".contains(&c))
        {
            self.pos += 1;
        }
        true
    }

    /// Byte Sequence. The base64 between the colons must be decodable once padded: `=` only at the
    /// end, no length of 4n+1 characters, and no more `=` than padding needs. A missing `=` and
    /// non-zero pad bits are accepted.
    ///
    /// > Let binary_content be the result of base64-decoding [RFC4648] b64_content, synthesizing
    /// > padding if necessary (note the requirements about recipient behavior below).
    ///
    /// > parsers SHOULD NOT fail when non-zero pad bits are present, unless they cannot be
    /// > configured to do so.
    ///
    /// @see <https://www.rfc-editor.org/rfc/rfc9651#name-parsing-a-byte-sequence>
    fn parse_byte_sequence(&mut self) -> bool {
        let start = self.pos;
        self.pos += 1;
        let Some(end) = self.value[self.pos..].find(':').map(|i| i + self.pos) else {
            let len = self.value.len();
            return self.fail(Reason::MissingToken, len, len);
        };
        let content = &self.bytes[self.pos..end];
        if let Some(bad) = content
            .iter()
            .position(|c| !(c.is_ascii_alphanumeric() || matches!(c, b'+' | b'/' | b'=')))
        {
            self.pos += bad;
            return self.fail_here();
        }
        let padding = content.iter().rev().take_while(|&&c| c == b'=').count();
        let data = content.len() - padding;
        let needed: i32 = [0, -1, 2, 1][data % 4];
        if content[..data].contains(&b'=') || needed == -1 || i32::try_from(padding).unwrap_or(i32::MAX) > needed {
            return self.fail(Reason::SyntaxError, start, end + 1);
        }
        self.pos = end + 1;
        true
    }

    /// @see <https://www.rfc-editor.org/rfc/rfc9651#name-parsing-a-boolean>
    fn parse_boolean(&mut self) -> bool {
        self.pos += 1;
        if !matches!(self.peek(), Some(b'0' | b'1')) {
            return self.fail_here();
        }
        self.pos += 1;
        true
    }

    /// > If output_date is a Decimal, fail parsing.
    ///
    /// @see <https://www.rfc-editor.org/rfc/rfc9651#name-parsing-a-date>
    fn parse_date(&mut self) -> bool {
        let start = self.pos;
        self.pos += 1;
        match self.parse_number() {
            None => false,
            Some(BareItemType::Decimal) => self.fail(Reason::SyntaxError, start, self.pos),
            Some(_) => true,
        }
    }

    /// > If char is in the range %x00-1f or %x7f-ff (i.e., it is not in VCHAR or SP), fail parsing.
    ///
    /// > Fail parsing if decoding fails.
    ///
    /// @see <https://www.rfc-editor.org/rfc/rfc9651#name-parsing-a-display-string>
    fn parse_display_string(&mut self) -> bool {
        let start = self.pos;
        self.pos += 1;
        if self.peek() != Some(b'"') {
            return self.fail_here();
        }
        self.pos += 1;
        let mut decoded: Vec<u8> = Vec::new();
        loop {
            let Some(c) = self.peek() else {
                return self.fail_here();
            };
            if !(b' '..=b'~').contains(&c) {
                return self.fail_here();
            }
            if c == b'%' {
                for offset in [1, 2] {
                    if !self
                        .bytes
                        .get(self.pos + offset)
                        .is_some_and(|h| h.is_ascii_digit() || (b'a'..=b'f').contains(h))
                    {
                        self.pos += offset;
                        return self.fail_here();
                    }
                }
                decoded.push(u8::from_str_radix(&self.value[self.pos + 1..self.pos + 3], 16).unwrap_or(0));
                self.pos += 3;
                continue;
            }
            self.pos += 1;
            if c == b'"' {
                break;
            }
            decoded.push(c);
        }
        // RFC 3629 §4: well-formed UTF-8 (no overlong forms, no surrogates, nothing above
        // U+10FFFF), which is what `str::from_utf8` accepts
        if std::str::from_utf8(&decoded).is_ok() {
            true
        } else {
            self.fail(Reason::SyntaxError, start, self.pos)
        }
    }

    /// @see <https://www.rfc-editor.org/rfc/rfc9651#name-parsing-a-bare-item>
    fn parse_bare_item(&mut self) -> Option<BareItemType> {
        let c = self.peek();
        if c == Some(b'-') || Self::is_digit(c) {
            return self.parse_number();
        }
        let (type_, ok) = match c {
            Some(b'"') => (BareItemType::String, self.parse_string()),
            Some(c) if c == b'*' || c.is_ascii_alphabetic() => (BareItemType::Token, self.parse_token()),
            Some(b':') => (BareItemType::ByteSequence, self.parse_byte_sequence()),
            Some(b'?') => (BareItemType::Boolean, self.parse_boolean()),
            Some(b'@') => (BareItemType::Date, self.parse_date()),
            Some(b'%') => (BareItemType::DisplayString, self.parse_display_string()),
            _ => {
                self.fail_here();
                return None;
            }
        };
        ok.then_some(type_)
    }

    /// > If the first character of input_string is not lcalpha or "*", fail parsing.
    ///
    /// @see <https://www.rfc-editor.org/rfc/rfc9651#name-parsing-parameters>
    /// @see <https://www.rfc-editor.org/rfc/rfc9651#name-parsing-a-key>
    fn parse_parameters(&mut self) -> Option<Vec<Parameter>> {
        let mut parameters = Vec::new();
        while self.peek() == Some(b';') {
            self.pos += 1;
            self.discard_sp();
            if !Self::is_lc_alpha(self.peek()) && self.peek() != Some(b'*') {
                self.fail_here();
                return None;
            }
            let key_start = self.pos;
            while Self::is_lc_alpha(self.peek())
                || Self::is_digit(self.peek())
                || matches!(self.peek(), Some(b'_' | b'.' | b'*' | b'-'))
            {
                self.pos += 1;
            }
            let key = self.value[key_start..self.pos].to_owned();
            if self.peek() == Some(b'=') {
                self.pos += 1;
                let value_start = self.pos;
                let type_ = self.parse_bare_item()?;
                parameters.push(Parameter {
                    key,
                    type_,
                    token: self.token(value_start, self.pos),
                });
            } else {
                let token = self.token(key_start, self.pos);
                parameters.push(Parameter {
                    key,
                    type_: BareItemType::Boolean,
                    token,
                });
            }
        }
        Some(parameters)
    }

    /// An Item or an Inner List; `None` on failure.
    ///
    /// @see <https://www.rfc-editor.org/rfc/rfc9651#name-parsing-an-item-or-inner-li>
    /// @see <https://www.rfc-editor.org/rfc/rfc9651#name-parsing-an-inner-list>
    fn parse_member(&mut self) -> Option<ListMember> {
        let start = self.pos;
        if self.peek() == Some(b'(') {
            self.pos += 1;
            let mut items = Vec::new();
            loop {
                self.discard_sp();
                if self.pos >= self.value.len() {
                    self.fail_here();
                    return None;
                }
                if self.peek() == Some(b')') {
                    self.pos += 1;
                    let parameters = self.parse_parameters()?;
                    return Some(ListMember::InnerList {
                        token: self.token(start, self.pos),
                        items,
                        parameters,
                    });
                }
                let item_start = self.pos;
                let type_ = self.parse_bare_item()?;
                items.push(InnerListItem {
                    type_,
                    token: self.token(item_start, self.pos),
                });
                self.parse_parameters()?;
                if !matches!(self.peek(), Some(b' ' | b')')) {
                    self.fail_here();
                    return None;
                }
            }
        }
        self.parse_bare_item()?;
        self.parse_parameters()?;
        Some(ListMember::Item {
            token: self.token(start, self.pos),
        })
    }
}

/// TS `parseStructuredFieldList`: parses `value` as a Structured Field List, following the parsing
/// algorithm of RFC 9651 step by step, and returns its top-level members, or the first point where
/// the algorithm fails.
///
/// > Convert input_bytes into an ASCII string input_string; if conversion fails, fail parsing.
///
/// > Discard any leading SP characters from input_string.
///
/// How a failure is reported: LF or CR where the algorithm does not take it gives
/// `unexpected-newline`, SP or TAB `unexpected-space`; two members with no `,` between them give
/// `missing-comma`, a second `,` `unexpected-comma`; input that ends inside a construct or after a
/// trailing `,` gives `missing-token` at the end; any other character the algorithm does not take
/// there gives `unexpected-token` on it; a number, Date, Byte Sequence or Display String whose
/// characters are right but whose whole is not gives `syntax-error` on it.
///
/// # Errors
///
/// The unmatched result of the first failure (boxed, as it is large beside the list).
///
/// @see <https://www.rfc-editor.org/rfc/rfc9651#name-parsing-structured-fields>
pub fn parse_structured_field_list(value: &str) -> Result<Vec<ListMember>, Box<CheckResult>> {
    let mut p = Parser {
        value,
        bytes: value.as_bytes(),
        original: Rc::from(value),
        pos: 0,
        failure: None,
    };
    let failed = |p: Parser<'_>| Err(Box::new(p.failure.unwrap_or_else(crate::check::types::matched)));

    if let Some(index) = value.find(|c: char| !c.is_ascii()) {
        p.pos = index;
        p.fail_here();
        return failed(p);
    }

    p.discard_sp();
    let mut members = Vec::new();
    // @see https://www.rfc-editor.org/rfc/rfc9651#name-parsing-a-list
    while p.pos < value.len() {
        let Some(member) = p.parse_member() else {
            return failed(p);
        };
        members.push(member);
        let after_member = p.pos;
        p.discard_ows();
        let Some(c) = p.peek() else {
            break;
        };
        if c != b',' {
            // White space before what can start another member is a missing `,`. White space
            // before `;` is not taken (Parameters follow their member directly), so it is the
            // white space that is reported; anything else is reported as it is.
            if p.pos > after_member && (c.is_ascii_alphanumeric() || b"\"%(*:?@-".contains(&c)) {
                p.fail(Reason::MissingComma, p.pos, p.pos + 1);
            } else {
                if p.pos > after_member && c == b';' {
                    p.pos = after_member;
                }
                p.fail_here();
            }
            return failed(p);
        }
        p.pos += 1;
        p.discard_ows();
        match p.peek() {
            None => {
                p.fail_here();
                return failed(p);
            }
            Some(b',') => {
                p.fail(Reason::UnexpectedComma, p.pos, p.pos + 1);
                return failed(p);
            }
            Some(_) => {}
        }
    }
    Ok(members)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn v6_structured_field_lists() {
        assert!(parse_structured_field_list(r#"("https://a.example/*" response-origin)"#).is_ok());
        assert!(parse_structured_field_list(r#"("a"), ("b");redirects=block"#).is_ok());
        assert!(parse_structured_field_list("1, 1.5, ?1, @1, :AAA=:, %\"a%c3%a9\"").is_ok());
        assert!(parse_structured_field_list("1.").is_err());
        assert!(parse_structured_field_list("a b").is_err());
        assert!(parse_structured_field_list("a,").is_err());
        assert!(parse_structured_field_list("a,,b").is_err());
        assert!(parse_structured_field_list("%\"%ff\"").is_err());
        assert!(parse_structured_field_list(":A:").is_err());
        assert!(parse_structured_field_list("@1.5").is_err());
    }
}
