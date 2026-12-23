//! How the values that a configuration gives a rule go together: `mergeRule` and `exchangeValueOnRule` of
//! `@markuplint/ml-config`, and `MLRule#optimizeOption` of `@markuplint/ml-core`.
//!
//! A value is either the one of the rule (a string, a number, a boolean, an array) or an object that has it as its `value`,
//! next to `severity`, `options`, `reason` and `reasonOnly`. A string is always the value: `"warning"` is not a severity.

use std::collections::HashMap;

use serde_json::{Map, Value};

use crate::rule::RuleConfig;
use crate::ruleset::FALSE;
use crate::violation::{Reason, Severity};

/// The property, when it is there and is not `null` (TS `object.property ?? …`).
fn given<'a>(object: &'a Map<String, Value>, property: &str) -> Option<&'a Value> {
    object.get(property).filter(|value| !value.is_null())
}

/// TS `MLRule#optimizeOption`: what a rule reads of the value that is set, `None` when none is. A value that is not written
/// is `true`, which a rule reads as its default.
pub(crate) fn resolve(value: Option<&Value>, default_severity: Severity) -> RuleConfig {
    let config = RuleConfig {
        severity: default_severity,
        ..Default::default()
    };
    match value {
        None | Some(Value::Null | Value::Bool(false)) => RuleConfig {
            disabled: true,
            ..config
        },
        Some(Value::Bool(true)) => config,
        Some(Value::Object(object)) => RuleConfig {
            severity: match object.get("severity").and_then(Value::as_str) {
                Some("warning") => Severity::Warning,
                Some("info") => Severity::Info,
                Some(_) => Severity::Error,
                None => default_severity,
            },
            // `false` turns a rule off only as the whole setting, and is a value here. It also comes here when an entry sets the
            // severity of a rule that the document turns off, so a rule that has no use for it reads its default.
            value: given(object, "value").cloned().unwrap_or(Value::Bool(true)),
            options: object.get("options").cloned().unwrap_or(Value::Null),
            disabled: false,
            reason: object
                .get("reason")
                .and_then(Value::as_str)
                .filter(|reason| !reason.is_empty())
                .map(|reason| Reason::new(reason, object.get("reasonOnly") == Some(&Value::Bool(true)))),
        },
        Some(value) => RuleConfig {
            value: value.clone(),
            ..config
        },
    }
}

/// TS `mergeRule`: `over` on top of `base`. `false` turns the rule off, a value replaces the value, and an object replaces the
/// properties that it has, except that the `options` of the two are put together.
pub(crate) fn merge(base: &Value, over: &Value) -> Value {
    let Value::Object(over) = over else {
        return match base {
            Value::Object(base) if *over != FALSE => {
                let mut merged = base.clone();
                merged.insert("value".to_owned(), over.clone());
                Value::Object(merged)
            }
            _ => over.clone(),
        };
    };
    if over.get("value") == Some(&FALSE) {
        return FALSE.clone();
    }
    let base_object = base.as_object();
    let of_base = |property| base_object.and_then(|base| given(base, property));
    let mut merged = Map::new();
    for property in ["severity", "reason", "reasonOnly"] {
        if let Some(value) = given(over, property).or_else(|| of_base(property)) {
            merged.insert(property.to_owned(), value.clone());
        }
    }
    let value = given(over, "value").or_else(|| base_object.map_or(Some(base), |base| given(base, "value")));
    if let Some(value) = value {
        merged.insert("value".to_owned(), value.clone());
    }
    let options = match (of_base("options"), given(over, "options")) {
        (Some(Value::Object(base)), Some(Value::Object(over))) => {
            let mut options = base.clone();
            options.extend(over.iter().map(|(key, value)| (key.clone(), value.clone())));
            Some(Value::Object(options))
        }
        (base, over) => over.or(base).cloned(),
    };
    if let Some(options) = options {
        merged.insert("options".to_owned(), options);
    }
    Value::Object(merged)
}

/// TS `exchangeValueOnRule`: the value with the templates in it filled with what a `regexSelector` captured. `None` when the
/// value is a template that nothing fills, and so sets nothing.
pub(crate) fn exchange(value: &Value, captured: &HashMap<String, String>) -> Option<Value> {
    let Value::Object(object) = value else {
        return exchange_value(value, captured);
    };
    let mut exchanged = object.clone();
    for property in ["value", "reason"] {
        if let Some(value) = given(object, property) {
            match exchange_value(value, captured) {
                Some(value) => exchanged.insert(property.to_owned(), value),
                None => exchanged.remove(property),
            };
        }
    }
    if let Some(options) = given(object, "options").and_then(|options| exchange_option(options, captured)) {
        exchanged.insert("options".to_owned(), options);
    }
    Some(Value::Object(exchanged))
}

/// Whether a setting writes a value of the rule. `true` turns the rule on with the value that it has.
pub(crate) fn has_value(setting: &Value) -> bool {
    let value = match setting {
        Value::Object(object) => given(object, "value"),
        value => Some(value),
    };
    value.is_some_and(|value| !matches!(value, Value::Null | Value::Bool(_)))
}

fn exchange_value(value: &Value, captured: &HashMap<String, String>) -> Option<Value> {
    match value {
        Value::String(template) => fill(template, captured).map(Value::String),
        Value::Array(items) => {
            let items: Vec<Value> = items
                .iter()
                .filter_map(|item| match item {
                    Value::String(template) => fill(template, captured).map(Value::String),
                    other => Some(other.clone()),
                })
                .collect();
            (!items.is_empty()).then_some(Value::Array(items))
        }
        other => Some(other.clone()),
    }
}

/// A template inside the options that nothing fills is `null` there: the option is set, to nothing.
fn exchange_option(option: &Value, captured: &HashMap<String, String>) -> Option<Value> {
    let nested = |option| exchange_option(option, captured).unwrap_or(Value::Null);
    match option {
        Value::String(template) => fill(template, captured).map(Value::String),
        Value::Array(items) => Some(Value::Array(items.iter().map(nested).collect())),
        Value::Object(object) => Some(Value::Object(
            object.iter().map(|(key, value)| (key.clone(), nested(value))).collect(),
        )),
        other => Some(other.clone()),
    }
}

/// TS `provideValue`: the template with its variables (`{{ name }}`, and `{{{ name }}}` and `{{& name }}`, which
/// Mustache writes for a value that is not escaped) filled. `None` when it has variables and none of them is captured.
///
/// A value is filled in as it is. Mustache escapes the one of `{{ name }}` for HTML, and what is filled is not HTML.
fn fill(template: &str, captured: &HashMap<String, String>) -> Option<String> {
    let mut filled = String::new();
    let mut rest = template;
    let mut has_variable = false;
    let mut is_filled = false;
    while let Some(start) = rest.find("{{") {
        let (text, tag) = rest.split_at(start);
        let (open, close) = if tag.starts_with("{{{") {
            ("{{{", "}}}")
        } else {
            ("{{", "}}")
        };
        let Some((name, after)) = tag[open.len()..].split_once(close) else {
            break;
        };
        filled.push_str(text);
        has_variable = true;
        let name = name.trim();
        let name = name.strip_prefix('&').map_or(name, str::trim);
        if let Some(value) = captured.get(name).filter(|value| !value.is_empty()) {
            filled.push_str(value);
            is_filled = true;
        }
        rest = after;
    }
    filled.push_str(rest);
    if has_variable {
        is_filled.then_some(filled)
    } else {
        Some(template.to_owned())
    }
}

#[cfg(test)]
mod tests;
