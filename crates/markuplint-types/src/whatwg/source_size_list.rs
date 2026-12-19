//! The `SourceSizeList` and `SourceSizeListWithoutAuto` types of TS `defs.ts`: the `sizes`
//! attribute, and the reading of its `auto` keyword as CSS tokens (TS `source-size-list.ts`).
//!
//! The grammar is matched by the port of css-tree, which compares a keyword with the source text of
//! an `<ident-token>` and does not decode its escapes, while CSS Syntax reads `\61 uto`, `a\75 to`
//! and `\41 UTO` as the ident `auto` (ASCII case-insensitively for a keyword).
//!
//! @see <https://html.spec.whatwg.org/multipage/images.html#sizes-attributes>
//! @see <https://drafts.csswg.org/css-syntax-3/#consume-escaped-code-point>

use std::rc::Rc;

use crate::check::css_syntax::{CssSyntax, CustomCssSyntax, css_syntax_match};
use crate::check::types::{CheckResult, Expect, ExpectType, Reason, UnmatchedOpts, matched, unmatched_with};
use crate::css::csstree::tokenizer::{TokenType, tokenize};
use crate::js_string::is_white_space;
use crate::token::Token;
use crate::whatwg::media_query_list::find_general_enclosed;

const REF: &str = "https://html.spec.whatwg.org/multipage/images.html#sizes-attributes";

const SYNTAX: CustomCssSyntax<'static> = CustomCssSyntax {
    ref_: REF,
    apply: "<source-size-list>",
    def: &[
        (
            "source-size-list",
            "auto | [ auto , ]? [ <source-size># , ]? <source-size-value>",
        ),
        ("source-size", "<media-condition> <source-size-value>"),
        // > Percentages are not allowed in a `<source-size-value>`, to avoid confusion about what
        // > it would be relative to. The 'vw' unit can be used for sizes relative to the viewport
        // > width.
        //
        // `<length>` does not allow percentages.
        ("source-size-value", "<length>"),
    ],
};

/// css-tree `ident.decode`: the escapes of the source text of an `<ident-token>` decoded.
fn decode_ident(raw: &str) -> String {
    let mut out = String::with_capacity(raw.len());
    let mut chars = raw.chars().peekable();
    while let Some(c) = chars.next() {
        if c != '\\' {
            out.push(c);
            continue;
        }
        let mut hex = String::new();
        while hex.len() < 6 && chars.peek().is_some_and(char::is_ascii_hexdigit) {
            hex.push(chars.next().unwrap_or_default());
        }
        if hex.is_empty() {
            if let Some(next) = chars.next() {
                out.push(next);
            }
            continue;
        }
        // One white space after the hex digits is part of the escape (a CR LF pair is one)
        match chars.peek() {
            Some('\r') => {
                chars.next();
                if chars.peek() == Some(&'\n') {
                    chars.next();
                }
            }
            Some(' ' | '\t' | '\n' | '\x0C') => {
                chars.next();
            }
            _ => {}
        }
        let code = u32::from_str_radix(&hex, 16).unwrap_or(0);
        out.push(if code == 0 {
            '\u{FFFD}'
        } else {
            char::from_u32(code).unwrap_or('\u{FFFD}')
        });
    }
    out
}

/// TS `isAutoIdent`: whether the source text of an `<ident-token>` is the keyword `auto`: its
/// escapes decoded, then compared ASCII case-insensitively.
fn is_auto_ident(raw: &str) -> bool {
    decode_ident(raw).eq_ignore_ascii_case("auto")
}

/// TS `findSourceSizeAuto`: the byte offsets of the `auto` keyword that is the first entry of a
/// `<source-size-list>`, or `None` when the first entry is not the keyword. Comments and white
/// space around the keyword are allowed by the grammar, and an escaped ident is the keyword when it
/// decodes to `auto`:
///
/// > A source element's sizes attribute has no such restriction, so comments and whitespace are
/// > allowed around auto there as permitted by the <source-size-list> grammar.
///
/// This is the grammar's reading: an `img` element's `sizes` also has to have the keyword in a
/// literal form, which this function does not check.
///
/// @see <https://html.spec.whatwg.org/multipage/images.html#sizes-attributes>
#[must_use]
pub fn find_source_size_auto(value: &str) -> Option<(usize, usize)> {
    let tokens = tokenize(value);
    let mut significant = tokens
        .iter()
        .filter(|t| t.ty != TokenType::WhiteSpace && t.ty != TokenType::Comment);
    let first = significant.next()?;
    if first.ty != TokenType::Ident || !is_auto_ident(&value[first.start..first.end]) {
        return None;
    }
    match significant.next() {
        None => Some((first.start, first.end)),
        Some(next) if next.ty == TokenType::Comma => Some((first.start, first.end)),
        Some(_) => None,
    }
}

/// TS `specifiesSourceSizeAuto`: whether a `sizes` value specifies the `auto` keyword
/// ([`find_source_size_auto`]).
#[must_use]
pub fn specifies_source_size_auto(value: &str) -> bool {
    find_source_size_auto(value).is_some()
}

/// TS `unescapeSourceSizeAuto`: every `<ident-token>` that is the keyword `auto` only by its escapes
/// written as the literal `auto`, padded with spaces to the length of its source text, so that the
/// grammar match reads it as the keyword and every offset into the value stays where it was.
fn unescape_source_size_auto(value: &str) -> String {
    let mut result = String::with_capacity(value.len());
    let mut last = 0;
    for t in tokenize(value) {
        if t.ty != TokenType::Ident {
            continue;
        }
        let raw = &value[t.start..t.end];
        if !raw.contains('\\') || !is_auto_ident(raw) {
            continue;
        }
        result.push_str(&value[last..t.start]);
        result.push_str("auto");
        result.extend(std::iter::repeat_n(' ', raw.len().saturating_sub("auto".len())));
        last = t.end;
    }
    result.push_str(&value[last..]);
    result
}

/// TS `SourceSizeListWithoutAuto.is`: a sizes attribute of an element other than `source` and
/// `img` (`link[imagesizes]`), where `auto` is not allowed:
///
/// > The auto keyword may be specified in the sizes attribute of source elements and sizes attribute
/// > of img elements, if the following conditions are met. Otherwise, auto must not be specified.
///
/// `auto` is read as the grammar reads it ([`find_source_size_auto`]); `auto` after the first entry
/// is a syntax error of the list itself.
///
/// @see <https://html.spec.whatwg.org/multipage/images.html#sizes-attributes>
#[must_use]
pub fn check_source_size_list_without_auto(value: &str) -> CheckResult {
    if let Some((start, end)) = find_source_size_auto(value) {
        return Token::new(&value[start..end], start, Rc::from(value), &[]).unmatched_result(
            Some(Reason::UnexpectedToken),
            UnmatchedOpts {
                expects: Some(vec![Expect {
                    type_: ExpectType::Format,
                    value: "source size list without \"auto\"".to_owned(),
                }]),
                ..Default::default()
            },
        );
    }
    check_source_size_list(value)
}

/// TS `/(?:^|[,)])\s*-\s*\d/u`, with JS's `\s` and `\d` (ASCII digits) spelled out: whether a `-`
/// and a digit follow, across white space, the start of the value or a `,` or `)`.
fn has_negative_at_source_size_boundary(value: &str) -> bool {
    let starts = std::iter::once(0).chain(value.match_indices([',', ')']).map(|(i, _)| i + 1));
    starts.into_iter().any(|start| {
        value[start..]
            .trim_start_matches(is_white_space)
            .strip_prefix('-')
            .is_some_and(|rest| {
                rest.trim_start_matches(is_white_space)
                    .starts_with(|c: char| c.is_ascii_digit())
            })
    })
}

/// TS `defs.SourceSizeList.is`.
///
/// 1. The value must match `<source-size-list>`.
/// 2. HTML requires a `<source-size-value>` to be "greater than or equal to zero", which
///    `<length>` does not check. A `<source-size-value>` starts the list, follows a `,`, or
///    follows the `)` that closes a `<media-condition>`, so a `-` and a digit at one of those
///    boundaries is a negative length. (`1e-5px` is not caught: its `-` follows `e`.)
/// 3. Each top-level parenthesized group is a `<media-condition>`, in which Media Queries Level 5
///    §3 forbids `<general-enclosed>`; css-tree's grammar accepts it. A `(` right after a name
///    character opens a function of a `<source-size-value>` (`clamp(...)`), not a media
///    condition, and is skipped.
#[must_use]
pub fn check_source_size_list(value: &str) -> CheckResult {
    // The grammar match does not decode the escapes of an ident: an escaped `auto` is written
    // literally for it, at the same offsets
    let syntax_value = unescape_source_size_auto(value);
    let result = css_syntax_match(&syntax_value, &CssSyntax::Custom(&SYNTAX)).unwrap_or_else(matched);
    if let CheckResult::Unmatched(mut info) = result {
        if syntax_value != value
            && let Some(raw) = value.get(info.offset..info.offset + info.length)
        {
            raw.clone_into(&mut info.raw);
        }
        return CheckResult::Unmatched(info);
    }

    if has_negative_at_source_size_boundary(value) {
        return unmatched_with(
            value,
            Reason::OutOfRange,
            UnmatchedOpts {
                expects: Some(vec![Expect {
                    type_: ExpectType::Format,
                    value: "non-negative <length>".to_owned(),
                }]),
                ..Default::default()
            },
        );
    }

    let mut depth = 0i32;
    let mut group_start: Option<usize> = None;
    let mut prev: Option<char> = None;
    for (i, c) in value.char_indices() {
        if c == '(' {
            if depth == 0 {
                // `/[\w-]/u`
                let is_function_call = prev.is_some_and(|p| p.is_ascii_alphanumeric() || p == '_' || p == '-');
                group_start = if is_function_call { None } else { Some(i) };
            }
            depth += 1;
        } else if c == ')' {
            depth -= 1;
            if depth == 0
                && let Some(start) = group_start
            {
                let group = &value[start..=i];
                if let Some((raw, offset)) = find_general_enclosed(group) {
                    let token = Token::new(&raw, start + offset, Rc::from(value), &[]);
                    return token.unmatched_result(
                        Some(Reason::SyntaxError),
                        UnmatchedOpts {
                            expects: Some(vec![Expect {
                                type_: ExpectType::Format,
                                value: "media condition".to_owned(),
                            }]),
                            part_name: Some(format!(
                                "unknown or malformed media condition {} (Media Queries Level 5 §3 forbids <general-enclosed> in author stylesheets)",
                                serde_json::to_string(&raw).unwrap_or_default()
                            )),
                            ..Default::default()
                        },
                    );
                }
                group_start = None;
            }
        }
        prev = Some(c);
    }
    matched()
}

#[cfg(test)]
mod equivalence_tests {
    use regex::Regex;

    use super::*;
    use crate::equivalence::for_each_string;

    #[test]
    fn negative_boundary_is_the_regular_expression() {
        let ws = r"[\t\n\x0B\x0C\r \x{A0}\x{1680}\x{2000}-\x{200A}\x{2028}\x{2029}\x{202F}\x{205F}\x{3000}\x{FEFF}]";
        let re = Regex::new(&format!(r"(?:^|[,)]){ws}*-{ws}*[0-9]")).unwrap();
        let alphabet = ["-", "1", ",", ")", "(", " ", "\n", "\u{FEFF}", "\u{85}", "e", "\u{661}"];
        for_each_string(&alphabet, 6, &mut |s| {
            assert_eq!(has_negative_at_source_size_boundary(s), re.is_match(s), "{s:?}");
        });
        // Every character of JS `\s` between the boundary, the hyphen and the digit.
        let white_space = [
            "\t", "\n", "\u{B}", "\u{C}", "\r", " ", "\u{A0}", "\u{1680}", "\u{2000}", "\u{2005}", "\u{200A}",
            "\u{2028}", "\u{2029}", "\u{202F}", "\u{205F}", "\u{3000}", "\u{FEFF}", "\u{85}", "\u{180E}", "-", "1",
            ",",
        ];
        for_each_string(&white_space, 4, &mut |s| {
            assert_eq!(has_negative_at_source_size_boundary(s), re.is_match(s), "{s:?}");
        });
    }
}
