//! Port of `packages/@markuplint/types/src/w3c/check-connection-allowlist.ts`.

use std::collections::HashMap;
use std::rc::Rc;

use crate::check::types::{CheckResult, Expect, ExpectType, Reason, UnmatchedOpts, matched};
use crate::rfc::structured_field::{BareItemType, ListMember, parse_structured_field_list};
use crate::token::Token;

/// > value’s length is less than or equal to 4096.
///
/// A length in the Infra sense: UTF-16 code units, as `String#length` counts.
///
/// @see <https://w3c.github.io/connection-allowlists/#embedded-enforcement-checking>
const CONNECTION_ALLOWLIST_MAX_LENGTH: usize = 4096;

/// The Parameters that a browser reads, each only when its value is a Token.
const TOKEN_PARAMETERS: &[&str] = &["report-to", "redirects", "webrtc"];

fn expects(value: &str) -> Vec<Expect> {
    vec![Expect {
        type_: ExpectType::Common,
        value: value.to_owned(),
    }]
}

fn unexpected(token: &Token, expected: &str) -> CheckResult {
    token.unmatched_result(
        Some(Reason::UnexpectedToken),
        UnmatchedOpts {
            expects: Some(expects(expected)),
            ..Default::default()
        },
    )
}

/// TS `checkConnectionAllowlist`: the `connectionallowlist` attribute of `iframe` (Connection
/// Allowlists, a Community Group report of the WICG). The attribute takes the grammar of the
/// `Connection-Allowlist` header, which the section names:
///
/// > a structured header list of inner lists
///
/// that is, a Structured Field List whose members are Inner Lists, each item of which is a URL
/// pattern written as a String, or the Token `response-origin`:
///
/// > The inner list can contain either URL Patterns serialized as strings, or the token
/// > response-origin which represents a pattern matching the response’s URL’s origin.
///
/// A browser ignores what does not fit ("Unexpected values will be ignored."), which says what a
/// browser does, not that such a value is valid: an unquoted URL pattern is a Token and is dropped,
/// leaving an allowlist the author did not write, so it is reported. A browser reads the first
/// member only, but as the grammar is a list of inner lists, each member must be an Inner List.
///
/// Parameters other than `report-to`, `redirects` and `webrtc` are not checked; those three are
/// read only when their value is a Token, so another value leaves the setting the author wrote
/// unapplied and is reported. A key written twice takes its last value (RFC 9651), so only that one
/// is checked. Nor is the syntax of a URL pattern.
///
/// > value is not the empty string.
///
/// > value can be parsed as a structured header list whose first item is an inner list.
///
/// @see <https://w3c.github.io/connection-allowlists/#connection-allowlist-attribute>
/// @see <https://w3c.github.io/connection-allowlists/#headers>
/// @see <https://w3c.github.io/connection-allowlists/#parsing>
/// @see <https://w3c.github.io/connection-allowlists/#embedded-enforcement-checking>
#[must_use]
pub fn check_connection_allowlist(value: &str) -> CheckResult {
    let original: Rc<str> = Rc::from(value);
    let whole = || Token::new(value, 0, Rc::clone(&original), &[]);

    if value.is_empty() {
        return whole().unmatched_result(Some(Reason::EmptyToken), UnmatchedOpts::default());
    }

    if value.encode_utf16().count() > CONNECTION_ALLOWLIST_MAX_LENGTH {
        return whole().unmatched_result(
            Some(Reason::OutOfRange),
            UnmatchedOpts {
                expects: Some(expects(&format!(
                    "{CONNECTION_ALLOWLIST_MAX_LENGTH} or fewer characters"
                ))),
                ..Default::default()
            },
        );
    }

    let members = match parse_structured_field_list(value) {
        Ok(members) => members,
        Err(unmatched) => return *unmatched,
    };

    if members.is_empty() {
        return Token::new("", 0, Rc::clone(&original), &[]).unmatched_result(
            Some(Reason::MissingToken),
            UnmatchedOpts {
                expects: Some(expects("an inner list")),
                ..Default::default()
            },
        );
    }

    for member in &members {
        let ListMember::InnerList { items, parameters, .. } = member else {
            return unexpected(member.token(), "an inner list");
        };
        for item in items {
            if item.type_ == BareItemType::String
                || (item.type_ == BareItemType::Token && item.token.value == "response-origin")
            {
                continue;
            }
            return unexpected(&item.token, "a URL pattern string or response-origin");
        }
        // > If parameters already contains a key param_key (comparing character for character),
        // > overwrite its value with param_value.
        // @see https://www.rfc-editor.org/rfc/rfc9651#name-parsing-parameters
        let mut last_values: Vec<&str> = Vec::new();
        let mut by_key = HashMap::new();
        for parameter in parameters {
            if by_key.insert(parameter.key.as_str(), parameter).is_none() {
                last_values.push(parameter.key.as_str());
            }
        }
        // In the order of the first occurrence of each key, as a JS `Map` keeps it
        for key in last_values {
            let parameter = by_key[key];
            if TOKEN_PARAMETERS.contains(&key) && parameter.type_ != BareItemType::Token {
                return unexpected(&parameter.token, "a token");
            }
        }
    }

    matched()
}
