//! Port of `packages/@markuplint/types/src/w3c/check-content-security-policy.ts`.
//!
//! Every value that reaches the grammar checks of the `<meta>` policy is ASCII white space (TAB,
//! LF, FF, CR, SPACE) and printable ASCII (the first check rejects anything else), so JS `\s`,
//! `trim()` and `toLowerCase()` act on those and ASCII letters only, and the matchers see the
//! input that the regular expressions of TS see.

use std::rc::Rc;

use crate::check::types::{CheckResult, Expect, ExpectType, Reason, UnmatchedOpts, matched};
use crate::token::Token;

/// Fetch Directives — value grammar is a `serialized-source-list`.
///
/// @see <https://www.w3.org/TR/CSP3/#directives-fetch>
const FETCH_DIRECTIVES: &[&str] = &[
    "child-src",
    "connect-src",
    "default-src",
    "font-src",
    "frame-src",
    "img-src",
    "manifest-src",
    "media-src",
    "object-src",
    "script-src",
    "script-src-attr",
    "script-src-elem",
    "style-src",
    "style-src-attr",
    "style-src-elem",
    "worker-src",
];

/// Directives whose value is also a `serialized-source-list`, besides the fetch directives.
///
/// @see <https://www.w3.org/TR/CSP3/#framework-directive-source-list>
const OTHER_SOURCE_LIST_DIRECTIVES: &[&str] = &["base-uri", "form-action", "frame-ancestors"];

/// Directives that carry no value at all.
///
/// @see <https://www.w3.org/TR/upgrade-insecure-requests/#delivery>
const NO_VALUE_DIRECTIVES: &[&str] = &["upgrade-insecure-requests"];

/// Directives recognized by name, whose value grammar is not validated (accepts anything,
/// including empty).
const UNVALIDATED_VALUE_DIRECTIVES: &[&str] = &["report-uri", "report-to", "webrtc"];

/// The remaining registered directives, each with a checker of its own (`sandbox`, which a
/// `<meta>` policy must not contain, has none).
///
/// @see <https://www.w3.org/TR/trusted-types/#require-trusted-types-for-csp-directive>
/// @see <https://www.w3.org/TR/trusted-types/#trusted-types-csp-directive>
const OTHER_KNOWN_DIRECTIVES: &[&str] = &["sandbox", "require-trusted-types-for", "trusted-types"];

/// Directives that the `content` of a `<meta>` CSP must not contain. The pragma removes them
/// before it enforces the policy, and the authoring requirement names them:
///
/// > For meta elements with an http-equiv attribute in the Content security policy state, the
/// > content attribute must have a value consisting of a valid Content Security Policy, but must
/// > not contain any report-uri, frame-ancestors, or sandbox directives.
///
/// @see <https://html.spec.whatwg.org/multipage/semantics.html#attr-meta-http-equiv-content-security-policy>
const META_DISALLOWED_DIRECTIVES: &[&str] = &["report-uri", "frame-ancestors", "sandbox"];

/// `source-expression` keyword-source alternatives, excluding `'none'`.
///
/// @see <https://www.w3.org/TR/CSP3/#grammardef-source-expression>
const KEYWORD_SOURCES: &[&str] = &[
    "'self'",
    "'unsafe-inline'",
    "'unsafe-eval'",
    "'strict-dynamic'",
    "'unsafe-hashes'",
    "'report-sample'",
    "'unsafe-allow-redirects'",
];

const NONE_SOURCE: &str = "'none'";

const TRUSTED_TYPES_KEYWORDS: &[&str] = &["'allow-duplicates'", "'none'"];

/// `scheme-part ":"`: JS `/^[A-Z][A-Z0-9+.-]*:$/i`, whose classes are ASCII.
fn is_scheme_source(value: &str) -> bool {
    value.strip_suffix(':').is_some_and(is_scheme_part)
}

/// `ALPHA *( ALPHA / DIGIT / "+" / "-" / "." )`.
fn is_scheme_part(value: &str) -> bool {
    let bytes = value.as_bytes();
    bytes.first().is_some_and(u8::is_ascii_alphabetic)
        && bytes
            .iter()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'+' | b'.' | b'-'))
}

/// `[ scheme-part "://" ] host-part [ port-part ] [ path-part ]`, JS
/// `/^(?:[A-Z][A-Z0-9+.-]*:\/\/)?(?:\*|(?:\*\.)?[A-Z0-9-]+(?:\.[A-Z0-9-]+)*)(?::(?:\d+|\*))?(?:\/\S*)?$/i`.
///
/// `\S` is a character that is not JS white space.
fn is_host_source(value: &str) -> bool {
    // `://` cannot occur inside a scheme part, so there is at most one way to read a scheme.
    value
        .split_once("://")
        .is_some_and(|(scheme, rest)| is_scheme_part(scheme) && is_host_port_path(rest))
        || is_host_port_path(value)
}

/// `host-part [ port-part ] [ path-part ]`.
fn is_host_port_path(value: &str) -> bool {
    match value.strip_prefix('*') {
        // `"*"` alone, or `"*."` before the labels
        Some(rest) => is_port_path(rest) || rest.strip_prefix('.').is_some_and(is_labels_port_path),
        None => is_labels_port_path(value),
    }
}

/// `label *( "." label ) [ port-part ] [ path-part ]`, a `label` being `1*( ALPHA / DIGIT / "-" )`.
fn is_labels_port_path(value: &str) -> bool {
    // A shorter run would leave a label character where the port or the path has to start.
    let end = value
        .find(|c: char| !(c.is_ascii_alphanumeric() || matches!(c, '-' | '.')))
        .unwrap_or(value.len());
    value[..end].split('.').all(|label| !label.is_empty()) && is_port_path(&value[end..])
}

/// `[ ":" ( 1*DIGIT / "*" ) ] [ "/" *non-white-space ]`.
fn is_port_path(value: &str) -> bool {
    let rest = if let Some(port) = value.strip_prefix(':') {
        if let Some(rest) = port.strip_prefix('*') {
            rest
        } else {
            let digits = port.bytes().take_while(u8::is_ascii_digit).count();
            if digits == 0 {
                return false;
            }
            &port[digits..]
        }
    } else {
        value
    };
    rest.is_empty()
        || rest
            .strip_prefix('/')
            .is_some_and(|path| !path.contains(crate::js_string::is_white_space))
}

/// `"'nonce-" base64-value "'"`.
fn is_nonce_source(value: &str) -> bool {
    value
        .strip_prefix("'nonce-")
        .and_then(|rest| rest.strip_suffix('\''))
        .is_some_and(is_base64_value)
}

/// `"'" hash-algorithm "-" base64-value "'"`.
fn is_hash_source(value: &str) -> bool {
    value
        .strip_prefix("'sha")
        .and_then(|rest| {
            ["256-", "384-", "512-"]
                .iter()
                .find_map(|algorithm| rest.strip_prefix(algorithm))
        })
        .and_then(|rest| rest.strip_suffix('\''))
        .is_some_and(is_base64_value)
}

/// `[A-Za-z0-9_+/-]+={0,2}`: URL-safe base64 characters and at most two padding characters.
fn is_base64_value(value: &str) -> bool {
    let body = value
        .strip_suffix("==")
        .or_else(|| value.strip_suffix('='))
        .unwrap_or(value);
    !body.is_empty()
        && body
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'_' | b'+' | b'/' | b'-'))
}

/// `trusted-types-policy-name` charset.
///
/// @see <https://www.w3.org/TR/trusted-types/#tt-policy-name>
fn is_trusted_types_policy_name(value: &str) -> bool {
    !value.is_empty()
        && value
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b"_-#=/@.%".contains(&b))
}

/// @see <https://www.w3.org/TR/CSP3/#grammardef-directive-name>
fn is_directive_name(value: &str) -> bool {
    !value.is_empty() && value.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-')
}

fn is_known_directive(name: &str) -> bool {
    [
        FETCH_DIRECTIVES,
        OTHER_SOURCE_LIST_DIRECTIVES,
        NO_VALUE_DIRECTIVES,
        UNVALIDATED_VALUE_DIRECTIVES,
        OTHER_KNOWN_DIRECTIVES,
    ]
    .iter()
    .any(|set| set.contains(&name))
}

/// A serialized CSP is ASCII white space and printable ASCII only:
///
/// > directive-value      = *( required-ascii-whitespace / ( %x21-%x2B / %x2D-%x3A / %x3C-%x7E ) )
///
/// > required-ascii-whitespace = 1*( %x09 / %x0A / %x0C / %x0D / %x20 )
///
/// The delimiter `;` and the `,` that a value must not hold fall inside `%x20-7E` too. A vertical
/// tab is not white space here, though JS `\s` would take it.
///
/// @see <https://www.w3.org/TR/CSP3/#framework-directives>
/// @see <https://www.w3.org/TR/CSP3/#framework-infrastructure>
fn is_policy_char(c: char) -> bool {
    matches!(c, '\t' | '\n' | '\x0C' | '\r' | '\u{20}'..='\u{7E}')
}

/// JS `\s` over a value of ASCII white space and printable ASCII.
fn is_space(c: char) -> bool {
    matches!(c, '\t' | '\n' | '\x0C' | '\r' | ' ')
}

/// A piece of the value and its byte offset in it.
#[derive(Clone, Copy)]
struct Piece<'a> {
    value: &'a str,
    offset: usize,
}

impl<'a> Piece<'a> {
    fn sub(self, start: usize, end: usize) -> Self {
        Piece {
            value: &self.value[start..end],
            offset: self.offset + start,
        }
    }

    /// TS `splitToken`: every occurrence of `delimiter`.
    fn split(self, delimiter: char) -> impl Iterator<Item = Piece<'a>> {
        let mut start = 0;
        self.value.split(delimiter).map(move |part| {
            let piece = Piece {
                value: part,
                offset: self.offset + start,
            };
            start += part.len() + delimiter.len_utf8();
            piece
        })
    }

    /// TS `splitTokenByWhitespace`: the non-empty pieces between whitespace runs.
    fn split_whitespace(self) -> Vec<Piece<'a>> {
        let mut start = 0;
        self.value
            .split(is_space)
            .filter_map(|part| {
                let piece = Piece {
                    value: part,
                    offset: self.offset + start,
                };
                // Every white space character is one byte
                start += part.len() + 1;
                (!part.is_empty()).then_some(piece)
            })
            .collect()
    }

    /// TS `trimToken`.
    fn trim(self) -> Self {
        let leading = self.value.len() - self.value.trim_start_matches(is_space).len();
        Piece {
            value: self.value.trim_matches(is_space),
            offset: self.offset + leading,
        }
    }

    fn unmatched(self, original: &Rc<str>, reason: Reason, opts: UnmatchedOpts) -> CheckResult {
        Token::new(self.value, self.offset, Rc::clone(original), &[]).unmatched_result(Some(reason), opts)
    }
}

fn expects(type_: ExpectType, value: &str) -> Vec<Expect> {
    vec![Expect {
        type_,
        value: value.to_owned(),
    }]
}

/// Validates the `content` attribute value of `<meta http-equiv="content-security-policy">` as
/// HTML requires it: one policy that matches the Content Security Policy Level 3
/// `serialized-policy` grammar, without the `report-uri`, `frame-ancestors` and `sandbox`
/// directives ([`META_DISALLOWED_DIRECTIVES`]).
///
/// Narrower than the grammar, an empty value, a leading `;` and white space around the policy and
/// its directives are accepted: the parse trims them and applies the policy as written.
///
/// Directive-value grammars are enforced for the source-list directives (the fetch directives,
/// `base-uri`, `form-action`), `require-trusted-types-for`, `trusted-types` and
/// `upgrade-insecure-requests`; `report-to` / `webrtc` are recognized by name but their values are
/// not validated.
///
/// @see <https://html.spec.whatwg.org/multipage/semantics.html#attr-meta-http-equiv-content-security-policy>
/// @see <https://www.w3.org/TR/CSP3/#framework-policy>
/// @see <https://www.w3.org/TR/CSP3/#framework-directives>
/// @see <https://www.w3.org/TR/CSP3/#meta-element>
#[must_use]
pub fn check_content_security_policy(value: &str) -> CheckResult {
    let original: Rc<str> = Rc::from(value);

    // A non-ASCII authority (an IDN host written as Unicode) fails here first. TS reports the
    // UTF-16 code unit; a character outside the BMP is reported here as the whole character.
    if let Some((index, c)) = value.char_indices().find(|&(_, c)| !is_policy_char(c)) {
        let root = Piece { value, offset: 0 };
        return root.sub(index, index + c.len_utf8()).unmatched(
            &original,
            Reason::SyntaxError,
            UnmatchedOpts {
                expects: Some(expects(ExpectType::Format, "ASCII-only Content Security Policy")),
                ..Default::default()
            },
        );
    }

    let root = Piece { value, offset: 0 };
    // The pragma parses the value as one serialized CSP, not a list of them: a `,` is not a
    // delimiter, and `directive-value` excludes it.
    //
    // > Let policy be the result of executing Content Security Policy's parse a serialized
    // > Content Security Policy algorithm on the meta element's content attribute's value, with a
    // > source of "meta", and a disposition of "enforce".
    if let Some(index) = value.find(',') {
        return root
            .sub(index, index + 1)
            .unmatched(&original, Reason::UnexpectedComma, UnmatchedOpts::default());
    }

    check_serialized_policy(root, &original)
}

fn check_serialized_policy(policy: Piece<'_>, original: &Rc<str>) -> CheckResult {
    for raw_directive in policy.split(';') {
        let directive = raw_directive.trim();
        // OWS-only segments are permitted: a trailing ";", an empty policy, and the separator
        // between adjacent directives.
        if directive.value.is_empty() {
            continue;
        }

        let space_index = directive.value.find(is_space);
        let name_piece = match space_index {
            None => directive,
            Some(i) => directive.sub(0, i),
        };
        let name = name_piece.value.to_ascii_lowercase();
        let value_piece = match space_index {
            None => directive.sub(directive.value.len(), directive.value.len()),
            Some(i) => directive.sub(i + 1, directive.value.len()).trim(),
        };

        if !is_directive_name(name_piece.value) {
            return name_piece.unmatched(
                original,
                Reason::UnexpectedToken,
                UnmatchedOpts {
                    expects: Some(expects(ExpectType::Format, "directive-name")),
                    part_name: Some("directive-name".to_owned()),
                    ..Default::default()
                },
            );
        }

        if !is_known_directive(&name) {
            return name_piece.unmatched(
                original,
                Reason::DoesntExistInEnum,
                UnmatchedOpts {
                    expects: Some(expects(ExpectType::Common, "registered CSP directive name")),
                    part_name: Some("directive-name".to_owned()),
                    ..Default::default()
                },
            );
        }

        if META_DISALLOWED_DIRECTIVES.contains(&name.as_str()) {
            return name_piece.unmatched(
                original,
                Reason::DoesntExistInEnum,
                UnmatchedOpts {
                    expects: Some(expects(
                        ExpectType::Common,
                        "a directive other than report-uri, frame-ancestors and sandbox",
                    )),
                    part_name: Some("directive-name".to_owned()),
                    ..Default::default()
                },
            );
        }

        let result = check_directive_value(&name, value_piece, original);
        if !result.is_matched() {
            return result;
        }
    }
    matched()
}

fn check_directive_value(name: &str, value: Piece<'_>, original: &Rc<str>) -> CheckResult {
    if FETCH_DIRECTIVES.contains(&name) || OTHER_SOURCE_LIST_DIRECTIVES.contains(&name) {
        return check_source_list(value, original);
    }
    match name {
        "require-trusted-types-for" => return check_require_trusted_types_for(value, original),
        "trusted-types" => return check_trusted_types(value, original),
        _ => {}
    }
    if NO_VALUE_DIRECTIVES.contains(&name) && !value.value.is_empty() {
        return value.unmatched(
            original,
            Reason::ExtraToken,
            UnmatchedOpts {
                extra: Some(Expect {
                    type_: ExpectType::Common,
                    value: "directive-value".to_owned(),
                }),
                part_name: Some(name.to_owned()),
                ..Default::default()
            },
        );
    }
    // report-uri / report-to / webrtc: accept anything.
    matched()
}

/// `serialized-source-list = (source-expression *(RWS source-expression)) / "'none'"`.
fn check_source_list(value: Piece<'_>, original: &Rc<str>) -> CheckResult {
    if value.value.is_empty() {
        return matched();
    }
    let tokens = value.split_whitespace();

    // `'none'` is only valid as the sole item of the list.
    if tokens.len() > 1
        && let Some(none) = tokens.iter().find(|t| t.value.eq_ignore_ascii_case(NONE_SOURCE))
    {
        return none.unmatched(
            original,
            Reason::IllegalCombination,
            UnmatchedOpts {
                expects: Some(expects(ExpectType::Format, "source-expression")),
                part_name: Some("source-list".to_owned()),
                ..Default::default()
            },
        );
    }

    for token in tokens {
        let lower = token.value.to_ascii_lowercase();
        if lower == NONE_SOURCE
            || token.value == "*"
            || KEYWORD_SOURCES.contains(&lower.as_str())
            || is_nonce_source(token.value)
            || is_hash_source(token.value)
            || is_scheme_source(token.value)
            || is_host_source(token.value)
        {
            continue;
        }
        return token.unmatched(
            original,
            Reason::UnexpectedToken,
            UnmatchedOpts {
                expects: Some(expects(ExpectType::Format, "source-expression")),
                part_name: Some("source-expression".to_owned()),
                ..Default::default()
            },
        );
    }
    matched()
}

fn check_require_trusted_types_for(value: Piece<'_>, original: &Rc<str>) -> CheckResult {
    let tokens = value.split_whitespace();
    let opts = || UnmatchedOpts {
        expects: Some(expects(ExpectType::Const, "'script'")),
        part_name: Some("require-trusted-types-for".to_owned()),
        ..Default::default()
    };
    if tokens.is_empty() {
        return value.unmatched(original, Reason::MissingToken, opts());
    }
    for token in tokens {
        if !token.value.eq_ignore_ascii_case("'script'") {
            return token.unmatched(original, Reason::DoesntExistInEnum, opts());
        }
    }
    matched()
}

fn check_trusted_types(value: Piece<'_>, original: &Rc<str>) -> CheckResult {
    if value.value.is_empty() {
        return matched();
    }
    for token in value.split_whitespace() {
        if token.value == "*"
            || TRUSTED_TYPES_KEYWORDS.contains(&token.value.to_ascii_lowercase().as_str())
            || is_trusted_types_policy_name(token.value)
        {
            continue;
        }
        return token.unmatched(
            original,
            Reason::UnexpectedToken,
            UnmatchedOpts {
                expects: Some(expects(ExpectType::Format, "trusted-types-value")),
                part_name: Some("trusted-types".to_owned()),
                ..Default::default()
            },
        );
    }
    matched()
}

/// > value’s length is less than or equal to 4096.
///
/// @see <https://w3c.github.io/webappsec-cspee/#csp-attribute>
const REQUIRED_CSP_MAX_LENGTH: usize = 4096;

/// Directives that a `csp` attribute must not contain:
///
/// > The result of parsing value as "enforce" has a directive set that does not contain any of the
/// > following directives: report-uri report-to
///
/// @see <https://w3c.github.io/webappsec-cspee/#csp-attribute>
const REQUIRED_CSP_DISALLOWED_DIRECTIVES: &[&str] = &["report-uri", "report-to"];

/// `optional-ascii-whitespace` without CR and LF, which [`check_required_csp`] reports first.
fn is_required_csp_whitespace(c: u8) -> bool {
    matches!(c, b'\t' | b'\x0C' | b' ')
}

/// `directive-name = 1*( ALPHA / DIGIT / "-" )`
fn is_directive_name_char(c: u8) -> bool {
    c.is_ascii_alphanumeric() || c == b'-'
}

/// `%x21-%x2B / %x2D-%x3A / %x3C-%x7E`: printable ASCII but `,` and `;`.
fn is_directive_value_char(c: u8) -> bool {
    matches!(c, 0x21..=0x2B | 0x2D..=0x3A | 0x3C..=0x7E)
}

/// TS `checkSerializedPolicyGrammar`: matches `value` against the `serialized-policy` grammar
/// exactly, with `whitespace` as its white space, and returns the first mismatch:
///
/// > serialized-policy = serialized-directive *( optional-ascii-whitespace ";" [ optional-ascii-whitespace serialized-directive ] )
///
/// > serialized-directive = directive-name [ required-ascii-whitespace directive-value ]
///
/// So the value starts with a directive name (no white space, no `;` before it), `a; ;b` and a
/// final `;` match, and white space after the final `;` does not. A directive whose name is in
/// `disallowed` is reported as well, expecting `disallowed_expects`.
///
/// @see <https://www.w3.org/TR/CSP3/#framework-policy>
/// @see <https://www.w3.org/TR/CSP3/#framework-directives>
fn check_serialized_policy_grammar(
    value: &str,
    whitespace: fn(u8) -> bool,
    disallowed: &[&str],
    disallowed_expects: &str,
) -> Option<CheckResult> {
    let original: Rc<str> = Rc::from(value);
    let root = Piece { value, offset: 0 };
    let bytes = value.as_bytes();
    let len = bytes.len();
    let at = |start: usize, end: usize, reason: Reason, part_name: Option<&str>| {
        root.sub(start, end).unmatched(
            &original,
            reason,
            UnmatchedOpts {
                part_name: part_name.map(str::to_owned),
                ..Default::default()
            },
        )
    };
    // The one character at `i` (a whole code point)
    let char_end = |i: usize| i + value[i..].chars().next().map_or(1, char::len_utf8);
    let skip_whitespace = |from: usize| {
        let mut i = from;
        while i < len && whitespace(bytes[i]) {
            i += 1;
        }
        i
    };

    if value.is_empty() {
        return Some(at(0, 0, Reason::EmptyToken, None));
    }

    let mut i = 0;
    loop {
        // A serialized directive starts at `i`
        let first = bytes[i];
        if !is_directive_name_char(first) {
            return Some(if whitespace(first) {
                at(i, skip_whitespace(i), Reason::UnexpectedSpace, None)
            } else if first == b';' {
                at(i, i + 1, Reason::MissingToken, Some("directive-name"))
            } else if first == b',' {
                at(i, i + 1, Reason::UnexpectedComma, None)
            } else {
                at(i, char_end(i), Reason::UnexpectedToken, Some("directive-name"))
            });
        }

        let name_start = i;
        while i < len && is_directive_name_char(bytes[i]) {
            i += 1;
        }
        if disallowed.contains(&value[name_start..i].to_ascii_lowercase().as_str()) {
            return Some(root.sub(name_start, i).unmatched(
                &original,
                Reason::DoesntExistInEnum,
                UnmatchedOpts {
                    part_name: Some("directive-name".to_owned()),
                    expects: Some(expects(ExpectType::Common, disallowed_expects)),
                    ..Default::default()
                },
            ));
        }

        if i < len && bytes[i] != b';' {
            if !whitespace(bytes[i]) {
                return Some(if bytes[i] == b',' {
                    at(i, i + 1, Reason::UnexpectedComma, None)
                } else {
                    at(i, char_end(i), Reason::UnexpectedToken, Some("directive-name"))
                });
            }

            // `required-ascii-whitespace directive-value`, up to the next `;`
            while i < len && bytes[i] != b';' {
                let c = bytes[i];
                if c == b',' {
                    return Some(at(i, i + 1, Reason::UnexpectedComma, None));
                }
                if !whitespace(c) && !is_directive_value_char(c) {
                    return Some(at(i, char_end(i), Reason::UnexpectedToken, None));
                }
                i += 1;
            }
        }

        if i == len {
            return None;
        }

        // `optional-ascii-whitespace ";" [ optional-ascii-whitespace serialized-directive ]`, repeated
        loop {
            let after_semicolon = i + 1;
            i = skip_whitespace(after_semicolon);
            if i == len {
                return (i != after_semicolon).then(|| at(after_semicolon, i, Reason::UnexpectedSpace, None));
            }
            if bytes[i] != b';' {
                break;
            }
        }
    }
}

/// TS `checkRequiredCSP`: the `csp` attribute of `iframe` (CSP: Embedded Enforcement), the value
/// that becomes the required CSP of the nested navigable:
///
/// > A string (value) is a valid attribute value for a given element (element)'s csp attribute if
/// > all of the following statements are true:
///
/// It checks that the value is not empty, is at most 4096 characters long, matches the
/// `serialized-policy` grammar of CSP3 exactly, and holds no `report-uri` / `report-to` directive.
/// That grammar only: the section calls `not-a-directive https://whatever.not-a-tld` valid,
///
/// > even though it doesn’t express a meaningful policy in order to remain forward-compatible with
/// > future CSP syntax.
///
/// so neither the directive names nor the value grammars of each directive are checked.
///
/// CR and LF are reported although the grammar counts them as white space: the section gives
/// `script-src *\nInjected-Header: XSS!` as a value that does not match, the value is sent as the
/// `Sec-Required-CSP` request header, and Chromium, the only implementation, drops a value that
/// contains either. FF stays white space, as in the grammar and in Chromium. The grammar is
/// followed where Chromium is looser: leading white space, a leading `;` and white space after the
/// last `;` are reported.
///
/// @see <https://w3c.github.io/webappsec-cspee/#csp-attribute>
/// @see <https://www.w3.org/TR/CSP3/#framework-policy>
#[must_use]
pub fn check_required_csp(value: &str) -> CheckResult {
    let original: Rc<str> = Rc::from(value);
    let root = Piece { value, offset: 0 };
    // The length of TS is in UTF-16 code units
    if value.encode_utf16().count() > REQUIRED_CSP_MAX_LENGTH {
        return root.unmatched(
            &original,
            Reason::OutOfRange,
            UnmatchedOpts {
                expects: Some(expects(
                    ExpectType::Common,
                    &format!("{REQUIRED_CSP_MAX_LENGTH} or fewer characters"),
                )),
                ..Default::default()
            },
        );
    }

    if let Some(index) = value.find(['\n', '\r']) {
        return root
            .sub(index, index + 1)
            .unmatched(&original, Reason::UnexpectedNewline, UnmatchedOpts::default());
    }

    check_serialized_policy_grammar(
        value,
        is_required_csp_whitespace,
        REQUIRED_CSP_DISALLOWED_DIRECTIVES,
        "a directive other than report-uri and report-to",
    )
    .unwrap_or_else(matched)
}

#[cfg(test)]
mod equivalence_tests {
    use regex::Regex;

    use super::*;
    use crate::equivalence::for_each_string;

    /// The characters of JS `\s`, as a class body.
    const WS: &str = r"\t\n\x0B\x0C\r \x{A0}\x{1680}\x{2000}-\x{200A}\x{2028}\x{2029}\x{202F}\x{205F}\x{3000}\x{FEFF}";

    #[test]
    fn source_expressions_are_the_regular_expressions() {
        // JS `\d`, `\w` and the `i` flag are ASCII, so the references spell the classes out.
        let scheme = Regex::new(r"^[A-Za-z][A-Za-z0-9+.-]*:$").unwrap();
        let host = Regex::new(&format!(
            r"^(?:[A-Za-z][A-Za-z0-9+.-]*://)?(?:\*|(?:\*\.)?[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*)(?::(?:[0-9]+|\*))?(?:/[^{WS}]*)?$"
        ))
        .unwrap();
        let alphabet = [
            "a", "Z", "0", "-", ".", "*", ":", "/", "://", " ", "\t", "+", "_", "\u{FEFF}", "\u{85}", "\n",
        ];
        for_each_string(&alphabet, 5, &mut |s| {
            assert_eq!(is_scheme_source(s), scheme.is_match(s), "scheme {s:?}");
            assert_eq!(is_host_source(s), host.is_match(s), "host {s:?}");
        });
    }

    #[test]
    fn nonce_and_hash_sources_are_the_regular_expressions() {
        let nonce = Regex::new(r"^'nonce-[A-Za-z0-9_+/-]+={0,2}'$").unwrap();
        let hash = Regex::new(r"^'sha(?:256|384|512)-[A-Za-z0-9_+/-]+={0,2}'$").unwrap();
        // The characters on both sides of each class of the digest, and padding of every length.
        let digest = [
            "a", "Z", "0", "9", "+", "/", "-", "_", "=", "==", "===", "@", "[", "`", "{", ":", ".", " ",
        ];
        for prefix in [
            "'nonce-", "'sha256-", "'sha384-", "'sha512-", "'sha1-", "'sha-", "'SHA256-", "nonce-",
        ] {
            for_each_string(&digest, 4, &mut |s| {
                for source in [format!("{prefix}{s}'"), format!("{prefix}{s}")] {
                    assert_eq!(is_nonce_source(&source), nonce.is_match(&source), "nonce {source:?}");
                    assert_eq!(is_hash_source(&source), hash.is_match(&source), "hash {source:?}");
                }
            });
        }
        for padding in ["", "=", "==", "==="] {
            assert!(is_nonce_source(&format!("'nonce-a{padding}'")) == (padding.len() <= 2));
            assert!(is_hash_source(&format!("'sha256-a{padding}'")) == (padding.len() <= 2));
        }
        assert!(!is_nonce_source("'nonce-a=b'"));
        assert!(!is_nonce_source("'nonce-='"));
    }
}
