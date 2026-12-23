use serde_json::json;

use super::*;

fn captured(values: &[(&str, &str)]) -> HashMap<String, String> {
    values
        .iter()
        .map(|(name, value)| ((*name).to_owned(), (*value).to_owned()))
        .collect()
}

#[test]
fn v6_rule_value_resolve_001_switch() {
    let on = resolve(Some(&json!(true)), Severity::Warning);
    assert_eq!(
        (on.disabled, on.severity, on.value),
        (false, Severity::Warning, json!(true))
    );
    assert!(resolve(Some(&json!(false)), Severity::Error).disabled);
    assert!(resolve(Some(&json!(null)), Severity::Error).disabled);
    assert!(resolve(None, Severity::Error).disabled);
}

/// `"warning"` is what the rule is set to. Its severity is written in an object.
#[test]
fn v6_rule_value_resolve_002_name_of_severity() {
    let config = resolve(Some(&json!("warning")), Severity::Error);
    assert_eq!((config.severity, config.value), (Severity::Error, json!("warning")));
}

#[test]
fn v6_rule_value_resolve_003_object() {
    let config = resolve(
        Some(&json!({ "severity": "info", "options": { "a": 1 }, "reason": "why", "reasonOnly": true })),
        Severity::Error,
    );
    assert_eq!(config.severity, Severity::Info);
    assert_eq!(config.value, json!(true));
    assert_eq!(config.options, json!({ "a": 1 }));
    assert_eq!(config.reason, Some(Reason::new("why", true)));

    assert_eq!(
        resolve(Some(&json!({ "value": "a" })), Severity::Warning).severity,
        Severity::Warning
    );
}

/// `false` turns the rule off as the whole setting only. As the value of an object it is a value, which
/// `no-event-handler-attr` reads.
#[test]
fn v6_rule_value_resolve_004_false_as_the_value() {
    let config = resolve(Some(&json!({ "value": false, "severity": "info" })), Severity::Error);
    assert_eq!(
        (config.disabled, config.severity, config.value),
        (false, Severity::Info, json!(false))
    );
    assert_eq!(
        resolve(Some(&json!({ "value": null })), Severity::Error).value,
        json!(true)
    );
}

#[test]
fn v6_rule_value_merge_001_false() {
    assert_eq!(
        merge(&json!({ "severity": "warning", "value": "a" }), &json!(false)),
        json!(false)
    );
    assert_eq!(merge(&json!("a"), &json!({ "value": false })), json!(false));
}

#[test]
fn v6_rule_value_merge_002_value_keeps_the_rest() {
    assert_eq!(
        merge(
            &json!({ "severity": "warning", "value": "a", "reason": "why" }),
            &json!("b")
        ),
        json!({ "severity": "warning", "value": "b", "reason": "why" })
    );
    assert_eq!(merge(&json!(["a"]), &json!(["b"])), json!(["b"]));
}

#[test]
fn v6_rule_value_merge_003_object() {
    assert_eq!(
        merge(&json!("a"), &json!({ "severity": "info" })),
        json!({ "severity": "info", "value": "a" })
    );
    assert_eq!(
        merge(
            &json!({ "severity": "warning", "value": "a", "options": { "x": 1, "y": 1 }, "reason": "why" }),
            &json!({ "options": { "y": 2 }, "reasonOnly": true })
        ),
        json!({
            "severity": "warning",
            "reason": "why",
            "reasonOnly": true,
            "value": "a",
            "options": { "x": 1, "y": 2 },
        })
    );
}

#[test]
fn v6_rule_value_exchange_001_no_variable() {
    let value = json!({ "value": ["a", 1], "options": { "a": "b" }, "reason": "why" });
    assert_eq!(exchange(&value, &HashMap::new()), Some(value));
}

#[test]
fn v6_rule_value_exchange_002_variables() {
    let captured = captured(&[("$1", "a/b"), ("name", "c")]);
    assert_eq!(exchange(&json!("{{ $1 }}-{{name}}"), &captured), Some(json!("a/b-c")));
    assert_eq!(
        exchange(&json!("{{{ $1 }}}{{& name }}"), &captured),
        Some(json!("a/bc"))
    );
    assert_eq!(
        exchange(
            &json!({ "value": "{{$1}}", "options": { "in": ["{{name}}", true] }, "reason": "of {{ name }}" }),
            &captured
        ),
        Some(json!({ "value": "a/b", "options": { "in": ["c", true] }, "reason": "of c" }))
    );
}

/// A template that nothing fills sets nothing; one that is filled in part is set with the rest of it empty.
#[test]
fn v6_rule_value_exchange_003_not_captured() {
    let captured = captured(&[("a", "1")]);
    assert_eq!(exchange(&json!("{{ b }}"), &captured), None);
    assert_eq!(exchange(&json!(["{{ b }}"]), &captured), None);
    assert_eq!(exchange(&json!(["{{ b }}", "{{ a }}"]), &captured), Some(json!(["1"])));
    assert_eq!(exchange(&json!("{{ a }}{{ b }}"), &captured), Some(json!("1")));
    assert_eq!(
        exchange(
            &json!({ "value": "{{ b }}", "severity": "info", "reason": "{{ b }}" }),
            &captured
        ),
        Some(json!({ "severity": "info" }))
    );
    assert_eq!(
        exchange(&json!({ "options": { "x": "{{ b }}" } }), &captured),
        Some(json!({ "options": { "x": null } }))
    );
}
