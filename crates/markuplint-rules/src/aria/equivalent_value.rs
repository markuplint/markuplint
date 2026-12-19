//! The comparison of an `aria-*` attribute with its equivalent HTML attribute (TS
//! `wai-aria/checkings/equivalent-value.ts`), which `no-redundant-aria-prop` and `no-contradictory-aria-prop`
//! share, and the eligibility of the equivalent HTML attribute that both read.

use markuplint_types::spec::types::{Attribute, AttributeCondition};
use serde_json::Value;

use super::value::{
    is_valid_floating_point_number, is_valid_integer, parse_floating_point_number_value, trim_ascii_whitespace,
};
use crate::attr_check::{
    AttrCheckContext, AttrEligibility, condition_depends_on_dynamic_attr, resolve_attr_eligibility,
};

/// TS `isSameAsNative`: whether the value of an `aria-*` attribute is the value of its equivalent HTML attribute,
/// compared as the value type of the HTML attribute reads them: a number as a number (`max="10.0"` and
/// `aria-valuemax="10"` are both 10), a Boolean attribute by the ARIA keyword it stands for (ASCII
/// case-insensitively, not trimmed), and any other value as it is written.
///
/// > when HTML elements use both aria-* attributes and their host language (HTML) equivalents, user agents MUST
/// > ignore the WAI-ARIA attributes – the native HTML attributes with the same implicit ARIA semantics take precedence.
///
/// - <https://www.w3.org/TR/html-aria/#docconformance-attr>
/// - <https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#rules-for-parsing-floating-point-number-values>
#[must_use]
#[allow(clippy::float_cmp)] // JS `===` of two numbers, which the comparison of the values is
pub(crate) fn is_same_as_native(
    aria_value: &str,
    native_value: Option<&str>,
    native_type: Option<&Value>,
    native_name: &str,
    equivalent_value: Option<&str>,
) -> bool {
    if let Some(equivalent) = equivalent_value {
        return aria_value.to_ascii_lowercase() == equivalent;
    }
    let Some(native_value) = native_value else {
        return false;
    };
    // An ARIA number is the whole of the value with ASCII white space around it trimmed (`isValidAriaValueType`)
    let aria = trim_ascii_whitespace(aria_value);
    match native_type.and_then(number_kind) {
        Some(NumberKind::Integer) => parse_integer_value(native_value, native_type, native_name)
            .is_some_and(|native| is_valid_integer(aria) && aria.parse::<f64>().is_ok_and(|aria| aria == native)),
        Some(NumberKind::Float) => parse_floating_point_number_value(native_value).is_some_and(|native| {
            is_valid_floating_point_number(aria) && aria.parse::<f64>().is_ok_and(|aria| aria == native)
        }),
        None => aria_value == native_value,
    }
}

enum NumberKind {
    Integer,
    Float,
}

fn number_kind(attr_type: &Value) -> Option<NumberKind> {
    match attr_type {
        Value::String(name) if name == "Int" || name == "Uint" => Some(NumberKind::Integer),
        Value::String(name) if name == "Number" => Some(NumberKind::Float),
        Value::Object(object) => match object.get("type").and_then(Value::as_str) {
            Some("integer") => Some(NumberKind::Integer),
            Some("float") => Some(NumberKind::Float),
            _ => None,
        },
        _ => None,
    }
}

/// TS `parseIntegerValue`: the integer that a browser reads from a value of the integer type: the rules for parsing
/// integers (a sign allowed) or non-negative integers, then the upper bound of the type, as the browser normalizes
/// `colspan` (0 is 1, and more than 1000 is 1000) and `rowspan` (more than 65534 is 65534).
///
/// @see <https://html.spec.whatwg.org/multipage/tables.html#attr-tdth-colspan>
fn parse_integer_value(value: &str, attr_type: Option<&Value>, name: &str) -> Option<f64> {
    let lte = attr_type
        .and_then(Value::as_object)
        .and_then(|object| object.get("lte"))
        .and_then(Value::as_f64);
    let signed = attr_type.and_then(Value::as_str) == Some("Int");
    let rest = value.trim_start_matches(['\t', '\n', '\u{c}', '\r', ' ']);
    let (negative, digits) = match rest.as_bytes().first() {
        Some(b'-') if signed => (true, &rest[1..]),
        Some(b'+') => (false, &rest[1..]),
        _ => (false, rest),
    };
    let digits: String = digits.chars().take_while(char::is_ascii_digit).collect();
    if digits.is_empty() {
        return None;
    }
    let mut n: f64 = digits.parse().ok()?;
    if negative {
        if !signed {
            return None;
        }
        n = -n;
    }
    if name == "colspan" && n == 0.0 {
        n = 1.0;
    }
    if let Some(lte) = lte
        && n > lte
    {
        n = lte;
    }
    Some(n)
}

/// TS `resolveAttrEligibility` of the equivalent HTML attribute, as the two rules read it: `None` when the
/// attribute does not apply to the element (an unknown name, a condition that does not hold, or one that the
/// markup does not decide, `condition-unknown`), else the value type of the attribute (`noUse` still applies: a
/// forbidden native attribute can still be implicit).
pub(crate) fn native_attr_type(name: &str, ctx: &AttrCheckContext<'_>) -> Option<NativeAttrType> {
    match resolve_attr_eligibility(name, ctx) {
        AttrEligibility::Unknown { .. } | AttrEligibility::ConditionNotMet => None,
        AttrEligibility::Ok { spec } => {
            if is_condition_unknown(&spec, ctx) {
                return None;
            }
            Some(NativeAttrType(Some(spec.attr_type.clone())))
        }
        AttrEligibility::NoUse | AttrEligibility::Exempt => Some(NativeAttrType(
            ctx.attr_specs
                .as_ref()
                .and_then(|specs| specs.iter().find(|spec| spec.name.as_deref() == Some(name)))
                .map(|spec| spec.attr_type.clone()),
        )),
    }
}

/// The value type of an equivalent HTML attribute that applies to the element, when the spec gives one.
pub(crate) struct NativeAttrType(pub(crate) Option<Value>);

/// A condition of the attribute spec that the markup does not decide (TS `attrMatchState` is `unknown`): an
/// attribute it reads has a value that code gives, or a spread attribute may set one.
fn is_condition_unknown(spec: &Attribute, ctx: &AttrCheckContext<'_>) -> bool {
    spec.condition.as_ref().is_some_and(|condition: &AttributeCondition| {
        ctx.el.has_spread_attr || condition_depends_on_dynamic_attr(ctx.el, condition)
    })
}
