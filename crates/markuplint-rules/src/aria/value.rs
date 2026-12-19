//! Ports `packages/@markuplint/ml-spec/src/algorithm/aria/is-valid-aria-value.ts` and the number
//! microsyntaxes of `@markuplint/shared` it reads.
//!
//! The one reader of an ARIA value: the computed ARIA props ([`super::computed_props`]) and the rules
//! (`no-invalid-aria-prop-value` and the others that read a value) call it, so that one value has one
//! answer.

use markuplint_types::spec::types::{ARIAAttributeValue, ARIAProperty};

use crate::aria_check::is_ascii_whitespace;

/// Whether the value of an ARIA attribute is a valid one for its property.
///
/// The value type is that of the property, or the one that the property declares for the role
/// (`conditionalValue`). When the role is not known until it is rendered (`role_unknown`), the value is
/// valid if the type of the property or the type of any role that has its own allows it, as the role that
/// decides is not known.
///
/// An empty value (`""`, the zero-length string) is valid for a property that the role does not require:
/// user agents treat it as the absent attribute. For a required one it is an author error:
///
/// > Authors MAY specify a zero-length string ("") for any supported (but not required) state or property.
///
/// WAI-ARIA defines the value types and says nothing of the case of a value or of the white space around
/// it, and user agents differ on the case (the ACT rule 6a7281, ARIA state or property has valid value,
/// notes so). A keyword (`true/false`, `tristate`, `true/false/undefined`, `token`, the tokens of
/// `token list`) is read as the browsers read it: ASCII case-insensitively (`WebKit`; Gecko compares the case
/// too) and not trimmed, as neither engine trims it (`isAriaTrue`), so `" true "` is not `true`. An
/// `integer` or a `number` is the whole of the value with ASCII white space around it trimmed (see
/// [`is_valid_aria_value_type`]). Of the value types that the property declares for roles
/// (`conditionalValue`), the first one whose roles include the role is the type.
///
/// - <https://w3c.github.io/aria/#state_property_processing>
/// - <https://w3c.github.io/aria/#propcharacteristic_value>
/// - <https://act-rules.github.io/rules/6a7281>
#[must_use]
pub fn is_valid_aria_value(
    spec: &ARIAProperty,
    value: &str,
    role: Option<&str>,
    role_unknown: bool,
    required: bool,
) -> bool {
    // The zero-length string; white space is a value, which is not a keyword
    if value.is_empty() {
        return !required;
    }
    if role_unknown {
        return is_valid_aria_value_type(&spec.value, value, &spec.enum_values)
            || spec
                .conditional_value
                .iter()
                .flatten()
                .any(|cond| is_valid_aria_value_type(&cond.value, value, &spec.enum_values));
    }
    let value_type = role
        .and_then(|role| {
            spec.conditional_value
                .iter()
                .flatten()
                .find(|cond| cond.role.iter().any(|name| name == role))
        })
        .map_or(&spec.value, |cond| &cond.value);
    is_valid_aria_value_type(value_type, value, &spec.enum_values)
}

/// Whether a value is a valid one of an ARIA value type, read as [`is_valid_aria_value`] says.
///
/// - `true/false`: `true`, `false`. `tristate`: `true`, `false`, `mixed`, `undefined` (quoted below).
///   `true/false/undefined`: `true`, `false`, `undefined`.
/// - `token`: one of the allowed values; `token list`: a list of them separated by ASCII white space, at
///   least one.
/// - `integer` / `number`: the whole value against the grammar of HTML ([`is_valid_integer`],
///   [`is_valid_floating_point_number`]), as WAI-ARIA defines no syntax of its own.
/// - `ID reference`: one id, which has no ASCII white space; `ID reference list`, `URI`: a value that is not
///   empty.
/// - `string`: any value.
///
/// An empty value is not valid for a type that needs a value; whether the property may be empty is
/// [`is_valid_aria_value`]'s to say. A `token` or `token list` whose list of allowed values is empty (spec
/// data without one) allows no value.
///
/// > Value representing true, false, mixed, or undefined values.
///
/// <https://w3c.github.io/aria/#valuetype_tristate>
#[must_use]
pub fn is_valid_aria_value_type(value_type: &ARIAAttributeValue, value: &str, tokens: &[String]) -> bool {
    let trimmed = trim_ascii_whitespace(value);
    let lower = value.to_ascii_lowercase();
    match value_type {
        ARIAAttributeValue::StringValue => true,
        // One id: an id has no ASCII white space
        ARIAAttributeValue::IdReference => !trimmed.is_empty() && !trimmed.contains(is_ascii_whitespace),
        ARIAAttributeValue::IdReferenceList | ARIAAttributeValue::Uri => !trimmed.is_empty(),
        ARIAAttributeValue::Integer => is_valid_integer(trimmed),
        ARIAAttributeValue::Number => is_valid_floating_point_number(trimmed),
        ARIAAttributeValue::Token => tokens.contains(&lower),
        ARIAAttributeValue::TokenList => {
            let mut list = lower
                .split(is_ascii_whitespace)
                .filter(|token| !token.is_empty())
                .peekable();
            list.peek().is_some() && list.all(|token| tokens.iter().any(|allowed| allowed == token))
        }
        ARIAAttributeValue::TrueFalse => matches!(lower.as_str(), "true" | "false"),
        ARIAAttributeValue::Tristate => matches!(lower.as_str(), "true" | "false" | "mixed" | "undefined"),
        ARIAAttributeValue::TrueFalseUndefined => matches!(lower.as_str(), "true" | "false" | "undefined"),
    }
}

/// The value with the ASCII white space at its start and its end removed (`trimAsciiWhitespace` of
/// `@markuplint/shared`).
///
/// <https://infra.spec.whatwg.org/#strip-leading-and-trailing-ascii-whitespace>
#[must_use]
pub fn trim_ascii_whitespace(value: &str) -> &str {
    value.trim_matches(is_ascii_whitespace)
}

/// Whether the whole of a string is a valid integer (`isValidInteger` of `@markuplint/shared`).
///
/// > A string is a valid integer if it consists of one or more ASCII digits, optionally prefixed with a
/// > U+002D HYPHEN-MINUS character (-).
///
/// <https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#valid-integer>
#[must_use]
pub fn is_valid_integer(value: &str) -> bool {
    let digits = value.strip_prefix('-').unwrap_or(value);
    !digits.is_empty() && digits.bytes().all(|b| b.is_ascii_digit())
}

/// Whether the whole of a string is a valid floating-point number: `5.0`, `05` and `.5` are, `5.` and `+5`
/// are not (`isValidFloatingPointNumber` of `@markuplint/shared`). WAI-ARIA defines no syntax for its
/// `number` value type; the HTML microsyntax stands in for it, as it does for the numbers of HTML
/// attributes.
///
/// > A string is a valid floating-point number if it consists of:
///
/// - <https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#valid-floating-point-number>
/// - <https://w3c.github.io/aria/#valuetype_number>
#[must_use]
pub fn is_valid_floating_point_number(value: &str) -> bool {
    let bytes = value.strip_prefix('-').unwrap_or(value).as_bytes();
    let digits = |from: usize| bytes[from..].iter().take_while(|b| b.is_ascii_digit()).count();
    let int = digits(0);
    let mut end = int;
    if bytes.get(end) == Some(&b'.') {
        let frac = digits(end + 1);
        if frac == 0 {
            return false;
        }
        end += 1 + frac;
    } else if int == 0 {
        return false;
    }
    if matches!(bytes.get(end), Some(b'e' | b'E')) {
        let mut exp = end + 1;
        if matches!(bytes.get(exp), Some(b'+' | b'-')) {
            exp += 1;
        }
        let exp_digits = digits(exp);
        if exp_digits == 0 {
            return false;
        }
        end = exp + exp_digits;
    }
    end == bytes.len()
}

/// The number that a browser reads from a value by the rules for parsing floating-point number values:
/// ASCII white space before it is skipped, and what follows the number is ignored (`" 2 "` and `"2px"` are
/// 2). U+00A0 is not ASCII white space, so `"\u{A0}2"` has no number (`parseFloatingPointNumberValue` of
/// `@markuplint/shared`).
///
/// <https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#rules-for-parsing-floating-point-number-values>
#[must_use]
pub fn parse_floating_point_number_value(value: &str) -> Option<f64> {
    let rest = value.trim_start_matches(is_ascii_whitespace);
    let bytes = rest.as_bytes();
    let digits = |from: usize| bytes[from..].iter().take_while(|b| b.is_ascii_digit()).count();
    let mut end = usize::from(matches!(bytes.first(), Some(b'+' | b'-')));
    let int = digits(end);
    if int > 0 {
        end += int;
        if bytes.get(end) == Some(&b'.') {
            let frac = digits(end + 1);
            if frac > 0 {
                end += 1 + frac;
            }
        }
    } else if bytes.get(end) == Some(&b'.') {
        let frac = digits(end + 1);
        if frac == 0 {
            return None;
        }
        end += 1 + frac;
    } else {
        return None;
    }
    if matches!(bytes.get(end), Some(b'e' | b'E')) {
        let mut exp = end + 1;
        if matches!(bytes.get(exp), Some(b'+' | b'-')) {
            exp += 1;
        }
        let exp_digits = digits(exp);
        if exp_digits > 0 {
            end = exp + exp_digits;
        }
    }
    rest[..end].parse::<f64>().ok().filter(|n| n.is_finite())
}

/// TS `hasText` (`@markuplint/shared`): whether a value holds a character other than ASCII white space. U+00A0,
/// U+FEFF, U+2028 and the other non-ASCII white space are characters, so a value made of them only has text.
///
/// @see <https://infra.spec.whatwg.org/#ascii-whitespace>
#[must_use]
pub fn has_text(value: Option<&str>) -> bool {
    value.is_some_and(|value| !trim_ascii_whitespace(value).is_empty())
}

/// TS `isAriaTrue` (`is-aria-true.ts`): whether a state or property of the true/false type (`aria-hidden`,
/// `aria-busy`, `aria-selected`, …) is `true`, as a browser reads it to decide what the element is: the keyword is
/// compared ASCII case-insensitively, and the value is not trimmed (`" true "` is not `true`). WAI-ARIA defines the
/// keyword only; the engines compare the whole value, `WebKit` ASCII case-insensitively and Gecko case-sensitively, so
/// `TRUE` is taken for `true` with the majority.
///
/// - <https://w3c.github.io/aria/#valuetype_true-false>
/// - <https://github.com/WebKit/WebKit/blob/main/Source/WebCore/accessibility/AccessibilityObject.cpp>
/// - <https://github.com/mozilla-firefox/firefox/blob/main/accessible/base/nsAccUtils.cpp>
#[must_use]
pub fn is_aria_true(value: Option<&str>) -> bool {
    value.is_some_and(|value| value.eq_ignore_ascii_case("true"))
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Expected values from `isValidFloatingPointNumber` and `isValidInteger` of `@markuplint/shared`.
    #[test]
    fn v6_aria_value_number_grammar() {
        for valid in ["5.0", "05", ".5", "1e2", "-1E+2", "0"] {
            assert!(is_valid_floating_point_number(valid), "{valid}");
        }
        for invalid in ["5.", "+5", "", "-", "1e", ".", "1.5.2", " 1"] {
            assert!(!is_valid_floating_point_number(invalid), "{invalid}");
        }
        assert!(is_valid_integer("05"));
        assert!(is_valid_integer("-3"));
        assert!(!is_valid_integer("5.0"));
        assert!(!is_valid_integer("+3"));
        assert_eq!(parse_floating_point_number_value(" 2px"), Some(2.0));
        assert_eq!(parse_floating_point_number_value("\u{A0}2"), None);
        assert_eq!(parse_floating_point_number_value("1."), Some(1.0));
        assert_eq!(parse_floating_point_number_value("1e1"), Some(10.0));
    }
}
